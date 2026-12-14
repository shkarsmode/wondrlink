import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { map, skip } from 'rxjs';
import { IPost } from 'src/app/shared/interfaces/IPost';
import { PostsService } from 'src/app/shared/services/posts.service';
import { AskService } from '../../kit/ask.component';
import { IconComponent } from '../../kit/icon.component';
import { ListStateComponent } from '../../kit/list-state.component';
import { PagedList, searchHere } from '../../kit/paged-list';
import { PagerComponent } from '../../kit/pager.component';
import { PictureDirective } from '../../kit/picture.directive';
import { RowDirective } from '../../kit/row.directive';
import { SearchComponent } from '../../kit/search.component';
import { StatusComponent } from '../../kit/status.component';
import { PicturePipe, WhenPipe } from '../../kit/text';
import { ToastService } from '../../kit/toasts.component';
import { ProjectService } from '../../services/project.service';
import { nameOf } from '../../services/session.service';
import { WORKSPACES } from '../../workspaces';

@Component({
    selector: 'app-posts',
    standalone: true,
    imports: [
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
        IconComponent,
        ListStateComponent,
        PagerComponent,
        PictureDirective,
        PicturePipe,
        RouterLink,
        RowDirective,
        SearchComponent,
        StatusComponent,
        WhenPipe,
    ],
    templateUrl: './posts.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostsComponent {
    private readonly api = inject(PostsService);
    private readonly project = inject(ProjectService);
    private readonly asks = inject(AskService);
    private readonly toasts = inject(ToastService);
    private readonly router = inject(Router);

    protected readonly nameOf = nameOf;
    protected readonly list = new PagedList<IPost>({
        limit: 20,
        filters: {},
        read: (query) =>
            searchHere(
                query,
                (page, limit) =>
                    this.api
                        .getPosts(limit, page - 1, true, this.project.current())
                        .pipe(map(({ posts, allPostsCount }) => ({ items: posts, total: allPostsCount }))),
                (post) => [post.header, post.subHeader, post.tag, post.user && nameOf(post.user)],
            ),
    });

    private readonly site = computed(() => WORKSPACES.find(({ type }) => type === this.project.current())!.site);

    constructor() {
        // The menu can change the site while this list is on the screen.
        toObservable(this.project.current)
            .pipe(skip(1), takeUntilDestroyed())
            .subscribe(() => this.list.reload());
    }

    protected stateOf(post: IPost): string {
        if (post.hidden) return 'hidden';
        return new Date(post.createdAt) > new Date() ? 'planned' : 'visible';
    }

    protected linkOf(post: IPost): string {
        return `${this.site()}/blogs/${post.id}`;
    }

    protected edit(post: IPost): void {
        void this.router.navigate(['/admin/edit-post', post.id]);
    }

    protected async remove(post: IPost): Promise<void> {
        const isSure = await this.asks.ask({
            title: `Delete "${post.header}"?`,
            text: 'The post disappears from the site at once. It cannot be brought back.',
            yes: 'Delete',
            danger: true,
        });
        if (!isSure) return;

        this.api.deletePostById(post.id!).subscribe({
            next: () => {
                this.list.remove(post.id!);
                this.toasts.done('Post deleted');
            },
            error: (error) => this.toasts.failed('The post was not deleted', error),
        });
    }
}
