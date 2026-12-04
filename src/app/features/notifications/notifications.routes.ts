import { Routes } from '@angular/router';

/** Bandeja de notificaciones. Se monta en `notificaciones` dentro de cada área privada. */
export const NOTIFICATIONS_ROUTES: Routes = [
  {
    path: '',
    title: 'Notificaciones | ArreglaloYA',
    loadComponent: () =>
      import('./pages/notifications-page/notifications-page.component').then(
        (m) => m.NotificationsPageComponent,
      ),
  },
];