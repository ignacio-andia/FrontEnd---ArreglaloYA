import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, output, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import {
  trimmedMaxLength,
  trimmedMinLength,
  trimmedRequired,
} from '../../../../shared/validators/text.validators';
import { CatalogsApiService } from '../../../catalogs/services/catalogs-api.service';
import {
  ActionNotice,
  ActionNoticeComponent,
} from '../../../workflow/components/action-notice/action-notice.component';
import {
  CANCELLATION_CAUSE_LABELS,
  ZONE_CHANGE_REASON_MAX_LENGTH,
  ZONE_CHANGE_REASON_MIN_LENGTH,
  ZONE_CHANGE_STATUS_LABELS,
} from '../../models/zone-change.model';
import { ZoneChangesApiService } from '../../services/zone-changes-api.service';

const STATUS_ERROR = 'No se pudo consultar su zona de trabajo.';
const REQUEST_ERROR = 'No se pudo enviar la solicitud. Inténtelo de nuevo más tarde.';
const WITHDRAW_ERROR = 'No se pudo retirar la solicitud. Inténtelo de nuevo más tarde.';

/**
 * Zona de trabajo del trabajador (RF-13, CU-13). La zona es fija: no cambia por su ubicación y
 * solo la reemplaza un administrador al aprobar una solicitud. Aquí se ve la zona actual, se pide
 * el cambio con un motivo, se retira la solicitud pendiente y se consulta el historial. Si puede
 * pedirlo y por qué no lo decide el backend (`canRequestChange` y `blockers`).
 */
@Component({
  selector: 'app-worker-zone-panel',
  imports: [DatePipe, ReactiveFormsModule, ActionNoticeComponent, ConfirmDialogComponent],
  templateUrl: './worker-zone-panel.component.html',
  styleUrl: './worker-zone-panel.component.scss',
})
export class WorkerZonePanelComponent {
  private readonly zoneApi = inject(ZoneChangesApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly destroyRef = inject(DestroyRef);

  /** Se envió o se retiró una solicitud: cambia si puede tomar trabajos nuevos. */
  readonly changed = output();

  protected readonly statusLabels = ZONE_CHANGE_STATUS_LABELS;
  protected readonly causeLabels = CANCELLATION_CAUSE_LABELS;
  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly minLength = ZONE_CHANGE_REASON_MIN_LENGTH;
  protected readonly maxLength = ZONE_CHANGE_REASON_MAX_LENGTH;

  protected readonly status = rxResource({ stream: () => this.zoneApi.getMyZone() });
  protected readonly history = rxResource({ stream: () => this.zoneApi.listMine() });
  /** Solo se piden las zonas activas cuando se puede solicitar el cambio. */
  private readonly zones = rxResource({
    params: () =>
      this.status.hasValue() && this.status.value().canRequestChange ? true : undefined,
    stream: () => this.catalogsApi.getZones(),
  });

  protected readonly current = computed(() =>
    this.status.hasValue() ? this.status.value() : null,
  );
  protected readonly errorMessage = computed(() => {
    const error = this.status.error();
    return error === undefined ? null : apiErrorMessages(error, STATUS_ERROR).join(' ');
  });
  /** La solicitud pendiente ya se muestra aparte: no se repite como impedimento. */
  protected readonly blockers = computed(
    () =>
      this.current()?.blockers.filter((blocker) => blocker.code !== 'SOLICITUD_PENDIENTE') ?? [],
  );
  /** Zonas activas distintas de la actual. */
  protected readonly zoneOptions = computed(() => {
    const currentId = this.current()?.currentZone.id;
    return this.zones.hasValue() ? this.zones.value().filter((zone) => zone.id !== currentId) : [];
  });
  protected readonly zonesError = computed(() =>
    this.zones.error() === undefined ? null : 'No se pudieron cargar las zonas.',
  );
  protected readonly requests = computed(() =>
    this.history.hasValue() ? this.history.value() : [],
  );

  protected readonly form = new FormGroup({
    toZoneId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [
        trimmedRequired,
        trimmedMinLength(ZONE_CHANGE_REASON_MIN_LENGTH),
        trimmedMaxLength(ZONE_CHANGE_REASON_MAX_LENGTH),
      ],
    }),
  });

  protected readonly attempted = signal(false);
  protected readonly sending = signal(false);
  protected readonly confirmingWithdraw = signal(false);
  protected readonly notice = signal<ActionNotice | null>(null);

  /** Mensajes de los campos, solo después de intentar enviar. */
  protected zoneError(): string | null {
    return this.attempted() && this.form.controls.toZoneId.invalid ? 'Elija la nueva zona.' : null;
  }

  protected reasonError(): string | null {
    const control = this.form.controls.reason;
    if (!this.attempted() || control.valid) {
      return null;
    }
    if (control.hasError('required')) {
      return 'Escriba el motivo del cambio.';
    }
    if (control.hasError('minlength')) {
      return `Escriba al menos ${ZONE_CHANGE_REASON_MIN_LENGTH} caracteres.`;
    }
    return `Use como máximo ${ZONE_CHANGE_REASON_MAX_LENGTH} caracteres.`;
  }

  protected submit(): void {
    if (this.sending()) {
      return;
    }
    this.attempted.set(true);
    this.notice.set(null);
    if (this.form.invalid) {
      return;
    }
    const { toZoneId, reason } = this.form.getRawValue();
    this.sending.set(true);
    this.zoneApi
      .request({ toZoneId, reason: reason.trim() })
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (created) => {
          this.form.reset();
          this.attempted.set(false);
          this.notice.set({
            failed: false,
            messages: [
              `Se envió la solicitud para cambiar a ${created.toZone.name}. Un administrador la revisará.`,
              'Mientras esté pendiente no puede ofertar ni tomar trabajos nuevos.',
            ],
          });
          this.refresh();
        },
        error: (error: unknown) => {
          this.notice.set({ failed: true, messages: apiErrorMessages(error, REQUEST_ERROR) });
          this.status.reload();
        },
      });
  }

  protected askWithdraw(): void {
    this.notice.set(null);
    this.confirmingWithdraw.set(true);
  }

  protected closeWithdraw(): void {
    this.confirmingWithdraw.set(false);
  }

  protected withdraw(): void {
    const pending = this.current()?.pendingRequest;
    if (!pending || this.sending()) {
      return;
    }
    this.sending.set(true);
    this.zoneApi
      .withdraw(pending.id)
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.confirmingWithdraw.set(false);
          this.notice.set({
            failed: false,
            messages: [`Retiró la solicitud. Su zona sigue siendo ${pending.fromZone.name}.`],
          });
          this.refresh();
        },
        error: (error: unknown) => {
          this.confirmingWithdraw.set(false);
          this.notice.set({ failed: true, messages: apiErrorMessages(error, WITHDRAW_ERROR) });
          this.status.reload();
        },
      });
  }

  protected retry(): void {
    this.status.reload();
    this.history.reload();
  }

  private refresh(): void {
    this.status.reload();
    this.history.reload();
    this.changed.emit();
  }
}
