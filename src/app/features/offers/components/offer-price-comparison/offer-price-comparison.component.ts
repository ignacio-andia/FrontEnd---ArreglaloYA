import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { OfferParty } from '../../models/offer.model';
import { PRICE_POSITION_LABELS, priceComparisonDetail } from '../../models/offer-price.model';
import { OffersApiService } from '../../services/offers-api.service';

const COMPARISON_ERROR = 'No se pudo comparar el precio con el promedio.';

/**
 * Compara el precio de la oferta con el promedio de los servicios acordados de su categoría: por
 * encima, dentro o por debajo. Plegable: se pide al abrirlo, así no agrega consultas a la página.
 */
@Component({
  selector: 'app-offer-price-comparison',
  imports: [ErrorAlertComponent, LoadingStateComponent],
  template: `
    <details class="price" (toggle)="toggled($event)">
      <summary class="price__summary">Comparar el precio con el promedio de la categoría</summary>

      @if (comparison.isLoading() && !comparison.hasValue()) {
        <app-loading-state message="Calculando el promedio…" />
      } @else if (errorMessage(); as message) {
        <app-error-alert [message]="message" (retry)="comparison.reload()" />
      } @else if (comparison.hasValue()) {
        @let current = comparison.value();
        <p class="price__badge" [attr.data-position]="current.position">
          {{ labels[current.position] }}
        </p>
        <p class="price__detail">{{ detail(current) }}</p>
      }
    </details>
  `,
  styles: `
    @use 'tokens';

    .price {
      padding: tokens.$space-4;
      border: 1px solid var(--color-border);
      border-radius: tokens.$radius-lg;
      background-color: var(--color-surface);
    }

    .price__summary {
      cursor: pointer;
      color: var(--color-primary-dark);
      font-weight: tokens.$font-weight-semibold;
    }

    .price__badge {
      display: inline-block;
      margin-top: tokens.$space-3;
      padding: tokens.$space-1 tokens.$space-3;
      border: 1px solid var(--color-primary);
      border-radius: tokens.$radius-lg;
      font-weight: tokens.$font-weight-semibold;
    }

    .price__badge[data-position='POR_ENCIMA'] {
      border-color: var(--color-danger);
      color: var(--color-danger);
    }

    .price__badge[data-position='POR_DEBAJO'] {
      background-color: var(--color-primary-pale);
    }

    .price__badge[data-position='SIN_DATOS'] {
      border-color: var(--color-border);
      color: var(--color-text-secondary);
    }

    .price__detail {
      margin-top: tokens.$space-2;
      color: var(--color-text-secondary);
    }
  `,
})
export class OfferPriceComparisonComponent {
  private readonly offersApi = inject(OffersApiService);

  readonly offerId = input.required<string>();
  /** Quién consulta: el cliente usa sus ofertas recibidas y el trabajador las propias. */
  readonly viewer = input.required<OfferParty>();

  protected readonly open = signal(false);
  protected readonly labels = PRICE_POSITION_LABELS;
  protected readonly detail = priceComparisonDetail;

  /** Sin abrir no hay parámetros y no se pide nada. */
  protected readonly comparison = rxResource({
    params: () => (this.open() ? { offerId: this.offerId(), viewer: this.viewer() } : undefined),
    stream: ({ params }) =>
      params.viewer === 'CLIENTE'
        ? this.offersApi.getReceivedPriceComparison(params.offerId)
        : this.offersApi.getOwnPriceComparison(params.offerId),
  });
  protected readonly errorMessage = computed(() => {
    const error = this.comparison.error();
    return error === undefined ? null : apiErrorMessages(error, COMPARISON_ERROR).join(' ');
  });

  protected toggled(event: Event): void {
    this.open.set((event.target as HTMLDetailsElement).open);
  }
}
