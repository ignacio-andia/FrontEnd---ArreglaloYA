/** RF-36: medidas del administrador ante una inasistencia. */
export type NoShowMeasure = 'ADVERTENCIA' | 'SUSPENSION' | 'DESESTIMADA';
export const NO_SHOW_MEASURES: readonly NoShowMeasure[] = ['ADVERTENCIA', 'SUSPENSION', 'DESESTIMADA'];
export const NO_SHOW_MEASURE_LABELS: Readonly<Record<NoShowMeasure, string>> = {
  ADVERTENCIA: 'Advertencia',
  SUSPENSION: 'Suspensión del perfil',
  DESESTIMADA: 'Desestimada',
};

/** Filtro del listado: sin medida o ya revisadas. */
export type NoShowState = 'PENDIENTE' | 'CON_MEDIDA';
export const NO_SHOW_STATES: readonly NoShowState[] = ['PENDIENTE', 'CON_MEDIDA'];
export const NO_SHOW_STATE_LABELS: Readonly<Record<NoShowState, string>> = {
  PENDIENTE: 'Sin medida',
  CON_MEDIDA: 'Con medida',
};
export function isNoShowState(value: string): value is NoShowState {
  return (NO_SHOW_STATES as readonly string[]).includes(value);
}

/** La nota también es el motivo de la suspensión. */
export const NO_SHOW_NOTE_MAX_LENGTH = 900;

export interface NoShowPerson {
  id: string;
  firstName: string;
  lastName: string;
}

/** `NoShowAdminView` del backend. */
export interface NoShowAdmin {
  id: string;
  orderId: string;
  description: string | null;
  reportedAt: string;
  worker: NoShowPerson | null;
  client: NoShowPerson | null;
  /** Total de inasistencias del trabajador: su historial. */
  workerNoShows: number;
  measure: NoShowMeasure | null;
  measureNote: string | null;
  measuredAt: string | null;
  measuredBy: NoShowPerson | null;
}

export interface NoShowsQuery {
  state?: NoShowState;
  workerId?: string;
  page: number;
  limit: number;
}

export interface RecordNoShowMeasureRequest {
  measure: NoShowMeasure;
  note: string;
}