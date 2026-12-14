import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

/** A picture of a person, or the first letters of the name. */
@Component({
    selector: 'adm-avatar',
    standalone: true,
    template: `
        @if (picture() && picture() !== lost()) {
            <img [src]="picture()" alt="" (error)="lost.set(picture())" />
        } @else {
            {{ letters() }}
        }
    `,
    host: { class: 'avatar', 'aria-hidden': 'true' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarComponent {
    public readonly name = input.required<string>();
    public readonly picture = input<string | null | undefined>(null);

    /** The address of a picture that did not load: the letters take its place. */
    protected readonly lost = signal<string | null | undefined>(null);

    protected readonly letters = computed(() => {
        const words = this.name().replace(/^dr\.?\s+/i, '').split(/\s+/).filter(Boolean);
        return [words[0], words.length > 1 ? words[words.length - 1] : ''].map((word) => word?.[0] ?? '').join('').toUpperCase();
    });
}
