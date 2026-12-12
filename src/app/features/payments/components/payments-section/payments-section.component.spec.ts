import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SessionStore } from '../../../../core/auth/session.store';
import { apiUrl } from '../../../../core/http/api-url';
import { apiErrorInterceptor } from '../../../../core/interceptors/api-error.interceptor';
import { authInterceptor } from '../../../../core/interceptors/auth.interceptor';
import { OfferParty } from '../../../offers/models/offer.model';
import { ORDER_ID } from '../../../offers/testing/offers.fixtures';
import { CLIENT } from '../../../orders/testing/order.fixtures';
import { workflow } from '../../../workflow/testing/workflow.fixtures';
import { declaration, overview, payment, receipts } from '../../testing/payments.fixtures';
import { PaymentsSectionComponent } from './payments-section.component';

const PAYMENTS = apiUrl('orders', ORDER_ID, 'payments');
const RECEIPTS = apiUrl('orders', ORDER_ID, 'receipts');
const declareUrl = (concept: string) =>
  apiUrl('orders', ORDER_ID, 'payments', concept, 'declarations');

describe('PaymentsSectionComponent', () => {
  let fixture: ComponentFixture<PaymentsSectionComponent>;
  let http: HttpTestingController;
  let changed: number;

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
      user: CLIENT,
    });
    http = TestBed.inject(HttpTestingController);
    changed = 0;
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  const root = () => fixture.nativeElement as HTMLElement;
  const content = () => (root().textContent ?? '').replace(/\s+/g, ' ');

  async function render(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  function create(viewer: OfferParty, status = overview().orderStatus): void {
    fixture = TestBed.createComponent(PaymentsSectionComponent);
    fixture.componentRef.setInput('viewer', viewer);
    fixture.componentRef.setInput('workflow', workflow(status));
    fixture.componentInstance.changed.subscribe(() => (changed += 1));
    fixture.detectChanges();
  }

  async function open(viewer: OfferParty, data = overview(), proofs = receipts()): Promise<void> {
    create(viewer, data.orderStatus);
    http.expectOne(PAYMENTS).flush(data);
    http.expectOne(RECEIPTS).flush(proofs);
    await render();
  }

  async function click(selector: string): Promise<void> {
    const target = root().querySelector<HTMLElement>(selector);
    expect(target, selector).not.toBeNull();
    target!.click();
    await render();
  }

  async function amount(value: string): Promise<void> {
    const input = root().querySelector<HTMLInputElement>('#declare-anticipo-amount')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await render();
  }

  /** Elige el método (0 efectivo, 1 QR) y abre la confirmación. */
  async function review(method = 0): Promise<void> {
    root().querySelectorAll<HTMLInputElement>('.pay input[type="radio"]')[method].click();
    await click('.declare__button');
  }

  const dialog = () => root().querySelector('dialog[open]');
  const confirm = () => click('dialog[open] .dialog__confirm');
  const input = () => root().querySelector<HTMLInputElement>('#declare-anticipo-amount');

  it('shows loading and then the summary exactly as the backend sends it', async () => {
    create('CLIENTE');
    expect(content()).toContain('Cargando los pagos');
    expect(content()).toContain('Cargando las constancias');

    http.expectOne(PAYMENTS).flush(overview());
    http.expectOne(RECEIPTS).flush(receipts());
    await render();

    const text = content();
    expect(text).toContain('El pago se realiza directamente al trabajador');
    expect(text).toContain('Monto original acordadoBs 100.00');
    expect(text).toContain('Saldo esperadoBs 75.00');
    expect(text).toContain('Anticipo (25 %)');
    expect(text).toContain('Bs 25.00');
    expect(text).toContain('Sin declaraciones');
    expect(text).toContain('Sin confirmación del trabajador');
    expect(text).toContain('cuando el trabajo esté terminado');
    expect(text).toContain('Constancia del servicio');
    expect(text).toContain('no son comprobantes bancarios');
  });

  it('shows both declarations, the difference and the mismatched method', async () => {
    const declarations = [
      declaration(),
      declaration({ id: 'd2', declaredBy: 'TRABAJADOR', amount: '20.00', method: 'EFECTIVO' }),
    ];
    await open(
      'CLIENTE',
      overview({
        orderStatus: 'TERMINADO',
        payments: [
          payment({
            concept: 'SALDO',
            expectedAmount: null,
            declarations,
            comparison: 'MONTOS_DIFERENTES',
            difference: '-5.00',
            methodsMatch: false,
          }),
        ],
      }),
      receipts({
        payments: declarations.map((item) => ({
          concept: 'SALDO',
          paymentId: 'p1',
          declaration: item,
        })),
      }),
    );

    const text = content();
    expect(text).toContain('Los montos declarados difieren');
    expect(text).toContain('Bs -5.00');
    expect(text).toContain('no coinciden');
    expect(text).toContain('Confirmado por el trabajador');
    expect(text).toContain('Cliente (usted)');
    expect(text).toContain('Declaración del trabajador: Saldo');
    expect(root().querySelector('app-declare-payment-form')).toBeNull();
  });

  it('marks a payment as reconciled when both parties declared the same amount (RF-42)', async () => {
    const declarations = [
      declaration(),
      declaration({
        id: 'd2',
        declaredBy: 'TRABAJADOR',
        method: 'EFECTIVO',
        createdAt: '2026-11-21T15:30:00.000Z',
      }),
    ];
    await open(
      'TRABAJADOR',
      overview({
        orderStatus: 'ANTICIPO_REGISTRADO',
        payments: [
          payment({
            paymentId: 'p1',
            declarations,
            comparison: 'MONTOS_COINCIDEN',
            difference: '0.00',
            methodsMatch: false,
            reconciled: true,
            reconciledAt: '2026-11-21T15:30:00.000Z',
          }),
        ],
      }),
      receipts(),
    );

    const text = content();
    expect(text).toContain('Conciliado');
    expect(text).toContain(
      'Pago conciliado: el cliente y el trabajador declararon el mismo monto (21/11/2026 11:30)',
    );
    expect(text).toContain('Las formas de pago declaradas no coinciden.');
    expect(text).not.toContain('Los montos declarados coinciden');
    expect(root().querySelector('.pay--reconciled')).not.toBeNull();
  });

  it('does not mark as reconciled a payment declared only by the client', async () => {
    await open(
      'CLIENTE',
      overview({
        payments: [
          payment({ paymentId: 'p1', declarations: [declaration()], comparison: 'SOLO_CLIENTE' }),
        ],
      }),
      receipts(),
    );

    expect(content()).toContain('Solo declaró el cliente');
    expect(content()).not.toContain('Pago conciliado');
    expect(root().querySelector('.pay--reconciled')).toBeNull();
  });

  it('explains an order without agreement and without receipts', async () => {
    await open('CLIENTE', overview({ agreement: null, payments: [] }), receipts({ service: null }));

    expect(content()).toContain('no tiene un acuerdo');
    expect(content()).toContain('Todavía no hay constancias');
  });

  describe('cancelled order', () => {
    const NOTE = 'Pedido cancelado. Informativo: saldo registrado al cancelar.';
    const cancelled = (declarations = [declaration()]) =>
      overview({
        orderStatus: 'CANCELADO',
        agreement: { baseAmount: '400.00', acceptedAdditional: '50.00', totalAmount: '450.00' },
        payments: [
          payment({ concept: 'ANTICIPO', expectedAmount: '100.00', declarations }),
          payment({ concept: 'SALDO', expectedAmount: null }),
        ],
        balance: {
          status: 'CALCULADO',
          amount: '350.00',
          advanceAmount: '100.00',
          additionalBudgetsTotal: '50.00',
          note: NOTE,
        },
      });
    const states = () =>
      Array.from(root().querySelectorAll('.pay__state'), (item) => item.textContent?.trim());

    it('shows the balance of the backend without repeating the totals of the summary', async () => {
      await open('CLIENTE', cancelled());

      expect(content()).toContain('Saldo registrado al cancelarBs 350.00');
      expect(content()).toContain(NOTE);
      expect(content()).not.toContain('Saldo esperado');
      expect(content()).not.toContain('Total actualizado');
      expect(content()).not.toContain('450.00');
      expect(root().querySelector('.pay__amount')).toBeNull();
      expect(root().querySelector('app-declare-payment-form')).toBeNull();
    });

    it('drops the empty balance card and separates declared from confirmed', async () => {
      await open('CLIENTE', cancelled());

      expect(states()).toEqual(['Declarado — sin confirmar']);
      expect(content()).toContain('no se declaran el anticipo ni el saldo');
    });

    it('says when the worker confirmed the advance', async () => {
      await open(
        'CLIENTE',
        cancelled([declaration({ declaredBy: 'TRABAJADOR', amount: '100.00' })]),
      );

      expect(states()).toEqual(['Confirmado por el trabajador']);
    });

    it('still lets the client declare a visit already made', async () => {
      fixture = TestBed.createComponent(PaymentsSectionComponent);
      fixture.componentRef.setInput('viewer', 'CLIENTE');
      fixture.componentRef.setInput(
        'workflow',
        workflow('CANCELADO', {
          visit: { orderId: ORDER_ID, performedAt: '2026-11-21T14:00:00Z', visitCost: '30.00' },
        }),
      );
      fixture.detectChanges();
      http.expectOne(PAYMENTS).flush({
        ...cancelled(),
        payments: [payment({ concept: 'VISITA', expectedAmount: '30.00' })],
      });
      http.expectOne(RECEIPTS).flush(receipts());
      await render();

      expect(content()).toContain('Bs 30.00Monto esperado');
      expect(root().querySelector('app-declare-payment-form')).not.toBeNull();
    });

    it.each([
      'El pedido se canceló sin acuerdo: no hay saldo.',
      'El pedido se canceló sin resumen económico registrado: no se calcula un saldo.',
    ])('shows NO_APLICA without an amount: «%s»', async (note) => {
      await open(
        'CLIENTE',
        overview({
          orderStatus: 'CANCELADO',
          agreement: null,
          payments: [],
          balance: {
            status: 'NO_APLICA',
            amount: null,
            advanceAmount: null,
            additionalBudgetsTotal: null,
            note,
          },
        }),
        receipts({ service: null }),
      );

      expect(content()).toContain(note);
      expect(content()).not.toContain('Saldo registrado');
      expect(content()).not.toContain('Bs ');
    });
  });
  it('never offers the client to confirm the collection of the visit', async () => {
    fixture = TestBed.createComponent(PaymentsSectionComponent);
    fixture.componentRef.setInput('viewer', 'CLIENTE');
    fixture.componentRef.setInput(
      'workflow',
      workflow('VISITA_REALIZADA', {
        visit: { orderId: ORDER_ID, performedAt: '2026-11-21T14:00:00Z', visitCost: '30.00' },
      }),
    );
    fixture.componentRef.setInput('clearance', { state: 'approved' });
    fixture.detectChanges();
    http.expectOne(PAYMENTS).flush(
      overview({
        orderStatus: 'VISITA_REALIZADA',
        payments: [payment({ concept: 'VISITA', expectedAmount: '30.00' })],
      }),
    );
    http.expectOne(RECEIPTS).flush(receipts());
    await render();

    expect(root().querySelector('app-confirm-visit-payment')).toBeNull();
    expect(content()).toContain('ya pagué');
  });

  it('fixes the advance the worker confirms to the expected amount', async () => {
    await open('TRABAJADOR');

    expect(input()?.value).toBe('25.00');
    expect(input()?.readOnly).toBe(true);
    expect(root().querySelector('.declare__button')?.textContent).toContain(
      'Confirmar que me pagaron',
    );
  });

  it('lets the client declare the amount really paid', async () => {
    await open('CLIENTE');

    expect(input()?.readOnly).toBe(false);
    expect(root().querySelector('.declare__button')?.textContent).toContain('ya pagué');
  });

  it('validates amount and method before asking for confirmation', async () => {
    await open('CLIENTE');
    await amount('0');
    await click('.declare__button');

    expect(content()).toContain('Ingrese un monto mayor que 0');
    expect(content()).toContain('Elija la forma de pago');
    expect(dialog()).toBeNull();
  });

  it('confirms, sends once and refreshes the page', async () => {
    await open('TRABAJADOR');
    await review(1);

    expect(dialog()?.textContent).toContain('Bs 25.00');
    expect(dialog()?.textContent).toContain('no se edita ni se borra');
    http.expectNone(declareUrl('ANTICIPO'));

    await confirm();
    const request = http.expectOne(declareUrl('ANTICIPO'));
    expect(request.request.body).toEqual({ amount: '25.00', method: 'QR' });
    // Mientras se envía no se puede repetir.
    await confirm();
    http.expectNone(declareUrl('ANTICIPO'));

    request.flush({
      notice: '',
      payment: payment(),
      orderTransition: 'ANTICIPO_REGISTRADO',
    });
    await render();
    expect(changed).toBe(1);
    expect(content()).toContain('pasó a «Anticipo registrado»');

    // La página entrega el flujo actualizado y se vuelven a consultar pagos y constancias.
    fixture.componentRef.setInput('workflow', workflow('ANTICIPO_REGISTRADO'));
    await render();
    http.expectOne(PAYMENTS).flush(
      overview({
        orderStatus: 'ANTICIPO_REGISTRADO',
        payments: [payment({ declarations: [declaration({ declaredBy: 'TRABAJADOR' })] })],
      }),
    );
    http.expectOne(RECEIPTS).flush(receipts());
    await render();
    expect(content()).toContain('Confirmado por el trabajador');
    expect(root().querySelector('app-declare-payment-form')).toBeNull();
    expect(content()).toContain('Declaración registrada');
  });

  describe('receipt attached as a reference (RF-41)', () => {
    async function attach(file: File): Promise<void> {
      const picker = root().querySelector<HTMLInputElement>('#declare-anticipo-reference')!;
      Object.defineProperty(picker, 'files', {
        configurable: true,
        value: { length: 1, item: () => file },
      });
      picker.dispatchEvent(new Event('change'));
      await render();
    }
    const photo = (type = 'image/jpeg', size = 2048) =>
      new File([new Uint8Array(size)], 'qr.jpg', { type });

    it('sends the declaration with the receipt as multipart', async () => {
      await open('CLIENTE');
      await amount('25');
      await attach(photo());
      expect(content()).toContain('qr.jpg · 2,0 KB');
      expect(content()).toContain('Se guarda solo como referencia');
      await review(1);

      expect(dialog()?.textContent).toContain('Con el comprobante qr.jpg');
      await confirm();
      const request = http.expectOne(declareUrl('ANTICIPO'));
      const body = request.request.body as FormData;
      expect(body).toBeInstanceOf(FormData);
      expect(body.get('amount')).toBe('25');
      expect(body.get('method')).toBe('QR');
      expect((body.get('reference') as File).name).toBe('qr.jpg');
      request.flush({ notice: '', payment: payment(), orderTransition: 'NO_APLICA' });
      await render();
      expect(content()).toContain('Declaración registrada.');
    });

    it('rejects a file that is not an image or is too large, and lets it be removed', async () => {
      await open('CLIENTE');
      await attach(photo('application/pdf'));
      expect(content()).toContain('El comprobante debe ser una imagen JPG, PNG o WebP.');
      await review(1);
      expect(dialog()).toBeNull();

      await attach(photo('image/png', 10 * 1024 * 1024 + 1));
      expect(content()).toContain('El comprobante pesa más de 10 MB.');

      await attach(photo('image/webp'));
      expect(content()).not.toContain('El comprobante pesa más');
      await click('.declare__file button');
      expect(content()).not.toContain('qr.jpg');
      await amount('25');
      await review(1);
      await confirm();
      const request = http.expectOne(declareUrl('ANTICIPO'));
      expect(request.request.body).toEqual({ amount: '25', method: 'QR' });
      request.flush({ notice: '', payment: payment(), orderTransition: 'NO_APLICA' });
      await render();
    });

    it('shows the receipt in the receipts with the notice of the backend', async () => {
      const declared = declaration({ id: 'd9', hasReference: true });
      await open(
        'TRABAJADOR',
        overview({
          payments: [
            payment({ paymentId: 'p1', declarations: [declared], comparison: 'SOLO_CLIENTE' }),
          ],
        }),
        receipts({
          payments: [{ concept: 'ANTICIPO', paymentId: 'p1', declaration: declared }],
        }),
      );

      expect(content()).toContain('· con comprobante');
      expect(content()).toContain('Comprobante adjunto (referencia)');
      expect(content()).toContain('El comprobante adjunto es solo una referencia.');
      const image = http.expectOne(
        apiUrl('orders', ORDER_ID, 'payments', 'declarations', 'd9', 'reference'),
      );
      expect(image.request.responseType).toBe('blob');
      image.flush(new Blob(['webp'], { type: 'image/webp' }));
      await render();
      expect(root().querySelector('.receipt__reference img')?.getAttribute('alt')).toBe(
        'Comprobante adjunto por el cliente (Anticipo (25 %))',
      );
    });

    it('does not show the reference notice without receipts', async () => {
      await open('CLIENTE');

      expect(content()).not.toContain('El comprobante adjunto es solo una referencia.');
      expect(root().querySelector('.receipt__reference')).toBeNull();
    });
  });

  it('sends nothing when the confirmation is dismissed', async () => {
    await open('CLIENTE');
    await review();
    await click('dialog[open] .dialog__cancel');

    expect(dialog()).toBeNull();
  });

  async function reject(status: number, message: string): Promise<void> {
    await open('CLIENTE');
    await review();
    await confirm();
    http
      .expectOne(declareUrl('ANTICIPO'))
      .flush({ statusCode: status, message }, { status, statusText: 'Error' });
    await render();
  }

  it('shows the validation error of the backend without refreshing', async () => {
    await reject(400, 'amount debe ser un monto mayor que 0');

    expect(root().querySelector('#payments-error')?.textContent).toContain('amount');
    expect(changed).toBe(0);
  });

  it.each([
    [403, 'Su perfil no está aprobado'],
    [404, 'El pedido no existe'],
    [409, 'Ya declaró este pago'],
  ])('shows a %i answer and asks the page to refresh', async (status, message) => {
    await reject(status, message);

    expect(root().querySelector('#payments-error')?.textContent).toContain(message);
    expect(changed).toBe(1);
  });

  it('closes the session and goes to the login when the token is no longer valid', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    await reject(401, 'Unauthorized');

    expect(TestBed.inject(SessionStore).isAuthenticated()).toBe(false);
    expect(navigate.mock.calls.length + navigateByUrl.mock.calls.length).toBeGreaterThan(0);
  });

  it.each([403, 404, 500])('shows and retries a %i while loading', async (status) => {
    create('CLIENTE');
    const failure = { statusCode: status, message: 'Error' };
    http.expectOne(PAYMENTS).flush(failure, { status, statusText: 'Error' });
    http.expectOne(RECEIPTS).flush(failure, { status, statusText: 'Error' });
    await render();
    expect(root().querySelectorAll('app-error-alert')).toHaveLength(2);

    root()
      .querySelectorAll<HTMLButtonElement>('app-error-alert button')
      .forEach((button) => button.click());
    await render();
    http.expectOne(PAYMENTS).flush(overview());
    http.expectOne(RECEIPTS).flush(receipts());
    await render();
    expect(content()).toContain('Monto original acordado');
  });
});
