import { CatalogRef } from '../../catalogs/models/catalog.model';
import { WeekDay } from './week-day.model';
import { WorkerProfileStatus } from './worker-profile-status.model';

/**
 * Respuesta de `GET /worker-profile/me/eligibility` (`WorkerEligibility`).
 *
 * - `eligible`: elegibilidad efectiva; `true` solo con cuenta ACTIVO, rol TRABAJADOR y perfil APROBADO.
 * - `status`: estado del perfil; `null` si la cuenta no está activa, no tiene el rol o no tiene perfil.
 * - `message`: texto listo para mostrar al usuario.
 * - `reason`: motivo registrado por el administrador para el estado vigente.
 * - `pendingZoneChangeRequest`: solicitud de cambio de zona `PENDIENTE`, o `null`. Siempre
 *   `null` cuando la cuenta no está activa, no tiene el rol o no tiene perfil.
 * - `canTakeNewWork`: puede asumir trabajos nuevos (ofertar, recibir asignaciones): `eligible` y
 *   sin solicitud de cambio de zona pendiente. `eligible` solo indica el acceso a las funciones
 *   de trabajador (por ejemplo, ver los pedidos disponibles).
 */
export interface WorkerEligibility {
  eligible: boolean;
  status: WorkerProfileStatus | null;
  message: string;
  reason: string | null;
  pendingZoneChangeRequest: PendingZoneChangeSummary | null;
  canTakeNewWork: boolean;
}

/** Solicitud de cambio de zona pendiente, resumida en la elegibilidad (`createdAt` ISO UTC). */
export interface PendingZoneChangeSummary {
  id: string;
  toZone: CatalogRef;
  createdAt: string;
}

/** Horario de atención (`ScheduleView`). `endTime` puede ser `"24:00"`. */
export interface Schedule {
  id: string;
  dayOfWeek: WeekDay;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

/** Requisito pendiente para enviar el perfil a revisión, con su mensaje para el usuario. */
export interface PendingRequirement {
  field: 'phone' | 'specialties' | 'zone' | 'schedules';
  message: string;
}

/**
 * Perfil de trabajador (`WorkerProfileView`). Las fechas son strings ISO 8601 en UTC.
 * `canEdit`, `canSubmit`, `zoneRequiresChange` y `pendingRequirements` los calcula el backend.
 */
export interface WorkerProfile {
  id: string;
  userId: string;
  status: WorkerProfileStatus;
  yearsOfExperience: number;
  description: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  zone: CatalogRef;
  zoneRequiresChange: boolean;
  specialties: CatalogRef[];
  schedules: Schedule[];
  pendingRequirements: PendingRequirement[];
  /** RF-11: fecha de la foto vigente; `null` si no tiene foto. */
  photoUpdatedAt: string | null;
  canEdit: boolean;
  canSubmit: boolean;
}

/** Respuesta de `PUT /worker-profile/me/photo`. */
export interface WorkerPhotoResponse {
  photoUpdatedAt: string;
}

/** Formatos de la foto de perfil que acepta el backend (los detecta por el contenido). */
export const WORKER_PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Horario de atención que se envía (`ScheduleItemDto`). Horas `HH:mm` en 24 horas; el backend
 * admite `"24:00"` solo como fin. `isActive` es opcional (por defecto `true`).
 */
export interface ScheduleItemRequest {
  dayOfWeek: WeekDay;
  startTime: string;
  endTime: string;
  isActive?: boolean;
}

/**
 * Cuerpo de `POST /worker-profile` (`CreateWorkerProfileDto`).
 * `description` y `schedules` se pueden omitir. Nombre, correo, teléfono y estado no van aquí.
 */
export interface CreateWorkerProfileRequest {
  yearsOfExperience: number;
  description?: string;
  zoneId: string;
  categoryIds: string[];
  schedules?: ScheduleItemRequest[];
}

/**
 * Cuerpo de `PATCH /worker-profile/me` (`UpdateWorkerProfileDto`): al menos una propiedad.
 * Solo con el perfil editable (BORRADOR, OBSERVADO, RECHAZADO o SUSPENDIDO); `zoneId` solo puede
 * cambiar en BORRADOR (403 en otro estado).
 * `description: null` (o vacía) borra la descripción.
 */
export interface UpdateWorkerProfileRequest {
  yearsOfExperience?: number;
  description?: string | null;
  zoneId?: string;
}

/** Entrada del historial de estados (`StatusHistoryEntry`). */
export interface WorkerStatusHistoryEntry {
  id: string;
  fromStatus: WorkerProfileStatus | null;
  toStatus: WorkerProfileStatus;
  reason: string | null;
  createdAt: string;
  changedBy: 'TRABAJADOR' | 'ADMINISTRADOR';
}

/** Respuesta de `GET /worker-profile/me/status` (`WorkerStatusView`). */
export interface WorkerStatus {
  status: WorkerProfileStatus;
  statusReason: string | null;
  history: WorkerStatusHistoryEntry[];
}

/**
 * Examen final SI1. Actividad de un servicio del trabajador: sus especialidades son sus servicios
 * y los pedidos de esa categoría publicados en su zona son sus solicitudes. `lastRequestAt` es
 * ISO UTC o `null` si nunca hubo una; `inactive` es `true` sin solicitudes en la ventana.
 */
export interface ServiceActivity {
  categoryId: string;
  categoryName: string;
  categoryActive: boolean;
  requestsInWindow: number;
  lastRequestAt: string | null;
  daysWithoutRequests: number | null;
  inactive: boolean;
  message: string;
}

/**
 * Respuesta de `GET /worker-profile/me/service-inactivity`: los servicios ya vienen ordenados
 * (primero los inactivos). `since` es el inicio de la ventana de `windowDays` días (ISO UTC).
 */
export interface ServiceInactivity {
  windowDays: number;
  since: string;
  zone: { id: string; name: string };
  services: ServiceActivity[];
  totalServices: number;
  inactiveCount: number;
  message: string;
}
