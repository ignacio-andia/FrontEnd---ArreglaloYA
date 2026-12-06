import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { apiErrorMessages, apiErrorStatus } from '../../../../shared/utils/api-error-message';
import { trimmedMaxLength, trimmedRequired } from '../../../../shared/validators/text.validators';
import {
  ZONE_DECISION_COMMENT_MAX_LENGTH,
  ZoneChangeDecision,
} from '../../models/zone-change.model';
import { ZoneChangesApiService } from '../../services/zone-changes-api.service';

const DECISION_ERROR = 'No se pudo registrar la decisión. Inténtelo de nuevo más tarde.';

interface DecisionCopy {
  action: string;
  heading: string;
  explanation: string;
  confirm: string;
  done: string;
  destructive: boolean;
}

/**
 * Aprobar o rechazar una solicitud pendiente de cambio de zona (RF-13, CU-13 paso 4). Cada
 * decisión se confirma; al rechazar el motivo es obligatorio (también lo exige el backend).
 */
@Component({
  selector: 'app-zone-request-decision',
  imports: [ReactiveFormsModule, ConfirmDialogComponent],
  templateUrl: './zone-request-decision.component.html',
  styleUrl: './zone-request-decision.component.scss',
})
export class ZoneRequestDecisionComponent {
  private readonly zoneApi = inject(ZoneChangesApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly requestId = input.required<string>();
  readonly fromZone = input.required<string>();
  readonly toZone = input.required<string>();
  /** La solicitud se está volviendo a consultar: lo mostrado puede estar desactualizado. */
  readonly refreshing = input(false);

  /** Aviso de una decisión registrada. */
  readonly changed = output<string>();
  /** Mensajes de una decisión rechazada por el backend; vacío al volver a intentarlo. */
  readonly failed = output<string[]>();
  /** Lo mostrado puede estar desactualizado (otro administrador ya la resolvió). */
  readonly stale = output();

  protected readonly maxLength = ZONE_DECISION_COMMENT_MAX_LENGTH;
  protected readonly selected = signal<ZoneChangeDecision | null>(null);
  protected readonly sending = signal(false);
  protected readonly attempted = signal(false);

  protected readonly dialog = computed((): DecisionCopy | null => {
    const decision = this.selected();
    return decision === null ? null : this.copy(decision);
  });
  protected readonly commentRequired = computed(() => this.selected() === 'RECHAZADA');

  protected readonly comment = new FormControl('', {
    nonNullable: true,
    validators: [trimmedMaxLength(ZONE_DECISION_COMMENT_MAX_LENGTH)],
  });

  protected commentError(): string | null {
    if (!this.attempted()) {
      return null;
    }
    if (this.commentRequired() && trimmedRequired(this.comment) !== null) {
      return 'Escriba el motivo del rechazo.';
    }
    return this.comment.invalid
      ? `Use como máximo ${ZONE_DECISION_COMMENT_MAX_LENGTH} caracteres.`
      : null;
  }

  protected ask(decision: ZoneChangeDecision): void {
    this.failed.emit([]);
    this.comment.reset();
    this.attempted.set(false);
    this.selected.set(decision);
  }

  protected close(): void {
    this.selected.set(null);
  }

  protected confirm(): void {
    const decision = this.selected();
    if (decision === null || this.sending() || this.refreshing()) {
      return;
    }
    this.attempted.set(true);
    if (this.commentError() !== null) {
      return;
    }
    const comment = this.comment.value.trim();
    const done = this.copy(decision).done;
    this.sending.set(true);
    this.zoneApi
      .decide(this.requestId(), { decision, ...(comment === '' ? {} : { comment }) })
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.close();
          this.changed.emit(done);
        },
        error: (error: unknown) => {
          this.close();
          this.failed.emit(apiErrorMessages(error, DECISION_ERROR));
          const status = apiErrorStatus(error);
          if (status === 404 || status === 409) {
            this.stale.emit();
          }
        },
      });
  }

  private copy(decision: ZoneChangeDecision): DecisionCopy {
    const change = `${this.fromZone()} → ${this.toZone()}`;
    return decision === 'APROBADA'
      ? {
          action: 'Aprobar cambio',
          heading: '¿Aprobar el cambio de zona?',
          explanation: `La zona del trabajador pasará a ser ${this.toZone()} (${change}). Desde ese momento recibirá pedidos de la nueva zona.`,
          confirm: 'Aprobar',
          done: `Se aprobó el cambio de zona: ${change}.`,
          destructive: false,
        }
      : {
          action: 'Rechazar',
          heading: '¿Rechazar la solicitud?',
          explanation: `El trabajador conservará su zona actual (${this.fromZone()}) y verá el motivo.`,
          confirm: 'Rechazar',
          done: 'Se rechazó la solicitud. El trabajador conserva su zona.',
          destructive: true,
        };
  }
}
