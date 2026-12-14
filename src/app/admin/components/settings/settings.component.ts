import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { PostsService } from 'src/app/shared/services/posts.service';
import { AvatarComponent } from '../../kit/avatar.component';
import { IconComponent } from '../../kit/icon.component';
import { ToastService } from '../../kit/toasts.component';
import { ProjectService } from '../../services/project.service';
import { SessionService } from '../../services/session.service';
import { WaitingService } from '../../services/waiting.service';
import { Workspace, WORKSPACES } from '../../workspaces';

@Component({
    selector: 'app-settings',
    standalone: true,
    imports: [AvatarComponent, IconComponent],
    templateUrl: './settings.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
    private readonly waiting = inject(WaitingService);
    private readonly toasts = inject(ToastService);
    protected readonly project = inject(ProjectService);
    protected readonly session = inject(SessionService);

    protected readonly workspaces = WORKSPACES;
    protected readonly ownPosts = signal<number | null>(null);

    constructor() {
        const id = this.session.user()?.id;
        if (id) inject(PostsService).getCountOfPostsByUserId(id).subscribe({ next: (count) => this.ownPosts.set(count), error: () => undefined });
    }

    protected choose(workspace: Workspace): void {
        if (workspace.type === this.project.current()) return;

        this.project.change(workspace.type);
        this.waiting.refresh();
        this.toasts.done(`The panel now works with ${workspace.name}`);
    }
}
