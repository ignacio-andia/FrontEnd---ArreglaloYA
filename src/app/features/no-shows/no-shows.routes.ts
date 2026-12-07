import { Routes } from '@angular/router';

/** Inasistencias, en `/admin/inasistencias` (rol ADMINISTRADOR, como toda el área). */
export const ADMIN_NO_SHOWS_ROUTES: Routes = [
  {
    path: '',
    title: 'Inasistencias | ArreglaloYA',
    loadComponent: () =>
      import('./pages/admin-no-shows-page/admin-no-shows-page.component').then(
        (m) => m.AdminNoShowsPageComponent,
      ),
  },
];