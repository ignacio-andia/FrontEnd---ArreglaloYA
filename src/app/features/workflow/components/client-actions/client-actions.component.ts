import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { apiErrorStatus } from '../../../../shared/utils/api-error-message';
import { trimmedMaxLength } from '../../../../shared/validators/text.validators';
import { CancellationReasonComponent } from '../../../orders/components/cancellation-reason/cancellation-reason.component';
import { cancellationFailure } from '../../../orders/utils/cancellation-error';
import {
  NO_SHOW_DESCRIPTION_MAX_LENGTH,
  NO_SHOW_STATUSES,
  NoShowResult,
  STALE_ACTION_STATUSES,
  Workflow,
  hasVisitCost,
} from '../../models/workflow.model';
import { WorkflowApiService } from '../../services/workflow-api.service';
import { actionErrorMessages } from '../../utils/action-error';

const CANCEL_ERROR = 'No se pudo cancelar el trabajo. Inténtelo de nuevo más tarde.';
const REPORT_ERROR = 'No se pudo registrar el reporte. Inténtelo de nuevo más tarde.';

/**
 * Situaciones especiales que el cliente resuelve sobre un trabajo acordado: «Cancelar trabajo»
 * (#90, RF-34) y «El trabajador no llegó» (#91, RF-36). La plataforma no decide nada sobre el
 * dinero ya pagado ni penaliza por el reporte. El reporte se ofrece desde la hora de inicio acordada + la tolerancia (30 min, RF-36), que calcula el backend.
 */
@Component({
  selector: 'app-client-actions',
  imports: [DatePipe, ReactiveFormsModule, CancellationReasonComponent, ConfirmDialogComponent],
  templateUrl: './client-actions.component.html',
  styleUrl: './client-actions.component.scss',
})
export class ClientActionsComponent {
  private readonly workflowApi = inject(WorkflowApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly workflow = input.required<Workflow>();
  /** El flujo se está volviendo a consultar: lo mostrado puede estar desactualizado. */
  readonly refreshing = input(false);

  readonly cancelled = output();
  readonly reported = output<NoShowResult>();
  /** Mensajes de una acción rechazada; vacío al volver a intentarlo. */
  readonly failed = output<string[]>();
  /** Lo mostrado puede estar desactualizado. */
  readonly stale = output();

  private readonly reasonField = viewChild.required(CancellationReasonComponent);
  protected readonly descriptionMaxLength = NO_SHOW_DESCRIPTION_MAX_LENGTH;
  protected readonly description = inject(NonNullableFormBuilder).control('', [
    trimmedMaxLength(NO_SHOW_DESCRIPTION_MAX_LENGTH),
  ]);
  private readonly descriptionField =
    viewChild<ElementRef<HTMLTextAreaElement>>('descriptionField');

    protected readonly timezone = DISPLAY_TIMEZONE;
  /** Hora actual; se actualiza cada 30 s para que el botón aparezca al cumplirse la tolerancia. */
  private readonly now = signal(Date.now());

  /** Desde cuándo se puede reportar (lo calcula el backend), si corresponde reportar. */
  private readonly reportableFrom = computed(() => {
    const { status, noShowReport, noShowReportableFrom } = this.workflow();
    return NO_SHOW_STATUSES.includes(status) && noShowReport === null ? noShowReportableFrom : null;
  });
  /** RF-36: se ofrece antes de la visita y del inicio, tras la tolerancia y solo una vez. */
   protected readonly canReport = computed(() => {
    const from = this.reportableFrom();
    return from !== null && Date.parse(from) <= this.now();
  });
  /** Todavía dentro de la tolerancia: se dice desde cuándo se podrá reportar. */
  protected readonly waitingUntil = computed(() => {
    const from = this.reportableFrom();
    return from !== null && Date.parse(from) > this.now() ? from : null;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }
  protected readonly alreadyReported = computed(() => this.workflow().noShowReport !== null);

  protected readonly pendingBudget = computed(() =>
    this.workflow().additionalBudgets.some((budget) => budget.status === 'PENDIENTE'),
  );
  protected readonly visitToPay = computed(() =>
    hasVisitCost(this.workflow().visit?.visitCost ?? null),
  );

  /** Se cierra la confirmación si el pedido cambia de estado mientras está abierta. */
  protected readonly confirming = linkedSignal<unknown, 'cancel' | 'report' | null>({
    source: () => this.workflow().status,
    computation: () => null,
  });
  protected readonly sending = signal(false);
  /** Ya se envió y falta que la página traiga el flujo actualizado. */
  protected readonly sent = linkedSignal({ source: this.workflow, computation: () => false });
  /** No se admite otro envío: hay uno en curso o el flujo todavía no está al día. */
  private readonly busy = computed(() => this.sending() || this.sent() || this.refreshing());

  protected ask(action: 'cancel' | 'report'): void {
    this.failed.emit([]);
    if (action === 'cancel') {
      this.reasonField().clearWarning();
    }
    this.confirming.set(action);
  }

  protected cancel(): void {
    if (this.busy()) {
      return;
    }
    const reason = this.reasonField().read();
    if (reason === null) {
      return;
    }
    const { orderId } = this.workflow();
    this.send(
      () => this.workflowApi.cancelWork(orderId, reason),
      () => this.cancelled.emit(),
      (error) => this.onCancelError(error),
    );
  }

  protected report(): void {
    if (this.description.invalid) {
      this.description.markAsTouched();
      this.descriptionField()?.nativeElement.focus();
      return;
    }
    const { orderId } = this.workflow();
    this.send(
      () => this.workflowApi.reportNoShow(orderId, this.description.value.trim()),
      (result) => this.reported.emit(result),
      (error) =>
        this.reject(
          actionErrorMessages(error, REPORT_ERROR),
          STALE_ACTION_STATUSES.includes(apiErrorStatus(error) ?? 0),
        ),
    );
  }

  private send<T>(
    request: () => Observable<T>,
    done: (result: T) => void,
    fail: (error: unknown) => void,
  ): void {
    if (this.busy()) {
      return;
    }
    this.sending.set(true);
    request()
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.confirming.set(null);
          this.sent.set(true);
          done(result);
        },
        error: fail,
      });
  }

  private onCancelError(error: unknown): void {
    const failure = cancellationFailure(error, CANCEL_ERROR);
    if (failure.kind === 'reason') {
      this.reasonField().reject();
      return;
    }
    this.reject(failure.messages, failure.stale);
  }

  /** Cierra la confirmación, muestra el rechazo y, si procede, pide volver a consultar. */
  private reject(messages: string[], stale: boolean): void {
    this.confirming.set(null);
    this.failed.emit(messages);
    if (stale) {
      this.stale.emit();
    }
  }
}
