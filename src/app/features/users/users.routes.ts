import { Routes } from '@angular/router';

/**
 * «Mi cuenta», montada en `mi-cuenta` de las áreas de cliente, trabajador y administración.
 */
export const ACCOUNT_ROUTES: Routes = [
  {
    path: '',
    title: 'Mi cuenta | ArreglaloYA',
    loadComponent: () =>
      import('./pages/account-page/account-page.component').then((m) => m.AccountPageComponent),
  },
];

/** «Usuarios» del administrador, montada en `/admin/usuarios`. */
export const ADMIN_USERS_ROUTES: Routes = [
  {
    path: '',
    title: 'Usuarios | ArreglaloYA',
    loadComponent: () =>
      import('./pages/admin-users-page/admin-users-page.component').then(
        (m) => m.AdminUsersPageComponent,
      ),
  },
  {
    path: 'nuevo-administrador',
    title: 'Nuevo administrador | ArreglaloYA',
    loadComponent: () =>
      import('./pages/new-administrator-page/new-administrator-page.component').then(
        (m) => m.NewAdministratorPageComponent,
      ),
  },
  {
    path: ':userId',
    title: 'Cuenta | ArreglaloYA',
    loadComponent: () =>
      import('./pages/admin-user-page/admin-user-page.component').then(
        (m) => m.AdminUserPageComponent,
      ),
  },
];
