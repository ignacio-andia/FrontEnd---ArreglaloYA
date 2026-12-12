import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SessionStore } from '../../../../core/auth/session.store';
import { apiUrl } from '../../../../core/http/api-url';
import { apiErrorInterceptor } from '../../../../core/interceptors/api-error.interceptor';
import { authInterceptor } from '../../../../core/interceptors/auth.interceptor';
import { stubObjectUrls } from '../../../orders/testing/order.fixtures';
import { localFile, userWithRoles } from '../../testing/worker-profile.fixtures';
import { WorkerPhotoPanelComponent } from './worker-photo-panel.component';

const PHOTO_URL = apiUrl('worker-profile', 'me', 'photo');
const MB = 1024 * 1024;

describe('WorkerPhotoPanelComponent (RF-11)', () => {
  let fixture: ComponentFixture<WorkerPhotoPanelComponent>;
  let element: HTMLElement;
  let httpTesting: HttpTestingController;
  let urls: ReturnType<typeof stubObjectUrls>;
  let changes: (string | null)[];

  function render(photoUpdatedAt: string | null): void {
    sessionStorage.clear();
    urls = stubObjectUrls();
    TestBed.configureTestingModule({
      providers: [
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
    fixture = TestBed.createComponent(WorkerPhotoPanelComponent);
    fixture.componentRef.setInput('photoUpdatedAt', photoUpdatedAt);
    changes = [];
    fixture.componentInstance.changed.subscribe((value) => changes.push(value));
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  afterEach(() => {
    httpTesting.verify();
    sessionStorage.clear();
  });

  function pending(method: string): Promise<TestRequest> {
    return vi.waitFor(() => httpTesting.expectOne({ url: PHOTO_URL, method }));
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function choose(file: File): void {
    const input = element.querySelector<HTMLInputElement>('#photo-file')!;
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: { length: 1, item: () => file },
    });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function button(text: string): HTMLButtonElement | undefined {
    return [...element.querySelectorAll<HTMLButtonElement>('button')].find(
      (item) => item.textContent?.trim() === text,
    );
  }

  it('without a photo asks nothing and offers to choose one', async () => {
    render(null);
    await settle();

    httpTesting.expectNone(PHOTO_URL);
    expect(element.textContent).toContain('Todavía no tiene foto.');
    expect(element.textContent).toContain('Elegir una foto');
    expect(button('Quitar foto')).toBeUndefined();
    expect(button('Guardar foto')?.disabled).toBe(true);
  });

  it('shows the own photo fetched with the token', async () => {
    render('2026-12-12T15:00:00.000Z');
    const request = await pending('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-token');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['webp'], { type: 'image/webp' }));
    await settle();

    const image = element.querySelector<HTMLImageElement>('img.photo__image');
    expect(image?.getAttribute('src')).toBe(urls.created[0]);
    expect(image?.getAttribute('alt')).toBe('Su foto de perfil');
    expect(button('Quitar foto')).toBeDefined();
  });

  it('rejects a wrong format or a heavy file before sending it', async () => {
    render(null);
    await settle();

    choose(localFile('foto.gif', 'image/gif'));
    expect(element.textContent).toContain('Elija una foto JPG, PNG o WebP.');
    expect(button('Guardar foto')?.disabled).toBe(true);

    choose(localFile('foto.jpg', 'image/jpeg', 5 * MB + 1));
    expect(element.textContent).toContain('La foto pesa más de 5 MB.');
    httpTesting.expectNone(PHOTO_URL);
  });

  it('uploads the chosen file as multipart and reports the new date', async () => {
    render(null);
    await settle();

    choose(localFile('foto.png', 'image/png'));
    button('Guardar foto')!.click();
    const request = await pending('PUT');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect((request.request.body as FormData).get('file')).toBeInstanceOf(File);
    request.flush({ photoUpdatedAt: '2026-12-12T16:00:00.000Z' });
    await settle();

    expect(changes).toEqual(['2026-12-12T16:00:00.000Z']);
    expect(element.textContent).toContain('Foto guardada.');
  });

  it('shows the backend error when the upload fails', async () => {
    render(null);
    await settle();

    choose(localFile('foto.jpg', 'image/jpeg'));
    button('Guardar foto')!.click();
    (await pending('PUT')).flush(
      { statusCode: 400, message: 'El archivo no es una imagen válida o está dañado' },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'El archivo no es una imagen válida o está dañado',
    );
    expect(changes).toEqual([]);
  });

  it('removes the photo', async () => {
    render('2026-12-12T15:00:00.000Z');
    (await pending('GET')).flush(new Blob(['webp'], { type: 'image/webp' }));
    await settle();

    button('Quitar foto')!.click();
    (await pending('DELETE')).flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(changes).toEqual([null]);
    expect(element.textContent).toContain('Foto quitada.');
  });
});
