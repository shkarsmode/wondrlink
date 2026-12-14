import { ChangeDetectionStrategy, Component, inject, Injectable, signal } from '@angular/core';
import { IconComponent } from './icon.component';
import { reason } from './text';

interface Toast {
    readonly id: number;
    readonly text: string;
    readonly failed: boolean;
}

/** Short news over the page: what was saved and what was not. */
@Injectable({ providedIn: 'root' })
export class ToastService {
    private readonly list = signal<readonly Toast[]>([]);
    private lastId = 0;

    public readonly toasts = this.list.asReadonly();

    public done(text: string): void {
        this.show(text, false, 4000);
    }

    public failed(text: string, error?: unknown): void {
        this.show(error === undefined ? text : `${text}. ${reason(error)}`, true, 9000);
    }

    public dismiss(id: number): void {
        this.list.update((toasts) => toasts.filter((toast) => toast.id !== id));
    }

    private show(text: string, failed: boolean, time: number): void {
        const id = ++this.lastId;
        this.list.update((toasts) => [...toasts.slice(-2), { id, text, failed }]);
        setTimeout(() => this.dismiss(id), time);
    }
}

@Component({
    selector: 'adm-toasts',
    standalone: true,
    imports: [IconComponent],
    template: `
        <div class="toasts" aria-live="polite">
            @for (toast of service.toasts(); track toast.id) {
                <div class="toast" [class.is-failed]="toast.failed">
                    <adm-icon [name]="toast.failed ? 'triangle-alert' : 'check'" />
                    <span>{{ toast.text }}</span>
                    <button type="button" class="toast__close" aria-label="Dismiss" (click)="service.dismiss(toast.id)">
                        <adm-icon name="x" [size]="16" />
                    </button>
                </div>
            }
        </div>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastsComponent {
    protected readonly service = inject(ToastService);
}
