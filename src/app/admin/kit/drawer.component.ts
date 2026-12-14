import { A11yModule } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output } from '@angular/core';
import { IconComponent } from './icon.component';

/** How many drawers are open: the page behind them does not scroll until the last one is closed. */
let open = 0;

/**
 * A panel over the page: at the side on a computer, the whole screen on a phone.
 * What goes into `[foot]` stays in sight at the bottom, `[tools]` stand next to the title.
 */
@Component({
    selector: 'adm-drawer',
    standalone: true,
    imports: [A11yModule, IconComponent],
    template: `
        <div class="drawer-shade" (click)="closed.emit()"></div>
        <section class="drawer" [class.is-wide]="wide()" role="dialog" aria-modal="true" [attr.aria-label]="title()" cdkTrapFocus cdkTrapFocusAutoCapture>
            <header class="drawer__head">
                <h2 class="drawer__title" tabindex="-1" cdkFocusInitial>{{ title() }}</h2>
                <ng-content select="[tools]" />
                <button class="btn is-quiet is-icon" type="button" aria-label="Close" (click)="closed.emit()">
                    <adm-icon name="x" />
                </button>
            </header>
            <ng-content />
            <ng-content select="[foot]" />
        </section>
    `,
    host: { '(document:keydown.escape)': 'onEscape($event)' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerComponent {
    public readonly title = input.required<string>();
    public readonly wide = input(false);
    public readonly closed = output<void>();

    constructor() {
        const { body } = inject(DOCUMENT);
        body.classList.toggle('is-locked', ++open > 0);
        inject(DestroyRef).onDestroy(() => body.classList.toggle('is-locked', --open > 0));
    }

    protected onEscape(event: Event): void {
        // A question over the drawer, or a list of places, takes the key for itself.
        if (!event.defaultPrevented) this.closed.emit();
    }
}
