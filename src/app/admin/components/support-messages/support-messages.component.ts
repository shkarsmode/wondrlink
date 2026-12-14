import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, map, Observable } from 'rxjs';
import { AskService } from '../../kit/ask.component';
import { DrawerComponent } from '../../kit/drawer.component';
import { IconComponent } from '../../kit/icon.component';
import { ListStateComponent } from '../../kit/list-state.component';
import { PagedList, searchHere } from '../../kit/paged-list';
import { PagerComponent } from '../../kit/pager.component';
import { PictureDirective } from '../../kit/picture.directive';
import { RowDirective } from '../../kit/row.directive';
import { SearchComponent } from '../../kit/search.component';
import { StatusSelectComponent } from '../../kit/status.component';
import { Tab, TabCounts, TabsComponent } from '../../kit/tabs.component';
import { PicturePipe, WhenPipe } from '../../kit/text';
import { ToastService } from '../../kit/toasts.component';
import { AdminSupportRequestService } from '../../services/support-request.service';
import { WaitingService } from '../../services/waiting.service';
import { AdminSupportMessage, SupportMessageStatus, SupportMessageType } from '../../types/support-request.types';
import { MessageDecision, MessageReviewComponent } from './message-review.component';

const TABS: readonly Tab[] = [
    { value: '', label: 'All' },
    { value: SupportMessageStatus.PENDING_APPROVAL, label: 'Waiting' },
    { value: SupportMessageStatus.APPROVED, label: 'Approved' },
    { value: SupportMessageStatus.REJECTED, label: 'Rejected' },
];

const SORTS = [
    { value: 'createdAt:DESC', label: 'Newest first' },
    { value: 'createdAt:ASC', label: 'Oldest first' },
    { value: 'likes:DESC', label: 'Most likes' },
    { value: 'likes:ASC', label: 'Fewest likes' },
];

/** The words and the cards people sent in answer to a request for support. */
@Component({
    selector: 'app-support-messages',
    standalone: true,
    imports: [
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
        DrawerComponent,
        IconComponent,
        ListStateComponent,
        MessageReviewComponent,
        PagerComponent,
        PictureDirective,
        PicturePipe,
        RouterLink,
        RowDirective,
        SearchComponent,
        StatusSelectComponent,
        TabsComponent,
        WhenPipe,
    ],
    templateUrl: './support-messages.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupportMessagesComponent {
    private readonly api = inject(AdminSupportRequestService);
    private readonly asks = inject(AskService);
    private readonly toasts = inject(ToastService);
    private readonly waiting = inject(WaitingService);

    private readonly review = viewChild(MessageReviewComponent);

    protected readonly Type = SupportMessageType;
    protected readonly statuses = Object.values(SupportMessageStatus);
    protected readonly tabs = TABS;
    protected readonly sorts = SORTS;
    protected readonly counts = new TabCounts(TABS, (status) => this.api.listMessages(1, 1, (status || undefined) as SupportMessageStatus));
    protected readonly list = new PagedList<AdminSupportMessage, { status: string; sort: string }>({
        limit: 20,
        filters: { status: TABS.map(({ value }) => value), sort: SORTS.map(({ value }) => value) },
        openAs: 'messageId',
        read: (query) => {
            const [sortBy, order] = query.sort.split(':');
            const status = (query.status || undefined) as SupportMessageStatus | undefined;

            return searchHere(
                query,
                (page, limit) => this.api.listMessages(page, limit, status, sortBy, order === 'ASC' ? 'ASC' : 'DESC'),
                ({ id, requestId, fromName, email, location, organization, message, tags }) => [
                    `#${id}`,
                    requestId,
                    fromName,
                    email,
                    location,
                    organization,
                    message,
                    tags,
                ],
            );
        },
        readOne: (id) => this.api.getMessage(id),
        fits: ({ status }, query) => !query.status || status === query.status,
    });
    protected readonly isBusy = signal(false);

    /** Asked by the router before the window is closed or the section is left. */
    public canLeave(): boolean | Promise<boolean> {
        return this.review()?.canLeave() ?? true;
    }

    protected choose(status: string): void {
        if (status === this.list.query().status) this.list.reload();
        else this.list.set({ status });
    }

    protected async decide(message: AdminSupportMessage, status: string): Promise<void> {
        await this.apply(message, { changes: {}, status: status as SupportMessageStatus });
    }

    protected async apply(message: AdminSupportMessage, { changes, status }: MessageDecision): Promise<void> {
        const isDecided = !!status && status !== message.status;
        const isEdited = Object.keys(changes).length > 0;
        if (this.isBusy() || (!isEdited && !isDecided)) return;

        this.isBusy.set(true);
        try {
            // The server keeps the card in the gallery in step with the message, so both go in one request.
            const all = { ...changes, ...(isDecided && { status }) };
            const request: Observable<Partial<AdminSupportMessage>> = isEdited
                ? this.api.updateMessage(message.id, all)
                : this.api.changeMessageStatus(message.id, status!).pipe(map(() => all));
            const saved = await firstValueFrom(request);
            // The server leaves out what is empty: the number of a card that was just taken down.
            this.list.patch(message.id, { ...(isEdited && { genericVoiceId: undefined }), ...all, ...saved });
        } catch (error) {
            this.toasts.failed('The message was not saved', error);
            return;
        } finally {
            this.isBusy.set(false);
        }

        // The window may already show another message when the answer comes.
        const review = this.review();
        if (review?.message().id === message.id) review.settle(changes);
        if (isDecided) this.recount(message.status, status);
        this.toasts.done(isDecided ? 'Status changed' : 'Saved');
    }

    protected async remove(message: AdminSupportMessage): Promise<void> {
        const isSure = await this.asks.ask({
            title: `Delete message #${message.id}?`,
            text: message.isGeneric
                ? 'The card made from it leaves the gallery too. Neither of them can be brought back.'
                : 'The message cannot be brought back.',
            yes: 'Delete',
            danger: true,
        });
        if (!isSure) return;

        this.api.deleteMessage(message.id).subscribe({
            next: () => {
                this.list.remove(message.id);
                this.recount(message.status);
                this.toasts.done('Message deleted');
            },
            error: (error) => this.toasts.failed('The message was not deleted', error),
        });
    }

    private recount(from: SupportMessageStatus, to?: SupportMessageStatus): void {
        this.counts.move(from, to);
        this.waiting.messages.set(this.counts.all()[SupportMessageStatus.PENDING_APPROVAL] ?? 0);
    }
}
