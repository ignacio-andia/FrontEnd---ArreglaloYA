import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../../core/http/api-url';
import { PaginatedResponse } from '../../../core/models/pagination.model';
import { AdminReview, CreateReviewRequest, MyReviewStatus, Review } from '../models/review.model';

/** Calificaciones mutuas entre cliente y trabajador, y su moderación. */
@Service()
export class ReviewsApiService {
  private readonly http = inject(HttpClient);

  /** Si el usuario puede calificar el pedido, el motivo si no, y su calificación si ya lo hizo. */
  mine(orderId: string): Observable<MyReviewStatus> {
    return this.http.get<MyReviewStatus>(apiUrl('orders', orderId, 'reviews', 'mine'));
  }

  /** Califica a la otra parte del pedido (una sola vez). */
  create(orderId: string, request: CreateReviewRequest): Observable<Review> {
    return this.http.post<Review>(apiUrl('orders', orderId, 'reviews'), request);
  }

  /** Calificaciones visibles que recibió el usuario. */
  received(page: number, limit: number): Observable<PaginatedResponse<Review>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<PaginatedResponse<Review>>(apiUrl('reviews', 'received'), { params });
  }

  /**
   * Todas las calificaciones, para moderar (solo administrador). Con `pendingReview`, solo las
   * marcadas por lenguaje ofensivo que nadie revisó (RF-44 A1), la más antigua primero.
   */
  listForAdmin(
    page: number,
    limit: number,
    pendingReview = false,
  ): Observable<PaginatedResponse<AdminReview>> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (pendingReview) {
      params = params.set('pendingReview', true);
    }
    return this.http.get<PaginatedResponse<AdminReview>>(apiUrl('admin', 'reviews'), { params });
  }

  /** Oculta una opinión (no se borra). Repetirlo no cambia nada. */
  hide(reviewId: string): Observable<AdminReview> {
    return this.http.patch<AdminReview>(apiUrl('admin', 'reviews', reviewId, 'hide'), null);
  }

  /** Mantiene visible una calificación marcada (RF-44 A1). 409 si no está marcada o ya está oculta. */
  keep(reviewId: string): Observable<AdminReview> {
    return this.http.patch<AdminReview>(apiUrl('admin', 'reviews', reviewId, 'keep'), null);
  }
}
