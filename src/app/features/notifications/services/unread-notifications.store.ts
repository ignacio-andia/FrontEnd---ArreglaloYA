import { Service, inject, signal } from '@angular/core';
import { NotificationsApiService } from './notifications-api.service';

/**
 * Número de notificaciones sin leer, compartido por toda la app. La campanita lo muestra y la
 * página de notificaciones lo vuelve a pedir al marcar avisos como leídos.
 */
@Service()
export class UnreadNotificationsStore {
  private readonly api = inject(NotificationsApiService);

  private readonly count = signal(0);
  /** Solo lectura hacia afuera: nadie más que el store puede cambiar el número. */
  readonly unread = this.count.asReadonly();

  /** Pide el número al backend. Si falla, se deja el valor anterior: la campanita no es crítica. */
  refresh(): void {
    this.api.unreadCount().subscribe({
      next: ({ unread }) => this.count.set(unread),
      error: () => undefined,
    });
  }
}