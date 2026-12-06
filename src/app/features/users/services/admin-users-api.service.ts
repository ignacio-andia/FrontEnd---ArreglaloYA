import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { User, UserStatus } from '../../../core/auth/auth.models';
import { apiUrl } from '../../../core/http/api-url';
import { PaginatedResponse } from '../../../core/models/pagination.model';
import { AdminUsersQuery, CreateAdministratorRequest } from '../models/admin-users.model';
import { UpdateUserStatusRequest } from '../models/user-account.model';

/**
 * Gestión de cuentas del administrador (`/api/users`). La edición de nombre y teléfono usa
 * `UsersApiService.updateUser`, la misma ruta que «Mi cuenta».
 */
@Service()
export class AdminUsersApiService {
  private readonly http = inject(HttpClient);

  /** `GET /users` con búsqueda y filtros; solo envía los que vienen definidos. */
  list(query: AdminUsersQuery): Observable<PaginatedResponse<User>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        params = params.set(key, value as string | number);
      }
    }
    return this.http.get<PaginatedResponse<User>>(apiUrl('users'), { params });
  }

  /** `GET /users/:id`. */
  get(id: string): Observable<User> {
    return this.http.get<User>(apiUrl('users', id));
  }

  /**
   * `PATCH /users/:id/status`. Suspender cancela la solicitud de cambio de zona pendiente
   * (en la misma transacción); 409 si dejaría la plataforma sin administradores activos.
   */
  changeStatus(id: string, status: UserStatus): Observable<User> {
    const body: UpdateUserStatusRequest = { status };
    return this.http.patch<User>(apiUrl('users', id, 'status'), body);
  }

  /** `POST /users/administrators` (RF-04): crea una cuenta de administrador activa. */
  createAdministrator(request: CreateAdministratorRequest): Observable<User> {
    return this.http.post<User>(apiUrl('users', 'administrators'), request);
  }
}
