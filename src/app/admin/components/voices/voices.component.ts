import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, firstValueFrom } from 'rxjs';
import { IVoice, VoiceSourceType, VoiceStatus } from 'src/app/shared/interfaces/voices';
import { AskService } from '../../kit/ask.component';
import { DrawerComponent } from '../../kit/drawer.component';
import { IconComponent } from '../../kit/icon.component';
import { ListStateComponent } from '../../kit/list-state.component';
import { PagedList, searchHere } from '../../kit/paged-list';
import { PagerComponent } from '../../kit/pager.component';
import { PictureDirective } from '../../kit/picture.directive';
import { SearchComponent } from '../../kit/search.component';
import { StatusComponent } from '../../kit/status.component';
import { Tab, TabCounts, TabsComponent } from '../../kit/tabs.component';
import { PicturePipe, secureUrl } from '../../kit/text';
import { ToastService } from '../../kit/toasts.component';
import { SessionService } from '../../services/session.service';
import { VoicesService } from '../../services/voices.service';
import { WaitingService } from '../../services/waiting.service';
import { VoiceDecision, VoiceReviewComponent } from './voice-review.component';

const TABS: readonly Tab[] = [
    { value: VoiceStatus.Pending, label: 'Waiting' },
    { value: VoiceStatus.Approved, label: 'Approved' },
    { value: VoiceStatus.Rejected, label: 'Rejected' },
];

const DONE: Readonly<Record<VoiceStatus, string>> = {
    [VoiceStatus.Approved]: 'Approved',
    [VoiceStatus.Rejected]: 'Rejected',
    [VoiceStatus.Pending]: 'Back to waiting',
};

/** The cards people sent: the team looks at each one before it goes to the gallery and to the map. */
@Component({
    selector: 'app-voices',
    standalone: true,
    imports: [
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
        DrawerComponent,
        IconComponent,
        ListStateComponent,
        PagerComponent,
        PictureDirective,
        PicturePipe,
        RouterLink,
        SearchComponent,
        StatusComponent,
        TabsComponent,
        VoiceReviewComponent,
    ],
    templateUrl: './voices.component.html',
    host: { '(document:keydown)': 'onKey($event)' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VoicesComponent {
    private readonly api = inject(VoicesService);
    private readonly asks = inject(AskService);
    private readonly toasts = inject(ToastService);
    private readonly waiting = inject(WaitingService);
    protected readonly session = inject(SessionService);

    private readonly review = viewChild(VoiceReviewComponent);

    protected readonly Status = VoiceStatus;
    protected readonly tabs = TABS;
    protected readonly counts = new TabCounts(TABS, (status) => this.api.getVoices(1, 1, status as VoiceStatus));
    protected readonly list = new PagedList<IVoice, { status: VoiceStatus }>({
        limit: 24,
        filters: { status: TABS.map(({ value }) => value) },
        read: (query) =>
            searchHere(
                query,
                (page, limit) => this.api.getVoices(limit, page, query.status),
                ({ id, firstName, email, location, creditTo, note, what, express, sourceSupportRequestId }) => [
                    `#${id}`,
                    firstName,
                    email,
                    location,
                    creditTo,
                    note,
                    what,
                    express,
                    sourceSupportRequestId,
                ],
            ),
        readOne: (id) => this.api.getVoiceById(id),
        fits: ({ status }, query) => status === query.status,
    });

    /** The numbers of the cards that are being saved. */
    private readonly busy = signal<readonly number[]>([]);
    protected readonly isIndexing = signal(false);

    /** Where the open card stands among the ones on the page. */
    protected readonly index = computed(() => this.list.items().findIndex(({ id }) => id === this.list.openId()));
    protected readonly place = computed(() => {
        const { page, limit } = this.list.query();
        return this.index() < 0 ? '' : `${(page - 1) * limit + this.index() + 1} of ${this.list.total()}`;
    });

    /** Asked by the router before the window is closed, another card is opened or the section is left. */
    public canLeave(): boolean | Promise<boolean> {
        return this.review()?.canLeave() ?? true;
    }

    protected isBusy(voice: IVoice): boolean {
        return this.busy().includes(voice.id);
    }

    protected messageOf(voice: IVoice): number | null {
        return voice.sourceType === VoiceSourceType.SupportMessage ? (voice.sourceSupportMessageId ?? null) : null;
    }

    protected step(by: 1 | -1): void {
        const next = this.list.items()[this.index() + by];
        if (this.index() >= 0 && next) this.list.open(next.id);
    }

    protected choose(status: string): void {
        // The same tab again brings what has come since, and takes away the cards that are done.
        if (status === this.list.query().status) this.list.reload();
        else this.list.set({ status });
    }

    protected async apply(voice: IVoice, { changes, status }: VoiceDecision): Promise<void> {
        const isEdited = Object.keys(changes).length > 0;
        const isDecided = !!status && status !== voice.status;
        if (this.isBusy(voice) || (!isEdited && !isDecided)) return;

        this.busy.update((ids) => [...ids, voice.id]);
        try {
            if (isEdited) {
                await firstValueFrom(this.api.updateVoiceById(voice.id, changes));
                this.list.patch(voice.id, changes);
                this.reviewOf(voice)?.settle(changes);
            }
            if (isDecided) {
                await firstValueFrom(this.api.setVoiceStatus(voice.id, status));
                this.list.patch(voice.id, { status });
                this.recount(voice.status, status);
            }
        } catch (error) {
            this.toasts.failed('The card was not saved', error);
            return;
        } finally {
            this.busy.update((ids) => ids.filter((id) => id !== voice.id));
        }

        if (!this.reviewOf(voice)) return;

        this.toasts.done(isDecided ? DONE[status] : 'Saved');
        if (isDecided && voice.status === VoiceStatus.Pending) this.goOn();
    }

    protected async remove(voice: IVoice): Promise<void> {
        const isSure = await this.asks.ask({
            title: `Delete card #${voice.id}?`,
            text: this.messageOf(voice)
                ? 'The card leaves the gallery for good. The support message it was made from stays.'
                : 'The card leaves the gallery for good. It cannot be brought back.',
            yes: 'Delete',
            danger: true,
        });
        if (!isSure) return;

        this.api.deleteVoiceById(voice.id).subscribe({
            next: () => {
                this.list.remove(voice.id);
                this.recount(voice.status);
                this.toasts.done('Card deleted');
            },
            error: (error) => this.toasts.failed('The card was not deleted', error),
        });
    }

    protected async copyPicture(voice: IVoice): Promise<void> {
        try {
            await navigator.clipboard.writeText(secureUrl(voice.img));
            this.toasts.done('Link copied');
        } catch {
            this.toasts.failed('The browser did not allow copying');
        }
    }

    /** The search of the gallery offers words from the cards. Here they are collected again. */
    protected rebuildHints(): void {
        this.isIndexing.set(true);
        this.api
            .reindexSuggest()
            .pipe(finalize(() => this.isIndexing.set(false)))
            .subscribe({
                next: () => this.toasts.done('The search hints of the gallery are up to date'),
                error: (error) => this.toasts.failed('The search hints were not updated', error),
            });
    }

    protected onKey(event: KeyboardEvent): void {
        const review = this.review();
        const target = event.target as Element;
        if (!review || target.closest('.cdk-overlay-container')) return;

        const key = event.key.toLowerCase();
        if (event.ctrlKey || event.metaKey) {
            if (key !== 's') return;
            event.preventDefault();
            void review.save();
        } else if (!event.altKey && !target.closest('input, textarea, select')) {
            if (key === 'arrowright') this.step(1);
            if (key === 'arrowleft') this.step(-1);
            // A key that is held down goes on by itself, through cards nobody has looked at.
            if (key === 'a' && !event.repeat) review.press(VoiceStatus.Approved);
            if (key === 'r' && !event.repeat) review.press(VoiceStatus.Rejected);
        }
    }

    /** After a decision the next waiting card comes up by itself. */
    private goOn(): void {
        const next = this.list
            .items()
            .slice(this.index() + 1)
            .find(({ status }) => status === VoiceStatus.Pending);

        if (next && this.index() >= 0) this.list.open(next.id);
        else this.list.close();
    }

    /** The window may already show another card when the answer comes. */
    private reviewOf(voice: IVoice): VoiceReviewComponent | undefined {
        const review = this.review();
        return review?.voice().id === voice.id ? review : undefined;
    }

    private recount(from: VoiceStatus, to?: VoiceStatus): void {
        this.counts.move(from, to);
        this.waiting.voices.set(this.counts.all()[VoiceStatus.Pending] ?? 0);
    }
}
