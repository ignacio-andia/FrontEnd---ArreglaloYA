import { vi } from 'vitest';
import { User } from '../../../core/auth/auth.models';
import { CLIENT } from '../../orders/testing/order.fixtures';
import { page, setupOfferPage } from '../../offers/testing/offers.fixtures';
import { ADMIN_USERS_ROUTES } from '../users.routes';
import { CREATED_NOTICE } from './admin-user-page/admin-user-page.component';

const OTHER_ID = '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a';

const account = (overrides: Partial<User> = {}): User => ({
  id: OTHER_ID,
  firstName: 'Tomás',
  lastName: 'Quiroga',
  email: 'tomas@example.com',
  phone: '71122334',
  status: 'ACTIVO',
  roles: ['CLIENTE', 'TRABAJADOR'],
  createdAt: '2026-11-20T14:00:00.000Z',
  updatedAt: '2026-11-21T14:00:00.000Z',
  ...overrides,
});

describe('admin users (RF-04, gestión de usuarios)', () => {
  let view: Awaited<ReturnType<typeof setupOfferPage>>;

  beforeEach(async () => {
    view = await setupOfferPage(
      [{ path: 'admin/usuarios', children: ADMIN_USERS_ROUTES }],
      'ADMINISTRADOR',
    );
  });

  afterEach(() => {
    view.http.verify();
    sessionStorage.clear();
  });

  async function clickButton(text: string): Promise<void> {
    const button = Array.from(view.root().querySelectorAll('button')).find(
      (element) => element.textContent?.trim() === text,
    );
    if (button === undefined) {
      throw new Error(`No existe el botón «${text}»`);
    }
    button.click();
    await view.render();
  }

  describe('listado', () => {
    it('lists the accounts with their roles and status', async () => {
      await view.visit('/admin/usuarios');
      const request = await view.request('GET', 'users');
      expect(request.request.params.toString()).toBe('page=1&limit=20');
      request.flush(
        page([account(), account({ id: 'u2', firstName: 'Lucía', status: 'SUSPENDIDO' })], 2, 20),
      );
      await view.render();

      expect(view.content()).toContain('2 cuentas');
      expect(view.content()).toContain('tomas@example.com');
      expect(view.content()).toContain('Cliente, Trabajador');
      expect(view.content()).toContain('Suspendida');
      expect(view.element('.user-row a')?.getAttribute('href')).toBe(`/admin/usuarios/${OTHER_ID}`);
      expect(view.element('a.users__new')?.getAttribute('href')).toBe(
        '/admin/usuarios/nuevo-administrador',
      );
    });

    it('reads the filters from the URL and sends them to the backend', async () => {
      await view.visit('/admin/usuarios?buscar=ana%20perez&rol=TRABAJADOR&estado=SUSPENDIDO');
      const request = await view.request('GET', 'users');
      expect(request.request.params.get('search')).toBe('ana perez');
      expect(request.request.params.get('role')).toBe('TRABAJADOR');
      expect(request.request.params.get('status')).toBe('SUSPENDIDO');
      request.flush(page([], 0, 20));
      await view.render();

      expect(view.content()).toContain('Ninguna cuenta coincide con los filtros.');
      expect(view.element<HTMLInputElement>('#admin-users-search')?.value).toBe('ana perez');
      expect(view.element<HTMLSelectElement>('#admin-users-role')?.value).toBe('TRABAJADOR');
    });

    it('ignores unknown filter values in the URL', async () => {
      await view.visit('/admin/usuarios?rol=SUPERUSUARIO&estado=BORRADO&pagina=-2');
      const request = await view.request('GET', 'users');
      expect(request.request.params.toString()).toBe('page=1&limit=20');
      request.flush(page([], 0, 20));
      await view.render();
    });

    it('applies the form to the URL from the first page, and clears it', async () => {
      await view.visit('/admin/usuarios?pagina=3');
      (await view.request('GET', 'users')).flush(page([account()], 41, 20));
      await view.render();

      await view.type('#admin-users-search', '  quiroga ');
      await view.type('#admin-users-status', 'ACTIVO');
      await clickButton('Aplicar');
      const filtered = await view.request('GET', 'users');
      expect(view.router.url).toBe('/admin/usuarios?buscar=quiroga&estado=ACTIVO');
      expect(filtered.request.params.toString()).toBe(
        'search=quiroga&status=ACTIVO&page=1&limit=20',
      );
      filtered.flush(page([account()], 1, 20));
      await view.render();

      await clickButton('Quitar filtros');
      (await view.request('GET', 'users')).flush(page([account()], 1, 20));
      await view.render();
      expect(view.router.url).toBe('/admin/usuarios');
    });
  });

  describe('detalle de una cuenta', () => {
    async function open(user: User = account()): Promise<void> {
      await view.visit(`/admin/usuarios/${user.id}`);
      (await view.request('GET', 'users', user.id)).flush(user);
      await view.render();
    }

    it('shows the account data', async () => {
      await open();

      for (const text of [
        'Tomás Quiroga',
        'tomas@example.com',
        'Cliente, Trabajador',
        '71122334',
        'Activa',
        'Creada el',
      ]) {
        expect(view.content()).toContain(text);
      }
      expect(view.element<HTMLInputElement>('#user-firstName')?.value).toBe('Tomás');
    });

    it('saves only the changed fields, trimmed, and removes an emptied phone', async () => {
      await open();

      await view.type('#user-lastName', '  Quiroga Rocha ');
      await view.type('#user-phone', '   ');
      await view.click('form.users__form button[type="submit"]');

      const request = await view.request('PATCH', 'users', OTHER_ID);
      expect(request.request.body).toEqual({ lastName: 'Quiroga Rocha', phone: null });
      request.flush(account({ lastName: 'Quiroga Rocha', phone: null }));
      await view.render();

      expect(view.content()).toContain('Los datos se guardaron. El cambio quedó en la bitácora.');
      expect(view.content()).toContain('Sin teléfono');
    });

    it('does not call the backend without changes or with invalid data', async () => {
      await open();

      await view.click('form.users__form button[type="submit"]');
      expect(view.content()).toContain('No hay cambios para guardar.');

      await view.type('#user-firstName', ' ');
      await view.type('#user-phone', '12-34');
      await view.click('form.users__form button[type="submit"]');
      expect(view.content()).toContain('Ingrese el nombre.');
      expect(view.content()).toContain('Ingrese entre 7 y 15 dígitos');
    });

    it('suspends the account only after confirming', async () => {
      await open();
      expect(
        Array.from(view.root().querySelectorAll('.offers__actions button')).map((button) =>
          button.textContent?.trim(),
        ),
      ).toEqual(['Suspender', 'Desactivar']);

      await clickButton('Suspender');
      expect(view.text('.dialog__title')).toBe('¿Suspender la cuenta?');
      expect(view.content()).toContain('solicitud de cambio de zona pendiente, se cancela');

      await view.click('.dialog__confirm');
      const request = await view.request('PATCH', 'users', OTHER_ID, 'status');
      expect(request.request.body).toEqual({ status: 'SUSPENDIDO' });
      request.flush(account({ status: 'SUSPENDIDO' }));
      await view.render();

      expect(view.content()).toContain('La cuenta quedó suspendida.');
      expect(
        Array.from(view.root().querySelectorAll('.offers__actions button')).map((button) =>
          button.textContent?.trim(),
        ),
      ).toEqual(['Reactivar la cuenta', 'Desactivar']);
    });

    it('cancels without asking the backend and shows a conflict from the backend', async () => {
      await open(account({ roles: ['ADMINISTRADOR'] }));

      await clickButton('Desactivar');
      await view.click('.dialog__cancel');

      await clickButton('Desactivar');
      await view.click('.dialog__confirm');
      await view.fail(
        `users/${OTHER_ID}/status`,
        409,
        'No se puede desactivar al único administrador activo',
        'PATCH',
      );

      expect(view.content()).toContain('No se puede desactivar al único administrador activo');
      expect(view.content()).toContain('Activa');
    });

    it('sends the own account to «Mi cuenta» instead of editing it here', async () => {
      await open(account({ id: CLIENT.id, roles: ['ADMINISTRADOR'] }));

      expect(view.content()).toContain('Es su propia cuenta');
      expect(view.element('a[href="/admin/mi-cuenta"]')).not.toBeNull();
      expect(view.element('form.users__form')).toBeNull();
      expect(view.element('.offers__actions button')).toBeNull();
    });
  });

  describe('nuevo administrador (RF-04)', () => {
    /** La página no consulta nada al abrir: se espera a que la ruta perezosa la muestre. */
    async function openForm(): Promise<void> {
      await view.visit('/admin/usuarios/nuevo-administrador');
      await vi.waitFor(async () => {
        await view.render();
        expect(view.element('#new-admin-firstName')).not.toBeNull();
      });
    }

    async function fill(overrides: Record<string, string> = {}): Promise<void> {
      const values: Record<string, string> = {
        firstName: '  Lucía ',
        lastName: 'Rojas',
        email: ' lucia.rojas@example.com ',
        phone: '',
        password: 'Inicial2026',
        confirmPassword: 'Inicial2026',
        ...overrides,
      };
      for (const [field, value] of Object.entries(values)) {
        await view.type(`#new-admin-${field}`, value);
      }
    }

    it('validates the form like the registration, plus the confirmation', async () => {
      await openForm();
      await view.click('form button[type="submit"]');

      for (const text of [
        'Ingrese el nombre.',
        'Ingrese el correo electrónico.',
        'Ingrese una contraseña inicial.',
      ]) {
        expect(view.content()).toContain(text);
      }

      await fill({ password: 'solo-letras', confirmPassword: 'otra' });
      await view.click('form button[type="submit"]');
      expect(view.content()).toContain('Incluya al menos una letra y un número.');
      expect(view.content()).toContain('Las contraseñas no coinciden.');
    });

    it('creates the account and opens it with a notice', async () => {
      await openForm();
      await fill();
      await view.click('form button[type="submit"]');

      const request = await view.request('POST', 'users', 'administrators');
      expect(request.request.body).toEqual({
        firstName: 'Lucía',
        lastName: 'Rojas',
        email: 'lucia.rojas@example.com',
        password: 'Inicial2026',
      });
      const created = account({
        firstName: 'Lucía',
        lastName: 'Rojas',
        email: 'lucia.rojas@example.com',
        roles: ['ADMINISTRADOR'],
      });
      request.flush(created);
      await view.render();

      (await view.request('GET', 'users', created.id)).flush(created);
      await view.render();
      expect(view.router.url).toBe(`/admin/usuarios/${created.id}`);
      expect(view.content()).toContain(CREATED_NOTICE);
      expect(view.content()).toContain('Administrador');
    });

    it('marks the email when it is already registered (409)', async () => {
      await openForm();
      await fill();
      await view.click('form button[type="submit"]');
      await view.fail(
        'users/administrators',
        409,
        'El correo electrónico ya está registrado',
        'POST',
      );

      expect(view.element('#new-admin-email')?.getAttribute('aria-invalid')).toBe('true');
      expect(view.content()).toContain('El correo electrónico ya está registrado');
    });
  });
});
