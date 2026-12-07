import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../../core/http/api-url';
import { PaginatedResponse } from '../../../core/models/pagination.model';
import { NoShowAdmin, NoShowsQuery, RecordNoShowMeasureRequest } from '../models/no-show.model';

/** Inasistencias para el administrador (RF-36). */
@Service()
export class NoShowsApiService {
  private readonly http = inject(HttpClient);

  /** `GET /admin/no-shows`: de la más reciente a la más antigua. Solo filtros con valor. */
  list(query: NoShowsQuery): Observable<PaginatedResponse<NoShowAdmin>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, value);
      }
    }
    return this.http.get<PaginatedResponse<NoShowAdmin>>(apiUrl('admin', 'no-shows'), { params });
  }

  /** `POST /admin/no-shows/:reportId/measure`: una medida por reporte (409 si ya tiene). */
  recordMeasure(reportId: string, request: RecordNoShowMeasureRequest): Observable<NoShowAdmin> {
    return this.http.post<NoShowAdmin>(apiUrl('admin', 'no-shows', reportId, 'measure'), request);
  }
}