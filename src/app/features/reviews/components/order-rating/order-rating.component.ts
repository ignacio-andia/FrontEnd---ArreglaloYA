import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import { OfferParty } from '../../../offers/models/offer.model';
import { OrderStatus } from '../../../orders/models/order.model';
import { Workflow } from '../../../workflow/models/workflow.model';
import { REVIEW_COMMENT_MAX_LENGTH, REVIEW_MIN_RATING } from '../../models/review.model';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { StarRatingComponent } from '../star-rating/star-rating.component';

const LOAD_ERROR = 'No se pudo consultar la calificación.';
const SEND_ERROR = 'No se pudo enviar la calificación. Inténtelo de nuevo.';

/** Estados en los que el trabajo ya terminó: solo entonces tiene sentido consultar. */
const FINISHED_STATUSES: readonly OrderStatus[] = ['TERMINADO', 'EN_RECLAMO', 'CERRADO'];

/**
 * Calificación de la otra parte del pedido (RF-44, RF-45). El backend decide si se puede
 * calificar y, si no, da el motivo; aquí solo se muestra. Una calificación enviada no se edita.
 */
@Component({
  selector: 'app-order-rating',
  imports: [DatePipe, ErrorAlertComponent, LoadingStateComponent, StarRatingComponent],
  templateUrl: './order-rating.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', './order-rating.component.scss'],
  // Antes de terminar el trabajo no ocupa sitio en la página.
  host: { '[style.display]': "visible() ? null : 'none'" },
})
export class OrderRatingComponent {
  private readonly api = inject(ReviewsApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly workflow = input.required<Workflow>();
  /** Quién mira: define a quién califica (el cliente al trabajador y viceversa). */
  readonly viewer = input.required<OfferParty>();

  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly maxLength = REVIEW_COMMENT_MAX_LENGTH;

  protected readonly visible = computed(() => FINISHED_STATUSES.includes(this.workflow().status));
  protected readonly target = computed(() =>
    this.viewer() === 'CLIENTE' ? 'al trabajador' : 'al cliente',
  );

  /** `undefined` como parámetro = no se consulta (pedido sin terminar). */
  protected readonly mine = rxResource({
    params: () => (this.visible() ? this.workflow().orderId : undefined),
    stream: ({ params }) => this.api.mine(params),
  });
  protected readonly loadError = computed(() => {
    const error = this.mine.error();
    return error === undefined ? null : apiErrorMessages(error, LOAD_ERROR).join(' ');
  });

  // --- Formulario ------------------------------------------------------------
  protected readonly rating = signal(0);
  protected readonly comment = signal('');
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly sent = signal(false);

  protected send(): void {
    if (this.sending()) {
      return;
    }
    if (this.rating() < REVIEW_MIN_RATING) {
      this.sendError.set('Elija de 1 a 5 estrellas.');
      return;
    }
    const comment = this.comment().trim();
    this.sending.set(true);
    this.sendError.set(null);
    this.api
      .create(this.workflow().orderId, {
        rating: this.rating(),
        // Un comentario vacío no se envía.
        ...(comment ? { comment } : {}),
      })
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.sent.set(true);
          this.mine.reload();
        },
        error: (error: unknown) =>
          this.sendError.set(apiErrorMessages(error, SEND_ERROR).join(' ')),
      });
  }
}
