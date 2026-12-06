import { Routes } from '@angular/router';

/** Solicitudes de cambio de zona (RF-13), en `/admin/cambios-de-zona` (rol ADMINISTRADOR). */
export const ADMIN_ZONE_CHANGES_ROUTES: Routes = [
  {
    path: '',
    title: 'Cambios de zona | ArreglaloYA',
    loadComponent: () =>
      import('./pages/admin-zone-requests-page/admin-zone-requests-page.component').then(
        (m) => m.AdminZoneRequestsPageComponent,
      ),
  },
  {
    path: ':requestId',
    title: 'Solicitud de cambio de zona | ArreglaloYA',
    loadComponent: () =>
      import('./pages/admin-zone-request-page/admin-zone-request-page.component').then(
        (m) => m.AdminZoneRequestPageComponent,
      ),
  },
];
