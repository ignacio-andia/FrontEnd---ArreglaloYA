import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../../core/auth/session.store';
import { apiUrl } from '../../../core/http/api-url';
import { apiErrorInterceptor } from '../../../core/interceptors/api-error.interceptor';
import { authInterceptor } from '../../../core/interceptors/auth.interceptor';
import { NormalizedApiError } from '../../../core/models/api-error.model';
import {
  CreateWorkerProfileRequest,
  ServiceInactivity,
  WorkerEligibility,
} from '../models/worker-profile.model';
import { CATEGORIES, ZONE, userWithRoles, workerProfile } from '../testing/worker-profile.fixtures';
import { WorkerProfileApiService } from './worker-profile-api.service';

describe('WorkerProfileApiService', () => {
  let service: WorkerProfileApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(SessionStore).setSession({
      accessToken: 'jwt-token',
      tokenType: 'Bearer',
      user: userWithRoles(['CLIENTE']),
    });
    service = TestBed.inject(WorkerProfileApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    sessionStorage.clear();
  });

  it('creates the profile with the exact CreateWorkerProfileDto and the token', async () => {
    const request: CreateWorkerProfileRequest = {
      yearsOfExperience: 5,
      description: 'Instalaciones sanitarias',
      zoneId: ZONE.id,
      categoryIds: [CATEGORIES[0].id, CATEGORIES[1].id],
    };
    const result = firstValueFrom(service.createProfile(request));

    const req = httpTesting.expectOne(apiUrl('worker-profile'));
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-token');
    expect(req.request.body).toEqual(request);
    req.flush(workerProfile(), { status: 201, statusText: 'Created' });

    expect(await result).toEqual(workerProfile());
  });

  it('omits the description when absent and never sends extra properties', () => {
    const withExtras = {
      yearsOfExperience: 0,
      zoneId: ZONE.id,
      categoryIds: [CATEGORIES[0].id],
      status: 'APROBADO',
    };

    service.createProfile(withExtras).subscribe();

    const req = httpTesting.expectOne(apiUrl('worker-profile'));
    expect(req.request.body).toEqual({
      yearsOfExperience: 0,
      zoneId: ZONE.id,
      categoryIds: [CATEGORIES[0].id],
    });
    req.flush(workerProfile(), { status: 201, statusText: 'Created' });
  });

  it('gets the own profile', async () => {
    const result = firstValueFrom(service.getOwnProfile());

    const req = httpTesting.expectOne(apiUrl('worker-profile', 'me'));
    expect(req.request.method).toBe('GET');
    req.flush(workerProfile({ status: 'PENDIENTE' }));

    expect((await result).status).toBe('PENDIENTE');
  });

  it('propagates the duplicate profile error (409)', async () => {
    const result = firstValueFrom(
      service.createProfile({
        yearsOfExperience: 1,
        zoneId: ZONE.id,
        categoryIds: [CATEGORIES[0].id],
      }),
    ).catch((error: unknown) => error);

    httpTesting.expectOne(apiUrl('worker-profile')).flush(
      {
        statusCode: 409,
        message: 'Esta cuenta ya tiene un perfil de trabajador',
        error: 'Conflict',
      },
      { status: 409, statusText: 'Conflict' },
    );

    expect(await result).toEqual<NormalizedApiError>({
      statusCode: 409,
      messages: ['Esta cuenta ya tiene un perfil de trabajador'],
      error: 'Conflict',
    });
  });

  it('includes the optional schedules in CreateWorkerProfileDto', () => {
    service
      .createProfile({
        yearsOfExperience: 3,
        zoneId: ZONE.id,
        categoryIds: [CATEGORIES[0].id],
        schedules: [{ dayOfWeek: 'LUNES', startTime: '08:00', endTime: '12:00', isActive: true }],
      })
      .subscribe();

    const req = httpTesting.expectOne(apiUrl('worker-profile'));
    expect(req.request.body).toEqual({
      yearsOfExperience: 3,
      zoneId: ZONE.id,
      categoryIds: [CATEGORIES[0].id],
      schedules: [{ dayOfWeek: 'LUNES', startTime: '08:00', endTime: '12:00', isActive: true }],
    });
    req.flush(workerProfile(), { status: 201, statusText: 'Created' });
  });

  it('patches only the given UpdateWorkerProfileDto properties', () => {
    service.updateProfile({ description: null }).subscribe();

    const req = httpTesting.expectOne(apiUrl('worker-profile', 'me'));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ description: null });
    req.flush(workerProfile());
  });

  it('replaces the specialties and the schedules', () => {
    service.replaceSpecialties([CATEGORIES[1].id]).subscribe();
    const specialties = httpTesting.expectOne(apiUrl('worker-profile', 'me', 'specialties'));
    expect(specialties.request.method).toBe('PUT');
    expect(specialties.request.body).toEqual({ categoryIds: [CATEGORIES[1].id] });
    specialties.flush(workerProfile());

    service.replaceSchedules([]).subscribe();
    const schedules = httpTesting.expectOne(apiUrl('worker-profile', 'me', 'schedules'));
    expect(schedules.request.method).toBe('PUT');
    expect(schedules.request.body).toEqual({ schedules: [] });
    schedules.flush(workerProfile());
  });

  it('submits the profile for review without a body', () => {
    service.submitForReview().subscribe();

    const req = httpTesting.expectOne(apiUrl('worker-profile', 'me', 'submit'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    req.flush(workerProfile({ status: 'PENDIENTE', canEdit: false }));
  });

  it('gets the status with its history', async () => {
    const result = firstValueFrom(service.getStatus());

    httpTesting
      .expectOne(apiUrl('worker-profile', 'me', 'status'))
      .flush({ status: 'BORRADOR', statusReason: null, history: [] });

    expect((await result).status).toBe('BORRADOR');
  });

  it('gets the eligibility with the pending zone change request and canTakeNewWork', async () => {
    const eligibility: WorkerEligibility = {
      eligible: true,
      status: 'APROBADO',
      message: 'Su perfil de trabajador está aprobado.',
      reason: null,
      pendingZoneChangeRequest: {
        id: 'e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b',
        toZone: { id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', name: 'Zona Sur', isActive: true },
        createdAt: '2026-11-20T14:00:00.000Z',
      },
      canTakeNewWork: false,
    };
    const result = firstValueFrom(service.getEligibility());

    const req = httpTesting.expectOne(apiUrl('worker-profile', 'me', 'eligibility'));
    expect(req.request.method).toBe('GET');
    req.flush(eligibility);

    expect(await result).toEqual(eligibility);
  });

  it('reads the service inactivity indicator of the authenticated worker (examen final SI1)', async () => {
    const inactivity: ServiceInactivity = {
      windowDays: 30,
      since: '2026-11-15T18:00:00.000Z',
      zone: { id: ZONE.id, name: ZONE.name },
      services: [],
      totalServices: 0,
      inactiveCount: 0,
      message: 'Aún no registró especialidades.',
    };
    const result = firstValueFrom(service.getServiceInactivity());

    const req = httpTesting.expectOne(apiUrl('worker-profile', 'me', 'service-inactivity'));
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-token');
    req.flush(inactivity);

    expect(await result).toEqual(inactivity);
  });
});
