import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import {
  USER_STATUSES,
  USER_STATUS_LABELS,
  UserStatus,
  isUserStatus,
} from '../../../../core/auth/auth.models';
import { ROLE_LABELS, ROLE_NAMES, RoleName, isRoleName } from '../../../../core/models/role.model';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { PaginatorComponent } from '../../../../shared/components/paginator/paginator.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import { ADMIN_USERS_PAGE_SIZE, USER_SEARCH_MAX_LENGTH } from '../../models/admin-users.model';
import { AdminUsersApiService } from '../../services/admin-users-api.service';

const LIST_ERROR = 'No se pudieron cargar las cuentas.';

/**
 * «Usuarios» del administrador (#4): todas las cuentas con búsqueda por nombre, apellido o
 * correo y filtros por rol y estado. Los filtros y la página se guardan en la URL
 * (`?buscar=&rol=&estado=&pagina=`) para poder volver al mismo listado.
 */
@Component({
  selector: 'app-admin-users-page',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    EmptyStateComponent,
    ErrorAlertComponent,
    LoadingStateComponent,
    PaginatorComponent,
  ],
  templateUrl: './admin-users-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', '../admin-users.scss'],
})
export class AdminUsersPageComponent {
  private readonly usersApi = inject(AdminUsersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly roles = ROLE_NAMES;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly statuses = USER_STATUSES;
  protected readonly statusLabels = USER_STATUS_LABELS;
  protected readonly searchMaxLength = USER_SEARCH_MAX_LENGTH;
  protected readonly timezone = DISPLAY_TIMEZONE;

  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly filters = computed(() => {
    const params = this.query();
    const role = params.get('rol') ?? '';
    const status = params.get('estado') ?? '';
    const page = Number(params.get('pagina'));
    return {
      search: (params.get('buscar') ?? '').trim().slice(0, USER_SEARCH_MAX_LENGTH),
      role: isRoleName(role) ? role : null,
      status: isUserStatus(status) ? status : null,
      page: Number.isInteger(page) && page >= 1 ? page : 1,
    };
  });
  protected readonly filtered = computed(() => {
    const { search, role, status } = this.filters();
    return search !== '' || role !== null || status !== null;
  });

  protected readonly users = rxResource({
    params: () => this.filters(),
    stream: ({ params }) =>
      this.usersApi.list({
        search: params.search || undefined,
        role: params.role ?? undefined,
        status: params.status ?? undefined,
        page: params.page,
        limit: ADMIN_USERS_PAGE_SIZE,
      }),
  });
  protected readonly items = computed(() => (this.users.hasValue() ? this.users.value().data : []));
  protected readonly meta = computed(() =>
    this.users.hasValue() ? this.users.value().meta : null,
  );
  protected readonly errorMessage = computed(() => {
    const error = this.users.error();
    return error === undefined ? null : apiErrorMessages(error, LIST_ERROR).join(' ');
  });

  protected readonly form = inject(NonNullableFormBuilder).group({
    search: '',
    role: '' as RoleName | '',
    status: '' as UserStatus | '',
  });

  constructor() {
    // El formulario refleja la URL (por ejemplo, al volver atrás en el navegador).
    effect(() => {
      const { search, role, status } = this.filters();
      this.form.setValue({ search, role: role ?? '', status: status ?? '' }, { emitEvent: false });
    });
  }

  protected apply(): void {
    const { search, role, status } = this.form.getRawValue();
    this.navigate({
      buscar: search.trim() || null,
      rol: role || null,
      estado: status || null,
      pagina: null,
    });
  }

  protected clear(): void {
    this.navigate({ buscar: null, rol: null, estado: null, pagina: null });
  }

  protected goToPage(page: number): void {
    this.navigate({ pagina: page > 1 ? page : null });
  }

  protected roleList(roles: readonly RoleName[]): string {
    return roles.map((role) => ROLE_LABELS[role]).join(', ');
  }

  private navigate(queryParams: Params): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }
}
