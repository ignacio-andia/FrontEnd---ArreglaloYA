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

/** Área de la aplicación donde se lee la bandeja (es la misma página en las tres). */
export type NotificationArea = 'cliente' | 'trabajador' | 'admin';

/** Enlace de una notificación: adónde lleva y con qué texto. */
export interface NotificationLink {
  path: string;
  label: string;
}

/** Avisos de reclamos para administradores (RN-9, RN-10 y RF-38): llevan al reclamo. */
const ADMIN_CLAIM_TYPES: readonly string[] = [
  'RECLAMO_ASIGNADO',
  'RECLAMO_VENCIDO',
  'RECLAMO_INFO_RESPONDIDA',
];

/** El área según la ruta (`cliente/notificaciones`, `/trabajador/...`, `/admin/...`). */
export function areaOf(path: string): NotificationArea | null {
  const first = path.split(/[/?#]/).find((part) => part !== '');
  return first === 'cliente' || first === 'trabajador' || first === 'admin' ? first : null;
}

/** El pedido en cada área: seguimiento del cliente o trabajo asignado del trabajador. */
function orderPath(area: NotificationArea | null, orderId: string): string | null {
  if (area === 'cliente') {
    return `/cliente/mis-pedidos/${orderId}/seguimiento`;
  }
  if (area === 'trabajador') {
    return `/trabajador/trabajos/${orderId}`;
  }
  return null;
}

/**
 * Adónde lleva una notificación, o `null` si se lee solo en la bandeja:
 * - Reclamo asignado, vencido o respondido (administrador): al reclamo.
 * - Pedido modificado (RF-18): el trabajador revisa los cambios del pedido.
 * - Pedido de más información (RF-38): al pedido de la parte, donde responde.
 * - Advertencia por inasistencia (RF-36): al trabajo, solo en el área del trabajador.
 */
export function notificationLink(
  notification: AppNotification,
  area: NotificationArea | null,
): NotificationLink | null {
  const { type, resourceType, resourceId } = notification;
  if (resourceId === null) {
    return null;
  }
  if (resourceType === 'RECLAMO' && ADMIN_CLAIM_TYPES.includes(type)) {
    return { path: `/admin/reclamos/${resourceId}`, label: 'Ver reclamo' };
  }
  if (resourceType === 'PEDIDO' && type === 'PEDIDO_EDITADO') {
    return { path: `/trabajador/pedidos/${resourceId}`, label: 'Ver pedido' };
  }
  if (resourceType === 'PEDIDO' && type === 'RECLAMO_INFO_SOLICITADA') {
    const path = orderPath(area, resourceId);
    return path === null ? null : { path, label: 'Responder' };
  }
  if (resourceType === 'PEDIDO' && type === 'INASISTENCIA_MEDIDA' && area === 'trabajador') {
    return { path: `/trabajador/trabajos/${resourceId}`, label: 'Ver el trabajo' };
  }
  return null;
}