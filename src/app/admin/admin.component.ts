import { CdkMenu, CdkMenuItemRadio, CdkMenuTrigger } from '@angular/cdk/menu';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal, Signal, ViewEncapsulation } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ProjectTypeEnum } from '../shared/interfaces/project-type.enum';
import { LoadingService } from '../shared/services/loading-service.service';
import { StorageService } from '../shared/services/storage-service.service';
import { AvatarComponent } from './kit/avatar.component';
import { DrawerComponent } from './kit/drawer.component';
import { IconComponent } from './kit/icon.component';
import { IconName } from './kit/icons';
import { ToastsComponent } from './kit/toasts.component';
import { wearPanelLook } from './look';
import { ProjectService } from './services/project.service';
import { SessionService } from './services/session.service';
import { WaitingService } from './services/waiting.service';
import { Workspace, WORKSPACES } from './workspaces';

interface Section {
    readonly path: string;
    readonly label: string;
    /** For the bar at the bottom of a phone. */
    readonly short: string;
    readonly icon: IconName;
    readonly waiting?: Signal<number>;
}

const NARROW_KEY = 'adminMenuNarrow';

@Component({
    selector: 'app-admin',
    standalone: true,
    imports: [
        AvatarComponent,
        CdkMenu,
        CdkMenuItemRadio,
        CdkMenuTrigger,
        DrawerComponent,
        IconComponent,
        NgTemplateOutlet,
        RouterLink,
        RouterLinkActive,
        RouterOutlet,
        ToastsComponent,
    ],
    templateUrl: './admin.component.html',
    styleUrl: './styles/admin.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminComponent {
    private readonly document = inject(DOCUMENT);
    private readonly router = inject(Router);
    private readonly storage = inject(StorageService);
    private readonly waiting = inject(WaitingService);
    private readonly project = inject(ProjectService);
    protected readonly session = inject(SessionService);

    protected readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
    protected readonly isNarrow = signal(this.storage.get(NARROW_KEY) === 'true');
    protected readonly isMenuOpen = signal(false);

    protected readonly workspaces = WORKSPACES;
    protected readonly workspace = computed(() => WORKSPACES.find(({ type }) => type === this.project.current())!);

    /** Sections in groups: what comes in from people, then what the team writes and keeps. */
    protected readonly menu = computed<readonly (readonly Section[])[]>(() => {
        const incoming: Section[] = [
            { path: '/admin/voices', label: 'Voices', short: 'Voices', icon: 'image', waiting: this.waiting.voices },
            { path: '/admin/support-messages', label: 'Support messages', short: 'Messages', icon: 'message-square', waiting: this.waiting.messages },
            { path: '/admin/support-requests', label: 'Support requests', short: 'Requests', icon: 'heart-handshake', waiting: this.waiting.requests },
            { path: '/admin/submissions', label: 'Submissions', short: 'Forms', icon: 'inbox' },
            { path: '/admin/prints', label: 'Chosen to print', short: 'Prints', icon: 'printer' },
        ];
        if (this.session.isHelper()) return [incoming.slice(0, 1)];

        const own: Section[] = [
            { path: '/admin/posts', label: 'Posts', short: 'Posts', icon: 'file-text' },
            ...(this.session.isModerator() ? [] : [{ path: '/admin/users', label: 'Users', short: 'Users', icon: 'users' } as const]),
            { path: '/admin/settings', label: 'Settings', short: 'Settings', icon: 'settings' },
        ];

        return this.workspace().type === ProjectTypeEnum.Wondrvoices ? [incoming, own] : [own];
    });
    /** The first four fit on a phone. The others are under More. */
    protected readonly bar = computed(() => this.menu()[0].slice(0, 4));

    constructor() {
        wearPanelLook();
        this.keepPageTitle();
        this.followNavigation();

        // The white screen of the public site waits for its pictures. The panel has none of them.
        inject(LoadingService).skip();

        inject(DestroyRef).onDestroy(() => this.session.forget());
        void this.start();
    }

    protected async start(): Promise<void> {
        this.state.set('loading');
        const account = await this.session.load();
        // The cards are WondrVoices, whichever site was open in this browser before.
        if (this.session.isHelper()) this.project.change(ProjectTypeEnum.Wondrvoices);
        this.state.set(account ? 'ready' : 'failed');
        if (account) this.waiting.refresh();
    }

    /**
     * The router does nothing for the section that is open already, and the words of a search are not in the address.
     * So the section begins again here. A click that opens a new tab stays with the browser.
     */
    protected onSection({ ctrlKey, metaKey, shiftKey, altKey }: MouseEvent, { path }: Section): void {
        this.isMenuOpen.set(false);

        const isNewTab = ctrlKey || metaKey || shiftKey || altKey;
        if (!isNewTab && this.router.url === path) void this.router.navigateByUrl(path, { onSameUrlNavigation: 'reload' });
    }

    protected toggleNarrow(): void {
        this.isNarrow.update((isNarrow) => !isNarrow);
        this.storage.set(NARROW_KEY, String(this.isNarrow()));
    }

    protected async switchTo(workspace: Workspace): Promise<void> {
        const before = this.project.current();
        this.isMenuOpen.set(false);
        if (workspace.type === before) return;

        // The address is the same for both sites: the one that is chosen decides which section it opens.
        this.project.change(workspace.type);
        const isFree = await this.router.navigateByUrl('/admin');

        // A form with unsaved changes asked to stay, so the panel stays with its site too.
        if (isFree === false) this.project.change(before);
        else this.waiting.refresh();
    }

    private followNavigation(): void {
        let path = this.router.url.split('?')[0];

        this.router.events
            .pipe(
                filter((event): event is NavigationEnd => event instanceof NavigationEnd),
                takeUntilDestroyed(),
            )
            .subscribe(({ urlAfterRedirects }) => {
                const next = urlAfterRedirects.split('?')[0];
                if (next === path) return;

                path = next;
                this.isMenuOpen.set(false);
                this.waiting.refresh();
                window.scrollTo(0, 0);
            });
    }

    /** The pages of the public site do not set a title of their own, so theirs comes back when the panel is left. */
    private keepPageTitle(): void {
        const { title } = this.document;
        inject(DestroyRef).onDestroy(() => (this.document.title = title));
    }
}
