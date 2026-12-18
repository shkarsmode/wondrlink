import { ChangeDetectionStrategy, Component, ElementRef, inject, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UserService } from 'src/app/shared/services/user.service';
import { DrawerComponent } from '../../kit/drawer.component';
import { ToastService } from '../../kit/toasts.component';
import { showWrongField } from '../../kit/wrong-field';

/** A new account for somebody who helps to review cards. The password is theirs: they choose it by the link in the letter. */
@Component({
    selector: 'adm-helper-form',
    standalone: true,
    imports: [DrawerComponent, ReactiveFormsModule],
    template: `
        <adm-drawer title="Add a helper" (closed)="closed.emit()">
            <form id="helper-form" class="drawer__body" [formGroup]="form" (ngSubmit)="add()">
                <div class="drawer__part">
                    <p>A helper reviews the cards of WondrVoices: approves or rejects them, corrects the words and turns the picture.</p>
                    <p class="muted after">They cannot delete a card, and they do not see email addresses, requests, forms, posts or users.</p>
                </div>
                <div class="drawer__part">
                    <div class="fields is-narrow">
                        <label class="field">
                            <span class="field__label">Name</span>
                            <input class="input" type="text" autocomplete="off" formControlName="name" [class.is-wrong]="isWrong('name')" />
                            @if (isWrong('name')) {
                                <span class="field__error">Write the name</span>
                            }
                        </label>
                        <label class="field">
                            <span class="field__label">Email</span>
                            <input class="input" type="email" autocomplete="off" formControlName="email" [class.is-wrong]="isWrong('email')" />
                            @if (isWrong('email')) {
                                <span class="field__error">Not an email address</span>
                            } @else {
                                <span class="field__hint">We send a letter there with a link to choose a password. The link works for three days</span>
                            }
                        </label>
                    </div>
                </div>
            </form>
            <div foot class="drawer__foot">
                <div class="buttons is-last">
                    <button class="btn" type="button" (click)="closed.emit()">Cancel</button>
                    <button class="btn is-primary" type="submit" form="helper-form" [disabled]="isSending()">Add and send the letter</button>
                </div>
            </div>
        </adm-drawer>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelperFormComponent {
    private readonly api = inject(UserService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly toasts = inject(ToastService);

    public readonly added = output<void>();
    public readonly closed = output<void>();

    protected readonly isSending = signal(false);
    protected readonly form = inject(FormBuilder).nonNullable.group({
        name: ['', [Validators.required, Validators.pattern(/\S.*\S/)]],
        email: ['', [Validators.required, Validators.email]],
    });

    protected isWrong(name: 'name' | 'email'): boolean {
        const control = this.form.controls[name];
        return control.invalid && control.touched;
    }

    protected async add(): Promise<void> {
        if (this.isSending()) return;
        this.form.markAllAsTouched();
        if (this.form.invalid) {
            showWrongField(this.host.nativeElement);
            return;
        }

        this.isSending.set(true);
        try {
            const { isLetterSent } = await firstValueFrom(this.api.addHelper(this.form.getRawValue()));
            if (isLetterSent) this.toasts.done('The helper is added, and the letter is on its way');
            else this.toasts.failed('The helper is added, but the letter did not go out. They can press "Lost your password?" on the sign-in page');
            this.added.emit();
        } catch (error) {
            this.toasts.failed('The helper was not added', error);
        } finally {
            this.isSending.set(false);
        }
    }
}
