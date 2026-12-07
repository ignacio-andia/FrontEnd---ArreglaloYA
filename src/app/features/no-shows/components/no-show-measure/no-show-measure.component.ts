import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import {
  NO_SHOW_MEASURES,
  NO_SHOW_MEASURE_LABELS,
  NO_SHOW_NOTE_MAX_LENGTH,
  NoShowAdmin,
  NoShowMeasure,
} from '../../models/no-show.model';
import { NoShowsApiService } from '../../services/no-shows-api.service';

const SAVE_ERROR = 'No se pudo registrar la medida. Inténtelo de nuevo más tarde.';
const NOTE_REQUIRED = 'Escriba una nota que explique la medida.';

/**
 * Registro de la medida del administrador sobre una inasistencia (RF-36). La nota es obligatoria;
 * la suspensión avisa antes de enviarse porque suspende el perfil del trabajador.
 */
@Component({
  selector: 'app-no-show-measure',
  imports: [ReactiveFormsModule],
  templateUrl: './no-show-measure.component.html',
  styleUrl: './no-show-measure.component.scss',
})
export class NoShowMeasureComponent {
  private readonly api = inject(NoShowsApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly report = input.required<NoShowAdmin>();
  readonly measured = output<NoShowAdmin>();

  protected readonly measures = NO_SHOW_MEASURES;
  protected readonly labels = NO_SHOW_MEASURE_LABELS;
  protected readonly noteMax = NO_SHOW_NOTE_MAX_LENGTH;
  protected readonly sending = signal(false);
  protected readonly errors = signal<string[]>([]);

  protected readonly form = inject(NonNullableFormBuilder).group({
    measure: this.formMeasure(),
    note: [''],
  });
  protected readonly selected = toSignal(this.form.controls.measure.valueChanges, {
    initialValue: this.form.controls.measure.value,
  });

  protected save(): void {
    if (this.sending()) {
      return;
    }
    const { measure, note } = this.form.getRawValue();
    const text = note.trim();
    if (text === '' || text.length > NO_SHOW_NOTE_MAX_LENGTH) {
      this.errors.set([NOTE_REQUIRED]);
      return;
    }
    this.sending.set(true);
    this.errors.set([]);
    this.api
      .recordMeasure(this.report().id, { measure, note: text })
      .pipe(
        finalize(() => this.sending.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => this.measured.emit(updated),
        error: (error: unknown) => this.errors.set(apiErrorMessages(error, SAVE_ERROR)),
      });
  }

  private formMeasure(): NoShowMeasure {
    return 'ADVERTENCIA';
  }
}