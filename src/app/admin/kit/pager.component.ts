import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from './icon.component';
import { PagedList } from './paged-list';

/** The pages of a list: where we are, back, forward and how many rows to show. */
@Component({
    selector: 'adm-pager',
    standalone: true,
    imports: [IconComponent],
    template: `
        @if (list().total()) {
            <nav class="pager" aria-label="Pages">
                <span class="pager__range">{{ first() }}-{{ last() }} of {{ list().total() }}</span>

                <label class="pager__size">
                    <span>Rows</span>
                    <select class="input" (change)="resize($event)">
                        @for (size of sizes(); track size) {
                            <option [value]="size" [selected]="size === list().query().limit">{{ size }}</option>
                        }
                    </select>
                </label>

                <button class="btn is-icon" type="button" aria-label="Previous page" [disabled]="page() === 1" (click)="back()">
                    <adm-icon name="chevron-left" />
                </button>
                <button class="btn is-icon" type="button" aria-label="Next page" [disabled]="!list().hasNext()" (click)="next()">
                    <adm-icon name="chevron-right" />
                </button>
            </nav>
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagerComponent {
    // Rows of any kind: the pager only counts them.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public readonly list = input.required<PagedList<any, any>>();
    public readonly sizes = input<readonly number[]>([10, 20, 50]);

    protected readonly page = computed(() => this.list().query().page);
    protected readonly first = computed(() => (this.page() - 1) * this.list().query().limit + 1);
    protected readonly last = computed(() => Math.min(this.page() * this.list().query().limit, this.list().total()));

    protected back(): void {
        this.list().set({ page: this.page() - 1 });
        window.scrollTo({ top: 0 });
    }

    protected next(): void {
        this.list().next();
        window.scrollTo({ top: 0 });
    }

    protected resize(event: Event): void {
        this.list().set({ limit: Number((event.target as HTMLSelectElement).value), page: 1 });
    }
}
