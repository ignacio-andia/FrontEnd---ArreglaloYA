import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../core/http/api-url';
import { apiErrorInterceptor } from '../../../../core/interceptors/api-error.interceptor';
import { ClaimHistoryEntry } from '../../models/claim.model';
import { CLAIM_ID, claim } from '../../testing/claims.fixtures';
import { ClaimHistoryComponent } from './claim-history.component';

const HISTORY = apiUrl('admin', 'claims', CLAIM_ID, 'history');
const ANA = { id: 'a1', firstName: 'Ana', lastName: 'Admin' };
const LUIS = { id: 'a2', firstName: 'Luis', lastName: 'Pérez' };
const ENTRIES: ClaimHistoryEntry[] = [
  {
    id: 'h1',
    at: '2026-12-07T18:30:00.000Z',
    actor: ANA,
    changes: [
      { field: 'priority', from: 'MEDIA', to: 'URGENTE' },
      { field: 'assignee', from: null, to: LUIS },
      { field: 'dueAt', from: '2026-12-10T16:00:00.000Z', to: '2026-12-09T18:30:00.000Z' },
    ],
  },
  {
    id: 'h2',
    at: '2026-12-07T19:02:00.000Z',
    actor: LUIS,
    changes: [{ field: 'status', from: 'ABIERTO', to: 'EN_REVISION' }],
  },
];

describe('ClaimHistoryComponent (RN-7)', () => {
  let fixture: ComponentFixture<ClaimHistoryComponent>;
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
  const entries = () =>
    [...root().querySelectorAll('.claim-history__entry')].map((item) =>
      (item.textContent ?? '').replace(/\s+/g, ' '),
    );

  async function render(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  const request = () =>
    vi.waitFor(() => {
      fixture.detectChanges();
      return http.expectOne(HISTORY);
    });

  function create(): void {
    fixture = TestBed.createComponent(ClaimHistoryComponent);
    fixture.componentRef.setInput('claim', claim());
    fixture.detectChanges();
  }

  async function expand(): Promise<void> {
    const details = root().querySelector('details') as HTMLDetailsElement;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
    await render();
  }

  it('does not ask anything until it is opened', async () => {
    create();
    await render();

    http.expectNone(HISTORY);
  });

  it('shows who changed what and when, oldest first', async () => {
    create();
    await expand();
    (await request()).flush(ENTRIES);
    await render();

    const items = entries();
    expect(items).toHaveLength(2);
    expect(items[0]).toContain('07/12/2026 14:30');
    expect(items[0]).toContain('Ana Admin');
    expect(items[0]).toContain('Prioridad: Media → Urgente');
    expect(items[0]).toContain('Responsable: Sin asignar → Luis Pérez');
    expect(items[0]).toContain('Fecha límite: 10/12/2026 12:00 → 09/12/2026 14:30');
    expect(items[1]).toContain('Luis Pérez');
    expect(items[1]).toContain('Estado: Abierto → En revisión');
  });

  it('asks again when the claim changes, for example after reassigning it', async () => {
    create();
    await expand();
    (await request()).flush([]);
    await render();
    expect(root().textContent).toContain('Todavía no hubo cambios');

    fixture.componentRef.setInput('claim', claim({ priority: 'URGENTE' }));
    (await request()).flush(ENTRIES.slice(0, 1));
    await render();

    expect(entries()).toHaveLength(1);
  });

  it('shows an error and retries', async () => {
    create();
    await expand();
    (await request()).flush(null, { status: 500, statusText: 'Server Error' });
    await render();
    expect(root().querySelector('[role="alert"]')).not.toBeNull();

    (root().querySelector('.alert__retry') as HTMLButtonElement).click();
    (await request()).flush(ENTRIES);
    await render();

    expect(entries()).toHaveLength(2);
  });
});