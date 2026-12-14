import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { Observable } from 'rxjs';

export interface Tab {
    readonly value: string;
    readonly label: string;
}

/** How many rows stand behind each tab. Asked once, then kept in step with what is done on the screen. */
export class TabCounts {
    private readonly totals = signal<Readonly<Record<string, number>>>({});
    public readonly all = this.totals.asReadonly();

    constructor(tabs: readonly Tab[], count: (tab: string) => Observable<{ readonly total: number }>) {
        for (const { value } of tabs) {
            count(value).subscribe({
                next: ({ total }) => this.totals.update((totals) => ({ ...totals, [value]: total })),
                // A tab without a number still works.
                error: () => undefined,
            });
        }
    }

    /** A row went from one state to another. Without the second one it was deleted. */
    public move(from: string, to?: string): void {
        this.totals.update((totals) => {
            const next = { ...totals };
            if (from in next) next[from] = Math.max(0, next[from] - 1);
            if (to !== undefined && to in next) next[to]++;
            if (to === undefined && '' in next) next['']--;
            return next;
        });
    }
}

/** The states of a list, one at a time. */
@Component({
    selector: 'adm-tabs',
    standalone: true,
    template: `
        @for (tab of tabs(); track tab.value) {
            <button class="tab" type="button" [class.is-on]="tab.value === value()" [attr.aria-pressed]="tab.value === value()" (click)="chosen.emit(tab.value)">
                {{ tab.label }}
                @if (counts()[tab.value]; as count) {
                    <span>{{ count }}</span>
                }
            </button>
        }
    `,
    host: { class: 'tabs', role: 'group', 'aria-label': 'State' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsComponent {
    public readonly tabs = input.required<readonly Tab[]>();
    public readonly value = input.required<string>();
    public readonly counts = input<Readonly<Record<string, number>>>({});
    public readonly chosen = output<string>();
}
