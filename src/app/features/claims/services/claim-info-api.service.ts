import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../../core/http/api-url';
import { ClaimInfoRequest, ClaimInfoTarget } from '../models/claim-info.model';

/** RF-38: pedir más información a las partes del reclamo y responderla. */
@Service()
export class ClaimInfoApiService {
  private readonly http = inject(HttpClient);

  /** `GET /admin/claims/:claimId/info-requests`: todas, de la más antigua. */
  listForAdmin(claimId: string): Observable<ClaimInfoRequest[]> {
    return this.http.get<ClaimInfoRequest[]>(apiUrl('admin', 'claims', claimId, 'info-requests'));
  }

  /** `POST /admin/claims/:claimId/info-requests` (201): 409 si el reclamo está resuelto. */
  ask(claimId: string, target: ClaimInfoTarget, question: string): Observable<ClaimInfoRequest> {
    return this.http.post<ClaimInfoRequest>(
      apiUrl('admin', 'claims', claimId, 'info-requests'),
      { target, question },
    );
  }

  /** `GET /orders/:orderId/claim/info-requests`: solo las dirigidas a quien consulta. */
  listForOrder(orderId: string): Observable<ClaimInfoRequest[]> {
    return this.http.get<ClaimInfoRequest[]>(apiUrl('orders', orderId, 'claim', 'info-requests'));
  }

  /** `POST .../info-requests/:requestId/answer`: una vez (409 si ya respondió o está resuelto). */
  answer(orderId: string, requestId: string, answer: string): Observable<ClaimInfoRequest> {
    return this.http.post<ClaimInfoRequest>(
      apiUrl('orders', orderId, 'claim', 'info-requests', requestId, 'answer'),
      { answer },
    );
  }
}