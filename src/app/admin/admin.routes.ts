import { inject } from '@angular/core';
import { Route, Routes } from '@angular/router';
import { ProjectTypeEnum } from '../shared/interfaces/project-type.enum';
import { AdminComponent } from './admin.component';
import { ProjectService } from './services/project.service';
import { cardsForHelpers, notForModerators } from './services/session.service';

/** Screens with a form ask before unsaved changes are lost: on the way to another section and on closing the window of a row. */
const guarded: Pick<Route, 'canDeactivate' | 'runGuardsAndResolvers'> = {
    // Until the account loads, the address is open but its screen is not there yet.
    canDeactivate: [(screen: { canLeave(): boolean | Promise<boolean> } | null) => screen?.canLeave() ?? true],
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
};

export const ADMIN_ROUTES: Routes = [
    {
        path: '',
        component: AdminComponent,
        canActivateChild: [cardsForHelpers],
        children: [
            {
                path: '',
                pathMatch: 'full',
                redirectTo: () => (inject(ProjectService).current() === ProjectTypeEnum.Wondrvoices ? '/admin/voices' : '/admin/posts'),
            },
            {
                path: 'posts',
                title: 'Posts - Admin',
                loadComponent: () => import('./components/posts/posts.component').then((m) => m.PostsComponent),
            },
            {
                path: 'new-post',
                title: 'New post - Admin',
                loadComponent: () => import('./components/post-form/post-form.component').then((m) => m.PostFormComponent),
                ...guarded,
            },
            {
                path: 'edit-post/:id',
                title: 'Edit post - Admin',
                loadComponent: () => import('./components/post-form/post-form.component').then((m) => m.PostFormComponent),
                ...guarded,
            },
            {
                path: 'users',
                title: 'Users - Admin',
                canActivate: [notForModerators],
                loadComponent: () => import('./components/users/users.component').then((m) => m.UsersComponent),
            },
            {
                path: 'edit-user/:id',
                title: 'User - Admin',
                canActivate: [notForModerators],
                loadComponent: () => import('./components/user/user.component').then((m) => m.UserComponent),
            },
            {
                path: 'submissions',
                title: 'Submissions - Admin',
                loadComponent: () => import('./components/submissions/submissions.component').then((m) => m.SubmissionsComponent),
            },
            {
                path: 'prints',
                title: 'Chosen to print - Admin',
                loadComponent: () => import('./components/prints/prints.component').then((m) => m.PrintsComponent),
            },
            {
                path: 'voices',
                title: 'Voices - Admin',
                ...guarded,
                loadComponent: () => import('./components/voices/voices.component').then((m) => m.VoicesComponent),
            },
            {
                path: 'support-requests',
                title: 'Support requests - Admin',
                ...guarded,
                loadComponent: () => import('./components/support-requests/support-requests.component').then((m) => m.SupportRequestsComponent),
            },
            {
                path: 'support-messages',
                title: 'Support messages - Admin',
                ...guarded,
                loadComponent: () => import('./components/support-messages/support-messages.component').then((m) => m.SupportMessagesComponent),
            },
            {
                path: 'settings',
                title: 'Settings - Admin',
                loadComponent: () => import('./components/settings/settings.component').then((m) => m.SettingsComponent),
            },
        ],
    },
];
