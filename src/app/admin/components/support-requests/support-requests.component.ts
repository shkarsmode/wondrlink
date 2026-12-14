import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AskService } from '../../kit/ask.component';
import { DrawerComponent } from '../../kit/drawer.component';
import { IconComponent } from '../../kit/icon.component';
import { ListStateComponent } from '../../kit/list-state.component';
import { PagedList, searchHere } from '../../kit/paged-list';
import { PagerComponent } from '../../kit/pager.component';
import { RowDirective } from '../../kit/row.directive';
import { SearchComponent } from '../../kit/search.component';
import { StatusSelectComponent } from '../../kit/status.component';
import { Tab, TabCounts, TabsComponent } from '../../kit/tabs.component';
import { WhenPipe } from '../../kit/text';
import { ToastService } from '../../kit/toasts.component';
import { AdminSupportRequestService } from '../../services/support-request.service';
import { WaitingService } from '../../services/waiting.service';
import { AdminSupportRequest, SupportRequestStatus } from '../../types/support-request.types';
import { answerTo } from './answers';
import { RequestDecision, RequestReviewComponent } from './request-review.component';

const TABS: readonly Tab[] = [
    { value: '', label: 'All' },
    { value: SupportRequestStatus.PENDING_APPROVAL, label: 'Waiting' },
    { value: SupportRequestStatus.VERIFIED, label: 'Published' },
    { value: SupportRequestStatus.PENDING, label: 'Email not confirmed' },
    { value: SupportRequestStatus.REJECTED, label: 'Rejected' },
    { value: SupportRequestStatus.CLOSED, label: 'Closed' },
];

/** `pending` means here that the person has not opened the link in the letter yet. */
const REQUEST_STATUS_NAMES: Readonly<Record<string, string>> = { [SupportRequestStatus.PENDING]: 'Email not confirmed' };

const SORTS = [
    { value: 'createdAt:DESC', label: 'Newest first' },
    { value: 'createdAt:ASC', label: 'Oldest first' },
    { value: 'hearts:DESC', label: 'Most hearts' },
    { value: 'hearts:ASC', label: 'Fewest hearts' },
    { value: 'comments:DESC', label: 'Most messages' },
    { value: 'comments:ASC', label: 'Fewest messages' },
    { value: 'age:DESC', label: 'Oldest people' },
    { value: 'age:ASC', label: 'Youngest people' },
];

/** People who asked for cards and kind words. */
@Component({
    selector: 'app-support-requests',
    standalone: true,
    imports: [
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
        DrawerComponent,
        IconComponent,
        ListStateComponent,
        PagerComponent,
        RequestReviewComponent,
        RouterLink,
        RowDirective,
        SearchComponent,
        StatusSelectComponent,
        TabsComponent,
        WhenPipe,
    ],
    templateUrl: './support-requests.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupportRequestsComponent {
    private readonly api = inject(AdminSupportRequestService);
    private readonly asks = inject(AskService);
    private readonly toasts = inject(ToastService);
    private readonly waiting = inject(WaitingService);

    private readonly review = viewChild(RequestReviewComponent);

    protected readonly answerTo = answerTo;
    protected readonly statuses = [
        SupportRequestStatus.PENDING_APPROVAL,
        SupportRequestStatus.VERIFIED,
        SupportRequestStatus.PENDING,
        SupportRequestStatus.REJECTED,
        SupportRequestStatus.CLOSED,
    ];
    protected readonly statusNames = REQUEST_STATUS_NAMES;
    protected readonly tabs = TABS;
    protected readonly sorts = SORTS;
    protected readonly counts = new TabCounts(TABS, (status) => this.api.listRequests(1, 1, (status || undefined) as SupportRequestStatus));
    protected readonly list = new PagedList<AdminSupportRequest, { status: string; sort: string }>({
        limit: 20,
        filters: { status: TABS.map(({ value }) => value), sort: SORTS.map(({ value }) => value) },
        read: (query) => {
            const [sortBy, order] = query.sort.split(':');
            const status = (query.status || undefined) as SupportRequestStatus | undefined;

            return searchHere(
                query,
                (page, limit) => this.api.listRequests(page, limit, status, sortBy, order === 'ASC' ? 'ASC' : 'DESC'),
                ({ id, requestId, firstName, email, location, hospital, diagnosis, situation, journeyStage, additionalNote }) => [
                    `#${id}`,
                    requestId,
                    firstName,
                    email,
                    location,
                    hospital,
                    diagnosis,
                    situation,
                    journeyStage,
                    additionalNote,
                ],
            );
        },
        readOne: (id) => this.api.getRequest(id),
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

    protected async decide(request: AdminSupportRequest, status: string): Promise<void> {
        await this.apply(request, { changes: {}, status: status as SupportRequestStatus });
    }

    protected async apply(request: AdminSupportRequest, { changes, status }: RequestDecision): Promise<void> {
        const isDecided = !!status && status !== request.status;
        const isEdited = Object.keys(changes).length > 0;
        if (this.isBusy()) return;

        this.isBusy.set(true);
        try {
            if (isEdited) this.list.patch(request.id, await firstValueFrom(this.api.updateRequest(request.id, changes)));
            if (isDecided) {
                await firstValueFrom(this.api.changeRequestStatus(request.id, status));
                this.list.patch(request.id, { status });
                this.recount(request.status, status);
            }
        } catch (error) {
            this.toasts.failed('The request was not saved', error);
            return;
        } finally {
            this.isBusy.set(false);
        }

        // The window may already show another request when the answer comes.
        const review = this.review();
        if (review?.request().id === request.id) review.settle(changes);
        if (isDecided || isEdited) this.toasts.done(isDecided ? 'Status changed' : 'Saved');
    }

    protected async remove(request: AdminSupportRequest): Promise<void> {
        const isSure = await this.asks.ask({
            title: `Delete request ${request.requestId}?`,
            text: 'The messages sent to this person and the cards made from them are deleted too. None of it can be brought back.',
            yes: 'Delete',
            danger: true,
        });
        if (!isSure) return;

        this.api.deleteRequest(request.id).subscribe({
            next: () => {
                this.list.remove(request.id);
                this.recount(request.status);
                // Its messages and cards were in the numbers of the menu too.
                this.waiting.refresh();
                this.toasts.done('Request deleted');
            },
            error: (error) => this.toasts.failed('The request was not deleted', error),
        });
    }

    private recount(from: SupportRequestStatus, to?: SupportRequestStatus): void {
        this.counts.move(from, to);
        this.waiting.requests.set(this.counts.all()[SupportRequestStatus.PENDING_APPROVAL] ?? 0);
    }
}
