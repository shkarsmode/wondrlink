import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { tap } from 'rxjs';
import { ListStateComponent } from '../../kit/list-state.component';
import { PagedList } from '../../kit/paged-list';
import { PagerComponent } from '../../kit/pager.component';
import { PictureDirective } from '../../kit/picture.directive';
import { RowDirective } from '../../kit/row.directive';
import { PicturePipe, spoken, WhenPipe } from '../../kit/text';
import { ChosenCard, Presses, PrintsService } from '../../services/prints.service';

/** In days. The first one is everything since the count began. */
const PERIODS = [
    { value: '', label: 'All time' },
    { value: '30', label: 'Last 30 days' },
    { value: '7', label: 'Last 7 days' },
];

/** As they are called on the site. */
const BUTTONS: Readonly<Record<string, string>> = { print: 'Print', pdf: 'Save PDF', pictures: 'Save pictures' };
const STYLES: Readonly<Record<string, string>> = {
    'best-fit': 'Best fit',
    'below': 'Words below',
    'beside': 'Words beside',
    'picture': 'Picture only',
    'folded': 'Folded',
};

const timesOf = (presses: readonly Presses[]): number => presses.reduce((sum, { times }) => sum + times, 0);

/** `Print 9, Save PDF 2`: the most used first, and nothing that was not used. A name and its number stay on one line. */
const said = (parts: readonly (readonly [string, number])[]): string =>
    [...parts]
        .filter(([, times]) => times)
        .sort(([, a], [, b]) => b - a)
        .map(([name, times]) => `${name} ${times}`.replaceAll(' ', '\u00a0'))
        .join(', ');

/** Which cards people print or save from the site. Whether a page came out of a printer is not known, hence the name. */
@Component({
    selector: 'app-prints',
    standalone: true,
    imports: [ListStateComponent, PagerComponent, PictureDirective, PicturePipe, RouterLink, RowDirective, WhenPipe],
    templateUrl: './prints.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrintsComponent {
    private readonly api = inject(PrintsService);
    private readonly router = inject(Router);
    private readonly presses = signal<readonly Presses[]>([]);

    protected readonly periods = PERIODS;
    protected readonly list = new PagedList<ChosenCard, { days: string }>({
        limit: 20,
        filters: { days: PERIODS.map(({ value }) => value) },
        read: ({ page, limit, days }) => this.api.getChosen(page, limit, days).pipe(tap(({ presses }) => this.presses.set(presses))),
    });

    protected readonly times = computed(() => timesOf(this.presses()));
    protected readonly buttons = computed(() => this.split('button', BUTTONS));
    protected readonly styles = computed(() => this.split('style', STYLES));

    protected buttonsOf({ print, pdf, pictures }: ChosenCard): string {
        return said([
            [BUTTONS['print'], print],
            [BUTTONS['pdf'], pdf],
            [BUTTONS['pictures'], pictures],
        ]);
    }

    /** The card itself is in Voices, with the way to reach the person who made it. */
    protected linkOf({ id, status }: ChosenCard) {
        return { status, open: id };
    }

    protected open(card: ChosenCard): void {
        void this.router.navigate(['/admin/voices'], { queryParams: this.linkOf(card) });
    }

    private split(by: 'button' | 'style', names: Readonly<Record<string, string>>): string {
        const found = [...new Set(this.presses().map((press) => press[by]))];
        return said(found.map((value) => [names[value] ?? spoken(value), timesOf(this.presses().filter((press) => press[by] === value))]));
    }
}
