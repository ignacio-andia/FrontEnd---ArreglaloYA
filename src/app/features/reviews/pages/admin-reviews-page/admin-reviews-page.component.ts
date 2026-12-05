import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { PaginatorComponent } from '../../../../shared/components/paginator/paginator.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import { StarRatingComponent } from '../../components/star-rating/star-rating.component';
import { AUTHOR_ROLE_LABELS, AdminReview } from '../../models/review.model';
import { ReviewsApiService } from '../../services/reviews-api.service';

export const ADMIN_REVIEWS_PAGE_SIZE = 20;
const LIST_ERROR = 'No se pudieron cargar las calificaciones.';
const HIDE_ERROR = 'No se pudo ocultar la calificación. Inténtelo de nuevo.';

/**
 * Moderación de calificaciones (RF-46 A1). El administrador ve todas y puede ocultar las que
 * incumplen las reglas: no se borran, dejan de mostrarse y de contar en el promedio.
 */
@Component({
  selector: 'app-admin-reviews-page',
  imports: [
    DatePipe,
    EmptyStateComponent,
    ErrorAlertComponent,
    LoadingStateComponent,
    PaginatorComponent,
    StarRatingComponent,
  ],
  templateUrl: './admin-reviews-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss'],
})
export class AdminReviewsPageComponent {
  private readonly api = inject(ReviewsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly roleLabels = AUTHOR_ROLE_LABELS;

  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly page = computed(() => {
    const value = Number(this.query().get('pagina'));
    return Number.isInteger(value) && value >= 1 ? value : 1;
  });

  protected readonly reviews = rxResource({
    params: () => this.page(),
    stream: ({ params }) => this.api.listForAdmin(params, ADMIN_REVIEWS_PAGE_SIZE),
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

  /** Calificación que espera confirmar el ocultamiento (segundo clic). */
  protected readonly confirmingId = signal<string | null>(null);
  protected readonly hidingId = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected askToHide(review: AdminReview): void {
    this.notice.set(null);
    this.actionError.set(null);
    this.confirmingId.set(review.id);
  }

  protected cancelHide(): void {
    this.confirmingId.set(null);
  }

  protected hide(review: AdminReview): void {
    if (this.hidingId() !== null) {
      return;
    }
    this.hidingId.set(review.id);
    this.api
      .hide(review.id)
      .pipe(
        finalize(() => {
          this.hidingId.set(null);
          this.confirmingId.set(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.notice.set('La calificación quedó oculta.');
          this.reviews.reload();
        },
        error: (error: unknown) =>
          this.actionError.set(apiErrorMessages(error, HIDE_ERROR).join(' ')),
      });
  }

  protected goToPage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { pagina: page > 1 ? page : null },
      queryParamsHandling: 'merge',
    });
  }
}
