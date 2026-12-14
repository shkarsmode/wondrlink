import { Location } from '@angular/common';
import { computed, DestroyRef, inject, Signal, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationCancel, NavigationEnd, Params, Router } from '@angular/router';
import { catchError, debounceTime, defer, EMPTY, filter, firstValueFrom, from, map, Observable, of, startWith, Subject, switchMap, tap } from 'rxjs';
import { ToastService } from './toasts.component';

export interface Page<T> {
    readonly items: readonly T[];
    readonly total: number;
}

type Filters = Readonly<Record<string, string>>;
export type ListQuery<F extends Filters> = F & { readonly page: number; readonly limit: number; readonly q: string };

interface ListOptions<T, F extends Filters> {
    /** How many rows a page has until the person chooses another number. */
    readonly limit: number;
    /**
     * What every filter can be. The first one stands until someone chooses another.
     * A link can ask for anything, and the server sorts by whatever it is given.
     */
    readonly filters: { readonly [Name in keyof F]: readonly string[] };
    readonly read: (query: ListQuery<F>) => Observable<Page<T>>;
    /** Reads one row: a link may open a row that is on another page. */
    readonly readOne?: (id: number) => Observable<T>;
    /** Tells whether a row still belongs to the list after it was changed here. */
    readonly fits?: (row: T, query: ListQuery<F>) => boolean;
    /** The name the open row has in the address. */
    readonly openAs?: string;
}

interface GoOptions {
    readonly replaceUrl?: boolean;
    readonly q?: string;
}

/**
 * A list shown page by page. The page, the filters and the open row live in the address, so a link, a reload
 * and the back button keep them. The words of a search are often a name or an email of a patient: they stay
 * in the history of this browser, next to the address. Only a link of the panel itself has them in the address.
 */
export class PagedList<T extends { readonly id?: number }, F extends Filters = Filters> {
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly location = inject(Location);
    private readonly toasts = inject(ToastService);
    private readonly destroyed = inject(DestroyRef);

    private readonly rows = signal<readonly T[]>([]);
    private readonly guest = signal<T | null>(null);
    private readonly count = signal(0);
    private readonly progress = signal<'loading' | 'ready' | 'failed'>('loading');
    private readonly asked: WritableSignal<ListQuery<F>>;
    private readonly again$ = new Subject<void>();
    private readonly typed$ = new Subject<string>();
    private readonly removed$ = new Subject<void>();
    private readonly openAs: string;
    private openedHere = false;

    public readonly items = this.rows.asReadonly();
    public readonly total = this.count.asReadonly();
    public readonly state = this.progress.asReadonly();
    public readonly query: Signal<ListQuery<F>>;
    public readonly openId = signal<number | null>(null);
    public readonly opened = computed<T | null>(() => {
        const id = this.openId();
        return id === null ? null : [...this.rows(), this.guest()].find((row) => row?.id === id) ?? null;
    });
    public readonly hasNext = computed(() => this.asked().page * this.asked().limit < this.total());

    constructor(private readonly options: ListOptions<T, F>) {
        this.openAs = options.openAs ?? 'open';
        this.asked = signal(this.readAddress());
        this.query = this.asked.asReadonly();

        this.router.events
            .pipe(
                filter((event) => event instanceof NavigationEnd),
                startWith(undefined),
                tap(() => {
                    this.openId.set(Number(this.route.snapshot.queryParams[this.openAs]) || null);
                    if (!this.openId()) this.openedHere = false;
                    if (this.state() === 'ready') this.findOpened();
                }),
                map(() => this.readAddress()),
                // Opening a row changes the address too, but asks for nothing new.
                switchMap((query, index) => (index && JSON.stringify(query) === JSON.stringify(this.asked()) ? EMPTY : of(query))),
                tap((query) => this.asked.set(query)),
                switchMap(() => this.again$.pipe(startWith(undefined))),
                switchMap(() => this.load()),
                takeUntilDestroyed(this.destroyed),
            )
            .subscribe();

        // The person stayed with unsaved changes. The router has put the address back, and the way back is another one now.
        this.router.events
            .pipe(
                filter((event) => event instanceof NavigationCancel),
                takeUntilDestroyed(this.destroyed),
            )
            .subscribe(() => (this.openedHere = false));

        this.typed$
            .pipe(debounceTime(300), takeUntilDestroyed(this.destroyed))
            .subscribe((q) => this.go({ q: null, page: null }, { q: q.trim(), replaceUrl: true }));

        this.removed$
            .pipe(
                switchMap(() => this.following()),
                takeUntilDestroyed(this.destroyed),
            )
            .subscribe((rows) => this.rows.update((here) => [...here, ...rows].slice(0, this.asked().limit)));
    }

    public reload(): void {
        this.again$.next();
    }

    public search(text: string): void {
        this.typed$.next(text);
    }

    /** A filter or a page. Everything but a page starts again from the first one. */
    public set(changes: Partial<Record<keyof F | 'page' | 'limit', string | number>>): void {
        const params: Params = 'page' in changes ? {} : { page: null };
        for (const [name, value] of Object.entries(changes)) {
            params[name] = String(value) === this.startValue(name) ? null : value;
        }
        this.go(params);
    }

    /**
     * The next page. Rows that no longer fit the filter stay in sight until then,
     * and the following ones take their places on the same page: going further would skip them.
     */
    public next(): void {
        const { fits } = this.options;
        const isSame = !!fits && this.rows().some((row) => !fits(row, this.asked()));

        if (isSame) this.reload();
        else this.go({ page: this.asked().page + 1 });
    }

    public open(id: number): void {
        const isFirst = this.openId() === null;
        this.openedHere ||= isFirst;
        this.go({ [this.openAs]: id }, { replaceUrl: !isFirst });
    }

    /** Goes back to the list the way the person came, so the back button never opens the same row again. */
    public close(): void {
        if (this.openedHere) this.location.back();
        else this.go({ [this.openAs]: null }, { replaceUrl: true });
    }

    public patch(id: number, changes: Partial<T>): void {
        const change = (row: T) => (row.id === id ? { ...row, ...changes } : row);

        this.rows.update((rows) => rows.map(change));
        this.guest.update((row) => row && change(row));
    }

    public remove(id: number): void {
        this.rows.update((rows) => rows.filter((row) => row.id !== id));
        this.count.update((count) => Math.max(0, count - 1));

        if (this.rows().length) this.removed$.next();
        else this.reload();
    }

    /** The first rows of the next page have moved to this one. Without them the next page would begin too far. */
    private following(): Observable<readonly T[]> {
        const asked = this.asked();

        return this.options.read(asked).pipe(
            filter(() => this.asked() === asked),
            map(({ items }) => items.filter(({ id }) => !this.rows().some((row) => row.id === id))),
            catchError(() => EMPTY),
        );
    }

    private load(): Observable<unknown> {
        this.progress.set('loading');

        return defer(() => this.options.read(this.asked())).pipe(
            tap(({ items, total }) => {
                // The last row of the last page was deleted, or the link is older than the list.
                const last = Math.max(1, Math.ceil(total / this.asked().limit));
                if (this.asked().page > last) {
                    this.go({ page: last === 1 ? null : last }, { replaceUrl: true });
                    return;
                }

                this.rows.set(items);
                this.count.set(total);
                this.progress.set('ready');
                this.findOpened();
            }),
            catchError(() => {
                this.progress.set('failed');
                return EMPTY;
            }),
        );
    }

    private findOpened(): void {
        const id = this.openId();
        if (id === null || this.opened() || !this.options.readOne) return;

        this.options
            .readOne(id)
            .pipe(takeUntilDestroyed(this.destroyed))
            .subscribe({
                next: (row) => this.guest.set(row),
                // It was deleted, or the link has a mistake: the list is what is left.
                error: (error) => {
                    if (this.openId() !== id) return;
                    this.toasts.failed('It could not be opened', error);
                    this.close();
                },
            });
    }

    private readAddress(): ListQuery<F> {
        const params = this.route.snapshot.queryParams;
        const kept = this.location.getState() as { readonly q?: string } | null;
        const filters = Object.fromEntries(
            Object.entries(this.options.filters).map(([name, values]) => [name, values.includes(params[name]) ? params[name] : values[0]]),
        );

        return {
            ...filters,
            page: Math.max(1, Number(params['page']) || 1),
            limit: Number(params['limit']) || this.options.limit,
            q: String(params['q'] ?? kept?.q ?? ''),
        } as ListQuery<F>;
    }

    private startValue(name: string): string {
        if (name === 'page') return '1';
        if (name === 'limit') return String(this.options.limit);
        return this.options.filters[name][0];
    }

    private go(queryParams: Params, { replaceUrl = false, q = this.asked().q }: GoOptions = {}): void {
        void this.router.navigate([], {
            relativeTo: this.route,
            queryParams,
            queryParamsHandling: 'merge',
            replaceUrl,
            state: { q },
            // New words do not change the address.
            onSameUrlNavigation: 'reload',
        });
    }
}

/**
 * Search for the lists the server cannot search: reads all the rows, looks through them here and gives back one page.
 * Without a search it asks for the one page only.
 */
export function searchHere<T, F extends Filters>(
    query: ListQuery<F>,
    read: (page: number, limit: number) => Observable<Page<T>>,
    textOf: (row: T) => readonly unknown[],
): Observable<Page<T>> {
    const words = query.q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return read(query.page, query.limit);

    const matches = (row: T) => {
        const text = textOf(row).flat().join(' ').toLowerCase();
        return words.every((word) => text.includes(word));
    };

    return from(readAll(read)).pipe(
        map((rows) => {
            const found = rows.filter(matches);
            const start = (query.page - 1) * query.limit;
            return { items: found.slice(start, start + query.limit), total: found.length };
        }),
    );
}

/** The most rows every list of the server agrees to give at once. */
const STEP = 100;

async function readAll<T>(read: (page: number, limit: number) => Observable<Page<T>>): Promise<readonly T[]> {
    const first = await firstValueFrom(read(1, STEP));
    const pages = Math.ceil(first.total / STEP);
    const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => firstValueFrom(read(index + 2, STEP))));

    return [first, ...rest].flatMap(({ items }) => items);
}
