import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map, merge } from 'rxjs';
import { IPost } from 'src/app/shared/interfaces/IPost';
import { ProjectTypeEnum } from 'src/app/shared/interfaces/project-type.enum';
import { PostsService } from 'src/app/shared/services/posts.service';
import { AskService } from '../../kit/ask.component';
import { IconComponent } from '../../kit/icon.component';
import { isGone, PicturePipe } from '../../kit/text';
import { ToastService } from '../../kit/toasts.component';
import { showWrongField } from '../../kit/wrong-field';
import { PictureService } from '../../services/picture.service';
import { ProjectService } from '../../services/project.service';
import { SessionService } from '../../services/session.service';
import { Workspace, WORKSPACES } from '../../workspaces';
import { plain, toBlocks } from './post-blocks';
import { PostTextComponent } from './post-text.component';

const LONGEST_TAG = 15;
/** How much of the text goes under the title in the lists of the site. */
const LONGEST_EXCERPT = 160;

const dayOf = (date: string | Date): string => formatDate(date, 'yyyy-MM-dd', 'en-US');

/** A new post, or one that is already on the site. */
@Component({
    selector: 'app-post-form',
    standalone: true,
    imports: [IconComponent, PicturePipe, PostTextComponent, ReactiveFormsModule, RouterLink],
    templateUrl: './post-form.component.html',
    host: {
        '(window:beforeunload)': 'onUnload($event)',
        '(document:keydown)': 'onKey($event)',
    },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostFormComponent {
    private readonly api = inject(PostsService);
    private readonly asks = inject(AskService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly pictures = inject(PictureService);
    private readonly router = inject(Router);
    private readonly session = inject(SessionService);
    private readonly toasts = inject(ToastService);

    private readonly text = viewChild(PostTextComponent);
    /** From the press to the last answer, with the question in between: one post must not be sent twice. */
    private isAtWork = false;

    private readonly workspace = siteOf(inject(ProjectService).current() === ProjectTypeEnum.Wondrvoices);
    protected readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

    protected readonly longestTag = LONGEST_TAG;
    protected readonly sites = WORKSPACES;
    protected readonly state = signal<'loading' | 'ready' | 'failed' | 'gone'>(this.id ? 'loading' : 'ready');
    /** The post as it is on the server. A new one is not there yet. */
    protected readonly post = signal<IPost | null>(null);
    protected readonly isSaving = signal(false);
    protected readonly isUploading = signal(false);
    protected readonly isOver = signal(false);
    protected readonly isBroken = signal(false);

    protected readonly form = inject(FormBuilder).nonNullable.group({
        header: ['', [Validators.required, Validators.pattern(/\S/)]],
        subHeader: ['', [Validators.required, Validators.pattern(/\S/)]],
        isFromText: true,
        mainPicture: ['', [Validators.required, Validators.pattern(/^https?:\/\/\S+$/)]],
        createdAt: [dayOf(new Date()), Validators.required],
        tag: ['', Validators.maxLength(LONGEST_TAG)],
        isWondrvoices: this.workspace.type === ProjectTypeEnum.Wondrvoices,
        hidden: false,
        htmlContent: ['', Validators.required],
    });

    private readonly values = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
        initialValue: this.form.getRawValue(),
    });
    protected readonly site = computed(() => siteOf(this.values().isWondrvoices));
    protected readonly isPlanned = computed(() => this.values().createdAt > dayOf(new Date()));
    protected readonly address = computed(() => {
        const post = this.post();
        return post && `${siteOf(post.isWondrvoices).site}/blogs/${post.id}`;
    });

    constructor() {
        const { isFromText, htmlContent, mainPicture } = this.form.controls;

        merge(isFromText.valueChanges, htmlContent.valueChanges)
            .pipe(takeUntilDestroyed())
            .subscribe(() => this.followText());
        mainPicture.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.isBroken.set(false));

        this.followText();
        if (this.id) void this.load();
    }

    public async canLeave(): Promise<boolean> {
        // An editor that cannot read its text must not keep the person on this page.
        await this.text()?.finish().catch(() => undefined);
        if (!this.isChanged()) return true;

        return this.asks.ask({
            title: 'Leave without saving?',
            text: this.post() ? 'The changes to this post will be lost.' : 'The new post will be lost.',
            yes: 'Leave',
            no: 'Stay',
            danger: true,
        });
    }

    protected isChanged(): boolean {
        return this.form.dirty || this.isUploading();
    }

    protected isWrong(name: 'header' | 'subHeader' | 'mainPicture' | 'createdAt' | 'tag' | 'htmlContent'): boolean {
        const control = this.form.controls[name];
        return control.invalid && control.touched;
    }

    protected async load(): Promise<void> {
        this.state.set('loading');
        try {
            const post = await firstValueFrom(this.api.getPostById(this.id));
            const { header, subHeader, mainPicture, createdAt, tag, isWondrvoices, hidden, htmlContent } = post;

            this.post.set(post);
            this.form.reset({
                header,
                subHeader,
                isFromText: false,
                mainPicture,
                createdAt: dayOf(createdAt),
                tag: tag ?? '',
                isWondrvoices: !!isWondrvoices,
                hidden: !!hidden,
                htmlContent,
            });
            this.state.set('ready');
        } catch (error) {
            this.state.set(isGone(error) ? 'gone' : 'failed');
        }
    }

    protected async save(): Promise<void> {
        if (this.isAtWork || this.isUploading()) return;

        this.isAtWork = true;
        try {
            await this.text()?.finish();
            await this.send();
        } catch (error) {
            this.toasts.failed('The post was not saved', error);
        } finally {
            this.isAtWork = false;
        }
    }

    private async send(): Promise<void> {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            showWrongField(this.host.nativeElement);
            return;
        }

        const before = this.post();
        const changes = this.changes(before);
        if (before && !Object.keys(changes).length) {
            this.form.markAsPristine();
            return;
        }
        if (!(await this.isSiteMeant(before))) return;

        this.isSaving.set(true);
        try {
            if (before) {
                await firstValueFrom(this.api.updatePostById({ id: this.id, ...changes }));
                const saved = { ...before, ...changes };
                this.post.set(saved);
                // What was written while the answer was on its way is still to be saved.
                if (!Object.keys(this.changes(saved)).length) this.form.markAsPristine();
                this.toasts.done('Saved');
            } else {
                const { id } = await firstValueFrom(
                    this.api.uploadPost({ ...(changes as IPost), socialLinks: {}, userId: this.session.user()!.id! }),
                );
                this.form.markAsPristine();
                this.toasts.done(this.form.controls.hidden.value ? 'Saved as hidden' : this.isPlanned() ? 'Planned' : 'Published');
                await this.router.navigate(['/admin/edit-post', id], { replaceUrl: true });
            }
        } finally {
            this.isSaving.set(false);
        }
    }

    protected async remove(post: IPost): Promise<void> {
        const isSure = await this.asks.ask({
            title: `Delete "${post.header}"?`,
            text: 'The post disappears from the site at once. It cannot be brought back.',
            yes: 'Delete',
            danger: true,
        });
        if (!isSure) return;

        this.api.deletePostById(this.id).subscribe({
            next: () => {
                this.form.markAsPristine();
                this.toasts.done('Post deleted');
                void this.router.navigate(['/admin/posts'], { replaceUrl: true });
            },
            error: (error) => this.toasts.failed('The post was not deleted', error),
        });
    }

    protected choose(input: HTMLInputElement): void {
        void this.upload(input.files?.[0]);
        // The same file can be chosen again after a failure.
        input.value = '';
    }

    protected drop(event: DragEvent): void {
        event.preventDefault();
        this.isOver.set(false);
        void this.upload(event.dataTransfer?.files[0]);
    }

    protected onUnload(event: Event): void {
        if (this.isChanged()) event.preventDefault();
    }

    protected onKey(event: KeyboardEvent): void {
        if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;

        event.preventDefault();
        void this.save();
    }

    private async upload(file?: File): Promise<void> {
        if (!file || this.isUploading()) return;
        if (!file.type.startsWith('image/')) {
            this.toasts.failed('This file is not a picture');
            return;
        }

        this.isUploading.set(true);
        try {
            this.form.controls.mainPicture.setValue(await this.pictures.upload(file));
            this.form.markAsDirty();
        } catch (error) {
            this.toasts.failed('The picture was not uploaded', error);
        } finally {
            this.isUploading.set(false);
        }
    }

    /** The words under the title are the beginning of the text, until somebody writes their own. */
    private followText(): void {
        const { isFromText, subHeader, htmlContent } = this.form.controls;

        if (!isFromText.value) {
            subHeader.enable({ emitEvent: false });
            return;
        }
        subHeader.disable({ emitEvent: false });
        subHeader.setValue(excerptOf(htmlContent.value));
    }

    /** Everything for a new post, and only what is different for one that is on the server. */
    private changes(before: IPost | null): Partial<IPost> {
        const { header, subHeader, mainPicture, createdAt, tag, isWondrvoices, hidden, htmlContent } = this.form.getRawValue();
        // A day says nothing about the hour, so the moment changes only together with the day.
        const moment = before?.createdAt ?? new Date().toISOString();
        const values: Partial<IPost> = {
            header: header.trim(),
            subHeader: subHeader.trim(),
            mainPicture,
            createdAt: createdAt === dayOf(moment) ? moment : new Date(`${createdAt}T00:00`).toISOString(),
            tag: tag.trim(),
            isWondrvoices,
            hidden,
            htmlContent,
        };
        if (!before) return values;

        return Object.fromEntries(Object.entries(values).filter(([name, value]) => value !== (before[name as keyof IPost] ?? '')));
    }

    private async isSiteMeant(before: IPost | null): Promise<boolean> {
        const usual = before ? siteOf(before.isWondrvoices) : this.workspace;
        const chosen = this.site();
        if (chosen === usual) return true;

        return this.asks.ask(
            before
                ? { title: `Move the post to ${chosen.name}?`, text: `It disappears from ${usual.name}.`, yes: 'Move' }
                : { title: `Is this post for ${chosen.name}?`, text: `You are working with ${usual.name} now.`, yes: `Yes, for ${chosen.name}` },
        );
    }
}

function siteOf(isWondrvoices: boolean): Workspace {
    return WORKSPACES.find(({ type }) => (type === ProjectTypeEnum.Wondrvoices) === isWondrvoices)!;
}

/** The first words of the first paragraph, cut between two words. */
function excerptOf(html: string): string {
    const paragraph = toBlocks(html).find(({ type }) => type === 'paragraph');
    const text = plain(paragraph?.data.text);
    if (text.length <= LONGEST_EXCERPT) return text;

    const start = text.slice(0, LONGEST_EXCERPT);
    return `${start.slice(0, start.lastIndexOf(' ') > 0 ? start.lastIndexOf(' ') : LONGEST_EXCERPT).replace(/[\s.,;:-]+$/, '')}...`;
}
