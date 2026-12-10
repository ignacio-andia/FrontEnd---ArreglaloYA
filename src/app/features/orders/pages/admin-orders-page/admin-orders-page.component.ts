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
import { CatalogsApiService } from '../../../catalogs/services/catalogs-api.service';
import { OrderStatusBadgeComponent } from '../../components/order-status-badge/order-status-badge.component';
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  OrderStatus,
  isOrderStatus,
} from '../../models/order.model';
import { OrdersApiService } from '../../services/orders-api.service';

export const ADMIN_ORDERS_PAGE_SIZE = 20;
const LIST_ERROR = 'No se pudieron cargar los pedidos.';
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Una fecha AAAA-MM-DD de la URL, o null si no es válida (la valida también el backend). */
function dateParam(value: string | null): string | null {
  return value !== null && DATE_ONLY.test(value) ? value : null;
}

/**
 * Todos los pedidos para el administrador (#67, RF-50), filtrables por estado, categoría, zona y
 * días de publicación. Los filtros viven en la URL (`estado`, `categoria`, `zona`, `desde`,
 * `hasta`, `pagina`), así se pueden compartir y sobreviven a recargar.
 */
@Component({
  selector: 'app-admin-orders-page',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    EmptyStateComponent,
    ErrorAlertComponent,
    LoadingStateComponent,
    OrderStatusBadgeComponent,
    PaginatorComponent,
  ],
  templateUrl: './admin-orders-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', './admin-orders-page.component.scss'],
})
export class AdminOrdersPageComponent {
  private readonly ordersApi = inject(OrdersApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly statuses = ORDER_STATUSES;
  protected readonly labels = ORDER_STATUS_LABELS;
  protected readonly timezone = DISPLAY_TIMEZONE;

  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly status = computed((): OrderStatus | null => {
    const value = this.query().get('estado');
    return value !== null && isOrderStatus(value) ? value : null;
  });
  /** UUID de categoría y de zona: los valida el backend. */
  protected readonly category = computed(() => this.query().get('categoria'));
  protected readonly zone = computed(() => this.query().get('zona'));
  protected readonly from = computed(() => dateParam(this.query().get('desde')));
  protected readonly to = computed(() => dateParam(this.query().get('hasta')));
  protected readonly page = computed(() => {
    const value = Number(this.query().get('pagina'));
    return Number.isInteger(value) && value >= 1 ? value : 1;
  });

  /** Algún filtro además del estado (RF-50). */
  private readonly moreFilters = computed(
    () =>
      this.category() !== null ||
      this.zone() !== null ||
      this.from() !== null ||
      this.to() !== null,
  );
  protected readonly filtered = computed(() => this.status() !== null || this.moreFilters());
  protected readonly emptyHeading = computed(() => {
    if (this.moreFilters()) {
      return 'No hay pedidos con esos filtros.';
    }
    return this.status() ? 'No hay pedidos con ese estado.' : 'Todavía no hay pedidos.';
  });

  /** Opciones de los filtros: las categorías y zonas activas. */
  protected readonly categories = rxResource({ stream: () => this.catalogsApi.getCategories() });
  protected readonly zones = rxResource({ stream: () => this.catalogsApi.getZones() });
  protected readonly categoryOptions = computed(() =>
    this.categories.hasValue() ? this.categories.value() : [],
  );
  protected readonly zoneOptions = computed(() =>
    this.zones.hasValue() ? this.zones.value() : [],
  );

  protected readonly orders = rxResource({
    params: () => ({
      status: this.status(),
      categoryId: this.category(),
      zoneId: this.zone(),
      from: this.from(),
      to: this.to(),
      page: this.page(),
    }),
    stream: ({ params }) =>
      this.ordersApi.listForAdmin({
        status: params.status ?? undefined,
        categoryId: params.categoryId ?? undefined,
        zoneId: params.zoneId ?? undefined,
        from: params.from ?? undefined,
        to: params.to ?? undefined,
        page: params.page,
        limit: ADMIN_ORDERS_PAGE_SIZE,
      }),
  });
  protected readonly meta = computed(() =>
    this.orders.hasValue() ? this.orders.value().meta : null,
  );
  protected readonly items = computed(() =>
    this.orders.hasValue() ? this.orders.value().data : [],
  );
  protected readonly errorMessage = computed(() => {
    const error = this.orders.error();
    return error === undefined ? null : apiErrorMessages(error, LIST_ERROR).join(' ');
  });

  protected readonly statusFilter = new FormControl<OrderStatus | ''>('', { nonNullable: true });
  protected readonly categoryFilter = new FormControl('', { nonNullable: true });
  protected readonly zoneFilter = new FormControl('', { nonNullable: true });
  protected readonly fromFilter = new FormControl('', { nonNullable: true });
  protected readonly toFilter = new FormControl('', { nonNullable: true });

  constructor() {
    const destroyRef = inject(DestroyRef);
    // La URL manda: los campos reflejan los filtros sin volver a navegar.
    effect(() => {
      this.statusFilter.setValue(this.status() ?? '', { emitEvent: false });
      this.categoryFilter.setValue(this.category() ?? '', { emitEvent: false });
      this.zoneFilter.setValue(this.zone() ?? '', { emitEvent: false });
      this.fromFilter.setValue(this.from() ?? '', { emitEvent: false });
      this.toFilter.setValue(this.to() ?? '', { emitEvent: false });
    });
    // Cambiar un filtro vuelve a la primera página.
    const bind = (control: FormControl<string>, key: string) =>
      control.valueChanges
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe((value) => this.navigate({ [key]: value || null, pagina: null }));
    bind(this.statusFilter as FormControl<string>, 'estado');
    bind(this.categoryFilter, 'categoria');
    bind(this.zoneFilter, 'zona');
    bind(this.fromFilter, 'desde');
    bind(this.toFilter, 'hasta');
  }

  protected goToPage(page: number): void {
    this.navigate({ pagina: page > 1 ? page : null });
  }

  protected clearFilters(): void {
    this.navigate({
      estado: null,
      categoria: null,
      zona: null,
      desde: null,
      hasta: null,
      pagina: null,
    });
  }

  private navigate(queryParams: Params): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }
}