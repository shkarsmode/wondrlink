import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from './icon.component';
import { PagedList } from './paged-list';

/** What stands in the place of the rows while they load, when there are none and when the server did not answer. */
@Component({
    selector: 'adm-list-state',
    standalone: true,
    imports: [IconComponent],
    template: `
        @if (list().state() === 'failed') {
            <div class="blank" role="alert">
                <adm-icon name="triangle-alert" [size]="24" />
                <p class="blank__title">The list did not load</p>
                <button class="btn" type="button" (click)="list().reload()">Try again</button>
            </div>
        } @else if (list().items().length) {
            <div [class.is-busy]="list().state() === 'loading'" [attr.aria-busy]="list().state() === 'loading'">
                <ng-content />
            </div>
        } @else if (list().state() === 'loading') {
            <div class="waiting" role="status" aria-label="Loading">
                @for (row of [1, 2, 3, 4, 5, 6]; track row) {
                    <span class="waiting__row"></span>
                }
            </div>
        } @else {
            <div class="blank">
                <adm-icon name="inbox" [size]="24" />
                @if (list().query().q; as text) {
                    <p class="blank__title">Nothing matches "{{ text }}"</p>
                    <button class="btn" type="button" (click)="list().search('')">Clear the search</button>
                } @else {
                    <p class="blank__title">{{ empty() }}</p>
                }
            </div>
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListStateComponent {
    // Rows of any kind: only their number matters here.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public readonly list = input.required<PagedList<any, any>>();
    public readonly empty = input('Nothing here yet');
}
