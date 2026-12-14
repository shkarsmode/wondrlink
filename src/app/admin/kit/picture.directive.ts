import { Directive, signal } from '@angular/core';

/** A picture that did not load leaves a quiet sign in its place (`.is-lost` in admin.scss), not the one of the browser. */
@Directive({
    selector: 'img[admPicture]',
    standalone: true,
    host: { '[class.is-lost]': 'isLost()', '(error)': 'isLost.set(true)', '(load)': 'isLost.set(false)' },
})
export class PictureDirective {
    protected readonly isLost = signal(false);
}
