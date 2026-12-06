import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { apiUrl } from '../../core/http/api-url';
import { ORDER_ID, page, setupOfferPage } from '../offers/testing/offers.fixtures';
import { OfferParty } from '../offers/models/offer.model';
import { OrderStatus } from '../orders/models/order.model';
import { workflow } from '../workflow/testing/workflow.fixtures';
import { OrderRatingComponent } from './components/order-rating/order-rating.component';
import { StarRatingComponent } from './components/star-rating/star-rating.component';
import { ADMIN_REVIEWS_ROUTES, RECEIVED_REVIEWS_ROUTES } from './reviews.routes';
import { adminReview, myStatus, review } from './testing/reviews.fixtures';

const MINE_URL = apiUrl('orders', ORDER_ID, 'reviews', 'mine');
const CREATE_URL = apiUrl('orders', ORDER_ID, 'reviews');

describe('StarRatingComponent', () => {
  function render(value: number, editable = false) {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(StarRatingComponent);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('editable', editable);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the score for screen readers and lights up as many stars', () => {
    const { element } = render(3);

    expect(element.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      'Calificación: 3 de 5',
    );
    expect(element.querySelectorAll('.stars__star--on')).toHaveLength(3);
    expect(element.querySelector('button')).toBeNull();
  });

  it('lets choose the score when editable', () => {
    const { fixture, element } = render(0, true);

    const stars = element.querySelectorAll<HTMLButtonElement>('button[role="radio"]');
    expect(stars).toHaveLength(5);
    stars[3].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe(4);
    expect(stars[3].getAttribute('aria-checked')).toBe('true');
    expect(stars[3].getAttribute('aria-label')).toBe('4 estrellas');
  });
});

describe('OrderRatingComponent', () => {
  function setup(status: OrderStatus = 'TERMINADO', viewer: OfferParty = 'CLIENTE') {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(OrderRatingComponent);
    fixture.componentRef.setInput('workflow', workflow(status));
    fixture.componentRef.setInput('viewer', viewer);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;

    /** Espera la petición indicada, actualizando la vista mientras tanto. */
    function expectRequest(method: string, url: string) {
      return vi.waitFor(() => {
        fixture.detectChanges();
        return http.expectOne((req) => req.method === method && req.url === url);
      });
    }

    /** Deja que se procesen respuestas y efectos pendientes y actualiza la vista. */
    async function render(): Promise<void> {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    }

    return { fixture, http, element, expectRequest, render };
  }

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('does not ask anything while the work is not finished', async () => {
    const { element, render } = setup('EN_EJECUCION');
    await render();

    expect(element.style.display).toBe('none');
  });

  it('shows the reason when the order cannot be rated', async () => {
    const { expectRequest, element, render } = setup();

    (await expectRequest('GET', MINE_URL)).flush(
      myStatus({ canReview: false, reason: 'Las calificaciones no están habilitadas.' }),
    );
    await render();

    expect(element.textContent).toContain('Las calificaciones no están habilitadas.');
    expect(element.querySelector('form')).toBeNull();
  });

  it('asks to choose the stars before sending', async () => {
    const { expectRequest, element, render } = setup();
    (await expectRequest('GET', MINE_URL)).flush(myStatus());
    await render();

    element.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await render();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Elija de 1 a 5');
  });

  it('sends the rating with the comment and then shows it', async () => {
    const { expectRequest, element, render } = setup('CERRADO', 'TRABAJADOR');
    (await expectRequest('GET', MINE_URL)).flush(myStatus());
    await render();
    expect(element.textContent).toContain('Califica al cliente');

    element.querySelectorAll<HTMLButtonElement>('button[role="radio"]')[4].click();
    const box = element.querySelector<HTMLTextAreaElement>('textarea');
    if (box === null) {
      throw new Error('No existe el comentario');
    }
    box.value = '  Cliente amable.  ';
    box.dispatchEvent(new Event('input'));
    element.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();

    const create = await expectRequest('POST', CREATE_URL);
    expect(create.request.body).toEqual({ rating: 5, comment: 'Cliente amable.' });
    create.flush(review({ rating: 5, comment: 'Cliente amable.', authorRole: 'TRABAJADOR' }));
    await render();

    (await expectRequest('GET', MINE_URL)).flush(
      myStatus({
        canReview: false,
        alreadyReviewed: true,
        review: review({ rating: 5, comment: 'Cliente amable.', authorRole: 'TRABAJADOR' }),
      }),
    );
    await render();

    expect(element.textContent).toContain('¡Gracias!');
    expect(element.textContent).toContain('Cliente amable.');
    expect(element.querySelector('form')).toBeNull();
  });

  it('does not send an empty comment', async () => {
    const { expectRequest, element, render } = setup();
    (await expectRequest('GET', MINE_URL)).flush(myStatus());
    await render();

    element.querySelectorAll<HTMLButtonElement>('button[role="radio"]')[2].click();
    element.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();

    const create = await expectRequest('POST', CREATE_URL);
    expect(create.request.body).toEqual({ rating: 3 });
    create.flush(review({ rating: 3, comment: null }));
    await render();
    (await expectRequest('GET', MINE_URL)).flush(
      myStatus({ canReview: false, alreadyReviewed: true, review: review({ rating: 3 }) }),
    );
    await render();
  });
});

describe('received reviews page', () => {
  let view: Awaited<ReturnType<typeof setupOfferPage>>;

  beforeEach(async () => {
    view = await setupOfferPage(
      [{ path: 'trabajador/calificaciones', children: RECEIVED_REVIEWS_ROUTES }],
      'TRABAJADOR',
    );
  });

  afterEach(() => {
    view.http.verify();
    sessionStorage.clear();
  });

  it('lists the reviews received, without the author name', async () => {
    await view.visit('/trabajador/calificaciones');
    const request = await view.request('GET', 'reviews', 'received');
    expect(request.request.params.toString()).toBe('page=1&limit=10');
    request.flush(page([review(), review({ id: 'r2', rating: 2, comment: null })], 2, 10));
    await view.render();

    expect(view.content()).toContain('2 calificaciones recibidas');
    expect(view.content()).toContain('Muy buen trabajo, puntual y ordenado.');
    expect(view.content()).toContain('De un cliente');
    expect(view.root().querySelectorAll('app-star-rating')).toHaveLength(2);
  });

  it('says when there are none yet', async () => {
    await view.visit('/trabajador/calificaciones');
    (await view.request('GET', 'reviews', 'received')).flush(page([], 0, 10));
    await view.render();

    expect(view.content()).toContain('Todavía no recibiste calificaciones.');
  });
});

describe('admin reviews moderation (RF-46 A1)', () => {
  let view: Awaited<ReturnType<typeof setupOfferPage>>;

  beforeEach(async () => {
    view = await setupOfferPage(
      [{ path: 'admin/calificaciones', children: ADMIN_REVIEWS_ROUTES }],
      'ADMINISTRADOR',
    );
  });

  afterEach(() => {
    view.http.verify();
    sessionStorage.clear();
  });

  async function open(items = [adminReview()]): Promise<void> {
    await view.visit('/admin/calificaciones');
    (await view.request('GET', 'admin', 'reviews')).flush(page(items, items.length, 20));
    await view.render();
  }

  it('hides a review only after confirming', async () => {
    await open();

    await view.click('li .offers__secondary');
    expect(view.content()).toContain('¿Ocultar esta calificación?');

    await view.click('li .offers__primary');
    (await view.request('PATCH', 'admin', 'reviews', 'r1', 'hide')).flush(
      adminReview({ hidden: true, hiddenAt: '2026-12-04T18:00:00.000Z', hiddenById: 'admin' }),
    );
    await view.render();
    (await view.request('GET', 'admin', 'reviews')).flush(
      page([adminReview({ hidden: true, hiddenAt: '2026-12-04T18:00:00.000Z' })], 1, 20),
    );
    await view.render();

    expect(view.content()).toContain('La calificación quedó oculta.');
    expect(view.content()).toContain('Oculta');
    expect(view.root().querySelector('li .offers__secondary')).toBeNull();
  });

  it('cancels without asking the backend', async () => {
    await open();

    await view.click('li .offers__secondary');
    await view.click('li .offers__actions .offers__secondary');

    expect(view.content()).not.toContain('¿Ocultar esta calificación?');
  });
});

describe('admin reviews: offensive language (RF-44 A1)', () => {
  let view: Awaited<ReturnType<typeof setupOfferPage>>;

  const flagged = adminReview({
    comment: 'Es un tarado, no vuelvo a llamarlo.',
    pendingReview: true,
    flaggedTerms: ['tarado'],
    flaggedAt: '2026-12-04T14:00:00.000Z',
  });
  const reviewed = adminReview({
    ...flagged,
    pendingReview: false,
    flagReviewedAt: '2026-12-04T18:00:00.000Z',
    flagReviewedById: 'admin',
  });

  beforeEach(async () => {
    view = await setupOfferPage(
      [{ path: 'admin/calificaciones', children: ADMIN_REVIEWS_ROUTES }],
      'ADMINISTRADOR',
    );
  });

  afterEach(() => {
    view.http.verify();
    sessionStorage.clear();
  });

  async function open(items = [flagged]): Promise<void> {
    await view.visit('/admin/calificaciones');
    (await view.request('GET', 'admin', 'reviews')).flush(page(items, items.length, 20));
    await view.render();
  }

  it('shows the flagged words and keeps the review visible only after confirming', async () => {
    await open();
    expect(view.content()).toContain('Marcada por lenguaje ofensivo: tarado.');

    await view.click('li .offers__actions .offers__primary');
    expect(view.content()).toContain('¿Mantener visible esta calificación?');

    await view.click('li .offers__actions .offers__primary');
    (await view.request('PATCH', 'admin', 'reviews', 'r1', 'keep')).flush(reviewed);
    await view.render();
    (await view.request('GET', 'admin', 'reviews')).flush(page([reviewed], 1, 20));
    await view.render();

    expect(view.content()).toContain(
      'La calificación se mantiene visible y salió de las pendientes.',
    );
    expect(view.content()).toContain(
      'Tenía lenguaje ofensivo (tarado) · revisada el 04/12/2026 14:00',
    );
    expect(view.root().querySelector('li .offers__primary')).toBeNull();
    expect(view.text('li .offers__secondary')).toBe('Ocultar');
  });

  it('cancels keeping it visible without asking the backend', async () => {
    await open();

    await view.click('li .offers__actions .offers__primary');
    await view.click('li .offers__actions .offers__secondary');

    expect(view.content()).not.toContain('¿Mantener visible esta calificación?');
    expect(view.text('li .offers__primary')).toBe('Mantener visible');
  });

  it('shows why it failed and reloads, e.g. if it was hidden in the meantime', async () => {
    await open();

    await view.click('li .offers__actions .offers__primary');
    await view.click('li .offers__actions .offers__primary');
    await view.fail(
      'admin/reviews/r1/keep',
      409,
      'La calificación ya está oculta: no se puede mantener visible.',
      'PATCH',
    );
    (await view.request('GET', 'admin', 'reviews')).flush(
      page([adminReview({ ...flagged, pendingReview: false, hidden: true })], 1, 20),
    );
    await view.render();

    expect(view.content()).toContain(
      'La calificación ya está oculta: no se puede mantener visible.',
    );
    expect(view.content()).toContain('Oculta');
  });

  it('filters the flagged ones pending a decision and keeps the filter in the URL', async () => {
    await view.visit('/admin/calificaciones?vista=por-revisar');
    const pending = await view.request('GET', 'admin', 'reviews');
    expect(pending.request.params.toString()).toBe('page=1&limit=20&pendingReview=true');
    pending.flush(page([], 0, 20));
    await view.render();

    expect(view.content()).toContain('No hay calificaciones marcadas sin revisar.');
    expect(view.element<HTMLSelectElement>('#admin-reviews-view')?.value).toBe('por-revisar');

    await view.type('#admin-reviews-view', '');
    const all = await view.request('GET', 'admin', 'reviews');
    expect(all.request.params.toString()).toBe('page=1&limit=20');
    all.flush(page([adminReview()], 1, 20));
    await view.render();

    expect(view.router.url).toBe('/admin/calificaciones');
    expect(view.root().querySelector('li .offers__primary')).toBeNull();
  });
});
