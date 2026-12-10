import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../core/http/api-url';
import { apiErrorInterceptor } from '../../../../core/interceptors/api-error.interceptor';
import { ClaimInfoRequest } from '../../models/claim-info.model';
import { Claim } from '../../models/claim.model';
import { CLAIM_ID, claim } from '../../testing/claims.fixtures';
import { ClaimInfoAdminComponent } from './claim-info-admin.component';

const LIST = apiUrl('admin', 'claims', CLAIM_ID, 'info-requests');
const question = (overrides: Partial<ClaimInfoRequest> = {}): ClaimInfoRequest => ({
  id: 'q1',
  target: 'CLIENTE',
  question: '¿Tiene fotos del arreglo?',
  askedAt: '2026-12-10T14:00:00.000Z',
  answer: null,
  answeredAt: null,
  ...overrides,
});

describe('ClaimInfoAdminComponent (RF-38)', () => {
  let fixture: ComponentFixture<ClaimInfoAdminComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => (root().textContent ?? '').replace(/\s+/g, ' ');

  async function render(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  const list = () =>
    vi.waitFor(() => {
      fixture.detectChanges();
      return http.expectOne({ method: 'GET', url: LIST });
    });

  function create(value: Claim = claim()): void {
    fixture = TestBed.createComponent(ClaimInfoAdminComponent);
    fixture.componentRef.setInput('claim', value);
    fixture.detectChanges();
  }

  async function expand(): Promise<void> {
    const details = root().querySelector('details') as HTMLDetailsElement;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
    await render();
  }

  function fill(selector: string, value: string): void {
    const field = root().querySelector(selector) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
  }

  it('does not ask anything until it is opened', async () => {
    create();
    await render();

    http.expectNone(LIST);
  });

  it('shows the questions with their answers and sends a new one to the chosen party', async () => {
    create();
    await expand();
    (await list()).flush([question({ answer: 'Sí, las tengo', answeredAt: '2026-12-10T15:00:00.000Z' })]);
    await render();
    expect(text()).toContain('Para: Cliente');
    expect(text()).toContain('¿Tiene fotos del arreglo?');
    expect(text()).toContain('Respuesta: Sí, las tengo');

    fill('.claim-info__target', 'TRABAJADOR');
    fill('.claim-info__question-field', '  ¿Qué materiales usó?  ');
    (root().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const post = http.expectOne({ method: 'POST', url: LIST });
    expect(post.request.body).toEqual({ target: 'TRABAJADOR', question: '¿Qué materiales usó?' });
    post.flush(question({ id: 'q2', target: 'TRABAJADOR', question: '¿Qué materiales usó?' }));

    (await list()).flush([
      question({ answer: 'Sí, las tengo' }),
      question({ id: 'q2', target: 'TRABAJADOR', question: '¿Qué materiales usó?' }),
    ]);
    await render();
    expect(text()).toContain('Sin respuesta todavía.');
  });

  it('requires the question text', async () => {
    create();
    await expand();
    (await list()).flush([]);
    await render();

    (root().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await render();

    expect(text()).toContain('Escriba la pregunta.');
    http.expectNone({ method: 'POST', url: LIST });
  });

  it('does not offer the form once the claim is resolved', async () => {
    create(claim({ status: 'RESUELTO' }));
    await expand();
    (await list()).flush([]);
    await render();

    expect(root().querySelector('form')).toBeNull();
    expect(text()).toContain('ya no se puede pedir información');
  });
});