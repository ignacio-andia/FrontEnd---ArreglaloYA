import { Routes } from '@angular/router';

/** "Mis calificaciones": se monta en `calificaciones` en el área de cliente y en la de trabajador. */
export const RECEIVED_REVIEWS_ROUTES: Routes = [
  {
    path: '',
    title: 'Mis calificaciones | ArreglaloYA',
    loadComponent: () =>
      import('./pages/received-reviews-page/received-reviews-page.component').then(
        (m) => m.ReceivedReviewsPageComponent,
      ),
  },
];