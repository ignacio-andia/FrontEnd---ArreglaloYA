import { Component, computed, inject } from '@angular/core';
import { SessionStore } from '../../../../core/auth/session.store';
import { ActionCardComponent } from '../../../../shared/components/action-card/action-card.component';

/** Inicio de administración: accesos a las secciones de gestión. */
@Component({
  selector: 'app-admin-home-page',
  imports: [ActionCardComponent],
  template: `
    <section class="home" aria-labelledby="admin-home-title">
      <header>
        <h1 id="admin-home-title" class="home__title">Hola, {{ firstName() }}</h1>
        <p class="home__intro">Elija la sección que quiere gestionar.</p>
      </header>

      <section class="home__section" aria-labelledby="admin-home-actions-title">
        <h2 id="admin-home-actions-title" class="home__subtitle">Accesos disponibles</h2>
        <ul class="home__grid">
          <li>
            <app-action-card
              heading="Verificación de trabajadores"
              description="Revise perfiles y documentos, y apruebe, observe o suspenda."
              path="/admin/trabajadores"
            />
          </li>
          <li>
            <app-action-card
              heading="Reclamos"
              description="Revise los reclamos de los clientes y registre su decisión."
              path="/admin/reclamos"
            />
          </li>
          <li>
            <app-action-card
              heading="Pedidos"
              description="Consulte los pedidos, sus constancias y su historial."
              path="/admin/pedidos"
            />
          </li>
          <li>
            <app-action-card
              heading="Usuarios"
              description="Busque cuentas, edite sus datos, cambie su estado o cree administradores."
              path="/admin/usuarios"
            />
          </li>
          <li>
            <app-action-card
              heading="Bitácora"
              description="Vea quién hizo cada acción administrativa y cuándo."
              path="/admin/bitacora"
            />
          </li>
          <li>
            <app-action-card
              heading="Reportes"
              description="Genere reportes por fechas y descárguelos en CSV."
              path="/admin/reportes"
            />
          </li>
          <li>
            <app-action-card
              heading="Mi cuenta"
              description="Actualice su nombre y teléfono."
              path="/admin/mi-cuenta"
            />
          </li>
          <li>
            <app-action-card
              heading="Categorías"
              description="Cree, edite o desactive las categorías de servicio."
              path="/admin/categorias"
            />
          </li>
          <li>
            <app-action-card
              heading="Zonas"
              description="Cree, edite o desactive las zonas de atención."
              path="/admin/zonas"
            />
          </li>
          <li>
            <app-action-card
              heading="Negociación"
              description="Defina cuánto dura una oferta y cuántas rondas tiene una negociación."
              path="/admin/negociacion"
            />
          </li>
        </ul>
      </section>
    </section>
  `,
  styleUrl: '../../home-page.scss',
})
export class AdminHomePageComponent {
  private readonly session = inject(SessionStore);

  protected readonly firstName = computed(() => this.session.user()?.firstName ?? '');
}
