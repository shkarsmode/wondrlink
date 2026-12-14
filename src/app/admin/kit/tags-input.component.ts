import { ChangeDetectionStrategy, Component, ElementRef, forwardRef, input, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IconComponent } from './icon.component';

const LONGEST_TAG = 50;

/** A list of short words. Enter, a comma or leaving the field adds what is typed, Backspace takes the last one away. */
@Component({
    selector: 'adm-tags-input',
    standalone: true,
    imports: [IconComponent],
    template: `
        <div class="tags-input" (click)="box.focus()">
            @for (tag of tags(); track tag) {
                <span class="tag">
                    {{ tag }}
                    <button type="button" [attr.aria-label]="'Remove ' + tag" (click)="remove(tag)"><adm-icon name="x" [size]="14" /></button>
                </span>
            }
            <input
                #box
                type="text"
                autocomplete="off"
                enterkeyhint="enter"
                [attr.aria-label]="label()"
                [attr.maxlength]="longest"
                [placeholder]="tags().length ? '' : 'Type and press Enter'"
                (keydown)="onKey($event)"
                (input)="onInput()"
                (blur)="leave()" />
        </div>
    `,
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TagsInputComponent), multi: true }],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TagsInputComponent implements ControlValueAccessor {
    public readonly label = input.required<string>();

    private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
    private onChange: (tags: string[]) => void = () => undefined;
    private onTouched: () => void = () => undefined;

    protected readonly tags = signal<readonly string[]>([]);
    protected readonly longest = LONGEST_TAG;

    public writeValue(tags: string[] | null): void {
        this.tags.set([...new Set(tags ?? [])]);
    }

    public registerOnChange(onChange: (tags: string[]) => void): void {
        this.onChange = onChange;
    }

    public registerOnTouched(onTouched: () => void): void {
        this.onTouched = onTouched;
    }

    protected onKey(event: KeyboardEvent): void {
        if (event.key === 'Enter') {
            // Enter adds the word and never sends the form.
            event.preventDefault();
            this.add();
        } else if (event.key === 'Backspace' && !this.box().nativeElement.value && this.tags().length) {
            this.save(this.tags().slice(0, -1));
        }
    }

    protected onInput(): void {
        if (/[,;\n]/.test(this.box().nativeElement.value)) this.add();
    }

    protected leave(): void {
        this.add();
        this.onTouched();
    }

    protected remove(tag: string): void {
        this.save(this.tags().filter((other) => other !== tag));
    }

    private add(): void {
        const box = this.box().nativeElement;
        const known = new Set(this.tags().map((tag) => tag.toLowerCase()));
        const added: string[] = [];

        for (const word of box.value.split(/[,;\n]/).map((part) => part.trim().slice(0, LONGEST_TAG))) {
            if (!word || known.has(word.toLowerCase())) continue;
            known.add(word.toLowerCase());
            added.push(word);
        }

        box.value = '';
        if (added.length) this.save([...this.tags(), ...added]);
    }

    private save(tags: readonly string[]): void {
        this.tags.set(tags);
        this.onChange([...tags]);
    }
}
