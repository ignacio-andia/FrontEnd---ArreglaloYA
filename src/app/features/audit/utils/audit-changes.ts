import { formatDate } from '@angular/common';
import { ROLE_LABELS, isRoleName } from '../../../core/models/role.model';
import { DISPLAY_TIMEZONE } from '../../../shared/utils/display-timezone';
import { CLAIM_PRIORITY_LABELS, isClaimPriority } from '../../claims/models/claim.model';

/** Una fila de la tabla «Valores registrados»: un campo con su valor anterior y posterior. */
export interface AuditChange {
  field: string;
  label: string;
  before: string;
  after: string;
  /** Enlace a la cuenta cuando el valor es un usuario (responsable de un reclamo). */
  beforePath?: string;
  afterPath?: string;
}

/**
 * Campos que guardan `before` y `after` (catálogos, cuentas, criterios de recomendación,
 * parámetros de negociación y prioridad de reclamos).
 */
const FIELD_LABELS: Readonly<Record<string, string>> = {
  name: 'Nombre',
  description: 'Descripción',
  isActive: 'Activa',
  firstName: 'Nombre',
  lastName: 'Apellido',
  email: 'Correo electrónico',
  phone: 'Teléfono',
  roles: 'Roles',
  reputationWeight: 'Peso de la reputación (%)',
  completedServicesWeight: 'Peso de los servicios completados (%)',
  availabilityWeight: 'Peso de la disponibilidad (%)',
  reviewsForConfidence: 'Calificaciones neutras',
  completedServicesTarget: 'Servicios para el 100 %',
  availabilityHoursTarget: 'Horas libres para el 100 %',
  offerValidityHours: 'Vigencia de las ofertas (horas)',
  maxRounds: 'Máximo de rondas',
  orderValidityDays: 'Vigencia de los pedidos (días)',
  priority: 'Prioridad',
  assignedToId: 'Responsable',
  dueAt: 'Fecha límite',
};

/** Campos cuyo valor es el id de una cuenta: se muestran como enlace a «Usuarios». */
const ACCOUNT_FIELDS: ReadonlySet<string> = new Set(['assignedToId']);
const DATE_FIELDS: ReadonlySet<string> = new Set(['dueAt']);

/** Orden de las filas. La bitácora se guarda como jsonb, que no conserva el orden de las propiedades. */
const FIELD_ORDER = Object.keys(FIELD_LABELS);

function position(field: string): number {
  const index = FIELD_ORDER.indexOf(field);
  return index === -1 ? FIELD_ORDER.length : index;
}

const NOT_EXISTING = 'No existía';

function object(value: unknown): Readonly<Record<string, unknown>> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function display(value: unknown, field: string): string {
  if (value === undefined || value === null || value === '') {
    return ACCOUNT_FIELDS.has(field) ? 'Sin responsable' : 'Sin valor';
  }
  if (typeof value === 'string' && ACCOUNT_FIELDS.has(field)) {
    return `Cuenta ${value.slice(0, 8)}`;
  }
  if (typeof value === 'string' && DATE_FIELDS.has(field) && !Number.isNaN(Date.parse(value))) {
    return formatDate(value, 'dd/MM/yyyy HH:mm', 'en-US', DISPLAY_TIMEZONE);
  }
  if (typeof value === 'string' && field === 'priority' && isClaimPriority(value)) {
    return CLAIM_PRIORITY_LABELS[value];
  }
  if (typeof value === 'boolean') {
    return value ? 'Sí' : 'No';
  }
  if (Array.isArray(value)) {
    const items = value.map((item) =>
      typeof item === 'string' && isRoleName(item) ? ROLE_LABELS[item] : String(item),
    );
    return items.length > 0 ? items.join(', ') : 'Ninguno';
  }
  return String(value);
}

const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === '';

function accountPath(field: string, value: unknown): string | undefined {
  return ACCOUNT_FIELDS.has(field) && typeof value === 'string' && value !== ''
    ? `/admin/usuarios/${value}`
    : undefined;
}

/**
 * Comparación «antes / después» de una entrada de la bitácora (RF-53). Solo incluye los campos
 * que cambiaron; en una creación (`before: null`), los que tienen valor. Los cambios de estado
 * (`fromStatus`/`toStatus`) no se repiten aquí: ya los describe `describeAuditDetails` con sus
 * nombres. Tampoco se muestran identificadores internos: un responsable se muestra como enlace a
 * su cuenta.
 */
export function auditChanges(details: Readonly<Record<string, unknown>> | null): AuditChange[] {
  if (!details || !('after' in details)) {
    return [];
  }
  const created = details['before'] === null;
  const before = object(details['before']);
  const after = object(details['after']);
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort(
    (a, b) => position(a) - position(b),
  );

  return fields
    .filter((field) =>
      created
        ? !isEmpty(after[field])
        : display(before[field], field) !== display(after[field], field),
    )
    .map((field) => {
      const beforePath = created ? undefined : accountPath(field, before[field]);
      const afterPath = accountPath(field, after[field]);
      return {
        field,
        label: FIELD_LABELS[field] ?? field,
        before: created ? NOT_EXISTING : display(before[field], field),
        after: display(after[field], field),
        ...(beforePath ? { beforePath } : {}),
        ...(afterPath ? { afterPath } : {}),
      };
    });
}
