import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CloudinaryService } from 'src/app/shared/services/cloudinary.service';

/** Quarter turns clockwise and the mirrors of the picture itself, before it is turned. */
export interface Turn {
    readonly quarters: number;
    readonly mirrorX: boolean;
    readonly mirrorY: boolean;
}

const STRAIGHT: Turn = { quarters: 0, mirrorX: false, mirrorY: false };

/** The server takes requests up to 4.5 MB. */
const LARGEST_FILE = 4 * 1024 * 1024;
const LONGEST_SIDE = 3000;

/** Puts pictures into the storage of the two sites and gives back their addresses. */
@Injectable({
    providedIn: 'root',
})
export class PictureService {
    private readonly storage = inject(CloudinaryService);

    /** A photo from a phone is often too big to be sent: it is made smaller first. */
    public async upload(file: Blob): Promise<string> {
        if (!(await isPicture(file))) throw new Error('The browser cannot show this file as a picture');

        const body = file.size > LARGEST_FILE ? await redraw(file, STRAIGHT) : file;
        const { imageUrl } = await firstValueFrom(this.storage.uploadImageAndGetUrl(body));
        const url = imageUrl?.secure_url || imageUrl?.url;

        if (!url) throw new Error('The picture was not saved');
        return url;
    }

    /** Saves the picture the way it is turned on the screen. The old one stays where it was. */
    public async uploadTurned(url: string, turn: Turn): Promise<string> {
        // The browser keeps the answer it had for <img>, without the permission to read the pixels.
        const answer = await fetch(url, { cache: 'reload' });
        if (!answer.ok) throw new Error('The picture could not be read');

        return this.upload(await redraw(await answer.blob(), turn));
    }
}

/** What the browser cannot show here, it cannot show on the site either. */
async function isPicture(file: Blob): Promise<boolean> {
    const image = new Image();
    image.src = URL.createObjectURL(file);

    try {
        await image.decode();
        return true;
    } catch {
        return false;
    } finally {
        URL.revokeObjectURL(image.src);
    }
}

async function redraw(file: Blob, { quarters, mirrorX, mirrorY }: Turn): Promise<File> {
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
    const width = Math.round(picture.width * scale);
    const height = Math.round(picture.height * scale);
    const isSideways = quarters % 2 !== 0;

    const canvas = document.createElement('canvas');
    canvas.width = isSideways ? height : width;
    canvas.height = isSideways ? width : height;

    const context = canvas.getContext('2d')!;
    // JPEG has no transparency: without this it turns black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((quarters * Math.PI) / 2);
    context.scale(mirrorX ? -1 : 1, mirrorY ? -1 : 1);
    context.drawImage(picture, -width / 2, -height / 2, width, height);
    picture.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) throw new Error('The picture could not be drawn');
    return new File([blob], 'picture.jpg', { type: 'image/jpeg' });
}
