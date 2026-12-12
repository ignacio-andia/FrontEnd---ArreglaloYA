import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SessionStore } from '../../../../core/auth/session.store';
import { apiUrl } from '../../../../core/http/api-url';
import { apiErrorInterceptor } from '../../../../core/interceptors/api-error.interceptor';
import { CLIENT } from '../../../orders/testing/order.fixtures';
import { Claim } from '../../models/claim.model';
import { CLAIM_ID, claim } from '../../testing/claims.fixtures';
import { ClaimChange } from '../claim-resolution/claim-resolution.component';
import { ClaimAssignmentComponent } from './claim-assignment.component';

const ME = { ...CLIENT, roles: ['ADMINISTRADOR' as const] };
const MINE = { id: ME.id, firstName: ME.firstName, lastName: ME.lastName };
const ASSIGNMENT = apiUrl('admin', 'claims', CLAIM_ID, 'assignment');
const ASSIGNEES = apiUrl('admin', 'claims', 'assignees');

describe('ClaimAssignmentComponent', () => {
  let fixture: ComponentFixture<ClaimAssignmentComponent>;
  let http: HttpTestingController;
  let changes: ClaimChange[];
  let failures: string[][];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(SessionStore).setSession({
      accessToken: 'jwt-token',
      tokenType: 'Bearer',
      user: ME,
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // La lista de responsables se pide al crear el componente; no es parte de estas pruebas.
    http
      .match(ASSIGNEES)
      .filter((request) => !request.cancelled)
      .forEach((request) => request.flush([]));
    http.verify();
    sessionStorage.clear();
  });

  const root = () => fixture.nativeElement as HTMLElement;
  const takeButton = () => root().querySelector<HTMLButtonElement>('.assignment__take');

  async function render(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  function create(value: Claim): void {
    fixture = TestBed.createComponent(ClaimAssignmentComponent);
    fixture.componentRef.setInput('claim', value);
    changes = [];
    failures = [];
    fixture.componentInstance.changed.subscribe((change) => changes.push(change));
    fixture.componentInstance.failed.subscribe((messages) => failures.push(messages));
    fixture.detectChanges();
  }

  it('takes the claim keeping its priority and its due date', async () => {
    create(claim({ priority: 'ALTA' }));

    takeButton()?.click();
    const request = http.expectOne(ASSIGNMENT);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ priority: 'ALTA', assignedToId: ME.id });

    const updated = claim({ priority: 'ALTA', assignee: MINE });
    request.flush(updated);
    await render();

    expect(changes).toEqual([{ claim: updated, message: 'Te asignaste el reclamo.' }]);
  });

  it('hides the shortcut when the claim is already mine or resolved', () => {
    create(claim({ assignee: MINE }));
    expect(takeButton()).toBeNull();

    fixture.componentRef.setInput('claim', claim({ status: 'RESUELTO' }));
    fixture.detectChanges();
    expect(takeButton()).toBeNull();
  });

  it('reports the error and does not change anything when it fails', async () => {
    create(claim());

    takeButton()?.click();
    http.expectOne(ASSIGNMENT).flush(null, { status: 500, statusText: 'Server Error' });
    await render();

    expect(changes).toEqual([]);
    expect(failures.at(-1)?.length).toBeGreaterThan(0);
    expect(takeButton()?.disabled).toBe(false);
  });

  it('still saves the full form with Guardar asignación', async () => {
    create(claim());

    (root().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const request = http.expectOne(ASSIGNMENT);
    expect(request.request.body).toEqual({ priority: 'MEDIA', assignedToId: null });
    request.flush(claim());
    await render();

    expect(changes.at(-1)?.message).toBe('Asignación guardada.');
  });
});