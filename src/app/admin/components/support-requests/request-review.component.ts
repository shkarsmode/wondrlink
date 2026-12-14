import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { parseAdministrativeAddress } from 'src/app/shared/helpers/google-parser.helper';
import { AskService } from '../../kit/ask.component';
import { IconComponent } from '../../kit/icon.component';
import { FoundPlace, PlacesDirective } from '../../kit/places.directive';
import { StatusComponent } from '../../kit/status.component';
import { spoken, WhenPipe } from '../../kit/text';
import { showWrongField } from '../../kit/wrong-field';
import { AdminSupportRequest, SupportRequestStatus, UpdateSupportRequestDto } from '../../types/support-request.types';
import { answerTo, choicesFor, Question } from './answers';

export interface RequestDecision {
    readonly changes: UpdateSupportRequestDto;
    readonly status?: SupportRequestStatus;
}

const LONGEST_NOTE = 2000;

/** One request: first what the person told, then, when asked, the same as a form. */
@Component({
    selector: 'adm-request-review',
    standalone: true,
    imports: [IconComponent, NgTemplateOutlet, PlacesDirective, ReactiveFormsModule, RouterLink, StatusComponent, WhenPipe],
    templateUrl: './request-review.component.html',
    host: { class: 'review is-plain' },
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestReviewComponent {
    private readonly asks = inject(AskService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    public readonly request = input.required<AdminSupportRequest>();
    public readonly busy = input(false);
    public readonly decided = output<RequestDecision>();

    protected readonly Status = SupportRequestStatus;
    protected readonly longestNote = LONGEST_NOTE;
    protected readonly isEditing = signal(false);

    protected readonly form = inject(FormBuilder).nonNullable.group({
        firstName: '',
        // The server keeps no request without an age.
        age: [null as number | null, [Validators.required, Validators.min(0), Validators.max(130)]],
        gender: '',
        isAnonymous: false,
        location: '',
        city: '',
        state: '',
        lat: [null as number | null],
        lng: [null as number | null],
        diagnosis: '',
        situation: '',
        journeyStage: '',
        hospital: '',
        whoNeedsSupport: '',
        caregiverRelationship: '',
        additionalNote: ['', Validators.maxLength(LONGEST_NOTE)],
    });

    /** Only what the person told: an empty line says nothing. */
    protected readonly facts = computed(() => {
        const request = this.request();
        const { city, state, lat, lng } = request;
        const group = (title: string, lines: readonly (readonly [string, string | number | null | undefined])[]) => ({
            title,
            lines: lines.filter(([, value]) => !!value).map(([label, value]) => ({ label, value: String(value) })),
        });

        return [
            group('About', [
                ['Name', request.firstName],
                ['Anonymous', request.isAnonymous ? 'Yes, the name is not shown' : 'No'],
                ['Age', request.age],
                ['Gender', answerTo('gender', request.gender)],
                ['Place', request.location],
                ['City and state', [city, state].filter(Boolean).join(', ') === request.location ? '' : [city, state].filter(Boolean).join(', ')],
                ['On the map at', lat && lng ? `${lat}, ${lng}` : ''],
            ]),
            group('Health', [
                ['Diagnosis', request.diagnosis],
                ['Situation', answerTo('situation', request.situation)],
                ['Stage', answerTo('journeyStage', request.journeyStage)],
                ['Hospital', request.hospital],
                ['Who needs support', answerTo('whoNeedsSupport', request.whoNeedsSupport)],
                ['Relationship', answerTo('caregiverRelationship', request.caregiverRelationship)],
            ]),
            group('What feels good', [
                ['Likes', (request.comfortZones ?? []).map(spoken).join(', ')],
                ['Life', (request.contextTags ?? []).join(', ')],
                ['Note', request.additionalNote],
            ]),
            group('So far', [
                ['Hearts', request.hearts],
                ['Shares', request.shares],
            ]),
        ].filter(({ lines }) => lines.length);
    });

    protected choices(question: Question): [code: string, words: string][] {
        return choicesFor(question, this.request()[question]);
    }

    protected edit(): void {
        const request = this.request();

        this.form.reset({
            firstName: request.firstName ?? '',
            age: request.age ?? null,
            gender: request.gender ?? '',
            isAnonymous: !!request.isAnonymous,
            location: request.location ?? '',
            city: request.city ?? '',
            state: request.state ?? '',
            lat: request.lat ?? null,
            lng: request.lng ?? null,
            diagnosis: request.diagnosis ?? '',
            situation: request.situation ?? '',
            journeyStage: request.journeyStage ?? '',
            hospital: request.hospital ?? '',
            whoNeedsSupport: request.whoNeedsSupport ?? '',
            caregiverRelationship: request.caregiverRelationship ?? '',
            additionalNote: request.additionalNote ?? '',
        });
        this.isEditing.set(true);
    }

    protected async cancel(): Promise<void> {
        if (await this.canLeave()) this.isEditing.set(false);
    }

    public canLeave(): boolean | Promise<boolean> {
        if (!this.isEditing() || !this.form.dirty) return true;

        return this.asks.ask({
            title: 'Leave without saving?',
            text: 'The changes to this request will be lost.',
            yes: 'Leave',
            no: 'Stay',
            danger: true,
        });
    }

    /** These changes are on the server now: back to reading, unless more was written while they were on their way. */
    public settle(saved: UpdateSupportRequestDto): void {
        if (!Object.keys(this.changes({ ...this.request(), ...saved })).length) this.isEditing.set(false);
    }

    protected save(): void {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            showWrongField(this.host.nativeElement);
            return;
        }
        this.decided.emit({ changes: this.changes() });
    }

    protected place({ parts, address, name, lat, lng }: FoundPlace): void {
        const { city, state } = parseAdministrativeAddress(parts);
        const shortState = parts.find(({ types }) => types.includes('administrative_area_level_1'))?.short_name || state;

        this.form.patchValue({
            location: city && shortState ? `${city}, ${shortState}` : city || address || name,
            city: city ?? this.form.controls.city.value,
            state: shortState ?? this.form.controls.state.value,
            lat,
            lng,
        });
        this.form.markAsDirty();
    }

    /** Only what is different: somebody else may be editing the rest. */
    private changes(request = this.request()): UpdateSupportRequestDto {
        const before = request as unknown as Record<string, unknown>;
        const empty = (value: unknown) => (typeof value === 'boolean' ? false : typeof value === 'string' ? '' : null);

        return Object.fromEntries(
            Object.entries(this.form.getRawValue())
                .map(([name, value]) => [name, typeof value === 'string' ? value.trim() : value] as const)
                .filter(([name, value]) => value !== (before[name] ?? empty(value))),
        );
    }
}
