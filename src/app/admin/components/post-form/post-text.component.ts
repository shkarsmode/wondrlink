import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, forwardRef, inject, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import EditorJS, { EditorConfig, ToolboxConfigEntry, ToolConstructable } from '@editorjs/editorjs';
import Header from '@editorjs/header';
import ImageTool from '@editorjs/image';
import List from '@editorjs/list';
import Quote from '@editorjs/quote';
import Underline from '@editorjs/underline';
import { PictureService } from '../../services/picture.service';
import { toBlocks, toHtml } from './post-blocks';

const LEVELS = [2, 3, 4];

/** New headings come in three sizes. An old one of another size keeps it. */
class PostHeader extends Header {
    constructor(given: ConstructorParameters<typeof Header>[0]) {
        const own = 'level' in given.data ? [given.data.level] : [];
        super({ ...given, config: { ...given.config, levels: [...LEVELS, ...own] } });
    }
}

/** Bullets and numbers. The sites show no checklists, other signs or other first numbers, so they are not offered. */
class PlainList extends List {
    public static override get toolbox() {
        return (super.toolbox as ToolboxConfigEntry[]).slice(0, 2);
    }

    public override renderSettings() {
        return super.renderSettings().slice(0, 2);
    }
}

/** The text of a post. Outside it is HTML, the way both sites show it. */
@Component({
    selector: 'adm-post-text',
    standalone: true,
    template: '<div #holder class="editor"></div>',
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PostTextComponent), multi: true }],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostTextComponent implements ControlValueAccessor {
    private readonly pictures = inject(PictureService);
    private readonly holder = viewChild.required<ElementRef<HTMLElement>>('holder');

    private editor?: EditorJS;
    /** The text as it was given, and the same text as the editor writes it. */
    private given = '';
    private opened = '';
    private last = '';
    private changed: (html: string) => void = () => {};

    constructor() {
        afterNextRender(() => void this.create());
        inject(DestroyRef).onDestroy(() => {
            const editor = this.editor;
            this.editor = undefined;
            void editor?.isReady.then(() => editor.destroy());
        });
    }

    public writeValue(html: string | null): void {
        this.given = html ?? '';
        if (this.editor) void this.show();
    }

    public registerOnChange(changed: (html: string) => void): void {
        this.changed = changed;
    }

    public registerOnTouched(): void {}

    /** The editor tells about the last words a moment after they are typed. This takes them at once. */
    public async finish(): Promise<void> {
        if (await this.ready()) await this.read();
    }

    private async create(): Promise<void> {
        this.editor = new EditorJS({
            holder: this.holder().nativeElement,
            data: { blocks: toBlocks(this.given) },
            placeholder: 'Write here, or press / to add a picture or a list',
            minHeight: 0,
            tools: this.tools(),
            onChange: () => void this.read(),
        });
        await this.remember();
    }

    private async show(): Promise<void> {
        await (await this.ready())?.render({ blocks: toBlocks(this.given) });
        await this.remember();
    }

    private async remember(): Promise<void> {
        if (await this.ready()) this.opened = this.last = await this.written();
    }

    private async ready(): Promise<EditorJS | undefined> {
        await this.editor?.isReady;
        return this.editor;
    }

    private async read(): Promise<void> {
        // The editor reports the last words a moment later, and by then the page may be left.
        if (!this.editor) return;

        const html = await this.written();
        // The editor also reports a click and a moved menu. An untouched text stays the way it was, letter for letter.
        if (html === this.last) return;

        this.last = html;
        this.changed(html === this.opened ? this.given : html);
    }

    private async written(): Promise<string> {
        return toHtml((await this.editor!.save()).blocks);
    }

    private tools(): EditorConfig['tools'] {
        return {
            header: {
                class: PostHeader as unknown as ToolConstructable,
                inlineToolbar: true,
                config: { defaultLevel: 2 },
            },
            list: {
                class: PlainList as unknown as ToolConstructable,
                inlineToolbar: true,
            },
            quote: {
                class: Quote as unknown as ToolConstructable,
                inlineToolbar: true,
                config: { captionPlaceholder: 'Who said it' },
            },
            image: {
                class: ImageTool as unknown as ToolConstructable,
                config: {
                    captionPlaceholder: 'What is in the picture',
                    features: { border: false, background: false, stretch: false },
                    uploader: {
                        uploadByFile: async (file: File) => ({ success: 1, file: { url: await this.pictures.upload(file) } }),
                        uploadByUrl: async (url: string) => ({ success: 1, file: { url } }),
                    },
                },
            },
            underline: Underline,
        };
    }
}
