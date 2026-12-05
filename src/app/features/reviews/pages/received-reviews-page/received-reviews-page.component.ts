import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { PaginatorComponent } from '../../../../shared/components/paginator/paginator.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import { StarRatingComponent } from '../../components/star-rating/star-rating.component';
import { AUTHOR_ROLE_LABELS } from '../../models/review.model';
import { ReviewsApiService } from '../../services/reviews-api.service';

export const RECEIVED_REVIEWS_PAGE_SIZE = 10;
const LIST_ERROR = 'No se pudieron cargar sus calificaciones.';

/**
 * Calificaciones que recibió el usuario (RF-44, RF-45), en el área de cliente y en la de
 * trabajador. Solo las visibles: las ocultas por un administrador no se muestran.
 */
@Component({
  selector: 'app-received-reviews-page',
  imports: [
    DatePipe,
    EmptyStateComponent,
    ErrorAlertComponent,
    LoadingStateComponent,
    PaginatorComponent,
    StarRatingComponent,
  ],
  templateUrl: './received-reviews-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss'],
})
export class ReceivedReviewsPageComponent {
  private readonly api = inject(ReviewsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly roleLabels = AUTHOR_ROLE_LABELS;

  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly page = computed(() => {
    const value = Number(this.query().get('pagina'));
    return Number.isInteger(value) && value >= 1 ? value : 1;
  });

  protected readonly reviews = rxResource({
    params: () => this.page(),
    stream: ({ params }) => this.api.received(params, RECEIVED_REVIEWS_PAGE_SIZE),
  });
  protected readonly items = computed(() =>
    this.reviews.hasValue() ? this.reviews.value().data : [],
  );
  protected readonly meta = computed(() =>
    this.reviews.hasValue() ? this.reviews.value().meta : null,
  );
  protected readonly errorMessage = computed(() => {
    const error = this.reviews.error();
    return error === undefined ? null : apiErrorMessages(error, LIST_ERROR).join(' ');
  });

  protected goToPage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { pagina: page > 1 ? page : null },
      queryParamsHandling: 'merge',
    });
  }
}
