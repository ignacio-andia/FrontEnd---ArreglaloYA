import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../../core/http/api-url';
import { PaginatedResponse } from '../../../core/models/pagination.model';
import {
  AdminZoneChangeRequest,
  AdminZoneChangeRequestQuery,
  CreateZoneChangeRequestRequest,
  DecideZoneChangeRequestRequest,
  ZoneChangeRequest,
  ZoneStatus,
} from '../models/zone-change.model';

/**
 * Zona del trabajador y solicitudes de cambio (RF-13, `/api/worker-profile`). Las rutas `me` son
 * del trabajador autenticado; las `admin`, solo de administradores.
 */
@Service()
export class ZoneChangesApiService {
  private readonly http = inject(HttpClient);

  /** `GET me/zone`: zona actual, solicitud pendiente y si puede pedir un cambio (y por qué no). */
  getMyZone(): Observable<ZoneStatus> {
    return this.http.get<ZoneStatus>(apiUrl('worker-profile', 'me', 'zone'));
  }

  /** `GET me/zone-change-requests`: historial propio, de la más reciente a la más antigua. */
  listMine(): Observable<ZoneChangeRequest[]> {
    return this.http.get<ZoneChangeRequest[]>(this.mine());
  }

  /** `POST me/zone-change-requests`: 409 si ya hay una pendiente, hay trabajo activo o es la misma zona. */
  request(body: CreateZoneChangeRequestRequest): Observable<ZoneChangeRequest> {
    return this.http.post<ZoneChangeRequest>(this.mine(), body);
  }

  /** `POST me/zone-change-requests/:id/withdraw`: retira la solicitud pendiente propia. */
  withdraw(requestId: string): Observable<ZoneChangeRequest> {
    return this.http.post<ZoneChangeRequest>(this.mine(requestId, 'withdraw'), {});
  }

  /** `GET admin/zone-change-requests`: de la más reciente a la más antigua. */
  list(query: AdminZoneChangeRequestQuery): Observable<PaginatedResponse<AdminZoneChangeRequest>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        params = params.set(key, value);
      }
    }
    return this.http.get<PaginatedResponse<AdminZoneChangeRequest>>(this.admin(), { params });
  }

  /** `GET admin/zone-change-requests/:id`: 404 si no existe. */
  get(requestId: string): Observable<AdminZoneChangeRequest> {
    return this.http.get<AdminZoneChangeRequest>(this.admin(requestId));
  }

  /** `PATCH admin/zone-change-requests/:id`: 400 sin comentario al rechazar; 409 si ya se resolvió. */
  decide(
    requestId: string,
    request: DecideZoneChangeRequestRequest,
  ): Observable<AdminZoneChangeRequest> {
    const body: DecideZoneChangeRequestRequest = { decision: request.decision };
    if (request.comment !== undefined) {
      body.comment = request.comment;
    }
    return this.http.patch<AdminZoneChangeRequest>(this.admin(requestId), body);
  }

  private mine(...segments: string[]): string {
    return apiUrl('worker-profile', 'me', 'zone-change-requests', ...segments);
  }

  private admin(...segments: string[]): string {
    return apiUrl('worker-profile', 'admin', 'zone-change-requests', ...segments);
  }
}
