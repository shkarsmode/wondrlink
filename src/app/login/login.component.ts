import { Location, NgTemplateOutlet } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, Injector, signal, ViewEncapsulation } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { JwtHelperService } from '@auth0/angular-jwt';
import { firstValueFrom, Observable } from 'rxjs';
import { IconComponent } from '../admin/kit/icon.component';
import { reason } from '../admin/kit/text';
import { wearPanelLook } from '../admin/look';
import { AuthService } from '../shared/services/auth.service';
import { LoadingService } from '../shared/services/loading-service.service';

type Step = 'sign-in' | 'lost' | 'sent' | 'new-password' | 'changed';

/** The answers of the server in plain words. */
const ANSWERS: Readonly<Record<string, string>> = {
    'Invalid password or username': 'Wrong email or password',
    'The user has not activated an account yet': 'This account has not been approved yet',
    'User has not been approved': 'This account has not been approved yet',
    'User has not been found by email': 'There is no account with this email',
    'Invalid token': 'This link no longer works. Ask for a new one',
    'ThrottlerException: Too Many Requests': 'Too many attempts. Wait a minute and try again',
};

/** Sign in, and the way to a new password. */
@Component({
    selector: 'app-login',
    standalone: true,
    imports: [IconComponent, NgTemplateOutlet, ReactiveFormsModule],
    templateUrl: './login.component.html',
    styleUrl: '../admin/styles/admin.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
    private readonly auth = inject(AuthService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly injector = inject(Injector);
    private readonly location = inject(Location);
    private readonly router = inject(Router);
    private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
    private readonly recoveryToken = this.query.get('recoveryToken') ?? this.keptToken() ?? '';

    private readonly forms = inject(FormBuilder).nonNullable;

    protected readonly step = signal<Step>('sign-in');
    protected readonly error = signal('');
    protected readonly isSending = signal(false);
    protected readonly isPasswordShown = signal(false);

    protected readonly account = this.forms.group({
        email: ['', [Validators.required, Validators.email]],
        password: ['', Validators.required],
    });
    protected readonly passwords = this.forms.group({
        password: ['', Validators.required],
        again: ['', Validators.required],
    });

    constructor() {
        wearPanelLook();
        // The white screen of the public site waits for its pictures. This page has none of them.
        inject(LoadingService).skip();

        if (this.recoveryToken) this.openRecovery(inject(JwtHelperService));
    }

    protected go(step: Step): void {
        this.step.set(step);
        this.error.set('');
        this.isPasswordShown.set(false);
        afterNextRender(() => this.host.nativeElement.querySelector('input')?.focus(), { injector: this.injector });
    }

    protected isWrong(name: 'email' | 'password'): boolean {
        const control = this.account.controls[name];
        return control.invalid && control.touched;
    }

    protected async signIn(): Promise<void> {
        this.account.markAllAsTouched();
        if (this.account.invalid) return;

        const { email, password } = this.account.getRawValue();
        if (!(await this.send(this.auth.loginWithAMail(email, password)))) return;

        // The panel sends here with the address that was asked for.
        const asked = this.query.get('returnUrl') ?? '';
        await this.router.navigateByUrl(this.auth.canOpenPanel ? (/^\/admin(?=[/?]|$)/.test(asked) ? asked : '/admin') : '/');
    }

    protected async askForLetter(): Promise<void> {
        const { email } = this.account.controls;
        email.markAsTouched();

        if (email.valid && (await this.send(this.auth.recoveryEmail(email.value)))) this.go('sent');
    }

    protected async changePassword(): Promise<void> {
        const { password, again } = this.passwords.getRawValue();

        if (!password || !again) this.error.set('Write the new password twice');
        else if (password !== again) this.error.set('The two passwords are different');
        else if (await this.send(this.auth.updatePassword(password, this.recoveryToken))) {
            this.location.replaceState('/login');
            this.go('changed');
        }
    }

    private async send(request: Observable<unknown>): Promise<boolean> {
        if (this.isSending()) return false;

        this.error.set('');
        this.isSending.set(true);
        try {
            await firstValueFrom(request);
            return true;
        } catch (error) {
            const answer = reason(error);
            this.error.set(ANSWERS[answer] ?? answer);
            return false;
        } finally {
            this.isSending.set(false);
        }
    }

    /**
     * The link in the letter works for ten minutes. Its key leaves the address at once, so neither the next page
     * nor the statistics can read it there. While it works it stays next to the address, for a reload.
     */
    private openRecovery(tokens: JwtHelperService): void {
        let isAlive = false;
        try {
            isAlive = !tokens.isTokenExpired(this.recoveryToken);
        } catch {
            // Not a token at all.
        }

        this.location.replaceState('/login', '', isAlive ? { recoveryToken: this.recoveryToken } : null);
        this.step.set(isAlive ? 'new-password' : 'lost');
        if (!isAlive) this.error.set(ANSWERS['Invalid token']);
    }

    private keptToken(): string | undefined {
        return (this.location.getState() as { readonly recoveryToken?: string } | null)?.recoveryToken;
    }
}
