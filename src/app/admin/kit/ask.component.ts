import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Question {
    readonly title: string;
    readonly text?: string;
    readonly yes: string;
    readonly no?: string;
    /** The action cannot be taken back. */
    readonly danger?: boolean;
}

/** A question before something that is hard to take back. */
@Component({
    selector: 'adm-ask',
    standalone: true,
    template: `
        <div class="ask">
            <h2 class="ask__title" id="ask-title">{{ question.title }}</h2>
            @if (question.text) {
                <p class="ask__text" id="ask-text">{{ question.text }}</p>
            }
            <div class="ask__foot">
                <button class="btn" type="button" (click)="answer.close(false)">{{ question.no ?? 'Cancel' }}</button>
                <button class="btn" type="button" [class]="question.danger ? 'is-danger is-solid' : 'is-primary'" (click)="answer.close(true)">
                    {{ question.yes }}
                </button>
            </div>
        </div>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AskComponent {
    protected readonly question = inject<Question>(DIALOG_DATA);
    protected readonly answer = inject<DialogRef<boolean>>(DialogRef);
}

@Injectable({ providedIn: 'root' })
export class AskService {
    private readonly dialog = inject(Dialog);

    public async ask(question: Question): Promise<boolean> {
        const opened = this.dialog.open<boolean, Question>(AskComponent, {
            data: question,
            role: 'alertdialog',
            ariaLabelledBy: 'ask-title',
            ariaDescribedBy: question.text ? 'ask-text' : null,
            panelClass: 'ask-pane',
            backdropClass: 'ask-shade',
            // Cancel takes the focus: Enter must never delete by itself.
            autoFocus: 'first-tabbable',
        });

        return (await firstValueFrom(opened.closed, { defaultValue: false })) === true;
    }
}
