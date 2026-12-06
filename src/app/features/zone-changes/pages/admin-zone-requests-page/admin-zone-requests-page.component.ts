import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { PaginatorComponent } from '../../../../shared/components/paginator/paginator.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import {
  ZONE_CHANGE_REQUEST_STATUSES,
  ZONE_CHANGE_STATUS_LABELS,
  ZoneChangeRequestStatus,
} from '../../models/zone-change.model';
import { ZoneChangesApiService } from '../../services/zone-changes-api.service';

export const ZONE_REQUESTS_PAGE_SIZE = 20;
const ALL = 'TODAS';
const LIST_ERROR = 'No se pudieron cargar las solicitudes de cambio de zona.';

/**
 * Bandeja de solicitudes de cambio de zona (RF-13, CU-13 paso 4). Sin filtro muestra las
 * pendientes; el filtro y la página se guardan en la URL (`?estado=&pagina=`).
 */
@Component({
  selector: 'app-admin-zone-requests-page',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    EmptyStateComponent,
    ErrorAlertComponent,
    LoadingStateComponent,
    PaginatorComponent,
  ],
  templateUrl: './admin-zone-requests-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', './admin-zone-requests-page.component.scss'],
})
export class AdminZoneRequestsPageComponent {
  private readonly zoneApi = inject(ZoneChangesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly all = ALL;
  protected readonly statuses = ZONE_CHANGE_REQUEST_STATUSES;
  protected readonly labels = ZONE_CHANGE_STATUS_LABELS;
  protected readonly timezone = DISPLAY_TIMEZONE;

  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  /** `null` cuando se piden todas. */
  protected readonly status = computed((): ZoneChangeRequestStatus | null => {
    const value = this.query().get('estado');
    if (value === ALL) {
      return null;
    }
    return ZONE_CHANGE_REQUEST_STATUSES.find((status) => status === value) ?? 'PENDIENTE';
  });
  protected readonly page = computed(() => {
    const value = Number(this.query().get('pagina'));
    return Number.isInteger(value) && value >= 1 ? value : 1;
  });

  protected readonly requests = rxResource({
    params: () => ({ status: this.status(), page: this.page() }),
    stream: ({ params }) =>
      this.zoneApi.list({
        status: params.status ?? undefined,
        page: params.page,
        limit: ZONE_REQUESTS_PAGE_SIZE,
      }),
  });
  protected readonly meta = computed(() =>
    this.requests.hasValue() ? this.requests.value().meta : null,
  );
  protected readonly items = computed(() =>
    this.requests.hasValue() ? this.requests.value().data : [],
  );
  protected readonly errorMessage = computed(() => {
    const error = this.requests.error();
    return error === undefined ? null : apiErrorMessages(error, LIST_ERROR).join(' ');
  });

  protected readonly filter = new FormControl<string>('PENDIENTE', { nonNullable: true });

  constructor() {
    effect(() => this.filter.setValue(this.status() ?? ALL, { emitEvent: false }));
    this.filter.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((status) =>
        this.navigate({ estado: status === 'PENDIENTE' ? null : status, pagina: null }),
      );
  }

  protected goToPage(page: number): void {
    this.navigate({ pagina: page > 1 ? page : null });
  }

  protected showFirstPage(): void {
    this.navigate({ pagina: null });
  }

  private navigate(queryParams: Params): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }
}
