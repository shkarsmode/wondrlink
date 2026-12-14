import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DrawerComponent } from '../../kit/drawer.component';
import { IconComponent } from '../../kit/icon.component';
import { ListStateComponent } from '../../kit/list-state.component';
import { ListQuery, PagedList, searchHere } from '../../kit/paged-list';
import { PagerComponent } from '../../kit/pager.component';
import { PictureDirective } from '../../kit/picture.directive';
import { RowDirective } from '../../kit/row.directive';
import { SearchComponent } from '../../kit/search.component';
import { saveFile, WhenPipe } from '../../kit/text';
import { ToastService } from '../../kit/toasts.component';
import { FormType, Submission, SubmissionService } from '../../services/submission.service';
import { answer, answersOf, OLD_FORMS, personOf, picturesOf, SITE_FORMS, titleOf } from './forms';

@Component({
    selector: 'app-submissions',
    standalone: true,
    imports: [
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
        DrawerComponent,
        IconComponent,
        ListStateComponent,
        PagerComponent,
        PictureDirective,
        RouterLink,
        RowDirective,
        SearchComponent,
        WhenPipe,
    ],
    templateUrl: './submissions.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmissionsComponent {
    private readonly api = inject(SubmissionService);
    private readonly toasts = inject(ToastService);

    protected readonly siteForms = Object.entries(SITE_FORMS);
    protected readonly oldForms = Object.entries(OLD_FORMS);

    protected readonly list = new PagedList<Submission, { form: string }>({
        limit: 20,
        filters: { form: ['', ...Object.keys(SITE_FORMS), ...Object.keys(OLD_FORMS)] },
        read: (query) => this.read(query),
    });

    protected readonly opened = computed(() => {
        const submission = this.list.opened();

        return submission
            ? { submission, answers: answersOf(submission), pictures: picturesOf(submission), json: JSON.stringify(submission, null, 2) }
            : null;
    });

    protected readonly answer = answer;
    protected readonly personOf = personOf;
    protected readonly titleOf = titleOf;

    /** The organization, when the row does not already begin with it. */
    protected groupOf(submission: Submission): string {
        const group = answer(submission, 'organizationName');
        return group === personOf(submission) ? '' : group;
    }

    protected replyTo(submission: Submission): string {
        return `mailto:${answer(submission, 'email')}?subject=${encodeURIComponent(`WondrVoices: ${titleOf(submission)}`)}`;
    }

    protected async copyEmail(submission: Submission): Promise<void> {
        try {
            await navigator.clipboard.writeText(answer(submission, 'email'));
            this.toasts.done('Email copied');
        } catch {
            this.toasts.failed('The browser did not allow copying');
        }
    }

    protected download(submission: Submission): void {
        saveFile(`submission_${submission.id}.json`, JSON.stringify(submission, null, 2), 'application/json');
    }

    private read(query: ListQuery<{ form: string }>) {
        const { form, page, limit, q } = query;

        // The server knows the old forms by type. A form of the new site is found by its name among the answers,
        // which takes the search of the server, so the words of the person are looked for here.
        if (form in SITE_FORMS) {
            return searchHere(
                query,
                (asked, rows) => this.api.getAll({ page: asked, limit: rows, q: `"form": "${form}"` }),
                (submission) => [titleOf(submission), ...answersOf(submission).map(({ value }) => value)],
            );
        }

        return this.api.getAll({ page, limit, q, formType: (form as FormType) || undefined });
    }
}
