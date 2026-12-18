import { inject, Injectable, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ProjectTypeEnum } from 'src/app/shared/interfaces/project-type.enum';
import { VoiceStatus } from 'src/app/shared/interfaces/voices';
import { SupportMessageStatus, SupportRequestStatus } from '../types/support-request.types';
import { ProjectService } from './project.service';
import { SessionService } from './session.service';
import { AdminSupportRequestService } from './support-request.service';
import { VoicesService } from './voices.service';

/** How many cards, messages and requests wait for the team. The menu shows the numbers. */
@Injectable({
    providedIn: 'root',
})
export class WaitingService {
    private readonly voicesApi = inject(VoicesService);
    private readonly supportApi = inject(AdminSupportRequestService);
    private readonly project = inject(ProjectService);
    private readonly session = inject(SessionService);

    public readonly voices = signal(0);
    public readonly messages = signal(0);
    public readonly requests = signal(0);

    public refresh(): void {
        if (this.project.current() !== ProjectTypeEnum.Wondrvoices) return;

        // The lists say how many rows there are, so one row is enough to ask for.
        const count = (list: Observable<{ total: number }>, into: (total: number) => void) =>
            list.subscribe({ next: ({ total }) => into(total), error: () => undefined });

        count(this.voicesApi.getVoices(1, 1, VoiceStatus.Pending), (total) => this.voices.set(total));
        if (this.session.isHelper()) return;

        count(this.supportApi.listMessages(1, 1, SupportMessageStatus.PENDING_APPROVAL), (total) => this.messages.set(total));
        count(this.supportApi.listRequests(1, 1, SupportRequestStatus.PENDING_APPROVAL), (total) => this.requests.set(total));
    }
}
