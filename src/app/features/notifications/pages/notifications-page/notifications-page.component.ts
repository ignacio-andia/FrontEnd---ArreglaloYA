import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { PaginatorComponent } from '../../../../shared/components/paginator/paginator.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import {
  AppNotification,
  NotificationLink,
  areaOf,
  notificationLink,
} from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { UnreadNotificationsStore } from '../../services/unread-notifications.store';

export const NOTIFICATIONS_PAGE_SIZE = 20;
const LIST_ERROR = 'No se pudieron cargar las notificaciones.';
const MARK_ERROR = 'No se pudo marcar la notificación. Inténtelo de nuevo.';

/**
 * Bandeja de notificaciones del usuario con sesión (RF-33), en cualquiera de sus áreas. El filtro
 * y la página viven en la URL (`filtro=no-leidas`, `pagina`). Al marcar avisos como leídos se
 * actualizan la lista y el contador de la campanita.
 */
@Component({
  selector: 'app-notifications-page',
  imports: [
    DatePipe,
    EmptyStateComponent,
    ErrorAlertComponent,
    LoadingStateComponent,
    PaginatorComponent,
    RouterLink,
  ],
  templateUrl: './notifications-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', './notifications-page.component.scss'],
})
export class NotificationsPageComponent {
  private readonly api = inject(NotificationsApiService);
  private readonly store = inject(UnreadNotificationsStore);
  private readonly route = inject(ActivatedRoute);
  /** Cliente, trabajador o administrador: la bandeja es la misma en las tres áreas. */
  private readonly area = areaOf(
    this.route.snapshot.pathFromRoot.flatMap((r) => r.url.map((s) => s.path)).join('/'),
  );

  /** Enlace de cada aviso (o null), según el área donde se lee la bandeja. */
  protected linkOf(notification: AppNotification): NotificationLink | null {
    return notificationLink(notification, this.area);
  }
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly unread = this.store.unread;

  // --- Filtros leídos de la URL -------------------------------------------
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly onlyUnread = computed(() => this.query().get('filtro') === 'no-leidas');
  protected readonly page = computed(() => {
    const value = Number(this.query().get('pagina'));
    return Number.isInteger(value) && value >= 1 ? value : 1;
  });

  // --- Datos -----------------------------------------------------------------
  protected readonly notifications = rxResource({
    params: () => ({ unread: this.onlyUnread() ? true : undefined, page: this.page() }),
    stream: ({ params }) =>
      this.api.list({ unread: params.unread, page: params.page, limit: NOTIFICATIONS_PAGE_SIZE }),
  });
  protected readonly items = computed(() =>
    this.notifications.hasValue() ? this.notifications.value().data : [],
  );
  protected readonly meta = computed(() =>
    this.notifications.hasValue() ? this.notifications.value().meta : null,
  );
  protected readonly errorMessage = computed(() => {
    const error = this.notifications.error();
    return error === undefined ? null : apiErrorMessages(error, LIST_ERROR).join(' ');
  });

  // --- Estado de las acciones ---------------------------------------------
  /** Id de la notificación que se está marcando, para deshabilitar solo su botón. */
  protected readonly markingId = signal<string | null>(null);
  protected readonly markingAll = signal(false);
  protected readonly actionError = signal<string | null>(null);

  constructor() {
    // Si se entra directo a la página, el contador también queda al día.
    this.store.refresh();
  }

  protected showAll(): void {
    this.navigate({ filtro: null, pagina: null });
  }

  protected showUnread(): void {
    this.navigate({ filtro: 'no-leidas', pagina: null });
  }

  protected goToPage(page: number): void {
    this.navigate({ pagina: page > 1 ? page : null });
  }

  protected markAsRead(notification: AppNotification): void {
    if (notification.readAt !== null || this.markingId() !== null) {
      return;
    }
    this.markingId.set(notification.id);
    this.actionError.set(null);
    this.api
      .markAsRead(notification.id)
      .pipe(
        finalize(() => this.markingId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.afterChange(),
        error: (error: unknown) => this.actionError.set(apiErrorMessages(error, MARK_ERROR).join(' ')),
      });
  }

  protected markAllAsRead(): void {
    if (this.markingAll()) {
      return;
    }
    this.markingAll.set(true);
    this.actionError.set(null);
    this.api
      .markAllAsRead()
      .pipe(
        finalize(() => this.markingAll.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.afterChange(),
        error: (error: unknown) => this.actionError.set(apiErrorMessages(error, MARK_ERROR).join(' ')),
      });
  }

  /** Después de marcar: se recarga la lista y se actualiza la campanita. */
  private afterChange(): void {
    this.notifications.reload();
    this.store.refresh();
  }

  private navigate(queryParams: Params): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }
}