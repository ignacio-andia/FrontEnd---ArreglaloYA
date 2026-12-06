import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiUrl } from '../../core/http/api-url';
import { apiErrorInterceptor } from '../../core/interceptors/api-error.interceptor';
import { WorkerZonePanelComponent } from './components/worker-zone-panel/worker-zone-panel.component';
import { ZoneRequestDecisionComponent } from './components/zone-request-decision/zone-request-decision.component';
import { AdminZoneChangeRequest, ZoneChangeRequest, ZoneStatus } from './models/zone-change.model';
import { AdminZoneRequestsPageComponent } from './pages/admin-zone-requests-page/admin-zone-requests-page.component';
import { ZoneChangesApiService } from './services/zone-changes-api.service';

const MY_ZONE_URL = apiUrl('worker-profile', 'me', 'zone');
const MY_REQUESTS_URL = apiUrl('worker-profile', 'me', 'zone-change-requests');
const ADMIN_URL = apiUrl('worker-profile', 'admin', 'zone-change-requests');
const ZONES_URL = apiUrl('catalogs', 'zones');

const CERCADO = { id: 'zone-cercado', name: 'Cercado', isActive: true };
const QUILLACOLLO = { id: 'zone-quilla', name: 'Quillacollo', isActive: true };

function request(overrides: Partial<ZoneChangeRequest> = {}): ZoneChangeRequest {
  return {
    id: 'request-1',
    status: 'PENDIENTE',
    reason: 'Me mudé a Quillacollo',
    fromZone: CERCADO,
    toZone: QUILLACOLLO,
    createdAt: '2026-12-04T14:00:00.000Z',
    decidedAt: null,
    decisionComment: null,
    cancellationCause: null,
    ...overrides,
  };
}

function zoneStatus(overrides: Partial<ZoneStatus> = {}): ZoneStatus {
  return {
    currentZone: CERCADO,
    zoneRequiresChange: false,
    pendingRequest: null,
    canRequestChange: true,
    blockers: [],
    ...overrides,
  };
}

function adminRequest(overrides: Partial<AdminZoneChangeRequest> = {}): AdminZoneChangeRequest {
  return {
    ...request(),
    worker: {
      userId: 'user-1',
      profileId: 'profile-1',
      firstName: 'Carlos',
      lastName: 'Mamani',
      email: 'carlos@demo.test',
      phone: null,
      accountStatus: 'ACTIVO',
      profileStatus: 'APROBADO',
      currentZone: CERCADO,
    },
    decidedBy: null,
    ...overrides,
  };
}

/** Algunas consultas dependen de otra respuesta y salen un instante después. */
async function nextRequest(http: HttpTestingController, url: string) {
  for (let attempt = 0; attempt < 50; attempt++) {
    TestBed.tick();
    const [found] = http.match(url);
    if (found) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error(`No se pidió ${url}`);
}

const text = (element: HTMLElement) => element.textContent?.replace(/\s+/g, ' ') ?? '';
const button = (element: HTMLElement, label: string) =>
  Array.from(element.querySelectorAll('button')).find((b) => b.textContent?.includes(label));

describe('zone changes (RF-13)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('ZoneChangesApiService', () => {
    it('uses the worker and admin endpoints with only the accepted fields', () => {
      const api = TestBed.inject(ZoneChangesApiService);
      api.request({ toZoneId: QUILLACOLLO.id, reason: 'Me mudé' }).subscribe();
      api.withdraw('request-1').subscribe();
      api.list({ status: 'PENDIENTE', page: 2, limit: 20 }).subscribe();
      api.decide('request-1', { decision: 'APROBADA', ...({ status: 'X' } as object) }).subscribe();

      const created = http.expectOne((r) => r.method === 'POST' && r.url === MY_REQUESTS_URL);
      expect(created.request.body).toEqual({ toZoneId: QUILLACOLLO.id, reason: 'Me mudé' });
      const withdrawn = http.expectOne(
        (r) => r.method === 'POST' && r.url === `${MY_REQUESTS_URL}/request-1/withdraw`,
      );
      expect(withdrawn.request.body).toEqual({});
      const listed = http.expectOne((r) => r.method === 'GET' && r.url === ADMIN_URL);
      expect(listed.request.params.get('status')).toBe('PENDIENTE');
      expect(listed.request.params.get('page')).toBe('2');
      const decided = http.expectOne(
        (r) => r.method === 'PATCH' && r.url === `${ADMIN_URL}/request-1`,
      );
      expect(decided.request.body).toEqual({ decision: 'APROBADA' });

      created.flush(request());
      withdrawn.flush(request({ status: 'CANCELADA', cancellationCause: 'RETIRO_TRABAJADOR' }));
      listed.flush({ data: [], meta: { page: 2, limit: 20, total: 0, totalPages: 0 } });
      decided.flush(adminRequest({ status: 'APROBADA' }));
    });
  });

  describe('WorkerZonePanelComponent', () => {
    const ZONE_OPTIONS = [
      { ...CERCADO, description: null },
      { ...QUILLACOLLO, description: null },
    ];

    async function open(status: ZoneStatus, history: ZoneChangeRequest[] = []) {
      const fixture = TestBed.createComponent(WorkerZonePanelComponent);
      fixture.detectChanges();
      http.expectOne(MY_ZONE_URL).flush(status);
      http.expectOne((r) => r.method === 'GET' && r.url === MY_REQUESTS_URL).flush(history);
      if (status.canRequestChange) {
        (await nextRequest(http, ZONES_URL)).flush(ZONE_OPTIONS);
      }
      await fixture.whenStable();
      return fixture;
    }

    /** Después de enviar o retirar, el panel vuelve a consultar la zona y el historial. */
    async function answerRefresh(status: ZoneStatus, history: ZoneChangeRequest[]) {
      (await nextRequest(http, MY_ZONE_URL)).flush(status);
      (await nextRequest(http, MY_REQUESTS_URL)).flush(history);
    }

    it('requests a change to another active zone with a trimmed reason', async () => {
      const fixture = await open(zoneStatus());
      const element = fixture.nativeElement as HTMLElement;
      expect(text(element)).toContain('Zona actual: Cercado');
      const options = Array.from(element.querySelectorAll('#zone-change-to option')).map((o) =>
        o.textContent?.trim(),
      );
      expect(options).toEqual(['Seleccione una zona', 'Quillacollo']);

      button(element, 'Solicitar cambio de zona')?.click();
      await fixture.whenStable();
      expect(text(element)).toContain('Elija la nueva zona.');
      expect(text(element)).toContain('Escriba el motivo del cambio.');

      const select = element.querySelector<HTMLSelectElement>('#zone-change-to')!;
      select.value = QUILLACOLLO.id;
      select.dispatchEvent(new Event('change'));
      const reason = element.querySelector<HTMLTextAreaElement>('#zone-change-reason')!;
      reason.value = '  Abc ';
      reason.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      expect(text(element)).toContain('Escriba al menos 5 caracteres.');

      reason.value = '  Me mudé a Quillacollo  ';
      reason.dispatchEvent(new Event('input'));
      button(element, 'Solicitar cambio de zona')?.click();
      const sent = http.expectOne((r) => r.method === 'POST' && r.url === MY_REQUESTS_URL);
      expect(sent.request.body).toEqual({
        toZoneId: QUILLACOLLO.id,
        reason: 'Me mudé a Quillacollo',
      });
      sent.flush(request());
      await answerRefresh(zoneStatus({ pendingRequest: request(), canRequestChange: false }), [
        request(),
      ]);
      await fixture.whenStable();

      const content = text(element);
      expect(content).toContain('Se envió la solicitud para cambiar a Quillacollo.');
      expect(content).toContain('Solicitud pendiente: Cercado → Quillacollo');
      expect(button(element, 'Retirar solicitud')).toBeDefined();
    });

    it('withdraws the pending request after confirming', async () => {
      const fixture = await open(
        zoneStatus({
          pendingRequest: request(),
          canRequestChange: false,
          blockers: [{ code: 'SOLICITUD_PENDIENTE', message: 'Ya tiene una solicitud pendiente.' }],
        }),
        [request()],
      );
      const element = fixture.nativeElement as HTMLElement;
      expect(text(element)).not.toContain('Ya tiene una solicitud pendiente.');

      button(element, 'Retirar solicitud')?.click();
      await fixture.whenStable();
      const confirm = element.querySelector<HTMLButtonElement>('.dialog__confirm')!;
      confirm.click();
      http
        .expectOne((r) => r.method === 'POST' && r.url === `${MY_REQUESTS_URL}/request-1/withdraw`)
        .flush(request({ status: 'CANCELADA', cancellationCause: 'RETIRO_TRABAJADOR' }));
      await answerRefresh(zoneStatus(), [
        request({ status: 'CANCELADA', cancellationCause: 'RETIRO_TRABAJADOR' }),
      ]);
      (await nextRequest(http, ZONES_URL)).flush(ZONE_OPTIONS);
      await fixture.whenStable();

      expect(text(element)).toContain('Retiró la solicitud. Su zona sigue siendo Cercado.');
    });

    it('explains why a change cannot be requested and shows the history with the rejection reason', async () => {
      const fixture = await open(
        zoneStatus({
          canRequestChange: false,
          blockers: [
            {
              code: 'TRABAJO_ACTIVO',
              message:
                'No puede solicitar un cambio de zona mientras tenga trabajo activo (ofertas activos).',
            },
          ],
        }),
        [
          request({
            status: 'RECHAZADA',
            decidedAt: '2026-12-04T16:00:00.000Z',
            decisionComment: 'No hay demanda en esa zona',
          }),
        ],
      );
      const content = text(fixture.nativeElement as HTMLElement);
      expect(content).toContain('Por ahora no puede solicitar un cambio de zona');
      expect(content).toContain('mientras tenga trabajo activo');
      expect(content).toContain('Historial de solicitudes (1)');
      expect(content).toContain('Rechazada · Cercado → Quillacollo');
      expect(content).toContain('Motivo del rechazo: No hay demanda en esa zona');
    });
  });

  describe('AdminZoneRequestsPageComponent', () => {
    it('lists the pending requests by default with a link to each one', async () => {
      const fixture = TestBed.createComponent(AdminZoneRequestsPageComponent);
      fixture.detectChanges();
      const listed = http.expectOne((r) => r.method === 'GET' && r.url === ADMIN_URL);
      expect(listed.request.params.get('status')).toBe('PENDIENTE');
      listed.flush({
        data: [adminRequest()],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });
      await fixture.whenStable();

      const element = fixture.nativeElement as HTMLElement;
      expect(text(element)).toContain('Carlos Mamani');
      expect(text(element)).toContain('Cercado → Quillacollo');
      expect(element.querySelector('.zone-row a')?.getAttribute('href')).toBe(
        '/admin/cambios-de-zona/request-1',
      );
    });
  });

  describe('ZoneRequestDecisionComponent', () => {
    async function open() {
      const fixture = TestBed.createComponent(ZoneRequestDecisionComponent);
      fixture.componentRef.setInput('requestId', 'request-1');
      fixture.componentRef.setInput('fromZone', 'Cercado');
      fixture.componentRef.setInput('toZone', 'Quillacollo');
      fixture.detectChanges();
      await fixture.whenStable();
      return fixture;
    }

    it('does not reject without a reason and sends it trimmed', async () => {
      const fixture = await open();
      const element = fixture.nativeElement as HTMLElement;
      const changed: string[] = [];
      fixture.componentInstance.changed.subscribe((message) => changed.push(message));

      button(element, 'Rechazar')?.click();
      await fixture.whenStable();
      element.querySelector<HTMLButtonElement>('.dialog__confirm')!.click();
      await fixture.whenStable();
      expect(text(element)).toContain('Escriba el motivo del rechazo.');
      http.expectNone(`${ADMIN_URL}/request-1`);

      const comment = element.querySelector<HTMLTextAreaElement>('#zone-decision-comment')!;
      comment.value = '  No hay demanda en esa zona ';
      comment.dispatchEvent(new Event('input'));
      element.querySelector<HTMLButtonElement>('.dialog__confirm')!.click();
      const sent = http.expectOne(
        (r) => r.method === 'PATCH' && r.url === `${ADMIN_URL}/request-1`,
      );
      expect(sent.request.body).toEqual({
        decision: 'RECHAZADA',
        comment: 'No hay demanda en esa zona',
      });
      sent.flush(adminRequest({ status: 'RECHAZADA' }));
      expect(changed).toEqual(['Se rechazó la solicitud. El trabajador conserva su zona.']);
    });

    it('approves without a comment', async () => {
      const fixture = await open();
      const element = fixture.nativeElement as HTMLElement;
      button(element, 'Aprobar cambio')?.click();
      await fixture.whenStable();
      expect(text(element)).toContain('La zona del trabajador pasará a ser Quillacollo');
      element.querySelector<HTMLButtonElement>('.dialog__confirm')!.click();
      const sent = http.expectOne(
        (r) => r.method === 'PATCH' && r.url === `${ADMIN_URL}/request-1`,
      );
      expect(sent.request.body).toEqual({ decision: 'APROBADA' });
      sent.flush(adminRequest({ status: 'APROBADA' }));
    });
  });
});
