import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiUrl } from '../../core/http/api-url';
import { apiErrorInterceptor } from '../../core/interceptors/api-error.interceptor';
import { auditChanges } from '../audit/utils/audit-changes';
import { describeAuditDetails } from '../audit/utils/audit-details';
import {
  NegotiationSettings,
  NegotiationSettingsOverview,
} from './models/negotiation-settings.model';
import { NegotiationSettingsPageComponent } from './pages/negotiation-settings-page/negotiation-settings-page.component';
import { NegotiationSettingsApiService } from './services/negotiation-settings-api.service';

const RULES_URL = apiUrl('negotiation-settings');
const ADMIN_URL = apiUrl('admin', 'negotiation-settings');

function settings(overrides: Partial<NegotiationSettings> = {}): NegotiationSettings {
  return {
    id: 'negotiation-1',
    version: 1,
    offerValidityHours: 24,
    maxRounds: 3,
    orderValidityDays: 7,
    createdAt: '2026-12-07T12:00:00.000Z',
    createdBy: null,
    ...overrides,
  };
}

function overview(current: NegotiationSettings, ...older: NegotiationSettings[]) {
  return { current, history: [current, ...older] } satisfies NegotiationSettingsOverview;
}

describe('negotiation settings (RF-23 and RF-35)', () => {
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

  it('NegotiationSettingsApiService uses the public and admin endpoints with only the DTO fields', () => {
    const api = TestBed.inject(NegotiationSettingsApiService);
    api.getRules().subscribe();
    api.getSettings().subscribe();
    api
      .updateSettings({
        offerValidityHours: 48,
        maxRounds: 5,
        orderValidityDays: 10,
        ...({ version: 9 } as object),
      })
      .subscribe();

    http
      .expectOne((req) => req.method === 'GET' && req.url === RULES_URL)
      .flush({ version: 1, offerValidityHours: 24, maxRounds: 3, orderValidityDays: 7 });
    http
      .expectOne((req) => req.method === 'GET' && req.url === ADMIN_URL)
      .flush(overview(settings()));
    const updated = http.expectOne((req) => req.method === 'PUT' && req.url === ADMIN_URL);
    expect(updated.request.body).toEqual({
      offerValidityHours: 48,
      maxRounds: 5,
      orderValidityDays: 10,
    });
    updated.flush(overview(settings({ version: 2 })));
  });

  describe('NegotiationSettingsPageComponent', () => {
    async function open() {
      const fixture = TestBed.createComponent(NegotiationSettingsPageComponent);
      fixture.detectChanges();
      http
        .expectOne((req) => req.method === 'GET' && req.url === ADMIN_URL)
        .flush(
          overview(
            settings({
              id: 'negotiation-2',
              version: 2,
              offerValidityHours: 48,
              createdBy: { id: 'admin', firstName: 'Rosa', lastName: 'Mamani' },
            }),
            settings(),
          ),
        );
      await fixture.whenStable();
      return fixture;
    }
    const input = (element: HTMLElement, name: string) =>
      element.querySelector<HTMLInputElement>(`#negotiation-${name}`)!;
    const type = (element: HTMLElement, name: string, value: string) => {
      const field = input(element, name);
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    const submit = (element: HTMLElement) =>
      element.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();

    it('fills the form with the current version and lists every version', async () => {
      const fixture = await open();
      const element = fixture.nativeElement as HTMLElement;

      expect(input(element, 'offerValidityHours').value).toBe('48');
      expect(input(element, 'maxRounds').value).toBe('3');
      expect(input(element, 'orderValidityDays').value).toBe('7');
      expect(element.textContent).toContain('Versión vigente: 2');
      expect(element.textContent).toContain('guardada por Rosa Mamani.');
      const rows = Array.from(element.querySelectorAll('tbody tr')).map((row) =>
        Array.from(row.querySelectorAll('th, td')).map((cell) => cell.textContent?.trim()),
      );
      expect(rows[0].slice(0, 5)).toEqual(['2', '48 h', '3', '7 días', 'Rosa Mamani']);
      expect(rows[1].slice(0, 5)).toEqual(['1', '24 h', '3', '7 días', 'Configuración inicial']);
    });

    it.each([
      ['offerValidityHours', '0', 'entre 1 y 168'],
      ['offerValidityHours', '169', 'entre 1 y 168'],
      ['maxRounds', '11', 'entre 1 y 10'],
      ['maxRounds', '', 'Ingrese un valor'],
      ['orderValidityDays', '0', 'entre 1 y 30'],
      ['orderValidityDays', '31', 'entre 1 y 30'],
    ])('does not send %s = "%s"', async (name, value, message) => {
      const fixture = await open();
      const element = fixture.nativeElement as HTMLElement;
      type(element, name, value);
      submit(element);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(element.querySelector(`#negotiation-${name}-error`)?.textContent).toContain(message);
      expect(input(element, name).getAttribute('aria-invalid')).toBe('true');
      expect(input(element, name).getAttribute('aria-describedby')).toContain(
        `negotiation-${name}-error`,
      );
      expect(document.activeElement).toBe(input(element, name));
    });

    it('saves a new version, shows it and restores the form', async () => {
      const fixture = await open();
      const element = fixture.nativeElement as HTMLElement;
      type(element, 'maxRounds', '5');
      type(element, 'orderValidityDays', '10');
      submit(element);

      const request = http.expectOne((req) => req.method === 'PUT' && req.url === ADMIN_URL);
      expect(request.request.body).toEqual({
        offerValidityHours: 48,
        maxRounds: 5,
        orderValidityDays: 10,
      });
      request.flush(
        overview(
          settings({
            id: 'negotiation-3',
            version: 3,
            offerValidityHours: 48,
            maxRounds: 5,
            orderValidityDays: 10,
          }),
          settings({ id: 'negotiation-2', version: 2, offerValidityHours: 48 }),
          settings(),
        ),
      );
      await fixture.whenStable();

      expect(element.querySelector('#negotiation-saved')?.textContent).toContain(
        'Se guardó la versión 3',
      );
      expect(document.activeElement?.id).toBe('negotiation-saved');
      expect(element.querySelectorAll('tbody tr')).toHaveLength(3);
      expect(input(element, 'maxRounds').value).toBe('5');

      type(element, 'offerValidityHours', '12');
      element.querySelector<HTMLButtonElement>('.offers__secondary')!.click();
      await fixture.whenStable();
      expect(input(element, 'offerValidityHours').value).toBe('48');
    });

    it('shows the backend error when the values did not change', async () => {
      const fixture = await open();
      const element = fixture.nativeElement as HTMLElement;
      submit(element);
      http
        .expectOne((req) => req.method === 'PUT' && req.url === ADMIN_URL)
        .flush(
          {
            statusCode: 409,
            message: 'Los parámetros ya tienen esos valores: no se creó una versión nueva.',
          },
          { status: 409, statusText: 'Conflict' },
        );
      await fixture.whenStable();

      const alert = element.querySelector('#negotiation-save-error');
      expect(alert?.textContent).toContain('ya tienen esos valores');
      expect(document.activeElement).toBe(alert);
    });

    it('offers to retry when the settings cannot be loaded', async () => {
      const fixture = TestBed.createComponent(NegotiationSettingsPageComponent);
      fixture.detectChanges();
      http
        .expectOne(ADMIN_URL)
        .flush({ statusCode: 500, message: 'boom' }, { status: 500, statusText: 'Error' });
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      expect(element.querySelector('form')).toBeNull();

      element.querySelector<HTMLButtonElement>('app-error-alert button')!.click();
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve));
      http.expectOne(ADMIN_URL).flush(overview(settings()));
      await fixture.whenStable();
      expect(element.querySelector('form')).not.toBeNull();
    });
  });

  it('the audit log describes a change of the parameters', () => {
    const details = {
      version: 2,
      previousVersion: 1,
      before: { maxRounds: 3, offerValidityHours: 24, orderValidityDays: 7 },
      after: { maxRounds: 5, offerValidityHours: 24, orderValidityDays: 10 },
    };
    expect(describeAuditDetails({ details })).toEqual([
      'Versión: 1 → 2',
      'Máximo de rondas: 3 → 5',
      'Vigencia de los pedidos (días): 7 → 10',
    ]);
    expect(auditChanges(details)).toEqual([
      { field: 'maxRounds', label: 'Máximo de rondas', before: '3', after: '5' },
      {
        field: 'orderValidityDays',
        label: 'Vigencia de los pedidos (días)',
        before: '7',
        after: '10',
      },
    ]);
  });
});
