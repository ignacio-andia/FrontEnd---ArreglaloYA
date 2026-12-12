import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import {
  CLAIM_PRIORITY_LABELS,
  CLAIM_STATUS_LABELS,
  Claim,
  ClaimAssignee,
} from '../../models/claim.model';
import { ClaimsApiService } from '../../services/claims-api.service';

const HISTORY_ERROR = 'No se pudo cargar el historial del reclamo.';

/**
 * Historial de cambios de un reclamo (RN-7): prioridad, responsable, fecha límite y estado, con
 * quién y cuándo. Plegable: se pide al abrirlo y se vuelve a pedir cuando el reclamo cambia (por
 * ejemplo, después de reasignarlo), así siempre muestra lo último.
 */
@Component({
  selector: 'app-claim-history',
  imports: [DatePipe, ErrorAlertComponent, LoadingStateComponent],
  templateUrl: './claim-history.component.html',
  styleUrl: './claim-history.component.scss',
})
export class ClaimHistoryComponent {
  private readonly claimsApi = inject(ClaimsApiService);

  readonly claim = input.required<Claim>();

  protected readonly open = signal(false);
  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly priorityLabels = CLAIM_PRIORITY_LABELS;
  protected readonly statusLabels = CLAIM_STATUS_LABELS;

  /** Sin abrir no hay parámetros y no se pide nada. */
  protected readonly entries = rxResource({
    params: () => (this.open() ? this.claim() : undefined),
    stream: ({ params }) => this.claimsApi.history(params.id),
  });
  protected readonly errorMessage = computed(() => {
    const error = this.entries.error();
    return error === undefined ? null : apiErrorMessages(error, HISTORY_ERROR).join(' ');
  });

  protected toggled(event: Event): void {
    this.open.set((event.target as HTMLDetailsElement).open);
  }

  protected person(value: ClaimAssignee | null): string {
    return value === null ? 'Sin asignar' : `${value.firstName} ${value.lastName}`;
  }
}