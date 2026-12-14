import { CLAIM_STATUS_LABELS } from '../../claims/models/claim.model';
import {
  WORKER_DOCUMENT_TYPE_LABELS,
  isWorkerDocumentType,
} from '../../worker-profile/models/worker-document.model';
import { WORKER_PROFILE_STATUS_LABELS } from '../../worker-profile/models/worker-profile-status.model';
import { AuditLog } from '../models/audit-log.model';

/** Estados que aparecen en los detalles: perfiles, reclamos y solicitudes de cambio de zona. */
const STATUS_LABELS: Readonly<Record<string, string>> = {
  ...WORKER_PROFILE_STATUS_LABELS,
  ...CLAIM_STATUS_LABELS,
  APROBADA: 'Aprobada',
  RECHAZADA: 'Rechazada',
  CANCELADA: 'Cancelada',
  // Cuentas (`USUARIO`); `SUSPENDIDO` ya viene de los estados del perfil.
  ACTIVO: 'Activo',
  INACTIVO: 'Inactivo',
};

const FIELD_LABELS: Readonly<Record<string, string>> = {
  name: 'Nombre',
  description: 'Descripción',
};

/**
 * Campos numéricos de los criterios de recomendación y de los parámetros de negociación
 * (`before`/`after`).
 */
const SETTINGS_LABELS: Readonly<Record<string, string>> = {
  reputationWeight: 'Peso de la reputación (%)',
  completedServicesWeight: 'Peso de los servicios completados (%)',
  availabilityWeight: 'Peso de la disponibilidad (%)',
  reviewsForConfidence: 'Calificaciones neutras',
  completedServicesTarget: 'Servicios para el 100 %',
  availabilityHoursTarget: 'Horas libres para el 100 %',
  offerValidityHours: 'Vigencia de las ofertas (horas)',
  maxRounds: 'Máximo de rondas',
  orderValidityDays: 'Vigencia de los pedidos (días)',
};

const CAUSE_LABELS: Readonly<Record<string, string>> = {
  SUSPENSION_PERFIL: 'suspensión del perfil',
  SUSPENSION_CUENTA: 'suspensión de la cuenta',
};

const text = (value: unknown): string | null => {
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (Array.isArray(value)) return value.map(String).join(', ');
  return typeof value === 'string' && value !== '' ? value : null;
};

const shown = (value: unknown): string | null =>
  typeof value === 'number' ? String(value) : text(value);

const record = (value: unknown): Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const status = (value: unknown): string | null => {
  const literal = text(value);
  return literal === null ? null : (STATUS_LABELS[literal] ?? literal);
};

/**
 * Detalles de una entrada como frases. Solo muestra los datos legibles que documenta el
 * contrato; los identificadores internos se omiten.
 */
export function describeAuditDetails(
  { details }: Pick<AuditLog, 'details'>,
  omitComparedFields = false,
): string[] {
  if (details === null) {
    return [];
  }
  const lines: string[] = [];

  const before = record(details['before']);
  if (typeof details['version'] === 'number') {
    const previous = details['previousVersion'];
    lines.push(
      typeof previous === 'number'
        ? `Versión: ${previous} → ${details['version']}`
        : `Versión: ${details['version']}`,
    );
  }
  const after = record(details['after']);
  // Solo los campos que cambiaron; los criterios y los parámetros, en el orden del formulario.
  const settingsOrder = Object.keys(SETTINGS_LABELS);
  const changes = Object.entries(after)
    .filter(([key, value]) => shown(before[key]) !== shown(value))
    .sort(([a], [b]) => settingsOrder.indexOf(a) - settingsOrder.indexOf(b));
  for (const [key, value] of changes) {
    // La pantalla ya los muestra en la tabla comparativa.
    if (omitComparedFields) continue;
    const label = FIELD_LABELS[key] ?? SETTINGS_LABELS[key] ?? key;
    lines.push(`${label}: ${shown(before[key]) ?? 'sin dato'} → ${shown(value) ?? 'sin dato'}`);
  }

  const from = status(details['from'] ?? details['fromStatus']);
  const to = status(details['to'] ?? details['toStatus']);
  if (to !== null) {
    lines.push(from === null ? `Estado: ${to}` : `Estado: ${from} → ${to}`);
  }

  for (const [key, label] of Object.entries(FIELD_LABELS)) {
    if (omitComparedFields && (key in before || key in after)) continue;
    const value = text(details[key]);
    if (value !== null) {
      lines.push(`${label}: ${value}`);
    }
  }

  const reason = text(details['reason']) ?? text(details['comment']);
  if (reason !== null) {
    lines.push(`Motivo: ${reason}`);
  }
  const cause = text(details['cause']);
  if (cause !== null) {
    lines.push(`Causa: ${CAUSE_LABELS[cause] ?? cause}`);
  }
  if (typeof details['documentCount'] === 'number') {
    lines.push(`Documentos consultados: ${details['documentCount']}`);
  }
  const documentType = text(details['documentType']);
  if (documentType !== null) {
    const label = isWorkerDocumentType(documentType)
      ? WORKER_DOCUMENT_TYPE_LABELS[documentType]
      : documentType;
    lines.push(`Tipo de documento: ${label}`);
  }
  // Moderación de una calificación (RF-44 A1, RF-46 A1).
  const decision = text(details['decision']);
  if (decision !== null) {
    lines.push(`Decisión: ${decision}`);
  }
  if (typeof details['rating'] === 'number') {
    lines.push(`Puntaje: ${details['rating']} de 5`);
  }
  const terms = details['flaggedTerms'];
  if (Array.isArray(terms) && terms.length > 0) {
    lines.push(`Palabras marcadas: ${terms.join(', ')}`);
  }
  const orderId = text(details['orderId']);
  if (orderId !== null) {
    lines.push(`Pedido: ${orderId.slice(0, 8)}`);
  }
  return lines;
}
