import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../core/http/api-url';
import { apiErrorInterceptor } from '../../../../core/interceptors/api-error.interceptor';
import { OfferParty } from '../../models/offer.model';
import { OfferPriceComparison, priceComparisonDetail } from '../../models/offer-price.model';
import { OFFER_ID } from '../../testing/offers.fixtures';
import { OfferPriceComparisonComponent } from './offer-price-comparison.component';

const RECEIVED = apiUrl('offers', 'received', OFFER_ID, 'price-comparison');
const OWN = apiUrl('offers', 'me', OFFER_ID, 'price-comparison');

function comparison(overrides: Partial<OfferPriceComparison> = {}): OfferPriceComparison {
  return {
    offerId: OFFER_ID,
    amount: '260.00',
    category: { id: 'c1', name: 'Plomería' },
    sampleSize: 3,
    minimumSample: 3,
    tolerancePercent: 10,
    categoryAverage: '200.00',
    differencePercent: 30,
    position: 'POR_ENCIMA',
    ...overrides,
  };
}

describe('priceComparisonDetail', () => {
  it('explains how far the price is from the average of its category', () => {
    expect(priceComparisonDetail(comparison())).toBe(
      'Promedio en Plomería: Bs 200.00 (3 servicios acordados). Este precio es 30 % más caro que el promedio.',
    );
    expect(
      priceComparisonDetail(comparison({ position: 'POR_DEBAJO', differencePercent: -12.5 })),
    ).toBe(
      'Promedio en Plomería: Bs 200.00 (3 servicios acordados). Este precio es 12,5 % más barato que el promedio.',
    );
    expect(priceComparisonDetail(comparison({ position: 'DENTRO', differencePercent: 5 }))).toBe(
      'Promedio en Plomería: Bs 200.00 (3 servicios acordados). Este precio está a 5 % del promedio, dentro del margen de ±10 %.',
    );
  });

  it('says why it does not compare when the category has too few agreed services', () => {
    expect(
      priceComparisonDetail(
        comparison({
          sampleSize: 1,
          categoryAverage: null,
          differencePercent: null,
          position: 'SIN_DATOS',
        }),
      ),
    ).toBe(
      'En Plomería hay 1 servicio acordado; se necesitan al menos 3 para calcular un promedio confiable.',
    );
  });
});

describe('OfferPriceComparisonComponent', () => {
  let fixture: ComponentFixture<OfferPriceComparisonComponent>;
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
  const badge = () => root().querySelector('.price__badge');

  async function render(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  const request = (url: string) =>
    vi.waitFor(() => {
      fixture.detectChanges();
      return http.expectOne(url);
    });

  function create(viewer: OfferParty): void {
    fixture = TestBed.createComponent(OfferPriceComparisonComponent);
    fixture.componentRef.setInput('offerId', OFFER_ID);
    fixture.componentRef.setInput('viewer', viewer);
    fixture.detectChanges();
  }

  async function expand(): Promise<void> {
    const details = root().querySelector('details') as HTMLDetailsElement;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
    await render();
  }

  it('does not ask anything until it is opened', async () => {
    create('CLIENTE');
    await render();

    http.expectNone(RECEIVED);
    expect(badge()).toBeNull();
  });

  it('shows the client whether the price is above the average', async () => {
    create('CLIENTE');
    await expand();
    (await request(RECEIVED)).flush(comparison());
    await render();

    expect(badge()?.textContent?.trim()).toBe('Por encima del promedio');
    expect(badge()?.getAttribute('data-position')).toBe('POR_ENCIMA');
    expect(root().querySelector('.price__detail')?.textContent).toContain('30 % más caro');
  });

  it('uses the worker endpoint for the worker and explains a missing average', async () => {
    create('TRABAJADOR');
    await expand();
    (await request(OWN)).flush(
      comparison({
        sampleSize: 0,
        categoryAverage: null,
        differencePercent: null,
        position: 'SIN_DATOS',
      }),
    );
    await render();

    expect(badge()?.textContent?.trim()).toBe('Sin datos suficientes');
    expect(root().querySelector('.price__detail')?.textContent).toContain(
      'se necesitan al menos 3',
    );
  });

  it('shows an error and retries', async () => {
    create('CLIENTE');
    await expand();
    (await request(RECEIVED)).flush(null, { status: 500, statusText: 'Server Error' });
    await render();
    expect(root().querySelector('[role="alert"]')).not.toBeNull();

    (root().querySelector('.alert__retry') as HTMLButtonElement).click();
    (await request(RECEIVED)).flush(comparison({ position: 'DENTRO', differencePercent: 5 }));
    await render();

    expect(badge()?.textContent?.trim()).toBe('Dentro del promedio');
  });
});
