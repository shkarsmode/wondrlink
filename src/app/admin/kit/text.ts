import { formatDate } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';

/** `Dec 14, 14:45` this year, `Nov 24, 2025` before it. */
@Pipe({ name: 'when', standalone: true })
export class WhenPipe implements PipeTransform {
    public transform(date: string | Date | null | undefined, style: 'short' | 'full' = 'short'): string {
        if (!date) return '';
        if (style === 'full') return formatDate(date, 'MMMM d, y, HH:mm', 'en-US');

        const isThisYear = new Date(date).getFullYear() === new Date().getFullYear();
        return formatDate(date, isThisYear ? 'MMM d, HH:mm' : 'MMM d, y', 'en-US');
    }
}

/** Many old cards keep the address of their picture without the s. */
export const secureUrl = (url: string): string => url.replace(/^http:\/\/res\./, 'https://res.');

/** The picture in the width it is shown at: Cloudinary makes the size once and keeps it. Other addresses stay as they are. */
function pictureUrl(url: string, width: number): string {
    return secureUrl(url).replace(/^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?=v\d+\/|[^/]+$)/, `$1f_auto,q_auto,c_limit,w_${width}/`);
}

@Pipe({ name: 'picture', standalone: true })
export class PicturePipe implements PipeTransform {
    public transform(url: string | null | undefined, width: number): string {
        return url ? pictureUrl(url, width) : '';
    }
}

/** A name from the code in plain words: `just-diagnosed` is "Just diagnosed", `preferredDate` is "Preferred date". */
export function spoken(name: string | null | undefined): string {
    const words = (name ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What went wrong, in the words of the server when it has any: an object with a message, or the message alone. */
export function reason(error: unknown): string {
    const message = typeof error === 'string' ? error : (error as { message?: unknown } | null)?.message;
    const text = Array.isArray(message) ? message.join('. ') : message;

    return typeof text === 'string' && text.trim() && !/internal server error/i.test(text)
        ? text.trim()
        : 'The server did not answer. Please try again';
}

/** The server knows nothing under this number: it was deleted, or the link has a mistake. */
export const isGone = (error: unknown): boolean => /not (been )?found/i.test(reason(error));

/** Asks the browser to save a text as a file. */
export function saveFile(name: string, text: string, type: string): void {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
}
