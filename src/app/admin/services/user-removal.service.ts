import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { IUser } from 'src/app/shared/interfaces/IUser';
import { UserService } from 'src/app/shared/services/user.service';
import { AskService } from '../kit/ask.component';
import { ToastService } from '../kit/toasts.component';
import { nameOf } from './session.service';

/** Deletes an account after a question. The list of users and the page of a user both need it. */
@Injectable({
    providedIn: 'root',
})
export class UserRemovalService {
    private readonly api = inject(UserService);
    private readonly asks = inject(AskService);
    private readonly toasts = inject(ToastService);

    public async remove(user: IUser): Promise<boolean> {
        const isSure = await this.asks.ask({
            title: `Delete the account of ${nameOf(user)}?`,
            text: 'The person will not be able to sign in any more. The account cannot be brought back.',
            yes: 'Delete',
            danger: true,
        });
        if (!isSure) return false;

        try {
            await firstValueFrom(this.api.deleteUserById(user.id));
            this.toasts.done('User deleted');
            return true;
        } catch (error) {
            this.toasts.failed('The user was not deleted', error);
            return false;
        }
    }
}
