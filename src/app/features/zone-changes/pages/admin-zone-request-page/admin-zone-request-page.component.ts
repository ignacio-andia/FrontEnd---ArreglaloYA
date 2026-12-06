import { DatePipe } from '@angular/common';
import { Component, computed, inject, linkedSignal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { apiErrorMessages, apiErrorStatus } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import {
  ActionNotice,
  ActionNoticeComponent,
} from '../../../workflow/components/action-notice/action-notice.component';
import { WORKER_PROFILE_STATUS_LABELS } from '../../../worker-profile/models/worker-profile-status.model';
import { ZoneRequestDecisionComponent } from '../../components/zone-request-decision/zone-request-decision.component';
import {
  CANCELLATION_CAUSE_LABELS,
  ZONE_CHANGE_STATUS_LABELS,
} from '../../models/zone-change.model';
import { ZoneChangesApiService } from '../../services/zone-changes-api.service';

const REQUEST_ERROR = 'No se pudo cargar la solicitud.';

/**
 * Detalle de una solicitud de cambio de zona: trabajador, zonas, motivo y, si está pendiente, la
 * decisión. Si ya se resolvió muestra quién, cuándo y con qué comentario.
 */
@Component({
  selector: 'app-admin-zone-request-page',
  imports: [
    DatePipe,
    RouterLink,
    ActionNoticeComponent,
    EmptyStateComponent,
    ErrorAlertComponent,
    LoadingStateComponent,
    ZoneRequestDecisionComponent,
  ],
  templateUrl: './admin-zone-request-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss'],
})
export class AdminZoneRequestPageComponent {
  private readonly zoneApi = inject(ZoneChangesApiService);

  protected readonly labels = ZONE_CHANGE_STATUS_LABELS;
  protected readonly profileLabels = WORKER_PROFILE_STATUS_LABELS;
  protected readonly causeLabels = CANCELLATION_CAUSE_LABELS;
  protected readonly timezone = DISPLAY_TIMEZONE;

  private readonly requestId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('requestId') ?? '')),
    { requireSync: true },
  );

  protected readonly detail = rxResource({
    params: () => this.requestId(),
    stream: ({ params }) => this.zoneApi.get(params),
  });
  protected readonly current = computed(() =>
    this.detail.hasValue() ? this.detail.value() : null,
  );
  protected readonly notFound = computed(() => {
    const status = apiErrorStatus(this.detail.error());
    return status === 404 || status === 400;
  });
  protected readonly errorMessage = computed(() => {
    const error = this.detail.error();
    return error === undefined || this.notFound()
      ? null
      : apiErrorMessages(error, REQUEST_ERROR).join(' ');
  });

  /** Se borra al pasar a otra solicitud. */
  protected readonly notice = linkedSignal<string, ActionNotice | null>({
    source: this.requestId,
    computation: () => null,
  });

  protected refresh(): void {
    this.notice.set(null);
    this.detail.reload();
  }

  protected onDecided(message: string): void {
    this.notice.set({ failed: false, messages: [message] });
    this.detail.reload();
  }

  protected onFailed(messages: string[]): void {
    this.notice.set(messages.length === 0 ? null : { failed: true, messages });
  }

  protected reload(): void {
    this.detail.reload();
  }
}
