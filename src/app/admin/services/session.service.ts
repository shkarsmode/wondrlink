import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IUser } from 'src/app/shared/interfaces/IUser';
import { UserRoleEnum } from 'src/app/shared/interfaces/UserRoleEnum';
import { AuthService } from 'src/app/shared/services/auth.service';
import { UserService } from 'src/app/shared/services/user.service';

/** Who is signed in to the panel. */
@Injectable({
    providedIn: 'root',
})
export class SessionService {
    private readonly users = inject(UserService);
    private readonly auth = inject(AuthService);
    private readonly router = inject(Router);

    private readonly account = signal<IUser | null>(null);
    private loading: Promise<IUser | null> | null = null;

    public readonly user = this.account.asReadonly();
    public readonly name = computed(() => {
        const user = this.account();
        return user ? nameOf(user) : '';
    });
    public readonly isModerator = computed(() => this.users.moderators.includes(this.account()?.email ?? ''));
    /** Looks through the cards and has no other section. The server holds to the same. */
    public readonly isHelper = computed(() => this.account()?.role === UserRoleEnum.HELPER);

    /** Asks the server once. After a failure the next call asks again. */
    public load(): Promise<IUser | null> {
        return (this.loading ??= firstValueFrom(this.users.getUser()).then(
            (user) => {
                this.account.set(user);
                return user;
            },
            () => (this.loading = null),
        ));
    }

    /** The next person at this computer must not see the account of the previous one. */
    public forget(): void {
        this.account.set(null);
        this.loading = null;
    }

    public async signOut(): Promise<void> {
        // A form with unsaved changes may ask to stay.
        if (await this.router.navigate(['/login'])) this.auth.logout();
    }
}

/** Users have a full name, or a first and a last one, or neither. */
export function nameOf(user: Pick<IUser, 'fullName' | 'firstName' | 'lastName' | 'email'>): string {
    return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.fullName?.trim() || user.email || 'No name';
}

/** What an account may do in the panel, in a word. People who only signed up have none. */
export function roleOf({ role }: Pick<IUser, 'role'>): string {
    return role === UserRoleEnum.ADMIN ? 'Admin' : role === UserRoleEnum.HELPER ? 'Helper' : '';
}

/** Whatever address a helper opens, it is the cards. */
export const cardsForHelpers: CanActivateChildFn = async ({ routeConfig }) => {
    const session = inject(SessionService);
    const router = inject(Router);

    await session.load();
    return !session.isHelper() || routeConfig?.path === 'voices' || router.createUrlTree(['/admin/voices']);
};

/** A moderator works with cards and posts, not with the people who signed up. */
export const notForModerators: CanActivateFn = async () => {
    const session = inject(SessionService);
    const router = inject(Router);

    await session.load();
    return session.isModerator() ? router.createUrlTree(['/admin']) : true;
};
