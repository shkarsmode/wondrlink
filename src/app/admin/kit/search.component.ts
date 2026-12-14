import { ChangeDetectionStrategy, Component, effect, ElementRef, input, viewChild } from '@angular/core';
import { IconComponent } from './icon.component';
import { PagedList } from './paged-list';

/** The search of a list. */
@Component({
    selector: 'adm-search',
    standalone: true,
    imports: [IconComponent],
    template: `
        <label class="search">
            <adm-icon name="search" [size]="16" />
            <input
                #box
                class="input"
                type="search"
                autocomplete="off"
                [placeholder]="hint()"
                [attr.aria-label]="hint()"
                (input)="list().search(box.value)" />
        </label>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchComponent {
    // Rows of any kind: the search is only a text.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public readonly list = input.required<PagedList<any, any>>();
    public readonly hint = input('Search');

    private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

    constructor() {
        effect(() => {
            const text = this.list().query().q;
            const box = this.box().nativeElement;

            // While someone types, the address is behind the field and must not write over it.
            if (document.activeElement !== box) box.value = text;
        });
    }
}
