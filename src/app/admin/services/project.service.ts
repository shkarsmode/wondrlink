import { inject, Injectable, signal } from '@angular/core';
import { ProjectTypeEnum } from 'src/app/shared/interfaces/project-type.enum';
import { StorageService } from 'src/app/shared/services/storage-service.service';

const STORAGE_KEY = 'projectType';

/** The site the panel works with. It is remembered in this browser. */
@Injectable({
    providedIn: 'root',
})
export class ProjectService {
    private readonly storage = inject(StorageService);
    private readonly project = signal(
        this.storage.get(STORAGE_KEY) === ProjectTypeEnum.Wondrvoices ? ProjectTypeEnum.Wondrvoices : ProjectTypeEnum.Wondrlink,
    );

    public readonly current = this.project.asReadonly();

    public change(project: ProjectTypeEnum): void {
        this.project.set(project);
        this.storage.set(STORAGE_KEY, project);
    }
}
