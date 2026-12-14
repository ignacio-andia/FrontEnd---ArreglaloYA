import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../../core/http/api-url';
import {
  NegotiationRules,
  NegotiationSettingsOverview,
  UpdateNegotiationSettingsRequest,
} from '../models/negotiation-settings.model';

/**
 * Parámetros de negociación (RF-23). Cualquier usuario con sesión consulta los vigentes
 * (`/api/negotiation-settings`); el administrador los cambia (`/api/admin/negotiation-settings`).
 */
@Service()
export class NegotiationSettingsApiService {
  private readonly http = inject(HttpClient);

  /** `GET /negotiation-settings` (#126): vigencia y máximo de rondas vigentes. */
  getRules(): Observable<NegotiationRules> {
    return this.http.get<NegotiationRules>(apiUrl('negotiation-settings'));
  }

  /** `GET /admin/negotiation-settings` (#127): versión vigente e historial. */
  getSettings(): Observable<NegotiationSettingsOverview> {
    return this.http.get<NegotiationSettingsOverview>(this.adminUrl());
  }

  /** `PUT /admin/negotiation-settings` (#128): crea una versión nueva. 409 si nada cambió. */
  updateSettings(body: UpdateNegotiationSettingsRequest): Observable<NegotiationSettingsOverview> {
    return this.http.put<NegotiationSettingsOverview>(this.adminUrl(), {
      offerValidityHours: body.offerValidityHours,
      maxRounds: body.maxRounds,
      orderValidityDays: body.orderValidityDays,
    });
  }

  private adminUrl(): string {
    return apiUrl('admin', 'negotiation-settings');
  }
}
