import { OutputBlockData } from '@editorjs/editorjs';

interface ListItem {
    readonly content: string;
    readonly meta: object;
    readonly items: readonly ListItem[];
}

/** The two sites keep the text of a post as plain HTML, the editor works with blocks. */
export function toBlocks(html: string): OutputBlockData[] {
    const blocks: OutputBlockData[] = [];

    for (const node of Array.from(new DOMParser().parseFromString(html, 'text/html').body.childNodes)) {
        if (node instanceof Element) {
            blocks.push(...blocksOf(node));
            continue;
        }

        const text = node.textContent?.trim() ?? '';
        const last = blocks[blocks.length - 1];
        // `<blockquote>words</blockquote> - name`: the old panel wrote the dash without a name too.
        if (last?.type === 'quote') last.data.caption = text.replace(/^-\s*/, '');
        else if (text) blocks.push({ type: 'paragraph', data: { text } });
    }

    return blocks;
}

export function toHtml(blocks: readonly OutputBlockData[]): string {
    return blocks.map(({ type, data }) => WRITE[type]?.(data) ?? '').join('');
}

const WRITE: Readonly<Record<string, (data: any) => string>> = {
    header: ({ level, text }) => `<h${level}>${text}</h${level}>`,
    paragraph: ({ text }) => `<p>${text}</p>`,
    list: ({ style, items }) => listOf(items, style === 'ordered' ? 'ol' : 'ul'),
    quote: ({ text, caption }) => `<blockquote>${text}</blockquote>${caption ? ` - ${caption}` : ''}`,
    image: ({ file, caption }) => `<img src="${quoted(file.url)}" alt="${quoted(plain(caption)) || 'Image'}" />`,
};

function blocksOf(element: Element): OutputBlockData[] {
    const tag = element.tagName.toLowerCase();

    switch (tag) {
        case 'h1':
        case 'h2':
        case 'h3':
        case 'h4':
        case 'h5':
        case 'h6':
            return [{ type: 'header', data: { text: element.innerHTML, level: Number(tag[1]) } }];
        case 'ul':
        case 'ol':
            return [{ type: 'list', data: { style: tag === 'ol' ? 'ordered' : 'unordered', items: itemsOf(element) } }];
        case 'blockquote':
            return [{ type: 'quote', data: { text: element.innerHTML, caption: '', alignment: 'left' } }];
        case 'img': {
            const caption = element.getAttribute('alt') ?? '';
            return [{ type: 'image', data: { file: { url: element.getAttribute('src') }, caption: caption === 'Image' ? '' : caption } }];
        }
        default:
            return [
                ...(plain(element.innerHTML) ? [{ type: 'paragraph', data: { text: element.innerHTML } }] : []),
                // The editor keeps no pictures among the words, so they come after them.
                ...Array.from(element.querySelectorAll('img')).flatMap(blocksOf),
            ];
    }
}

function itemsOf(list: Element): ListItem[] {
    return Array.from(list.children).map((item) => {
        const words = item.cloneNode(true) as Element;
        words.querySelectorAll('ul, ol').forEach((inner) => inner.remove());

        const inner = Array.from(item.children).filter(({ tagName }) => /^[UO]L$/.test(tagName));
        return { content: words.innerHTML, meta: {}, items: inner.flatMap(itemsOf) };
    });
}

function listOf(items: readonly ListItem[], tag: 'ul' | 'ol'): string {
    const lines = items.map((item) => `<li>${item.content}${item.items.length ? listOf(item.items, tag) : ''}</li>`);
    return `<${tag}>${lines.join('')}</${tag}>`;
}

const quoted = (text: string): string => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** The words without the tags around them. */
export function plain(html: string | null | undefined): string {
    return (new DOMParser().parseFromString(html ?? '', 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim();
}
