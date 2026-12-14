import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { IconName, ICONS } from './icons';

/** A line icon in the color of the text around it. It only decorates: the words next to it say what it means. */
@Component({
    selector: 'adm-icon',
    standalone: true,
    template: '',
    host: { 'aria-hidden': 'true', '[innerHTML]': 'svg()' },
    styles: ':host { display: inline-flex; flex: none; }',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconComponent {
    private readonly sanitizer = inject(DomSanitizer);

    public readonly name = input.required<IconName>();
    public readonly size = input(18);

    /** The shapes are our own constants, never anything a person typed. */
    protected readonly svg = computed<SafeHtml>(() =>
        this.sanitizer.bypassSecurityTrustHtml(
            `<svg xmlns="http://www.w3.org/2000/svg" width="${this.size()}" height="${this.size()}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[this.name()]}</svg>`,
        ),
    );
}
