import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiUrl } from '../../../core/http/api-url';
import { page, setupOfferPage } from '../../offers/testing/offers.fixtures';
import { NotificationBellComponent } from '../components/notification-bell/notification-bell.component';
import { AppNotification } from '../models/notification.model';
import { NOTIFICATIONS_ROUTES } from '../notifications.routes';

/** Notificación de prueba con la forma exacta del contrato del backend. */
function notification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'n1',
    type: 'OFERTA_RECIBIDA',
    title: 'Nueva oferta',
    message: 'Recibiste una oferta para tu pedido.',
    resourceType: 'OFERTA',
    resourceId: null,
    readAt: null,
    createdAt: '2026-12-04T14:00:00.000Z',
    ...overrides,
  };
}

const READ_AT = '2026-12-04T16:00:00.000Z';

describe('notifications page (RF-33)', () => {
  let view: Awaited<ReturnType<typeof setupOfferPage>>;

  beforeEach(async () => {
    view = await setupOfferPage(
      [{ path: 'cliente/notificaciones', children: NOTIFICATIONS_ROUTES }],
      'CLIENTE',
    );
  });

  afterEach(() => {
    view.http.verify();
    sessionStorage.clear();
  });

  const list = () => view.request('GET', 'notifications');

  /** Abre la página y responde el contador y la lista. Devuelve los parámetros pedidos. */
  async function open(items = [notification()], unread = 1): Promise<string> {
    await view.visit('/cliente/notificaciones');
    await view.answer('notifications/unread-count', { unread });
    const request = await list();
    request.flush(page(items, items.length, 20));
    await view.render();
    return request.request.params.toString();
  }

  it('asks the first page and marks the unread notifications', async () => {
    const params = await open([
      notification(),
      notification({ id: 'n2', title: 'Pago declarado', readAt: READ_AT }),
    ]);

    expect(params).toBe('page=1&limit=20');
    const items = Array.from(view.root().querySelectorAll('.notification'));
    expect(items).toHaveLength(2);
    expect(items[0].classList).toContain('notification--unread');
    expect(items[0].textContent).toContain('Nueva oferta');
    expect(items[0].textContent).toContain('04/12/2026 10:00');
    expect(items[1].classList).not.toContain('notification--unread');
    expect(items[1].querySelector('.notification__mark')).toBeNull();
  });

    it('links the claim notices for administrators and nothing else (RN-9, RN-10)', async () => {
    await open(
      [
        notification({
          id: 'n1',
          type: 'RECLAMO_VENCIDO',
          title: 'Reclamo vencido',
          resourceType: 'RECLAMO',
          resourceId: 'c1a1b2c3-0000-4000-8000-000000000001',
        }),
        notification({
          id: 'n2',
          type: 'RECLAMO_ASIGNADO',
          title: 'Reclamo asignado',
          resourceType: 'RECLAMO',
          resourceId: 'c1a1b2c3-0000-4000-8000-000000000002',
        }),
        notification({ id: 'n3', type: 'RECLAMO_RESUELTO', resourceType: 'RECLAMO', resourceId: 'x' }),
        notification({ id: 'n4' }),
      ],
      4,
    );

    const links = Array.from(view.root().querySelectorAll('.notification')).map(
      (item) => item.querySelector('a.notification__link')?.getAttribute('href') ?? null,
    );
    expect(links).toEqual([
      '/admin/reclamos/c1a1b2c3-0000-4000-8000-000000000001',
      '/admin/reclamos/c1a1b2c3-0000-4000-8000-000000000002',
      null,
      null,
    ]);
  });
  
  it('takes the worker to the order the client modified (RF-18)', async () => {
    await open(
      [
        notification({
          id: 'n1',
          type: 'PEDIDO_EDITADO',
          title: 'Pedido modificado',
          resourceType: 'PEDIDO',
          resourceId: 'a1a1b2c3-0000-4000-8000-000000000001',
        }),
        notification({ id: 'n2', type: 'PEDIDO_VENCIDO', resourceType: 'PEDIDO', resourceId: 'x' }),
        notification({ id: 'n3', type: 'PEDIDO_EDITADO', resourceType: 'PEDIDO', resourceId: null }),
      ],
      3,
    );

    const links = Array.from(view.root().querySelectorAll('.notification')).map((item) => {
      const link = item.querySelector('a.notification__link');
      return link ? [link.getAttribute('href'), link.textContent?.trim()] : null;
    });
    expect(links).toEqual([
      ['/trabajador/pedidos/a1a1b2c3-0000-4000-8000-000000000001', 'Ver pedido'],
      null,
      null,
    ]);
  });

  it('lets the client answer the claim questions from the notice (RF-38)', async () => {
    await open(
      [
        notification({
          id: 'n1',
          type: 'RECLAMO_INFO_SOLICITADA',
          resourceType: 'PEDIDO',
          resourceId: 'o1',
        }),
        notification({ id: 'n2', type: 'INASISTENCIA_MEDIDA', resourceType: 'PEDIDO', resourceId: 'o2' }),
      ],
      2,
    );

    const links = view.root().querySelectorAll('a.notification__link');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/cliente/mis-pedidos/o1/seguimiento');
    expect(links[0].textContent?.trim()).toBe('Responder');
  });

  it('says when there are no notifications', async () => {
    await open([], 0);

    expect(view.content()).toContain('Todavía no tienes notificaciones.');
  });

  it('filters the unread ones and keeps the filter in the URL', async () => {
    await open();

    await view.click('.notifications__tab:nth-child(2)');
    const filtered = await list();
    expect(filtered.request.params.get('unread')).toBe('true');
    filtered.flush(page([], 0, 20));
    await view.render();

    expect(view.router.url).toContain('filtro=no-leidas');
    expect(view.content()).toContain('No tienes notificaciones sin leer.');
  });

  it('marks one as read and refreshes the list and the counter', async () => {
    await open();

    await view.click('.notification__mark');
    (await view.request('PATCH', 'notifications', 'n1', 'read')).flush(
      notification({ readAt: READ_AT }),
    );
    await view.render();
    (await list()).flush(page([notification({ readAt: READ_AT })], 1, 20));
    await view.answer('notifications/unread-count', { unread: 0 });

    expect(view.element('.notification__mark')).toBeNull();
    expect(view.text('.notifications__tab:nth-child(2)')).toBe('No leídas (0)');
  });

  it('marks all as read and disables the button afterwards', async () => {
    await open([notification(), notification({ id: 'n2' })], 2);

    await view.click('.notifications__toolbar > .offers__secondary');
    (await view.request('PATCH', 'notifications', 'read-all')).flush({ updated: 2 });
    await view.render();
    (await list()).flush(
      page([notification({ readAt: READ_AT }), notification({ id: 'n2', readAt: READ_AT })], 2, 20),
    );
    await view.answer('notifications/unread-count', { unread: 0 });

    const markAll = view.element<HTMLButtonElement>('.notifications__toolbar > .offers__secondary');
    expect(markAll?.disabled).toBe(true);
    expect(view.root().querySelectorAll('.notification--unread')).toHaveLength(0);
  });

  it('shows a load error and retries', async () => {
    await view.visit('/cliente/notificaciones');
    await view.answer('notifications/unread-count', { unread: 0 });
    await view.fail('notifications', 500, 'Fallo del servidor');

    expect(view.element('app-error-alert')).not.toBeNull();

    await view.click('app-error-alert button');
    (await list()).flush(page([notification()], 1, 20));
    await view.render();

    expect(view.root().querySelectorAll('.notification')).toHaveLength(1);
  });
});

describe('notification bell', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.componentRef.setInput('path', '/cliente/notificaciones');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    /** Responde el contador y actualiza la vista. */
    const answer = (unread: number) => {
      http.expectOne(apiUrl('notifications', 'unread-count')).flush({ unread });
      fixture.detectChanges();
    };
    return { http, element, answer };
  }

  it('shows the unread count and links to the inbox of the area', () => {
    const { http, element, answer } = setup();
    answer(3);

    const link = element.querySelector('a');
    expect(link?.getAttribute('href')).toBe('/cliente/notificaciones');
    expect(link?.getAttribute('aria-label')).toBe('Notificaciones: 3 sin leer');
    expect(element.querySelector('.bell__badge')?.textContent?.trim()).toBe('3');
    http.verify();
  });

  it('shows 99+ when there are more than 99', () => {
    const { http, element, answer } = setup();
    answer(150);

    expect(element.querySelector('.bell__badge')?.textContent?.trim()).toBe('99+');
    http.verify();
  });

  it('hides the badge when everything was read', () => {
    const { http, element, answer } = setup();
    answer(0);

    expect(element.querySelector('.bell__badge')).toBeNull();
    expect(element.querySelector('a')?.getAttribute('aria-label')).toBe('Notificaciones');
    http.verify();
  });
});