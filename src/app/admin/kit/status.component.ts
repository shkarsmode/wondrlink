import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

type Tone = 'ok' | 'wait' | 'no' | 'off';

/** Every state a card, a message, a request, a post or a user can be in, in the words of the team. */
const STATUSES: Readonly<Record<string, { label: string; tone: Tone }>> = {
    approved: { label: 'Approved', tone: 'ok' },
    verified: { label: 'Published', tone: 'ok' },
    visible: { label: 'Visible', tone: 'ok' },
    planned: { label: 'Planned', tone: 'wait' },
    pending_approval: { label: 'Waiting', tone: 'wait' },
    unconfirmed: { label: 'Email not confirmed', tone: 'off' },
    pending: { label: 'Waiting', tone: 'wait' },
    rejected: { label: 'Rejected', tone: 'no' },
    closed: { label: 'Closed', tone: 'off' },
    hidden: { label: 'Hidden', tone: 'off' },
};

export const statusLabel = (status: string): string => STATUSES[status.toLowerCase()]?.label ?? status;
const statusTone = (status: string): Tone => STATUSES[status.toLowerCase()]?.tone ?? 'off';

/** A state: a colored dot and a word. */
@Component({
    selector: 'adm-status',
    standalone: true,
    template: `{{ label() }}`,
    host: { class: 'status', '[attr.data-tone]': 'tone()' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusComponent {
    public readonly value = input.required<string>();

    protected readonly label = computed(() => statusLabel(this.value()));
    protected readonly tone = computed(() => statusTone(this.value()));
}

/** The same state as a list to choose from. It saves as soon as another one is chosen. */
@Component({
    selector: 'adm-status-select',
    standalone: true,
    template: `
        <select
            class="status-select"
            [attr.data-tone]="tone()"
            [attr.aria-label]="label()"
            [disabled]="disabled()"
            (click)="$event.stopPropagation()"
            (change)="choose($event)">
            @for (option of options(); track option) {
                <option [value]="option" [selected]="option === value()">{{ name(option) }}</option>
            }
        </select>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusSelectComponent {
    public readonly value = input.required<string>();
    public readonly options = input.required<readonly string[]>();
    public readonly names = input<Readonly<Record<string, string>>>({});
    public readonly label = input('Status');
    public readonly disabled = input(false);
    public readonly chosen = output<string>();

    protected readonly tone = computed(() => statusTone(this.value()));

    protected name(status: string): string {
        return this.names()[status] ?? statusLabel(status);
    }

    protected choose(event: Event): void {
        const select = event.target as HTMLSelectElement;
        const status = select.value;

        // The list shows what is saved: it moves on only when the new state comes back from the server.
        select.value = this.value();
        if (status !== this.value()) this.chosen.emit(status);
    }
}
