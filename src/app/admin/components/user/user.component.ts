import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IUser } from 'src/app/shared/interfaces/IUser';
import { UserService } from 'src/app/shared/services/user.service';
import { AvatarComponent } from '../../kit/avatar.component';
import { IconComponent } from '../../kit/icon.component';
import { StatusComponent } from '../../kit/status.component';
import { isGone, WhenPipe } from '../../kit/text';
import { nameOf } from '../../services/session.service';
import { UserRemovalService } from '../../services/user-removal.service';

interface Fact {
    readonly label: string;
    readonly value: string;
}

/** Everything known about one person who signed up. Nothing here can be changed: the answers are theirs. */
@Component({
    selector: 'app-user',
    standalone: true,
    imports: [AvatarComponent, IconComponent, RouterLink, StatusComponent, WhenPipe],
    templateUrl: './user.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserComponent {
    private readonly api = inject(UserService);
    private readonly removal = inject(UserRemovalService);
    private readonly router = inject(Router);
    private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

    protected readonly nameOf = nameOf;
    protected readonly state = signal<'loading' | 'ready' | 'failed' | 'gone'>('loading');
    protected readonly user = signal<IUser | null>(null);

    protected readonly facts = computed<readonly Fact[]>(() => {
        const user = this.user();
        if (!user) return [];

        return [
            { label: 'Phone', value: user.phone },
            { label: 'Location', value: user.location },
            { label: 'Type', value: user.type && user.type !== 'none' ? user.type : '' },
            { label: 'Company', value: user.companyName },
            { label: 'Position', value: user.position },
            { label: 'Role', value: user.role === 'ADMIN' ? 'Admin' : '' },
        ].filter((fact): fact is Fact => !!fact.value);
    });

    /** What the person answered in the sign-up form. */
    protected readonly answers = computed<readonly Fact[]>(() =>
        Object.values((this.user()?.additionalInfo ?? {}) as Record<string, { label?: string; value?: unknown } | null>)
            .map((answer) => ({ label: answer?.label ?? '', value: [answer?.value ?? ''].flat().join(', ') }))
            .filter(({ label, value }) => label && value),
    );

    constructor() {
        this.load();
    }

    protected load(): void {
        this.state.set('loading');
        this.api.getUserById(this.id).subscribe({
            next: (user) => {
                this.user.set(user);
                this.state.set(user ? 'ready' : 'gone');
            },
            error: (error: unknown) => this.state.set(isGone(error) ? 'gone' : 'failed'),
        });
    }

    protected async remove(user: IUser): Promise<void> {
        if (await this.removal.remove(user)) void this.router.navigate(['/admin/users'], { replaceUrl: true });
    }
}
