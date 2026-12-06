import { RoleName } from '../../../core/models/role.model';

/**
 * Contratos de las calificaciones (`ReviewsModule` del backend, RF-44 a RF-46).
 * Una calificación por autor y pedido; no se edita ni se borra, solo se oculta.
 */

/** Límites del backend (`review-rules.ts`). */
export const REVIEW_MIN_RATING = 1;
export const REVIEW_MAX_RATING = 5;
export const REVIEW_COMMENT_MAX_LENGTH = 1000;

/** Una calificación (`ReviewView`). */
export interface Review {
  id: string;
  orderId: string;
  /** Quién calificó: el cliente al trabajador o el trabajador al cliente. */
  authorRole: RoleName;
  rating: number;
  comment: string | null;
  createdAt: string;
  /** Oculta por un administrador (RF-46 A1): no cuenta en el promedio. */
  hidden: boolean;
  /** Marcada por lenguaje ofensivo y sin revisar (RF-44 A1). Mientras tanto sigue visible. */
  pendingReview: boolean;
}

/** `GET /orders/:orderId/reviews/mine`: si puedo calificar, por qué no, o lo que ya califiqué. */
export interface MyReviewStatus {
  orderId: string;
  canReview: boolean;
  /** Motivo cuando no puede; null si puede o si ya calificó. */
  reason: string | null;
  alreadyReviewed: boolean;
  review: Review | null;
}

/** Cuerpo de `POST /orders/:orderId/reviews`. El calificado lo decide el backend. */
export interface CreateReviewRequest {
  rating: number;
  comment?: string;
}

/** Vista del administrador (`AdminReviewView`), con los datos de moderación. */
export interface AdminReview extends Review {
  authorId: string;
  targetId: string;
  hiddenAt: string | null;
  hiddenById: string | null;
  /** Palabras ofensivas encontradas al crearla (vacío si no tiene). */
  flaggedTerms: string[];
  flaggedAt: string | null;
  /** Cuándo la revisó un administrador (la mantuvo visible o la ocultó). */
  flagReviewedAt: string | null;
  flagReviewedById: string | null;
}

export const AUTHOR_ROLE_LABELS: Readonly<Partial<Record<RoleName, string>>> = {
  CLIENTE: 'Cliente',
  TRABAJADOR: 'Trabajador',
};
