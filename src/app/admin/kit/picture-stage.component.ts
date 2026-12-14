import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { PictureService, Turn } from '../services/picture.service';
import { IconComponent } from './icon.component';
import { secureUrl } from './text';

const LARGEST_ZOOM = 4;

interface Point {
    readonly x: number;
    readonly y: number;
}

/**
 * A picture to look at closely and to set straight: zoom, drag, turn and mirror.
 * Nothing is saved here. The window around it asks for the result with `upload()` when the person saves.
 */
@Component({
    selector: 'adm-picture-stage',
    standalone: true,
    imports: [DecimalPipe, IconComponent],
    templateUrl: './picture-stage.component.html',
    host: { class: 'stage' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PictureStageComponent {
    private readonly pictures = inject(PictureService);

    public readonly src = input.required<string, string>({ transform: secureUrl });
    public readonly alt = input('');
    /** Another file chosen in place of the picture. */
    public readonly replaced = output<File>();

    private readonly view = viewChild.required<ElementRef<HTMLElement>>('view');
    private readonly image = viewChild.required<ElementRef<HTMLImageElement>>('image');
    private readonly turn = signal<Turn>({ quarters: 0, mirrorX: false, mirrorY: false });
    private readonly shift = signal<Point>({ x: 0, y: 0 });
    private readonly fingers = new Map<number, Point>();
    private readonly isSaved = signal(false);

    protected readonly zoom = signal(1);
    protected readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
    protected readonly isDragged = signal(false);
    protected readonly isSideways = computed(() => this.turn().quarters % 2 !== 0);
    protected readonly transform = computed(() => {
        const { quarters, mirrorX, mirrorY } = this.turn();
        const { x, y } = this.shift();
        return `translate(${x}px, ${y}px) scale(${this.zoom()}) rotate(${quarters * 90}deg) scale(${mirrorX ? -1 : 1}, ${mirrorY ? -1 : 1})`;
    });

    /** Nobody has seen this picture yet. */
    public readonly isLoading = computed(() => this.state() === 'loading');

    /** Two mirrors are half a turn, so they can cancel a turn made by hand. */
    public readonly isTurned = computed(() => {
        if (this.isSaved()) return false;

        const { quarters, mirrorX, mirrorY } = this.turn();
        const turns = quarters + (mirrorX && mirrorY ? 2 : 0);
        return mirrorX !== mirrorY || turns % 4 !== 0;
    });

    /** The picture as it stands now, saved as a new file. Gives back its address. */
    public upload(): Promise<string> {
        return this.pictures.uploadTurned(this.src(), this.turn());
    }

    /** The result of `upload()` is kept. Until the new picture is here the old one stands turned the same way. */
    public settle(): void {
        this.isSaved.set(true);
    }

    protected reset(): void {
        this.turn.set({ quarters: 0, mirrorX: false, mirrorY: false });
        this.isSaved.set(false);
        this.fit();
    }

    protected fit(): void {
        this.zoom.set(1);
        this.shift.set({ x: 0, y: 0 });
    }

    protected onLoad(): void {
        // The picture that was saved is already turned, so it is shown as it is.
        this.state.set('ready');
        this.reset();
    }

    protected rotate(quarters: 1 | -1): void {
        this.isSaved.set(false);
        this.turn.update((turn) => ({ ...turn, quarters: turn.quarters + quarters }));
        this.fit();
    }

    /** The mirror stands on the screen, so for a picture on its side it is the other one of the picture. */
    protected flip(axis: 'x' | 'y'): void {
        const isOwnX = (axis === 'x') !== this.isSideways();
        this.isSaved.set(false);
        this.turn.update((turn) => (isOwnX ? { ...turn, mirrorX: !turn.mirrorX } : { ...turn, mirrorY: !turn.mirrorY }));
    }

    protected zoomBy(factor: number, at: Point = { x: 0, y: 0 }): void {
        const before = this.zoom();
        const zoom = Math.min(LARGEST_ZOOM, Math.max(1, before * factor));
        const { x, y } = this.shift();

        // The point under the finger stays under the finger.
        this.zoom.set(zoom);
        this.moveTo({ x: at.x - ((at.x - x) * zoom) / before, y: at.y - ((at.y - y) * zoom) / before });
    }

    protected onWheel(event: WheelEvent): void {
        event.preventDefault();
        this.zoomBy(event.deltaY < 0 ? 1.2 : 1 / 1.2, this.fromCenter(event));
    }

    protected onDoubleClick(event: MouseEvent): void {
        if (this.zoom() > 1) this.fit();
        else this.zoomBy(2.5, this.fromCenter(event));
    }

    protected onDown(event: PointerEvent): void {
        this.fingers.set(event.pointerId, this.fromCenter(event));
        if (this.zoom() > 1 || this.fingers.size > 1) this.view().nativeElement.setPointerCapture(event.pointerId);
        this.isDragged.set(true);
    }

    protected onMove(event: PointerEvent): void {
        // The button was released outside the frame.
        if (!event.buttons) this.onUp(event);

        const before = this.fingers.get(event.pointerId);
        if (!before) return;

        const now = this.fromCenter(event);
        const other = [...this.fingers].find(([id]) => id !== event.pointerId)?.[1];
        this.fingers.set(event.pointerId, now);

        if (other) {
            const distance = (point: Point) => Math.hypot(point.x - other.x, point.y - other.y) || 1;
            this.zoomBy(distance(now) / distance(before), { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
        } else if (this.zoom() > 1) {
            this.moveTo({ x: this.shift().x + now.x - before.x, y: this.shift().y + now.y - before.y });
        }
    }

    protected onUp(event: PointerEvent): void {
        this.fingers.delete(event.pointerId);
        this.isDragged.set(this.fingers.size > 0);
    }

    protected onFile(event: Event): void {
        const box = event.target as HTMLInputElement;
        const file = box.files?.[0];

        // The same file can be chosen again after a failure.
        box.value = '';
        if (file) this.replaced.emit(file);
    }

    /** A picture can be dragged only as far as it goes out of the frame. */
    private moveTo({ x, y }: Point): void {
        const { clientWidth: width, clientHeight: height } = this.view().nativeElement;
        const { clientWidth: side, clientHeight: top } = this.image().nativeElement;
        const [pictureWidth, pictureHeight] = this.isSideways() ? [top, side] : [side, top];
        const farX = Math.max(0, (pictureWidth * this.zoom() - width) / 2);
        const farY = Math.max(0, (pictureHeight * this.zoom() - height) / 2);

        this.shift.set({ x: Math.min(farX, Math.max(-farX, x)), y: Math.min(farY, Math.max(-farY, y)) });
    }

    private fromCenter({ clientX, clientY }: MouseEvent): Point {
        const { left, top, width, height } = this.view().nativeElement.getBoundingClientRect();
        return { x: clientX - left - width / 2, y: clientY - top - height / 2 };
    }
}
