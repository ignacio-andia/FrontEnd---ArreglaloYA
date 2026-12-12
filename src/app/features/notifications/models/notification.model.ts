/**
 * Contratos de las notificaciones internas (`NotificationsModule` del backend).
 * Cada usuario ve solo las suyas: el backend toma la identidad del token.
 */

/** A qué tipo de recurso se refiere la notificación (enum `NotificationResourceType`). */
export type NotificationResourceType =
  'PERFIL_TRABAJADOR' | 'SOLICITUD_CAMBIO_ZONA' | 'PEDIDO' | 'OFERTA' | 'RECLAMO' | 'PAGO';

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

/** Tipos que se refieren a un reclamo que gestiona un administrador (RN-9 y RN-10). */
const ADMIN_CLAIM_TYPES: readonly string[] = ['RECLAMO_ASIGNADO', 'RECLAMO_VENCIDO'];

/**
 * Ruta a la que lleva una notificación, o `null` si no tiene enlace. Por ahora los avisos de
 * reclamos para administradores y el de un pedido modificado (RF-18), que lleva al trabajador al
 * pedido para revisar los cambios; el resto se sigue leyendo en la bandeja.
 */
export function notificationLink(notification: AppNotification): string | null {
  if (notification.resourceId === null) {
    return null;
  }
  if (notification.resourceType === 'RECLAMO' && ADMIN_CLAIM_TYPES.includes(notification.type)) {
    return `/admin/reclamos/${notification.resourceId}`;
  }
  if (notification.resourceType === 'PEDIDO' && notification.type === 'PEDIDO_EDITADO') {
    return `/trabajador/pedidos/${notification.resourceId}`;
  }
  return null;
}

/** Texto del enlace de `notificationLink`. */
export function notificationLinkLabel(notification: AppNotification): string {
  return notification.resourceType === 'PEDIDO' ? 'Ver pedido' : 'Ver reclamo';
}
