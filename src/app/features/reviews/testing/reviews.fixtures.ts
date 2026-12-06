import { HttpTestingController } from '@angular/common/http/testing';
import { ORDER_ID } from '../../offers/testing/offers.fixtures';
import { AdminReview, MyReviewStatus, Review } from '../models/review.model';

/**
 * Datos de prueba de las calificaciones, con la forma exacta de los contratos del backend.
 * Solo se importan desde archivos `.spec.ts`.
 */
export function review(overrides: Partial<Review> = {}): Review {
  return {
    id: 'r1',
    orderId: ORDER_ID,
    authorRole: 'CLIENTE',
    rating: 4,
    comment: 'Muy buen trabajo, puntual y ordenado.',
    createdAt: '2026-12-04T14:00:00.000Z',
    hidden: false,
    pendingReview: false,
    ...overrides,
  };
}

export function adminReview(overrides: Partial<AdminReview> = {}): AdminReview {
  return {
    ...review(),
    authorId: 'author-1',
    targetId: 'target-1',
    hiddenAt: null,
    hiddenById: null,
    flaggedTerms: [],
    flaggedAt: null,
    flagReviewedAt: null,
    flagReviewedById: null,
    ...overrides,
  };
}

export function myStatus(overrides: Partial<MyReviewStatus> = {}): MyReviewStatus {
  return {
    orderId: ORDER_ID,
    canReview: true,
    reason: null,
    alreadyReviewed: false,
    review: null,
    ...overrides,
  };
}

/**
 * El panel de calificación pide `GET /orders/:id/reviews/mine` en los pedidos terminados. Las
 * pruebas del seguimiento y del trabajo no tratan de eso: se responde antes de `verify()`.
 */
export function ignoreReviewRequests(http: HttpTestingController): void {
  for (const request of http.match((r) => /\/orders\/[^/]+\/reviews\/mine$/.test(r.url))) {
    // Una consulta que la página canceló al recargar ya no se puede responder.
    if (!request.cancelled) {
      request.flush(myStatus({ canReview: false }));
    }
  }
}
