import { DatePipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import {
  NEGOTIATION_LIMITS,
  NegotiationSettings,
  UpdateNegotiationSettingsRequest,
} from '../../models/negotiation-settings.model';
import { NegotiationSettingsApiService } from '../../services/negotiation-settings-api.service';

type SettingsField = keyof UpdateNegotiationSettingsRequest;

const LOAD_ERROR = 'No se pudieron cargar los parámetros de negociación.';
const SAVE_ERROR = 'No se pudieron guardar los parámetros. Inténtelo de nuevo.';

const field = (name: SettingsField) =>
  new FormControl(0, {
    nonNullable: true,
    validators: [
      Validators.required,
      Validators.min(NEGOTIATION_LIMITS[name].min),
      Validators.max(NEGOTIATION_LIMITS[name].max),
      Validators.pattern(/^\d+$/),
    ],
  });

/**
 * Parámetros de negociación (`/admin/negociacion`, RF-23): vigencia de las ofertas y máximo de
 * rondas; y días que un pedido sigue publicado antes de vencer (RF-35). Cada vez que se guardan
 * se crea una versión nueva; las ofertas, los presupuestos adicionales y los pedidos ya creados
 * conservan los valores con los que se crearon. El cambio queda en la bitácora.
 */
@Component({
  selector: 'app-negotiation-settings-page',
  imports: [DatePipe, ReactiveFormsModule, ErrorAlertComponent, LoadingStateComponent],
  templateUrl: './negotiation-settings-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', './negotiation-settings-page.component.scss'],
})
export class NegotiationSettingsPageComponent {
  private readonly api = inject(NegotiationSettingsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly limits = NEGOTIATION_LIMITS;

  protected readonly form = new FormGroup({
    offerValidityHours: field('offerValidityHours'),
    maxRounds: field('maxRounds'),
    orderValidityDays: field('orderValidityDays'),
  });

  protected readonly settings = rxResource({
    stream: () => this.api.getSettings(),
  });
  protected readonly current = computed(() =>
    this.settings.hasValue() ? this.settings.value().current : null,
  );
  protected readonly history = computed(() =>
    this.settings.hasValue() ? this.settings.value().history : [],
  );
  protected readonly loadError = computed(() => {
    const error = this.settings.error();
    return error === undefined ? null : apiErrorMessages(error, LOAD_ERROR).join(' ');
  });

  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveErrors = signal<string[]>([]);
  protected readonly savedVersion = signal<number | null>(null);

  constructor() {
    // El formulario muestra siempre la versión vigente.
    effect(() => {
      const current = this.current();
      if (current !== null) {
        this.form.reset(pickValues(current));
      }
    });
  }

  protected errorFor(name: SettingsField): string | null {
    const control = this.form.controls[name];
    if (control.valid || !(control.touched || this.submitted())) {
      return null;
    }
    const { min, max } = NEGOTIATION_LIMITS[name];
    if (control.hasError('required')) {
      return 'Ingrese un valor.';
    }
    if (control.hasError('pattern')) {
      return 'Ingrese un número entero.';
    }
    return `Ingrese un valor entre ${min} y ${max}.`;
  }

  protected describedBy(name: SettingsField): string {
    const ids = [`negotiation-${name}-hint`];
    if (this.errorFor(name) !== null) {
      ids.push(`negotiation-${name}-error`);
    }
    return ids.join(' ');
  }

  protected save(): void {
    this.submitted.set(true);
    this.saveErrors.set([]);
    this.savedVersion.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusAfterRender('[aria-invalid="true"]');
      return;
    }
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    const values = this.form.getRawValue();
    this.api
      .updateSettings({
        offerValidityHours: Number(values.offerValidityHours),
        maxRounds: Number(values.maxRounds),
        orderValidityDays: Number(values.orderValidityDays),
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (overview) => {
          this.settings.set(overview);
          this.submitted.set(false);
          this.savedVersion.set(overview.current.version);
          this.focusAfterRender('#negotiation-saved');
        },
        error: (error: unknown) => {
          this.saveErrors.set(apiErrorMessages(error, SAVE_ERROR));
          this.focusAfterRender('#negotiation-save-error');
        },
      });
  }

  protected restore(): void {
    const current = this.current();
    if (current !== null) {
      this.form.reset(pickValues(current));
      this.submitted.set(false);
      this.saveErrors.set([]);
    }
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}

function pickValues(settings: NegotiationSettings): UpdateNegotiationSettingsRequest {
  return {
    offerValidityHours: settings.offerValidityHours,
    maxRounds: settings.maxRounds,
    orderValidityDays: settings.orderValidityDays,
  };
}
