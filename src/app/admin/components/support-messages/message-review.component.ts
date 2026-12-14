import { ChangeDetectionStrategy, Component, ElementRef, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AskService } from '../../kit/ask.component';
import { PictureStageComponent } from '../../kit/picture-stage.component';
import { StatusComponent } from '../../kit/status.component';
import { TagsInputComponent } from '../../kit/tags-input.component';
import { WhenPipe } from '../../kit/text';
import { ToastService } from '../../kit/toasts.component';
import { showWrongField } from '../../kit/wrong-field';
import { PictureService } from '../../services/picture.service';
import { AdminSupportMessage, SupportMessageStatus, SupportMessageType, UpdateSupportMessageDto } from '../../types/support-request.types';

export interface MessageDecision {
    readonly changes: UpdateSupportMessageDto;
    readonly status?: SupportMessageStatus;
}

/** One message: the picture or the video when there is one, and everything that can be corrected. */
@Component({
    selector: 'adm-message-review',
    standalone: true,
    imports: [PictureStageComponent, ReactiveFormsModule, RouterLink, StatusComponent, TagsInputComponent, WhenPipe],
    templateUrl: './message-review.component.html',
    host: { class: 'review', '[class.is-plain]': '!message().mediaUrl' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageReviewComponent implements OnInit {
    private readonly asks = inject(AskService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly pictures = inject(PictureService);
    private readonly toasts = inject(ToastService);

    public readonly message = input.required<AdminSupportMessage>();
    public readonly busy = input(false);
    public readonly decided = output<MessageDecision>();

    private readonly stage = viewChild(PictureStageComponent);

    protected readonly Status = SupportMessageStatus;
    protected readonly Type = SupportMessageType;
    protected readonly isUploading = signal(false);
    protected readonly form = inject(FormBuilder).nonNullable.group({
        fromName: '',
        email: ['', Validators.email],
        location: '',
        city: '',
        organization: '',
        message: '',
        mediaUrl: '',
        anonymous: false,
        isGeneric: false,
        tags: [[] as string[]],
    });

    public ngOnInit(): void {
        const { fromName, email, location, city, organization, message, mediaUrl, anonymous, isGeneric, tags } = this.message();

        this.form.reset({
            fromName: fromName ?? '',
            email: email ?? '',
            location: location ?? '',
            city: city ?? '',
            organization: organization ?? '',
            message: message ?? '',
            mediaUrl: mediaUrl ?? '',
            anonymous: !!anonymous,
            isGeneric: !!isGeneric,
            tags: tags ?? [],
        });
        if (!this.canJoinGallery()) this.form.controls.isGeneric.disable();
    }

    /** Only a picture can hang in the gallery. A card that is already there can always be taken down. */
    protected canJoinGallery(): boolean {
        const { mediaUrl, type, isGeneric } = this.message();
        return isGeneric || (!!mediaUrl && type === SupportMessageType.IMAGE);
    }

    protected isChanged(): boolean {
        return this.form.dirty || this.isUploading() || !!this.stage()?.isTurned();
    }

    public canLeave(): boolean | Promise<boolean> {
        if (!this.isChanged()) return true;

        return this.asks.ask({
            title: 'Leave without saving?',
            text: 'The changes to this message will be lost.',
            yes: 'Leave',
            no: 'Stay',
            danger: true,
        });
    }

    /** These changes are on the server now. What was written while they were on their way is not. */
    public settle(saved: UpdateSupportMessageDto): void {
        if (saved.mediaUrl) this.form.controls.mediaUrl.setValue(saved.mediaUrl);
        if (!Object.keys(this.changes({ ...this.message(), ...saved })).length) this.form.markAsPristine();
        this.stage()?.settle();
    }

    protected async save(status?: SupportMessageStatus): Promise<void> {
        const stage = this.stage();
        if (this.busy() || this.isUploading()) return;
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            showWrongField(this.host.nativeElement);
            return;
        }

        let changes = this.changes();
        if (stage?.isTurned()) {
            const mediaUrl = await this.uploaded(() => stage.upload());
            if (!mediaUrl) return;
            changes = { ...changes, mediaUrl };
        }

        this.decided.emit({ changes, status });
    }

    protected async replace(file: File): Promise<void> {
        const mediaUrl = await this.uploaded(() => this.pictures.upload(file));
        if (!mediaUrl) return;

        this.form.controls.mediaUrl.setValue(mediaUrl);
        this.form.markAsDirty();
    }

    private async uploaded(upload: () => Promise<string>): Promise<string | null> {
        this.isUploading.set(true);
        try {
            return await upload();
        } catch (error) {
            this.toasts.failed('The picture was not uploaded', error);
            return null;
        } finally {
            this.isUploading.set(false);
        }
    }

    /** Only what is different. The server signs a message without a name as Anonymous, and that must not become a name. */
    private changes(message = this.message()): UpdateSupportMessageDto {
        const before = message as unknown as Record<string, unknown>;
        const empty = (value: unknown) => (Array.isArray(value) ? [] : typeof value === 'boolean' ? false : '');

        return Object.fromEntries(
            Object.entries(this.form.getRawValue())
                .map(([name, value]) => [name, typeof value === 'string' ? value.trim() : value] as const)
                .filter(([name, value]) => JSON.stringify(value) !== JSON.stringify(before[name] ?? empty(value))),
        );
    }
}
