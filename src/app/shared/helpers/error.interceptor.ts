import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, shareReplay, switchMap, throwError } from 'rxjs';
import { AuthService } from 'src/app/shared/services/auth.service';
import { BASE_PATH_API } from 'src/app/shared/services/variables';

@Injectable()
export class ErrorInterceptor implements HttpInterceptor {

    /** The new token that is on its way. Requests refused at the same moment wait for the same one. */
    private newToken$: Observable<string> | null = null;

    constructor(
        private authService: AuthService,
        private router: Router,
        @Inject(BASE_PATH_API) private basePathApi: string
    ) {}

    intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
        return next.handle(request).pipe(
            catchError((error: HttpErrorResponse) =>
                this.isSignedOut(request, error) ? this.askAgain(request, next) : throwError(() => error.error)
            )
        );
    }

    /** Only our server knows who is signed in: a 401 of a picture or of another service says nothing about it. */
    private isSignedOut({ url }: HttpRequest<any>, { status }: HttpErrorResponse): boolean {
        if (!url.startsWith(this.basePathApi) || url.includes('/refresh')) return false;

        // The panel asks only for what the account may see, so a 403 there means that the server no longer takes the token.
        return status === 401 || (status === 403 && this.address.startsWith('/admin'));
    }

    /** Takes a new token and sends the request once more. */
    private askAgain(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
        this.newToken$ ??= this.authService.refreshToken().pipe(
            map((tokens: { token: string }) => tokens.token),
            catchError((error) => this.leave(error)),
            finalize(() => (this.newToken$ = null)),
            shareReplay(1)
        );

        return this.newToken$.pipe(
            switchMap((token) => next.handle(this.addTokenHeader(request, token)).pipe(
                catchError((error: HttpErrorResponse) =>
                    this.isSignedOut(request, error) ? this.leave(error.error) : throwError(() => error.error)
                )
            ))
        );
    }

    /** The sign-in is over. The panel comes back to the same place after a new one. */
    private leave(error: unknown): Observable<never> {
        const returnUrl = this.address;
        this.authService.logout();

        if (returnUrl.startsWith('/admin')) this.router.navigate(['/login'], { queryParams: { returnUrl } });
        else this.router.navigate(['/home']);

        return throwError(() => error);
    }

    /** The page that is opening, or the open one. */
    private get address(): string {
        const opening = this.router.getCurrentNavigation()?.extractedUrl;
        return opening ? this.router.serializeUrl(opening) : this.router.url;
    }

    private addTokenHeader(request: HttpRequest<any>, token: string): HttpRequest<any> {
        return request.clone({
            setHeaders: {
                Authorization: `Bearer ${token}`
            }
        });
    }
}
