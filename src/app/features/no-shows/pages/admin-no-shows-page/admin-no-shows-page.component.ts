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
import { NoShowMeasureComponent } from '../../components/no-show-measure/no-show-measure.component';
import {
  NO_SHOW_MEASURE_LABELS,
  NO_SHOW_STATES,
  NO_SHOW_STATE_LABELS,
  NoShowPerson,
  NoShowState,
  isNoShowState,
} from '../../models/no-show.model';
import { NoShowsApiService } from '../../services/no-shows-api.service';

export const NO_SHOWS_PAGE_SIZE = 20;
const LIST_ERROR = 'No se pudieron cargar las inasistencias.';

/**
 * Inasistencias para el administrador (RF-36): reportes de clientes cuyo trabajador no llegó,
 * con el total de cada trabajador (su historial) y el registro de una medida por reporte. Los
 * filtros viven en la URL (`estado`, `trabajador`, `pagina`).
 */
@Component({
  selector: 'app-admin-no-shows-page',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    EmptyStateComponent,
    ErrorAlertComponent,
    LoadingStateComponent,
    PaginatorComponent,
    NoShowMeasureComponent,
  ],
  templateUrl: './admin-no-shows-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', './admin-no-shows-page.component.scss'],
})
export class AdminNoShowsPageComponent {
  private readonly api = inject(NoShowsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly states = NO_SHOW_STATES;
  protected readonly stateLabels = NO_SHOW_STATE_LABELS;
  protected readonly measureLabels = NO_SHOW_MEASURE_LABELS;
  protected readonly timezone = DISPLAY_TIMEZONE;

  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly state = computed((): NoShowState | null => {
    const value = this.query().get('estado');
    return value !== null && isNoShowState(value) ? value : null;
  });
  /** Id de usuario del trabajador cuyo historial se muestra; el backend lo valida. */
  protected readonly worker = computed(() => this.query().get('trabajador'));
  protected readonly page = computed(() => {
    const value = Number(this.query().get('pagina'));
    return Number.isInteger(value) && value >= 1 ? value : 1;
  });

  protected readonly noShows = rxResource({
    params: () => ({ state: this.state(), worker: this.worker(), page: this.page() }),
    stream: ({ params }) =>
      this.api.list({
        state: params.state ?? undefined,
        workerId: params.worker ?? undefined,
        page: params.page,
        limit: NO_SHOWS_PAGE_SIZE,
      }),
  });
  protected readonly meta = computed(() =>
    this.noShows.hasValue() ? this.noShows.value().meta : null,
  );
  protected readonly items = computed(() =>
    this.noShows.hasValue() ? this.noShows.value().data : [],
  );
  protected readonly errorMessage = computed(() => {
    const error = this.noShows.error();
    return error === undefined ? null : apiErrorMessages(error, LIST_ERROR).join(' ');
  });
  /** Nombre del trabajador del historial, tomado de sus reportes. */
  protected readonly workerName = computed(() => {
    const id = this.worker();
    const person = this.items().find((item) => item.worker?.id === id)?.worker;
    return person ? this.name(person) : null;
  });

  protected readonly stateFilter = new FormControl<NoShowState | ''>('', { nonNullable: true });

  constructor() {
    const destroyRef = inject(DestroyRef);
    // La URL manda: el select refleja el filtro sin volver a navegar.
    effect(() => this.stateFilter.setValue(this.state() ?? '', { emitEvent: false }));
    this.stateFilter.valueChanges
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((value) => this.navigate({ estado: value || null, pagina: null }));
  }

  protected name(person: NoShowPerson | null): string {
    return person === null ? 'No disponible' : `${person.firstName} ${person.lastName}`;
  }

  protected showHistory(workerId: string): void {
    this.navigate({ trabajador: workerId, pagina: null });
  }

  protected clearWorker(): void {
    this.navigate({ trabajador: null, pagina: null });
  }

  protected goToPage(page: number): void {
    this.navigate({ pagina: page > 1 ? page : null });
  }

  /** Tras registrar una medida se vuelve a pedir la lista (el filtro puede excluirla). */
  protected onMeasured(): void {
    this.noShows.reload();
  }

  private navigate(queryParams: Params): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }
}