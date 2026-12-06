import { UserStatus } from '../../../core/auth/auth.models';
import { PageQuery } from '../../../core/models/pagination.model';
import { CatalogRef } from '../../catalogs/models/catalog.model';
import { WorkerProfileStatus } from '../../worker-profile/models/worker-profile-status.model';

/** Estados de una solicitud de cambio de zona: literales del enum `ZoneChangeRequestStatus`. */
export const ZONE_CHANGE_REQUEST_STATUSES = [
  'PENDIENTE',
  'APROBADA',
  'RECHAZADA',
  'CANCELADA',
] as const;

export type ZoneChangeRequestStatus = (typeof ZONE_CHANGE_REQUEST_STATUSES)[number];

export const ZONE_CHANGE_STATUS_LABELS: Readonly<Record<ZoneChangeRequestStatus, string>> = {
  PENDIENTE: 'Pendiente',
  APROBADA: 'Aprobada',
  RECHAZADA: 'Rechazada',
  CANCELADA: 'Cancelada',
};

/** Causa de una solicitud CANCELADA: no es una decisión del administrador. */
export type ZoneChangeCancellationCause =
  'SUSPENSION_PERFIL' | 'SUSPENSION_CUENTA' | 'RETIRO_TRABAJADOR';

export const CANCELLATION_CAUSE_LABELS: Readonly<Record<ZoneChangeCancellationCause, string>> = {
  SUSPENSION_PERFIL: 'Se canceló porque el perfil fue suspendido.',
  SUSPENSION_CUENTA: 'Se canceló porque la cuenta fue suspendida.',
  RETIRO_TRABAJADOR: 'La retiró el trabajador.',
};

/**
 * Solicitud de cambio de zona (`ZoneChangeRequestView`). Fechas ISO 8601 en UTC.
 * `decisionComment` siempre está presente en RECHAZADA; `cancellationCause`, solo en CANCELADA.
 */
export interface ZoneChangeRequest {
  id: string;
  status: ZoneChangeRequestStatus;
  reason: string;
  fromZone: CatalogRef;
  toZone: CatalogRef;
  createdAt: string;
  decidedAt: string | null;
  decisionComment: string | null;
  cancellationCause: ZoneChangeCancellationCause | null;
}

export type ZoneChangeBlockerCode =
  | 'PERFIL_EN_BORRADOR'
  | 'ESTADO_NO_PERMITIDO'
  | 'SOLICITUD_PENDIENTE'
  | 'TRABAJO_ACTIVO'
  | 'VERIFICACION_NO_DISPONIBLE';

/** Motivo por el que el trabajador no puede pedir un cambio ahora; `message` viene del backend. */
export interface ZoneChangeBlocker {
  code: ZoneChangeBlockerCode;
  message: string;
}

/** `GET /worker-profile/me/zone` (`ZoneStatusView`). */
export interface ZoneStatus {
  currentZone: CatalogRef;
  /** La zona actual fue desactivada (RF-49): conviene pedir otra. */
  zoneRequiresChange: boolean;
  pendingRequest: ZoneChangeRequest | null;
  canRequestChange: boolean;
  blockers: ZoneChangeBlocker[];
}

/** Cuerpo de `POST /worker-profile/me/zone-change-requests` (`CreateZoneChangeRequestDto`). */
export interface CreateZoneChangeRequestRequest {
  toZoneId: string;
  reason: string;
}

/** `@MinLength(5)` y `@MaxLength(500)` del motivo en `CreateZoneChangeRequestDto`. */
export const ZONE_CHANGE_REASON_MIN_LENGTH = 5;
export const ZONE_CHANGE_REASON_MAX_LENGTH = 500;

/** Solicitud vista por un administrador (`AdminZoneChangeRequestView`). */
export interface AdminZoneChangeRequest extends ZoneChangeRequest {
  worker: {
    userId: string;
    profileId: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    accountStatus: UserStatus;
    profileStatus: WorkerProfileStatus;
    currentZone: CatalogRef;
  };
  decidedBy: { id: string; firstName: string; lastName: string } | null;
}

/** Filtros de `GET /worker-profile/admin/zone-change-requests`. */
export interface AdminZoneChangeRequestQuery extends PageQuery {
  status?: ZoneChangeRequestStatus;
}

export type ZoneChangeDecision = 'APROBADA' | 'RECHAZADA';

/**
 * Cuerpo de `PATCH …/admin/zone-change-requests/:id`. El backend exige el comentario al rechazar
 * (`ZONE_CHANGE_POLICY.rejectionCommentRequired`): el trabajador lo verá como motivo.
 */
export interface DecideZoneChangeRequestRequest {
  decision: ZoneChangeDecision;
  comment?: string;
}

/** `@MaxLength(500)` del comentario de la decisión. */
export const ZONE_DECISION_COMMENT_MAX_LENGTH = 500;
