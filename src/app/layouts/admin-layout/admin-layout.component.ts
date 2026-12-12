import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NotificationBellComponent } from '../../features/notifications/components/notification-bell/notification-bell.component';
import { NavItem } from '../../shared/components/nav-list/nav-item.model';
import { PanelShellComponent } from '../../shared/components/panel-shell/panel-shell.component';

/** Layout del área de administración (`/admin`). */
@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, PanelShellComponent, NotificationBellComponent],
  template: `
    <app-panel-shell areaLabel="Administración" [navItems]="navItems">
      <app-notification-bell shellActions path="/admin/notificaciones" />
      <router-outlet />
    </app-panel-shell>
  `,
  styleUrl: './admin-layout.component.scss',
})
export class AdminLayoutComponent {
  protected readonly navItems: readonly NavItem[] = [
    { label: 'Resumen', path: '/admin', exact: true },
    { label: 'Reclamos', path: '/admin/reclamos' },
    { label: 'Inasistencias', path: '/admin/inasistencias' },
    { label: 'Verificación de trabajadores', path: '/admin/trabajadores' },
    { label: 'Cambios de zona', path: '/admin/cambios-de-zona' },
    { label: 'Pedidos', path: '/admin/pedidos' },
    { label: 'Categorías', path: '/admin/categorias' },
    { label: 'Zonas', path: '/admin/zonas' },
    { label: 'Usuarios', path: '/admin/usuarios' },
    { label: 'Recomendaciones', path: '/admin/recomendaciones' },
    { label: 'Negociación', path: '/admin/negociacion' },
    { label: 'Calificaciones', path: '/admin/calificaciones' },
    { label: 'Bitácora', path: '/admin/bitacora' },
    { label: 'Reportes', path: '/admin/reportes' },
    { label: 'Notificaciones', path: '/admin/notificaciones' },
    { label: 'Mi cuenta', path: '/admin/mi-cuenta' },
  ];
}