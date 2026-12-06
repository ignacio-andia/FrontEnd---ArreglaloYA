import { Component, computed, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { UnreadNotificationsStore } from '../../services/unread-notifications.store';

/**
 * Campanita del encabezado: enlace a la bandeja del área con el número de avisos sin leer.
 * El número se vuelve a pedir al entrar y en cada cambio de página.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [RouterLink],
  template: `
    <a class="bell" [routerLink]="path()" [attr.aria-label]="label()" [title]="label()">
      <svg class="bell__icon" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"
        />
      </svg>
      @if (unread() > 0) {
        <span class="bell__badge" aria-hidden="true">{{ badge() }}</span>
      }
    </a>
  `,
  styleUrl: './notification-bell.component.scss',
})
export class NotificationBellComponent {
  private readonly store = inject(UnreadNotificationsStore);

  /** Ruta de la bandeja en el área actual, por ejemplo `/cliente/notificaciones`. */
  readonly path = input.required<string>();

  protected readonly unread = this.store.unread;
  /** Más de 99 se muestra como «99+» para que el globo no se deforme. */
  protected readonly badge = computed(() => (this.unread() > 99 ? '99+' : String(this.unread())));
  /** Texto para lectores de pantalla: el globo rojo solo no dice nada a quien no ve. */
  protected readonly label = computed(() => {
    const count = this.unread();
    if (count === 0) {
      return 'Notificaciones';
    }
    return count === 1 ? 'Notificaciones: 1 sin leer' : `Notificaciones: ${count} sin leer`;
  });

  constructor() {
    this.store.refresh();
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.store.refresh());
  }
}