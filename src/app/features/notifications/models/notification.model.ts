/**
 * Contratos de las notificaciones internas (`NotificationsModule` del backend).
 * Cada usuario ve solo las suyas: el backend toma la identidad del token.
 */

/** A qué tipo de recurso se refiere la notificación (enum `NotificationResourceType`). */
export type NotificationResourceType =
  | 'PERFIL_TRABAJADOR'
  | 'SOLICITUD_CAMBIO_ZONA'
  | 'PEDIDO'
  | 'OFERTA'
  | 'RECLAMO'
  | 'PAGO';

/** Una notificación tal como la devuelve `GET /notifications`. */
export interface AppNotification {
  id: string;
  /** Tipo del backend (OFERTA_RECIBIDA, PERFIL_APROBADO, ...). Solo informativo aquí. */
  type: string;
  title: string;
  message: string;
  resourceType: NotificationResourceType | null;
  resourceId: string | null;
  /** null = no leída. */
  readAt: string | null;
  createdAt: string;
}

/** Filtros de `GET /notifications`. */
export interface NotificationsQuery {
  /** true: solo no leídas; false: solo leídas; ausente: todas. */
  unread?: boolean;
  page?: number;
  limit?: number;
}