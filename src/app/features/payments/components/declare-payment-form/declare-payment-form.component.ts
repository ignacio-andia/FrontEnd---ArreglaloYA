import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { FileSizePipe } from '../../../../shared/pipes/file-size.pipe';
import { apiErrorMessages, apiErrorStatus } from '../../../../shared/utils/api-error-message';
import { trimmedRequired } from '../../../../shared/validators/text.validators';
import { OfferParty } from '../../../offers/models/offer.model';
import {
  ORDER_IMAGE_ACCEPT,
  ORDER_IMAGE_FORMATS,
  ORDER_IMAGE_MAX_BYTES,
  budgetAmount,
  normalizeBudgetAmount,
} from '../../../orders/validators/order.validators';
import {
  CONCEPT_LABELS,
  DeclarationResult,
  DeclarePaymentRequest,
  METHOD_LABELS,
  Payment,
  PaymentMethod,
  allowedMethods,
} from '../../models/payment.model';
import { PaymentsApiService } from '../../services/payments-api.service';

const SEND_ERROR = 'No se pudo registrar la declaración. Inténtelo de nuevo más tarde.';
const REFERENCE_TYPES: readonly string[] = ORDER_IMAGE_FORMATS.map((format) => format.mimeType);
/** Respuestas que indican que lo mostrado puede estar desactualizado. */
const STALE_STATUSES: readonly number[] = [403, 404, 409];

/**
 * «Confirmo que me pagaron» (trabajador) o «Ya pagué» (cliente) para un concepto, con
 * confirmación previa. El anticipo que confirma el trabajador es el monto esperado por el
 * backend y no se edita; en los demás casos se declara lo realmente pagado. Se puede adjuntar un
 * comprobante (RF-41), que queda solo como referencia y no se cambia después.
 */
@Component({
  selector: 'app-declare-payment-form',
  imports: [ReactiveFormsModule, ConfirmDialogComponent, FileSizePipe],
  templateUrl: './declare-payment-form.component.html',
  styleUrl: './declare-payment-form.component.scss',
})
export class DeclarePaymentFormComponent {
  private readonly paymentsApi = inject(PaymentsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly orderId = input.required<string>();
  readonly payment = input.required<Payment>();
  readonly viewer = input.required<OfferParty>();
  /** Importe que se propone: el esperado del concepto o el saldo esperado. */
  readonly suggested = input<string | null>(null);

  readonly declared = output<DeclarationResult>();
  readonly failed = output<string[]>();
  readonly stale = output();

  protected readonly methodLabels = METHOD_LABELS;
  protected readonly isWorker = computed(() => this.viewer() === 'TRABAJADOR');
  protected readonly fixedAmount = computed(
    () => this.isWorker() && this.payment().concept === 'ANTICIPO',
  );
  protected readonly methods = computed(() => allowedMethods(this.payment().concept));
  protected readonly conceptLabel = computed(() => CONCEPT_LABELS[this.payment().concept]);
  protected readonly fieldId = computed(() => `declare-${this.payment().concept.toLowerCase()}`);
  protected readonly actionLabel = computed(() =>
    this.isWorker() ? 'Confirmar que me pagaron' : 'Declarar que ya pagué',
  );

  protected readonly form = this.fb.group({
    amount: this.fb.control('', [trimmedRequired, budgetAmount]),
    method: this.fb.control<PaymentMethod | ''>('', [Validators.required]),
  });
  protected readonly submitted = signal(false);
  protected readonly pending = signal<DeclarePaymentRequest | null>(null);
  protected readonly sending = signal(false);

  protected readonly referenceAccept = ORDER_IMAGE_ACCEPT;
  protected readonly referenceMaxBytes = ORDER_IMAGE_MAX_BYTES;
  /** Comprobante elegido (opcional). */
  protected readonly reference = signal<File | null>(null);
  protected readonly referenceError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const suggested = this.suggested();
      const amount = this.form.controls.amount;
      if (suggested !== null && (amount.pristine || this.fixedAmount())) {
        amount.setValue(suggested);
      }
      if (this.methods().length === 1) {
        this.form.controls.method.setValue(this.methods()[0]);
      }
    });
  }

  protected amountError(): string | null {
    const control = this.form.controls.amount;
    if (control.valid || !(control.touched || this.submitted())) {
      return null;
    }
    return control.hasError('required')
      ? 'Indique el monto.'
      : 'Ingrese un monto mayor que 0, con hasta 8 dígitos enteros y 2 decimales.';
  }

  protected methodError(): boolean {
    const control = this.form.controls.method;
    return control.invalid && (control.touched || this.submitted());
  }

  protected chooseReference(event: Event): void {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    const file = input?.files?.item(0) ?? null;
    this.reference.set(null);
    this.referenceError.set(null);
    if (file === null) {
      return;
    }
    if (!REFERENCE_TYPES.includes(file.type)) {
      this.referenceError.set('El comprobante debe ser una imagen JPG, PNG o WebP.');
    } else if (file.size > ORDER_IMAGE_MAX_BYTES) {
      this.referenceError.set('El comprobante pesa más de 10 MB.');
    } else {
      this.reference.set(file);
    }
  }

  protected removeReference(input: HTMLInputElement): void {
    input.value = '';
    this.reference.set(null);
    this.referenceError.set(null);
  }

  protected review(): void {
    this.submitted.set(true);
    this.failed.emit([]);
    const { amount, method } = this.form.getRawValue();
    if (this.form.invalid || method === '' || this.referenceError() !== null) {
      return;
    }
    this.pending.set({
      amount: normalizeBudgetAmount(amount),
      method,
      reference: this.reference(),
    });
  }

  protected confirm(): void {
    const request = this.pending();
    if (request === null || this.sending()) {
      return;
    }
    this.sending.set(true);
    this.paymentsApi
      .declare(this.orderId(), this.payment().concept, request)
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.pending.set(null);
          this.declared.emit(result);
        },
        error: (error: unknown) => {
          this.pending.set(null);
          this.failed.emit(apiErrorMessages(error, SEND_ERROR));
          if (STALE_STATUSES.includes(apiErrorStatus(error) ?? 0)) {
            this.stale.emit();
          }
        },
      });
  }
}
