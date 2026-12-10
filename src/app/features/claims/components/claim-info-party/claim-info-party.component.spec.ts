import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../core/http/api-url';
import { apiErrorInterceptor } from '../../../../core/interceptors/api-error.interceptor';
import { ClaimInfoRequest } from '../../models/claim-info.model';
import { ClaimInfoPartyComponent } from './claim-info-party.component';

const ORDER = 'o1';
const LIST = apiUrl('orders', ORDER, 'claim', 'info-requests');
const ANSWER = apiUrl('orders', ORDER, 'claim', 'info-requests', 'q1', 'answer');
const question = (overrides: Partial<ClaimInfoRequest> = {}): ClaimInfoRequest => ({
  id: 'q1',
  target: 'CLIENTE',
  question: '¿Tiene fotos del arreglo?',
  askedAt: '2026-12-10T14:00:00.000Z',
  answer: null,
  answeredAt: null,
  ...overrides,
});

describe('ClaimInfoPartyComponent (RF-38)', () => {
  let fixture: ComponentFixture<ClaimInfoPartyComponent>;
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
  const field = () => root().querySelector<HTMLTextAreaElement>('textarea');

  async function render(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  const list = () =>
    vi.waitFor(() => {
      fixture.detectChanges();
      return http.expectOne({ method: 'GET', url: LIST });
    });

  async function open(resolved = false, body: ClaimInfoRequest[] = [question()]): Promise<void> {
    fixture = TestBed.createComponent(ClaimInfoPartyComponent);
    fixture.componentRef.setInput('orderId', ORDER);
    fixture.componentRef.setInput('resolved', resolved);
    fixture.detectChanges();
    const details = root().querySelector('details') as HTMLDetailsElement;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
    await render();
    (await list()).flush(body);
    await render();
  }

  it('does not ask anything until it is opened', async () => {
    fixture = TestBed.createComponent(ClaimInfoPartyComponent);
    fixture.componentRef.setInput('orderId', ORDER);
    fixture.detectChanges();
    await render();

    http.expectNone(LIST);
  });

  it('answers a pending question once and shows the answer', async () => {
    await open();
    expect(text()).toContain('¿Tiene fotos del arreglo?');

    field()!.value = '  Sí, las tengo  ';
    (root().querySelector('.claim-info__send') as HTMLButtonElement).click();
    const post = http.expectOne({ method: 'POST', url: ANSWER });
    expect(post.request.body).toEqual({ answer: 'Sí, las tengo' });
    post.flush(question({ answer: 'Sí, las tengo' }));

    (await list()).flush([question({ answer: 'Sí, las tengo' })]);
    await render();
    expect(text()).toContain('Tu respuesta: Sí, las tengo');
    expect(field()).toBeNull();
  });

  it('requires an answer', async () => {
    await open();

    (root().querySelector('.claim-info__send') as HTMLButtonElement).click();
    await render();

    expect(text()).toContain('Escriba su respuesta.');
    http.expectNone({ method: 'POST', url: ANSWER });
  });

  it('does not allow answering once the claim is resolved', async () => {
    await open(true);

    expect(field()).toBeNull();
    expect(text()).toContain('El reclamo ya se resolvió');
  });
});