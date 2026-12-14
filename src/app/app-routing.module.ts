import { isPlatformBrowser } from '@angular/common';
import { inject, NgModule, PLATFORM_ID } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AuthGuard } from 'src/app/shared/helpers/auth.guard';

export enum GlobalRoutes {
    Login = 'login',
    Admin = 'admin',
    Home = '',
    Any = '**'
}

/**
 * The panel and its sign-in page are drawn in the browser only. The server does not know who is asking:
 * it would show a signed-in admin the sign-in form, and one that does not work until the scripts arrive.
 */
const inBrowser = (): boolean => isPlatformBrowser(inject(PLATFORM_ID));

const routes: Routes = [
    {
        path: GlobalRoutes.Login,
        canActivate: [inBrowser],
        loadComponent: () =>
            import('./login/login.component').then((m) => m.LoginComponent),
    },
    {
        path: GlobalRoutes.Admin,
        canActivate: [inBrowser, AuthGuard],
        loadChildren: () =>
            import('./admin/admin.routes').then((m) => m.ADMIN_ROUTES),
    },
    {
        path: GlobalRoutes.Home,
        loadChildren: () =>
            import('./core/core.module').then((m) => m.CoreModule),
    },
    { path: GlobalRoutes.Any, redirectTo: GlobalRoutes.Home },
];

@NgModule({
    imports: [RouterModule.forRoot(routes)],
    exports: [RouterModule]
})
export class AppRoutingModule { }
