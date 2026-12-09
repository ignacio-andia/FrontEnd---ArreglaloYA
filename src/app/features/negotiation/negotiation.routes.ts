import { Routes } from '@angular/router';

/** Parámetros de negociación, en `/admin/negociacion` (rol ADMINISTRADOR). */
export const NEGOTIATION_SETTINGS_ROUTES: Routes = [
  {
    path: '',
    title: 'Parámetros de negociación | ArreglaloYA',
    loadComponent: () =>
      import('./pages/negotiation-settings-page/negotiation-settings-page.component').then(
        (m) => m.NegotiationSettingsPageComponent,
      ),
  },
];
