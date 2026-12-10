import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import {
  CLAIM_INFO_QUESTION_MAX_LENGTH,
  CLAIM_INFO_TARGETS,
  CLAIM_INFO_TARGET_LABELS,
  ClaimInfoTarget,
} from '../../models/claim-info.model';
import { Claim } from '../../models/claim.model';
import { ClaimInfoApiService } from '../../services/claim-info-api.service';

const LIST_ERROR = 'No se pudieron cargar las preguntas del reclamo.';
const ASK_ERROR = 'No se pudo enviar la pregunta. Inténtelo de nuevo más tarde.';
const QUESTION_REQUIRED = 'Escriba la pregunta.';

/**
 * RF-38 (CU-38 paso 3): el administrador pide más información al cliente o al trabajador y ve
 * sus respuestas. Plegable: las preguntas se piden al abrirlo y se vuelven a pedir al enviar una.
 */
@Component({
  selector: 'app-claim-info-admin',
  imports: [DatePipe, ReactiveFormsModule, ErrorAlertComponent, LoadingStateComponent],
  templateUrl: './claim-info-admin.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', '../claim-info.scss'],
})
export class ClaimInfoAdminComponent {
  private readonly api = inject(ClaimInfoApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly claim = input.required<Claim>();

  protected readonly targets = CLAIM_INFO_TARGETS;
  protected readonly labels = CLAIM_INFO_TARGET_LABELS;
  protected readonly questionMax = CLAIM_INFO_QUESTION_MAX_LENGTH;
  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly open = signal(false);
  protected readonly sending = signal(false);
  protected readonly errors = signal<string[]>([]);

  /** Sin abrir no se pide nada. */
  protected readonly requests = rxResource({
    params: () => (this.open() ? this.claim().id : undefined),
    stream: ({ params }) => this.api.listForAdmin(params),
  });
  protected readonly errorMessage = computed(() => {
    const error = this.requests.error();
    return error === undefined ? null : apiErrorMessages(error, LIST_ERROR).join(' ');
  });
  /** Solo un reclamo pendiente admite preguntas. */
  protected readonly pending = computed(() => this.claim().status !== 'RESUELTO');

  protected readonly form = inject(NonNullableFormBuilder).group({
    target: ['CLIENTE' as ClaimInfoTarget],
    question: [''],
  });

  protected toggled(event: Event): void {
    this.open.set((event.target as HTMLDetailsElement).open);
  }

  protected send(): void {
    if (this.sending()) {
      return;
    }
    const { target, question } = this.form.getRawValue();
    const text = question.trim();
    if (text === '' || text.length > CLAIM_INFO_QUESTION_MAX_LENGTH) {
      this.errors.set([QUESTION_REQUIRED]);
      return;
    }
    this.sending.set(true);
    this.errors.set([]);
    this.api
      .ask(this.claim().id, target, text)
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.form.reset({ target, question: '' });
          this.requests.reload();
        },
        error: (error: unknown) => this.errors.set(apiErrorMessages(error, ASK_ERROR)),
      });
  }
}