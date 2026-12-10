import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import { CLAIM_INFO_ANSWER_MAX_LENGTH } from '../../models/claim-info.model';
import { ClaimInfoApiService } from '../../services/claim-info-api.service';

const LIST_ERROR = 'No se pudieron cargar las preguntas del equipo.';
const ANSWER_ERROR = 'No se pudo enviar la respuesta. Inténtelo de nuevo más tarde.';
const ANSWER_REQUIRED = 'Escriba su respuesta.';

/**
 * RF-38: el cliente o el trabajador ven lo que el equipo les preguntó sobre el reclamo y responden
 * cada pregunta una vez. Plegable: se consulta al abrirlo.
 */
@Component({
  selector: 'app-claim-info-party',
  imports: [DatePipe, ErrorAlertComponent, LoadingStateComponent],
  templateUrl: './claim-info-party.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', '../claim-info.scss'],
})
export class ClaimInfoPartyComponent {
  private readonly api = inject(ClaimInfoApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly orderId = input.required<string>();
  /** Reclamo resuelto: ya no se responde. */
  readonly resolved = input(false);

  protected readonly answerMax = CLAIM_INFO_ANSWER_MAX_LENGTH;
  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly open = signal(false);
  /** Pregunta que se está respondiendo (una a la vez). */
  protected readonly sendingId = signal<string | null>(null);
  protected readonly errors = signal<string[]>([]);

  protected readonly requests = rxResource({
    params: () => (this.open() ? this.orderId() : undefined),
    stream: ({ params }) => this.api.listForOrder(params),
  });
  protected readonly errorMessage = computed(() => {
    const error = this.requests.error();
    return error === undefined ? null : apiErrorMessages(error, LIST_ERROR).join(' ');
  });

  protected toggled(event: Event): void {
    this.open.set((event.target as HTMLDetailsElement).open);
  }

  protected reply(requestId: string, field: HTMLTextAreaElement): void {
    if (this.sendingId() !== null) {
      return;
    }
    const text = field.value.trim();
    if (text === '' || text.length > CLAIM_INFO_ANSWER_MAX_LENGTH) {
      this.errors.set([ANSWER_REQUIRED]);
      return;
    }
    this.sendingId.set(requestId);
    this.errors.set([]);
    this.api
      .answer(this.orderId(), requestId, text)
      .pipe(
        finalize(() => this.sendingId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.requests.reload(),
        error: (error: unknown) => this.errors.set(apiErrorMessages(error, ANSWER_ERROR)),
      });
  }
}