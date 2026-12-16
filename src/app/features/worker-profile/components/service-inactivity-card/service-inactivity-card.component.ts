import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import { WorkerProfileApiService } from '../../services/worker-profile-api.service';

const INACTIVITY_ERROR = 'No se pudo consultar la actividad de sus servicios.';

/**
 * Examen final SI1: indicador de inactividad. Advierte al trabajador qué servicios (sus
 * especialidades) no recibieron solicitudes en su zona durante los últimos 30 días
 * (`GET /worker-profile/me/service-inactivity`). El backend ya envía los servicios ordenados
 * (primero los inactivos) y los mensajes listos para mostrar.
 */
@Component({
  selector: 'app-service-inactivity-card',
  imports: [DatePipe, RouterLink, ErrorAlertComponent, LoadingStateComponent],
  templateUrl: './service-inactivity-card.component.html',
  styleUrl: './service-inactivity-card.component.scss',
})
export class ServiceInactivityCardComponent {
  private readonly workerProfileApi = inject(WorkerProfileApiService);

  protected readonly timezone = DISPLAY_TIMEZONE;

  protected readonly activity = rxResource({
    stream: () => this.workerProfileApi.getServiceInactivity(),
  });

  protected readonly errorMessage = computed(() => {
    const error = this.activity.error();
    return error === undefined ? null : apiErrorMessages(error, INACTIVITY_ERROR).join(' ');
  });
}
