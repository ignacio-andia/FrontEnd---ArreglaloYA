import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../../core/http/api-url';
import { PaginatedResponse } from '../../../core/models/pagination.model';
import { AppNotification, NotificationsQuery } from '../models/notification.model';

/** Bandeja de notificaciones del usuario con sesión (cualquier rol). */
@Service()
export class NotificationsApiService {
  private readonly http = inject(HttpClient);

  /** `GET /notifications`: más recientes primero. Solo se envían los filtros con valor. */
  list(query: NotificationsQuery = {}): Observable<PaginatedResponse<AppNotification>> {
    let params = new HttpParams();
    if (query.unread !== undefined) {
      params = params.set('unread', String(query.unread));
    }
    if (query.page !== undefined) {
      params = params.set('page', query.page);
    }
    if (query.limit !== undefined) {
      params = params.set('limit', query.limit);
    }
    return this.http.get<PaginatedResponse<AppNotification>>(apiUrl('notifications'), { params });
  }

  /** `GET /notifications/unread-count`: para el contador de la campanita. */
  unreadCount(): Observable<{ unread: number }> {
    return this.http.get<{ unread: number }>(apiUrl('notifications', 'unread-count'));
  }

  /** `PATCH /notifications/:id/read`: devuelve la notificación ya marcada. */
  markAsRead(id: string): Observable<AppNotification> {
    return this.http.patch<AppNotification>(apiUrl('notifications', id, 'read'), null);
  }

  /** `PATCH /notifications/read-all`: cuántas se marcaron. */
  markAllAsRead(): Observable<{ updated: number }> {
    return this.http.patch<{ updated: number }>(apiUrl('notifications', 'read-all'), null);
  }
} 