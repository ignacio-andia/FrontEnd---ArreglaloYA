import { ROLE_LABELS, isRoleName } from '../../../core/models/role.model';

/** Una fila de la tabla «Valores registrados»: un campo con su valor anterior y posterior. */
export interface AuditChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

/** Campos que guardan `before` y `after` (catálogos, cuentas y criterios de recomendación). */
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
};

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

function display(value: unknown): string {
  if (value === undefined || value === null || value === '') {
    return 'Sin valor';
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

/**
 * Comparación «antes / después» de una entrada de la bitácora (RF-53). Solo incluye los campos
 * que cambiaron; en una creación (`before: null`), los que tienen valor. Los cambios de estado
 * (`fromStatus`/`toStatus`) no se repiten aquí: ya los describe `describeAuditDetails` con sus
 * nombres. Tampoco se muestran identificadores internos.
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
      created ? !isEmpty(after[field]) : display(before[field]) !== display(after[field]),
    )
    .map((field) => ({
      field,
      label: FIELD_LABELS[field] ?? field,
      before: created ? NOT_EXISTING : display(before[field]),
      after: display(after[field]),
    }));
}
