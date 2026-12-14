import { apiUrl } from '../../../core/http/api-url';
import { PageQuery, PaginationMeta } from '../../../core/models/pagination.model';
import { CatalogRef } from '../../catalogs/models/catalog.model';
import { WeekDay } from '../../worker-profile/models/week-day.model';

/** Horario de atención activo. No es una reserva. */
export interface PublicSchedule {
  dayOfWeek: WeekDay;
  startTime: string;
  endTime: string;
}

/** Datos públicos de un trabajador aprobado: sin correo, teléfono ni documentos. */
export interface PublicWorker {
  workerId: string;
  firstName: string;
  lastName: string;
  yearsOfExperience: number;
  description: string | null;
  zone: CatalogRef | null;
  specialties: CatalogRef[];
  /** RF-11 (CU-11 paso 3): horarios de atención activos. */
  schedules: PublicSchedule[];
  /** RF-11: fecha de la foto vigente; `null` si no tiene foto. */
  photoUpdatedAt: string | null;
}

/**
 * RF-11: dirección de la foto pública (`GET /workers/:workerId/photo`, sin token). La fecha va
 * en la dirección para que el navegador muestre la foto nueva cuando cambia. `null` sin foto.
 */
export function workerPhotoUrl(
  worker: Pick<PublicWorker, 'workerId' | 'photoUpdatedAt'>,
): string | null {
  if (worker.photoUpdatedAt === null) {
    return null;
  }
  return `${apiUrl('workers', worker.workerId, 'photo')}?v=${encodeURIComponent(worker.photoUpdatedAt)}`;
}

feature/gonzalo-manjon-perfil-revisado
/** RF-12: qué revisó el equipo antes de publicar el perfil. No incluye documentos. */
export interface ProfileReview {
  title: string;
  detail: string;
}

/** Promedio y cantidad de calificaciones visibles; `average` es `null` si no hay ninguna. */
 main
export interface RatingSummary {
  average: number | null;
  count: number;
  /** RF-36: inasistencias confirmadas por el administrador (advertencia o suspensión). */
  confirmedNoShows?: number;
}

export interface WorkerSearchResult extends PublicWorker {
  rating: RatingSummary;
}

/** Respuesta de `GET /workers/search` (`WorkerSearchPage`). */
export interface WorkerSearchPage {
  data: WorkerSearchResult[];
  meta: PaginationMeta;
  /** Aviso cuando no hay resultados; `null` si hay. */
  message: string | null;
}

export interface WorkerSearchQuery extends PageQuery {
  categoryId: string;
  zoneId: string;
}

/** Opinión visible de un cliente (`PublicOpinionView`). */
export interface PublicOpinion {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  /** Nombre e inicial, por ejemplo «María P.». */
  author: string;
}

/** Respuesta de `GET /workers/:workerId/public-profile` (`PublicWorkerProfileView`). */
export interface PublicWorkerProfile {
  /** La indicación de RF-12 solo llega al ver el perfil, no en la búsqueda. */
  profile: PublicWorker & { review: ProfileReview };
  rating: RatingSummary & { message: string | null };
  /** Hasta 5; el resto se pide paginado. */
  recentOpinions: PublicOpinion[];
}

/**
 * Calificación como texto. Sin calificaciones no se inventa un promedio. Las inasistencias
 * confirmadas (RF-36) se muestran junto a ella, sin cambiar el promedio.
 */
export function ratingLabel({ average, count, confirmedNoShows = 0 }: RatingSummary): string {
  const noun = count === 1 ? 'calificación' : 'calificaciones';
  const base =
    average === null || count === 0
      ? 'Sin calificaciones todavía'
      : `${String(average).replace('.', ',')} de 5 (${count} ${noun})`;
  if (confirmedNoShows === 0) {
    return base;
  }
  const noShows =
    confirmedNoShows === 1
      ? '1 inasistencia confirmada'
      : `${confirmedNoShows} inasistencias confirmadas`;
  return `${base} · ${noShows}`;
}
