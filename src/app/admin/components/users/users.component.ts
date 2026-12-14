import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { IUser } from 'src/app/shared/interfaces/IUser';
import { UserTypeEnum } from 'src/app/shared/interfaces/UserTypeEnum';
import { UserService } from 'src/app/shared/services/user.service';
import { AvatarComponent } from '../../kit/avatar.component';
import { IconComponent } from '../../kit/icon.component';
import { ListStateComponent } from '../../kit/list-state.component';
import { PagedList, searchHere } from '../../kit/paged-list';
import { PagerComponent } from '../../kit/pager.component';
import { RowDirective } from '../../kit/row.directive';
import { SearchComponent } from '../../kit/search.component';
import { StatusComponent } from '../../kit/status.component';
import { WhenPipe } from '../../kit/text';
import { nameOf } from '../../services/session.service';
import { UserRemovalService } from '../../services/user-removal.service';

@Component({
    selector: 'app-users',
    standalone: true,
    imports: [
        AvatarComponent,
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
        IconComponent,
        ListStateComponent,
        PagerComponent,
        RouterLink,
        RowDirective,
        SearchComponent,
        StatusComponent,
        WhenPipe,
    ],
    templateUrl: './users.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersComponent {
    private readonly api = inject(UserService);
    private readonly removal = inject(UserRemovalService);
    private readonly router = inject(Router);

    protected readonly nameOf = nameOf;
    protected readonly approved = signal<number | null>(null);
    protected readonly types = [
        { value: '', label: 'All types' },
        { value: UserTypeEnum.Patient, label: 'Patients' },
        { value: UserTypeEnum.Industry, label: 'Drug developers' },
        { value: UserTypeEnum.Physician, label: 'Ecosystem' },
    ];
    protected readonly list = new PagedList<IUser, { type: string }>({
        limit: 20,
        filters: { type: this.types.map(({ value }) => value) },
        read: (query) =>
            searchHere(
                query,
                (page, limit) =>
                    this.api
                        .getUserWithPagination(limit, page - 1, (query.type || null) as UserTypeEnum | null)
                        .pipe(map(({ users, allUsersCount }) => ({ items: users, total: allUsersCount }))),
                (user) => [nameOf(user), user.email, user.phone, user.location, user.companyName],
            ),
    });

    constructor() {
        this.countApproved();
    }

    protected roleOf(user: IUser): string {
        if (this.api.moderators.includes(user.email)) return 'Moderator';
        return user.role === 'ADMIN' ? 'Admin' : '';
    }

    protected open(user: IUser): void {
        void this.router.navigate(['/admin/edit-user', user.id]);
    }

    protected async remove(user: IUser): Promise<void> {
        if (!(await this.removal.remove(user))) return;

        this.list.remove(user.id);
        this.countApproved();
    }

    private countApproved(): void {
        this.api.getActiveUsersCount().subscribe({ next: ({ count }) => this.approved.set(count), error: () => undefined });
    }
}
