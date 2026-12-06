import { DatePipe, Location } from '@angular/common';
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
  untracked,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, map } from 'rxjs';
import { USER_STATUS_LABELS, User } from '../../../../core/auth/auth.models';
import { SessionStore } from '../../../../core/auth/session.store';
import { isNormalizedApiError } from '../../../../core/models/api-error.model';
import { ROLE_LABELS } from '../../../../core/models/role.model';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorAlertComponent } from '../../../../shared/components/error-alert/error-alert.component';
import { LoadingStateComponent } from '../../../../shared/components/loading-state/loading-state.component';
import { apiErrorMessages } from '../../../../shared/utils/api-error-message';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import {
  SERVER_FIELD_MESSAGE,
  applyServerValidationErrors,
} from '../../../../shared/utils/server-validation';
import { optionalPhone } from '../../../../shared/validators/phone.validators';
import { trimmedMaxLength, trimmedRequired } from '../../../../shared/validators/text.validators';
import {
  ACCOUNT_STATUS_ACTIONS,
  ACCOUNT_STATUS_OPTIONS,
  AccountStatusAction,
} from '../../models/admin-users.model';
import { ACCOUNT_NAME_MAX_LENGTH, UpdateUserRequest } from '../../models/user-account.model';
import { AdminUsersApiService } from '../../services/admin-users-api.service';
import { UsersApiService } from '../../services/users-api.service';

type EditField = keyof UpdateUserRequest;

const LOAD_ERROR = 'No se pudo cargar la cuenta.';
const SAVE_ERROR = 'No se pudieron guardar los cambios. Inténtelo de nuevo más tarde.';
const INVALID_FORM_MESSAGE = 'No se pudieron guardar los cambios. Revise los campos marcados.';
const STATUS_ERROR = 'No se pudo cambiar el estado. Inténtelo de nuevo más tarde.';
const SAVED_MESSAGE = 'Los datos se guardaron. El cambio quedó en la bitácora.';
const NO_CHANGES_MESSAGE = 'No hay cambios para guardar.';
export const CREATED_NOTICE =
  'Cuenta de administrador creada. Entréguele la contraseña inicial por un medio seguro.';

/**
 * Detalle de una cuenta para el administrador (#5): datos, edición de nombre y teléfono (#6) y
 * cambio de estado (#7) con confirmación. Las ediciones de otra cuenta y los cambios de estado
 * quedan en la bitácora (RF-53). La cuenta propia se edita en «Mi cuenta».
 */
@Component({
  selector: 'app-admin-user-page',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    ConfirmDialogComponent,
    ErrorAlertComponent,
    LoadingStateComponent,
  ],
  templateUrl: './admin-user-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', '../admin-users.scss'],
})
export class AdminUserPageComponent {
  private readonly adminApi = inject(AdminUsersApiService);
  private readonly usersApi = inject(UsersApiService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly statusLabels = USER_STATUS_LABELS;
  protected readonly actions = ACCOUNT_STATUS_ACTIONS;
  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly nameMaxLength = ACCOUNT_NAME_MAX_LENGTH;

  private readonly userId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('userId') ?? '')),
    { requireSync: true },
  );

  protected readonly account = rxResource({
    params: () => this.userId(),
    stream: ({ params }) => this.adminApi.get(params),
  });
  protected readonly user = computed(() => (this.account.hasValue() ? this.account.value() : null));
  protected readonly loadError = computed(() => {
    const error = this.account.error();
    return error === undefined ? null : apiErrorMessages(error, LOAD_ERROR).join(' ');
  });
  protected readonly isOwnAccount = computed(
    () => this.user() !== null && this.user()?.id === this.session.user()?.id,
  );
  protected readonly roleList = computed(() =>
    (this.user()?.roles ?? []).map((role) => ROLE_LABELS[role]).join(', '),
  );
  protected readonly statusOptions = computed(() => {
    const user = this.user();
    return user === null ? [] : ACCOUNT_STATUS_OPTIONS[user.status];
  });

  protected readonly form = this.fb.group({
    firstName: this.fb.control('', [trimmedRequired, trimmedMaxLength(ACCOUNT_NAME_MAX_LENGTH)]),
    lastName: this.fb.control('', [trimmedRequired, trimmedMaxLength(ACCOUNT_NAME_MAX_LENGTH)]),
    phone: this.fb.control('', [optionalPhone]),
  });

  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly formErrors = signal<string[]>([]);
  /** Aviso de la última acción (guardado, cambio de estado o cuenta recién creada). */
  protected readonly notice = signal<string | null>(
    createdFrom(inject(Router).currentNavigation()?.extras.state ?? inject(Location).getState())
      ? CREATED_NOTICE
      : null,
  );
  protected readonly statusError = signal<string | null>(null);
  protected readonly selectedAction = signal<AccountStatusAction | null>(null);
  protected readonly changingStatus = signal(false);
  protected readonly selectedInfo = computed(() => {
    const action = this.selectedAction();
    return action === null ? null : ACCOUNT_STATUS_ACTIONS[action];
  });

  constructor() {
    // Cada vez que llega la cuenta (al cargar, guardar o cambiar el estado) el formulario la refleja.
    effect(() => {
      const user = this.user();
      if (user !== null) {
        untracked(() => this.resetForm(user));
      }
    });
  }

  protected errorFor(field: EditField): string | null {
    const control = this.form.controls[field];
    if (control.valid || !(control.touched || this.submitted())) {
      return null;
    }
    const errors = control.errors ?? {};
    const server: unknown = errors['server'];
    if (typeof server === 'string') {
      return server;
    }
    if (errors['required']) {
      return field === 'firstName' ? 'Ingrese el nombre.' : 'Ingrese el apellido.';
    }
    if (errors['maxlength']) {
      return `Use como máximo ${ACCOUNT_NAME_MAX_LENGTH} caracteres.`;
    }
    if (errors['phone']) {
      return 'Ingrese entre 7 y 15 dígitos, sin espacios ni guiones. Puede empezar con +.';
    }
    return SERVER_FIELD_MESSAGE;
  }

  protected describedBy(field: EditField): string | null {
    return this.errorFor(field) === null ? null : `user-${field}-error`;
  }

  protected save(): void {
    const user = this.user();
    if (this.saving() || user === null) {
      return;
    }
    this.submitted.set(true);
    this.formErrors.set([]);
    this.notice.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusAfterRender('[aria-invalid="true"]');
      return;
    }
    const changes = this.changesFrom(user);
    if (Object.keys(changes).length === 0) {
      // El backend responde 400 si no se envía ningún dato: no se hace la petición.
      this.notice.set(NO_CHANGES_MESSAGE);
      return;
    }
    this.saving.set(true);
    this.usersApi
      .updateUser(user.id, changes)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.account.set(updated);
          this.submitted.set(false);
          this.notice.set(SAVED_MESSAGE);
        },
        error: (error: unknown) => {
          if (isNormalizedApiError(error) && error.statusCode === 400) {
            const unmatched = applyServerValidationErrors(this.form, error.messages);
            this.formErrors.set([INVALID_FORM_MESSAGE, ...unmatched]);
          } else {
            this.formErrors.set(apiErrorMessages(error, SAVE_ERROR));
          }
          this.focusAfterRender('#user-error-summary');
        },
      });
  }

  protected ask(action: AccountStatusAction): void {
    this.statusError.set(null);
    this.notice.set(null);
    this.selectedAction.set(action);
  }

  protected closeDialog(): void {
    if (!this.changingStatus()) {
      this.selectedAction.set(null);
    }
  }

  protected confirmStatus(): void {
    const user = this.user();
    const action = this.selectedAction();
    if (user === null || action === null || this.changingStatus()) {
      return;
    }
    this.changingStatus.set(true);
    this.adminApi
      .changeStatus(user.id, ACCOUNT_STATUS_ACTIONS[action].status)
      .pipe(
        finalize(() => {
          this.changingStatus.set(false);
          this.selectedAction.set(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.account.set(updated);
          this.notice.set(ACCOUNT_STATUS_ACTIONS[action].done);
        },
        error: (error: unknown) =>
          this.statusError.set(apiErrorMessages(error, STATUS_ERROR).join(' ')),
      });
  }

  /** Solo los datos modificados, recortados como hace el backend; un teléfono vacío es `null`. */
  private changesFrom(user: User): UpdateUserRequest {
    const firstName = this.form.controls.firstName.value.trim();
    const lastName = this.form.controls.lastName.value.trim();
    const phoneText = this.form.controls.phone.value.trim();
    const phone = phoneText === '' ? null : phoneText;
    const changes: UpdateUserRequest = {};
    if (firstName !== user.firstName) {
      changes.firstName = firstName;
    }
    if (lastName !== user.lastName) {
      changes.lastName = lastName;
    }
    if (phone !== user.phone) {
      changes.phone = phone;
    }
    return changes;
  }

  private resetForm(user: User): void {
    this.form.reset({
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone ?? '',
    });
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}

/** La página de alta navega aquí con `{ created: true }` al crear la cuenta. */
function createdFrom(state: unknown): boolean {
  return (
    typeof state === 'object' && state !== null && (state as { created?: unknown }).created === true
  );
}
