import { DestroyRef, Directive, ElementRef, inject, input, OnInit, output } from '@angular/core';

interface AddressPart {
    readonly long_name: string;
    readonly short_name: string;
    readonly types: string[];
}

/** A place chosen from the list of Google. */
export interface FoundPlace {
    readonly name: string;
    readonly address: string;
    readonly types: readonly string[];
    readonly parts: AddressPart[];
    readonly lat: number | null;
    readonly lng: number | null;
}

interface GooglePlace {
    readonly name?: string;
    readonly formatted_address?: string;
    readonly types?: string[];
    readonly address_components?: AddressPart[];
    readonly geometry?: { readonly location?: { lat(): number; lng(): number } };
}

interface GoogleAutocomplete {
    getPlace(): GooglePlace | undefined;
    addListener(event: 'place_changed', listener: () => void): { remove(): void };
}

interface GooglePlaces {
    readonly Autocomplete: new (input: HTMLInputElement, options: { types?: string[]; fields: string[] }) => GoogleAutocomplete;
}

/** Offers places from Google Maps while someone types. Without Google the field is a plain one. */
@Directive({
    selector: 'input[admPlaces]',
    standalone: true,
    host: {
        autocomplete: 'off',
        '(keydown.enter)': '$event.preventDefault()',
        '(keydown.escape)': 'onEscape($event)',
    },
})
export class PlacesDirective implements OnInit {
    /** `cities` offers towns only, an empty value offers everything. */
    public readonly admPlaces = input<'cities' | ''>('');
    public readonly placed = output<FoundPlace>();

    private readonly field = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    private readonly destroyed = inject(DestroyRef);

    public ngOnInit(): void {
        const places = (window as unknown as { google?: { maps?: { places?: GooglePlaces } } }).google?.maps?.places;
        if (!places) return;

        const others = new Set(document.querySelectorAll('.pac-container'));
        const autocomplete = new places.Autocomplete(this.field, {
            ...(this.admPlaces() === 'cities' && { types: ['(cities)'] }),
            fields: ['name', 'formatted_address', 'geometry', 'address_components', 'types'],
        });
        const listener = autocomplete.addListener('place_changed', () => this.choose(autocomplete.getPlace()));

        this.destroyed.onDestroy(() => {
            listener.remove();
            // Google leaves its list in the page for good.
            document.querySelectorAll('.pac-container').forEach((list) => !others.has(list) && list.remove());
        });
    }

    /** With the list of places open Escape closes the list only, not the window around the field. */
    protected onEscape(event: Event): void {
        const isOpen = [...document.querySelectorAll<HTMLElement>('.pac-container')].some((list) => list.offsetHeight > 0);
        if (isOpen) event.stopPropagation();
    }

    private choose(place: GooglePlace | undefined): void {
        // Enter on a text that is not in the list gives a place with nothing but the text.
        if (!place?.geometry?.location) return;

        this.placed.emit({
            name: place.name ?? '',
            address: place.formatted_address ?? '',
            types: place.types ?? [],
            parts: place.address_components ?? [],
            lat: place.geometry.location.lat(),
            lng: place.geometry.location.lng(),
        });
    }
}
