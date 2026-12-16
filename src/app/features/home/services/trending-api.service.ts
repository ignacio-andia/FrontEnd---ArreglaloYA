import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../../core/http/api-url';

export interface TrendingService {
  categoryId: string;
  name: string;
  /** Pedidos publicados en los últimos 7 días. */
  requests: number;
}

/** `GET /services/trending`: público, devuelve como máximo tres servicios. */
@Service()
export class TrendingApiService {
  private readonly http = inject(HttpClient);

  getTrending(): Observable<TrendingService[]> {
    return this.http.get<TrendingService[]>(apiUrl('services', 'trending'));
  }
}
