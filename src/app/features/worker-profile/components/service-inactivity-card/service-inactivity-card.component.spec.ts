import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '../../../../core/auth/session.store';
import { apiUrl } from '../../../../core/http/api-url';
import { apiErrorInterceptor } from '../../../../core/interceptors/api-error.interceptor';
import { authInterceptor } from '../../../../core/interceptors/auth.interceptor';
import { ServiceActivity, ServiceInactivity } from '../../models/worker-profile.model';
import { userWithRoles } from '../../testing/worker-profile.fixtures';
import { ServiceInactivityCardComponent } from './service-inactivity-card.component';

const URL = apiUrl('worker-profile', 'me', 'service-inactivity');

const service = (overrides: Partial<ServiceActivity>): ServiceActivity => ({
  categoryId: 'cat',
  categoryName: 'Plomería',
  categoryActive: true,
  requestsInWindow: 0,
  lastRequestAt: null,
  daysWithoutRequests: null,
  inactive: true,
  message: 'Todavía no recibió solicitudes en su zona.',
  ...overrides,
});

const inactivity = (overrides: Partial<ServiceInactivity>): ServiceInactivity => ({
  windowDays: 30,
  since: '2026-11-15T18:00:00.000Z',
  zone: { id: 'zone', name: 'Zona Norte' },
  services: [],
  totalServices: 0,
  inactiveCount: 0,
  message: '',
  ...overrides,
});

describe('ServiceInactivityCardComponent (examen final SI1)', () => {
  let fixture: ComponentFixture<ServiceInactivityCardComponent>;
  let element: HTMLElement;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(SessionStore).setSession({
      accessToken: 'jwt-token',
      tokenType: 'Bearer',
      user: userWithRoles(['CLIENTE', 'TRABAJADOR']),
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ServiceInactivityCardComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.verify();
    sessionStorage.clear();
  });

  async function respond(body: ServiceInactivity): Promise<void> {
    (await vi.waitFor(() => httpTesting.expectOne(URL))).flush(body);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('warns about the services without requests and lists the active ones after them', async () => {
    await respond(
      inactivity({
        services: [
          service({
            categoryId: 'e',
            categoryName: 'Electricidad',
            lastRequestAt: '2026-10-31T15:00:00.000Z',
            daysWithoutRequests: 45,
            message: 'Sin solicitudes en los últimos 30 días: la última fue hace 45 días.',
          }),
          service({
            categoryId: 'p',
            categoryName: 'Plomería',
            requestsInWindow: 2,
            lastRequestAt: '2026-12-10T15:00:00.000Z',
            daysWithoutRequests: 5,
            inactive: false,
            message: '2 solicitudes en los últimos 30 días.',
          }),
        ],
        totalServices: 2,
        inactiveCount: 1,
        message: '1 de sus 2 servicios no recibió solicitudes en los últimos 30 días.',
      }),
    );

    const alert = element.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain(
      '1 de sus 2 servicios no recibió solicitudes en los últimos 30 días.',
    );
    expect(element.textContent).toContain('Zona Zona Norte');
    expect(element.textContent).toContain('desde el 15/11/2026');

    const items = Array.from(element.querySelectorAll('li'));
    expect(items).toHaveLength(2);
    expect(items[0].classList).toContain('inactivity__item--inactive');
    expect(items[0].textContent).toContain('Electricidad');
    expect(items[0].textContent).toContain('Sin solicitudes');
    expect(items[0].textContent).toContain('la última fue hace 45 días');
    expect(items[0].textContent).toContain('Última solicitud: 31/10/2026');
    expect(items[1].classList).not.toContain('inactivity__item--inactive');
    expect(items[1].textContent).toContain('Con solicitudes');
    expect(element.querySelector('a[href="/trabajador/perfil"]')).not.toBeNull();
  });

  it('shows no warning when every service received requests', async () => {
    await respond(
      inactivity({
        services: [service({ inactive: false, requestsInWindow: 1, message: '1 solicitud.' })],
        totalServices: 1,
        message: 'Todos sus servicios recibieron solicitudes en los últimos 30 días.',
      }),
    );

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.textContent).toContain(
      'Todos sus servicios recibieron solicitudes en los últimos 30 días.',
    );
    expect(element.textContent).not.toContain('Revise sus especialidades');
  });

  it('links to the profile when the worker has no specialties', async () => {
    await respond(
      inactivity({
        message: 'Aún no registró especialidades: agregue al menos una en su perfil.',
      }),
    );

    expect(element.querySelectorAll('li')).toHaveLength(0);
    expect(element.textContent).toContain('Aún no registró especialidades');
    const link = element.querySelector('a[href="/trabajador/perfil"]');
    expect(link?.textContent).toContain('Agregar especialidades');
  });

  it('shows the API error and retries', async () => {
    (await vi.waitFor(() => httpTesting.expectOne(URL))).flush(
      { statusCode: 404, message: 'Aún no tiene un perfil de trabajador', error: 'Not Found' },
      { status: 404, statusText: 'Not Found' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.textContent).toContain('Aún no tiene un perfil de trabajador');

    const retry = Array.from(element.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Reintentar'),
    );
    retry?.click();
    fixture.detectChanges();
    await respond(inactivity({ message: 'Aún no registró especialidades.' }));
    expect(element.textContent).toContain('Aún no registró especialidades.');
  });
});
