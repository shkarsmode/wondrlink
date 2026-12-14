import { ProjectTypeEnum } from '../shared/interfaces/project-type.enum';

export interface Workspace {
    readonly type: ProjectTypeEnum.Wondrlink | ProjectTypeEnum.Wondrvoices;
    readonly name: string;
    readonly about: string;
    readonly mark: string;
    readonly site: string;
}

/** The two sites the panel looks after. */
export const WORKSPACES: readonly Workspace[] = [
    {
        type: ProjectTypeEnum.Wondrlink,
        name: 'WondrLink',
        about: 'Posts of wondrlink.com and the people who signed up there',
        mark: 'assets/img/logo-large.svg',
        site: 'https://www.wondrlink.com',
    },
    {
        type: ProjectTypeEnum.Wondrvoices,
        name: 'WondrVoices',
        about: 'Cards, requests for support, forms and posts of wondrvoices.com',
        mark: 'assets/img/logo-wondrvoices.svg',
        site: 'https://www.wondrvoices.com',
    },
];
