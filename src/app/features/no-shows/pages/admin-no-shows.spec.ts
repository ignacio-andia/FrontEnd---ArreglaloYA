import { apiUrl } from '../../../core/http/api-url';
import { ORDER_ID, page, setupOfferPage } from '../../offers/testing/offers.fixtures';
import { NoShowAdmin } from '../models/no-show.model';
import { ADMIN_NO_SHOWS_ROUTES } from '../no-shows.routes';

const REPORT_ID = 'a1b2c3d4-0000-4000-8000-000000000001';
const WORKER = { id: 'b1b2c3d4-0000-4000-8000-000000000002', firstName: 'Walter', lastName: 'Trabajador' };
const MEASURE = apiUrl('admin', 'no-shows', REPORT_ID, 'measure');

const report = (overrides: Partial<NoShowAdmin> = {}): NoShowAdmin => ({
  id: REPORT_ID,
  orderId: ORDER_ID,
  description: 'No vino nadie',
  reportedAt: '2026-12-07T15:00:00.000Z',
  worker: WORKER,
  client: { id: 'c1', firstName: 'Clara', lastName: 'Cliente' },
  workerNoShows: 2,
  measure: null,
  measureNote: null,
  measuredAt: null,
  measuredBy: null,
  ...overrides,
});

describe('no-shows for administrators (RF-36)', () => {
  let view: Awaited<ReturnType<typeof setupOfferPage>>;

  beforeEach(async () => {
    view = await setupOfferPage(
      [{ path: 'admin/inasistencias', children: ADMIN_NO_SHOWS_ROUTES }],
      'ADMINISTRADOR',
    );
  });

  afterEach(() => {
    view.http.verify();
    sessionStorage.clear();
  });

  const listRequest = () => view.request('GET', 'admin', 'no-shows');

  async function open(url = '/admin/inasistencias', body: object = page([report()])) {
    await view.visit(url);
    const request = await listRequest();
    request.flush(body);
    await view.render();
    return request.request.params;
  }

  it('lists the reports with the worker total and a measure form for pending ones', async () => {
    const params = await open();

    expect(params.get('page')).toBe('1');
    const content = view.content();
    expect(content).toContain('Walter Trabajador');
    expect(content).toContain('2 inasistencias');
    expect(content).toContain('Clara Cliente');
    expect(content).toContain('No vino nadie');
    expect(view.element('app-no-show-measure')).not.toBeNull();
  });

  it('filters by state and shows the history of one worker', async () => {
    const params = await open('/admin/inasistencias?estado=PENDIENTE');
    expect(params.get('state')).toBe('PENDIENTE');

    await view.click('.no-show__history');
    const history = await listRequest();
    expect(history.request.params.get('workerId')).toBe(WORKER.id);
    history.flush(page([report()]));
    await view.render();

    expect(view.content()).toContain('Historial de Walter Trabajador');
  });

  it('records a warning and reloads the list', async () => {
    await open();

    await view.type('.measure__note', 'Primera vez');
    await view.click('.measure__send');
    const request = await view.request('POST', 'admin', 'no-shows', REPORT_ID, 'measure');
    expect(request.request.body).toEqual({ measure: 'ADVERTENCIA', note: 'Primera vez' });
    request.flush(report({ measure: 'ADVERTENCIA', measureNote: 'Primera vez' }));
    await view.render();

    (await listRequest()).flush(
      page([
        report({
          measure: 'ADVERTENCIA',
          measureNote: 'Primera vez',
          measuredAt: '2026-12-07T16:00:00.000Z',
          measuredBy: { id: 'a1', firstName: 'Ana', lastName: 'Admin' },
        }),
      ]),
    );
    await view.render();

    expect(view.element('app-no-show-measure')).toBeNull();
    expect(view.content()).toContain('Medida: Advertencia — Primera vez');
  });

  it('requires a note and warns before suspending', async () => {
    await open();

    await view.type('.measure__type', 'SUSPENSION');
    expect(view.content()).toContain('Suspende el perfil del trabajador');
    await view.click('.measure__send');

    expect(view.content()).toContain('Escriba una nota que explique la medida.');
    view.http.expectNone(MEASURE);
  });

  it('shows the backend message when the measure is rejected', async () => {
    await open();

    await view.type('.measure__note', 'Otra');
    await view.click('.measure__send');
    await view.fail(
      `admin/no-shows/${REPORT_ID}/measure`,
      409,
      'Esta inasistencia ya tiene una medida registrada.',
      'POST',
    );

    expect(view.content()).toContain('ya tiene una medida registrada');
  });
});