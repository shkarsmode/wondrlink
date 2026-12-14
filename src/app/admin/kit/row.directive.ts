import { Directive, output } from '@angular/core';

/** The whole row opens the item. Its buttons, links and fields keep their own work, and so does selected text. */
@Directive({
    selector: '[admRow]',
    standalone: true,
    host: { class: 'is-row', '(click)': 'onClick($event)' },
})
export class RowDirective {
    public readonly admRow = output<void>();

    protected onClick(event: MouseEvent): void {
        if ((event.target as Element).closest('a, button, select, input, label')) return;
        if (window.getSelection()?.toString()) return;
        this.admRow.emit();
    }
}
