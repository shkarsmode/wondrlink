import { ChangeDetectionStrategy, Component, ElementRef, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formatAdministrativeLine, parseAdministrativeAddress } from 'src/app/shared/helpers/google-parser.helper';
import { IVoice, VoiceStatus } from 'src/app/shared/interfaces/voices';
import { AskService } from '../../kit/ask.component';
import { PictureStageComponent } from '../../kit/picture-stage.component';
import { FoundPlace, PlacesDirective } from '../../kit/places.directive';
import { StatusComponent } from '../../kit/status.component';
import { TagsInputComponent } from '../../kit/tags-input.component';
import { WhenPipe } from '../../kit/text';
import { ToastService } from '../../kit/toasts.component';
import { showWrongField } from '../../kit/wrong-field';
import { PictureService } from '../../services/picture.service';
import { SessionService } from '../../services/session.service';

export interface VoiceDecision {
    readonly changes: Partial<IVoice>;
    readonly status?: VoiceStatus;
}

/** A town or a country says where the card is from. Anything else is a place to give credit to. */
const AREAS = new Set(['locality', 'administrative_area_level_1', 'administrative_area_level_2', 'country', 'sublocality', 'postal_town']);

const isPoint: ValidatorFn = ({ value }) => (readPoint(value) ? null : { point: true });

/** One card: the picture to look at and to set straight, and the words next to it. */
@Component({
    selector: 'adm-voice-review',
    standalone: true,
    imports: [PictureStageComponent, PlacesDirective, ReactiveFormsModule, RouterLink, StatusComponent, TagsInputComponent, WhenPipe],
    templateUrl: './voice-review.component.html',
    host: { class: 'review' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VoiceReviewComponent implements OnInit {
    private readonly asks = inject(AskService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly pictures = inject(PictureService);
    private readonly toasts = inject(ToastService);
    protected readonly session = inject(SessionService);

    public readonly voice = input.required<IVoice>();
    public readonly busy = input(false);
    public readonly messageId = input<number | null>(null);
    public readonly decided = output<VoiceDecision>();

    private readonly stage = viewChild.required(PictureStageComponent);

    protected readonly Status = VoiceStatus;
    protected readonly isUploading = signal(false);
    protected readonly form = inject(FormBuilder).nonNullable.group({
        firstName: '',
        email: ['', Validators.email],
        location: '',
        creditTo: '',
        note: '',
        what: [[] as string[]],
        express: [[] as string[]],
        img: '',
        point: ['', isPoint],
    });

    public ngOnInit(): void {
        const { firstName, email, location, creditTo, note, what, express, img, lat, lng } = this.voice();

        this.form.reset({
            firstName: firstName ?? '',
            email: email ?? '',
            location: location ?? '',
            creditTo: creditTo ?? '',
            note: note ?? '',
            what: what ?? [],
            express: express ?? [],
            img,
            point: writePoint(lat, lng),
        });
    }

    protected isChanged(): boolean {
        return this.form.dirty || this.isUploading() || this.stage().isTurned();
    }

    public canLeave(): boolean | Promise<boolean> {
        if (!this.isChanged()) return true;

        return this.asks.ask({
            title: 'Leave without saving?',
            text: 'The changes to this card will be lost.',
            yes: 'Leave',
            no: 'Stay',
            danger: true,
        });
    }

    /** These changes are on the server now. What was written while they were on their way is not. */
    public settle(saved: Partial<IVoice>): void {
        if (saved.img) this.form.controls.img.setValue(saved.img);
        if (!Object.keys(this.changes({ ...this.voice(), ...saved })).length) this.form.markAsPristine();
        this.stage().settle();
    }

    /** A decision by a key alone, for the card that is in front of the eyes already. */
    public press(status: VoiceStatus): void {
        if (!this.stage().isLoading()) void this.save(status);
    }

    /** Sends the edits, and the decision when there is one. A turned picture is uploaded first. */
    public async save(status?: VoiceStatus): Promise<void> {
        if (this.busy() || this.isUploading()) return;
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            showWrongField(this.host.nativeElement);
            return;
        }

        let changes = this.changes();
        if (this.stage().isTurned()) {
            const img = await this.uploaded(() => this.stage().upload());
            if (!img) return;
            changes = { ...changes, img };
        }

        this.decided.emit({ changes, status });
    }

    protected async replace(file: File): Promise<void> {
        const img = await this.uploaded(() => this.pictures.upload(file));
        if (!img) return;

        this.form.controls.img.setValue(img);
        this.form.markAsDirty();
    }

    protected place(found: FoundPlace): void {
        const address = parseAdministrativeAddress(found.parts);
        const isInAddress = [address.city, address.state, address.country].some((part) => part?.toLowerCase() === found.name.trim().toLowerCase());

        this.form.patchValue({
            location: formatAdministrativeLine(address) || found.address || found.name,
            creditTo: isInAddress || found.types.some((type) => AREAS.has(type)) ? '' : found.name,
            point: writePoint(found.lat, found.lng),
        });
        this.form.markAsDirty();
    }

    private async uploaded(upload: () => Promise<string>): Promise<string | null> {
        this.isUploading.set(true);
        try {
            return await upload();
        } catch (error) {
            this.toasts.failed('The picture was not uploaded', error);
            return null;
        } finally {
            this.isUploading.set(false);
        }
    }

    /** Only what is different: somebody else may be editing the rest. */
    private changes(voice = this.voice()): Partial<IVoice> {
        const { point, ...words } = this.form.getRawValue();
        const before = voice as unknown as Record<string, unknown>;
        const empty = (value: unknown) => (Array.isArray(value) ? [] : typeof value === 'string' ? '' : null);

        return Object.fromEntries(
            Object.entries({ ...words, ...readPoint(point) })
                .map(([name, value]) => [name, typeof value === 'string' ? value.trim() : value] as const)
                .filter(([name, value]) => JSON.stringify(value) !== JSON.stringify(before[name] ?? empty(value))),
        );
    }
}

/** A point the way Google Maps copies it: `33.4672, -117.6981`. No words, no point. */
function readPoint(text: string): { readonly lat: number | null; readonly lng: number | null } | null {
    if (!text.trim()) return { lat: null, lng: null };

    const [lat, lng, ...rest] = text.split(',').map((part) => (part.trim() ? Number(part) : NaN));
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !rest.length ? { lat, lng } : null;
}

const writePoint = (lat?: number | null, lng?: number | null): string => (lat == null || lng == null ? '' : `${lat}, ${lng}`);
