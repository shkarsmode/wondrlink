import { HttpClient } from '@angular/common/http';
import { Inject, Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { IUser } from 'src/app/shared/interfaces/IUser';
import { UserTypeEnum } from '../interfaces/UserTypeEnum';
import { UsersResponseDto } from '../interfaces/UsersResponse.dto';
import { BASE_PATH_API } from './variables';

@Injectable({
    providedIn: 'root',
})
export class UserService {
    public country: Subject<string> = new Subject();

    public moderators: Array<string> = ['will.monlux@gmail.com'];

    private readonly userPath: string = 'users';

    constructor(
        private http: HttpClient,
        @Inject(BASE_PATH_API) private basePathApi: string
    ) {}

    public getUser(): Observable<IUser> {
        return this.http
            .get<IUser>(`${this.basePathApi}/${this.userPath}/my`);
    }

    /** The person gets a letter with a link to choose a password. */
    public addHelper(helper: { name: string; email: string }): Observable<{ id: number; isLetterSent: boolean }> {
        return this.http.post<{ id: number; isLetterSent: boolean }>(
            `${this.basePathApi}/${this.userPath}/helpers`, helper
        );
    }

    public getActiveUsersCount(): Observable<{ count: number }> {
        return this.http.get<{ count: number }>(
            `${this.basePathApi}/${this.userPath}/count-of-approved-users`
        );
    }

    public deleteUserById(userId: number): Observable<{ affected: number }> {
        return this.http.delete<{ affected: number }>(
            `${this.basePathApi}/${this.userPath}/${userId}`
        );
    }

    public getUserWithPagination(
        limit: number,
        page: number,
        type: UserTypeEnum | null = null
    ): Observable<UsersResponseDto> {
        let query = `limit=${limit}&page=${page}`;
        if (type) query += `&type=${type}`;

        return this.http.get<UsersResponseDto>(
            `${this.basePathApi}/${this.userPath}/all?${query}`
        );
    }

    public getUserById(id: number): Observable<IUser> {
        return this.http.get<IUser>(
            `${this.basePathApi}/${this.userPath}/${id}`
        );
    }
}
