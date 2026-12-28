import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { VoiceStatus } from 'src/app/shared/interfaces/voices';
import { BASE_PATH_API } from 'src/app/shared/services/variables';

/** A card of the gallery and how often it was chosen to print, in all and by each button. */
export interface ChosenCard {
    readonly id: number;
    readonly img: string;
    readonly location: string | null;
    readonly status: VoiceStatus;
    readonly times: number;
    readonly print: number;
    readonly pdf: number;
    readonly pictures: number;
    readonly lastAt: string;
}

/** How often a button was pressed with one style. A press counts once, however many cards it had. */
export interface Presses {
    readonly button: string;
    readonly style: string;
    readonly times: number;
}

export interface ChosenCards {
    readonly items: readonly ChosenCard[];
    readonly total: number;
    readonly presses: readonly Presses[];
}

@Injectable({
    providedIn: 'root',
})
export class PrintsService {
    private readonly http = inject(HttpClient);
    private readonly url = `${inject(BASE_PATH_API)}/prints`;

    /** The most chosen cards first. Without `days` it is everything since the count began. */
    public getChosen(page: number, limit: number, days: string): Observable<ChosenCards> {
        return this.http.get<ChosenCards>(this.url, { params: { page, limit, ...(days && { days }) } });
    }
}
