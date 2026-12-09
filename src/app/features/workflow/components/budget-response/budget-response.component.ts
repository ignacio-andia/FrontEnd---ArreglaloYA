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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { apiErrorStatus } from '../../../../shared/utils/api-error-message';
import { trimmedMaxLength, trimmedRequired } from '../../../../shared/validators/text.validators';
import { OfferParty } from '../../../offers/models/offer.model';
import { budgetAmount, normalizeBudgetAmount } from '../../../orders/validators/order.validators';
import {
  AdditionalBudget,
  BUDGET_COUNTER_NOTE_MAX_LENGTH,
  BUDGET_REJECT_REASON_MAX_LENGTH,
  BudgetResult,
  STALE_ACTION_STATUSES,
} from '../../models/workflow.model';
import { WorkflowApiService } from '../../services/workflow-api.service';
import { actionErrorMessages } from '../../utils/action-error';

const SEND_ERROR = 'No se pudo enviar su respuesta. Inténtelo de nuevo más tarde.';

type BudgetAction = 'accept' | 'reject' | 'counter';

/**
 * Respuesta al presupuesto adicional pendiente de la parte que tiene el turno (CU-27 A1): el
 * cliente responde la propuesta o la contraoferta del trabajador; el trabajador, la contraoferta
 * del cliente. Acepta (#88), rechaza y cierra el pedido (#113) o, si quedan rondas, contraoferta
 * solo el monto (#129). El backend vuelve a validar el turno y las rondas.
 */
@Component({
  selector: 'app-budget-response',
  imports: [ReactiveFormsModule, ConfirmDialogComponent],
  templateUrl: './budget-response.component.html',
  styleUrl: './budget-response.component.scss',
})
export class BudgetResponseComponent {
  private readonly workflowApi = inject(WorkflowApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly orderId = input.required<string>();
  readonly budget = input.required<AdditionalBudget>();
  /** Quién responde: la parte que tiene el turno. */
  readonly party = input.required<OfferParty>();

  readonly responded = output<BudgetResult>();
  /** Mensajes de una respuesta rechazada; vacío al volver a intentarlo. */
  readonly failed = output<string[]>();
  /** Lo mostrado puede estar desactualizado. */
  readonly stale = output();

  protected readonly noteMaxLength = BUDGET_COUNTER_NOTE_MAX_LENGTH;
  protected readonly isClient = computed(() => this.party() === 'CLIENTE');
  /** Quedan rondas: se puede proponer otro monto. */
  protected readonly canCounter = computed(() => this.budget().round < this.budget().maxRounds);
  protected readonly otherParty = computed(() =>
    this.isClient() ? 'el trabajador' : 'el cliente',
  );

  protected readonly reason = this.fb.control('', [
    trimmedMaxLength(BUDGET_REJECT_REASON_MAX_LENGTH),
  ]);
  protected readonly counter = this.fb.group({
    amount: this.fb.control('', [trimmedRequired, budgetAmount]),
    note: this.fb.control('', [trimmedMaxLength(BUDGET_COUNTER_NOTE_MAX_LENGTH)]),
  });
  protected readonly counterSubmitted = signal(false);
  private readonly reasonField = viewChild<ElementRef<HTMLTextAreaElement>>('reasonField');
  private readonly amountField = viewChild<ElementRef<HTMLInputElement>>('amountField');
  private readonly noteField = viewChild<ElementRef<HTMLTextAreaElement>>('noteField');

  protected readonly confirming = signal<BudgetAction | null>(null);
  protected readonly sending = signal(false);
  /** Ya se respondió y falta que la página traiga el flujo actualizado. */
  protected readonly sent = linkedSignal({ source: this.budget, computation: () => false });

  protected ask(action: BudgetAction): void {
    this.failed.emit([]);
    this.counterSubmitted.set(false);
    this.confirming.set(action);
  }

  protected amountError(): string | null {
    const control = this.counter.controls.amount;
    if (control.valid || !(control.touched || this.counterSubmitted())) {
      return null;
    }
    return control.hasError('required')
      ? 'Indique el monto que propone.'
      : 'Ingrese un monto mayor que 0, con hasta 8 dígitos enteros y 2 decimales.';
  }

  protected noteInvalid(): boolean {
    const control = this.counter.controls.note;
    return control.invalid && (control.touched || this.counterSubmitted());
  }

  protected accept(): void {
    this.send(this.workflowApi.acceptBudget(this.orderId(), this.budget().id));
  }

  protected reject(): void {
    if (this.reason.invalid) {
      this.reason.markAsTouched();
      this.reasonField()?.nativeElement.focus();
      return;
    }
    const reason = this.reason.value.trim();
    this.send(this.workflowApi.rejectBudget(this.orderId(), this.budget().id, reason));
  }

  protected sendCounter(): void {
    this.counterSubmitted.set(true);
    const { amount, note } = this.counter.controls;
    if (amount.invalid) {
      this.amountField()?.nativeElement.focus();
      return;
    }
    if (note.invalid) {
      this.noteField()?.nativeElement.focus();
      return;
    }
    this.send(
      this.workflowApi.counterBudget(this.orderId(), this.budget().id, {
        amount: normalizeBudgetAmount(amount.value),
        note: note.value.trim(),
      }),
    );
  }

  private send(request: Observable<BudgetResult>): void {
    if (this.sending() || this.sent()) {
      return;
    }
    this.sending.set(true);
    request
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.confirming.set(null);
          this.sent.set(true);
          this.responded.emit(result);
        },
        error: (error: unknown) => {
          this.confirming.set(null);
          this.failed.emit(actionErrorMessages(error, SEND_ERROR));
          if (STALE_ACTION_STATUSES.includes(apiErrorStatus(error) ?? 0)) {
            this.stale.emit();
          }
        },
      });
  }
}
