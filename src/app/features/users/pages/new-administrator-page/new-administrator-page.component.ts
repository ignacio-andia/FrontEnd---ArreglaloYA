import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { isNormalizedApiError } from '../../../../core/models/api-error.model';
import {
  SERVER_FIELD_MESSAGE,
  applyServerValidationErrors,
  setServerError,
} from '../../../../shared/utils/server-validation';
import { optionalPhone } from '../../../../shared/validators/phone.validators';
import { trimmedMaxLength, trimmedRequired } from '../../../../shared/validators/text.validators';
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  passwordPolicy,
  trimmedEmail,
} from '../../../auth/validators/auth.validators';
import { CreateAdministratorRequest } from '../../models/admin-users.model';
import { AdminUsersApiService } from '../../services/admin-users-api.service';

type NewAdminField = keyof CreateAdministratorRequest | 'confirmPassword';

const REQUIRED_MESSAGES: Record<NewAdminField, string> = {
  firstName: 'Ingrese el nombre.',
  lastName: 'Ingrese el apellido.',
  email: 'Ingrese el correo electrónico.',
  password: 'Ingrese una contraseña inicial.',
  confirmPassword: 'Repita la contraseña inicial.',
  phone: '',
};
const INVALID_FORM_MESSAGE = 'No se pudo crear la cuenta. Revise los campos marcados.';
const UNEXPECTED_MESSAGE = 'Ocurrió un error inesperado. Inténtelo de nuevo más tarde.';

/** La confirmación debe coincidir con la contraseña inicial (solo en el formulario). */
function sameAsPassword(control: AbstractControl): ValidationErrors | null {
  const password = control.parent?.get('password')?.value as string | undefined;
  return control.value === '' || control.value === password ? null : { mismatch: true };
}

/**
 * Nueva cuenta de administrador (RF-04, CU-04; `POST /users/administrators`). Pide los mismos
 * datos y aplica las mismas reglas que el registro. La cuenta queda activa y la creación se
 * registra en la bitácora con quién la hizo. Al terminar abre el detalle de la cuenta.
 */
@Component({
  selector: 'app-new-administrator-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './new-administrator-page.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', '../admin-users.scss'],
})
export class NewAdministratorPageComponent {
  private readonly usersApi = inject(AdminUsersApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    firstName: ['', [trimmedRequired, trimmedMaxLength(NAME_MAX_LENGTH)]],
    lastName: ['', [trimmedRequired, trimmedMaxLength(NAME_MAX_LENGTH)]],
    email: ['', [trimmedRequired, trimmedMaxLength(EMAIL_MAX_LENGTH), trimmedEmail]],
    phone: ['', [optionalPhone]],
    password: ['', [Validators.required, passwordPolicy]],
    confirmPassword: ['', [Validators.required, sameAsPassword]],
  });

  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly showPassword = signal(false);
  protected readonly passwordHint = `Mínimo ${PASSWORD_MIN_LENGTH} caracteres, con al menos una letra y un número. Entréguela a la persona por un medio seguro.`;

  constructor() {
    // Si cambia la contraseña, la confirmación se vuelve a comparar.
    this.form.controls.password.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.confirmPassword.updateValueAndValidity());
  }

  protected errorFor(field: NewAdminField): string | null {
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
      return REQUIRED_MESSAGES[field];
    }
    if (errors['maxlength']) {
      return `Use como máximo ${field === 'email' ? EMAIL_MAX_LENGTH : NAME_MAX_LENGTH} caracteres.`;
    }
    if (errors['email']) {
      return 'Ingrese un correo electrónico válido, con el formato nombre@dominio.com.';
    }
    if (errors['minlength']) {
      return `Use al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
    }
    if (errors['letterAndDigit']) {
      return 'Incluya al menos una letra y un número.';
    }
    if (errors['maxbytes']) {
      return `La contraseña es demasiado larga: admite hasta ${PASSWORD_MAX_BYTES} bytes (las letras con tilde y la ñ ocupan 2).`;
    }
    if (errors['mismatch']) {
      return 'Las contraseñas no coinciden.';
    }
    if (errors['phone']) {
      return 'Ingrese entre 7 y 15 dígitos, sin espacios ni guiones. Puede empezar con +.';
    }
    return SERVER_FIELD_MESSAGE;
  }

  protected describedBy(field: NewAdminField, hasHint = false): string | null {
    const ids: string[] = [];
    if (hasHint) {
      ids.push(`new-admin-${field}-hint`);
    }
    if (this.errorFor(field) !== null) {
      ids.push(`new-admin-${field}-error`);
    }
    return ids.length > 0 ? ids.join(' ') : null;
  }

  protected togglePassword(): void {
    this.showPassword.update((show) => !show);
  }

  protected submit(): void {
    if (this.submitting()) {
      return;
    }
    this.submitted.set(true);
    this.formError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusAfterRender('[aria-invalid="true"]');
      return;
    }
    this.submitting.set(true);
    this.usersApi
      .createAdministrator(this.buildRequest())
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (created) =>
          void this.router.navigate(['/admin/usuarios', created.id], {
            state: { created: true },
          }),
        error: (error: unknown) => this.handleError(error),
      });
  }

  /** Valores recortados como hace el backend; el teléfono vacío se omite. */
  private buildRequest(): CreateAdministratorRequest {
    const { firstName, lastName, email, phone, password } = this.form.getRawValue();
    const request: CreateAdministratorRequest = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      password,
    };
    if (phone.trim() !== '') {
      request.phone = phone.trim();
    }
    return request;
  }

  private handleError(error: unknown): void {
    if (!isNormalizedApiError(error)) {
      this.formError.set(UNEXPECTED_MESSAGE);
    } else if (error.statusCode === 409) {
      const message = error.messages.join(' ');
      setServerError(this.form.controls.email, message);
      this.formError.set(message);
    } else if (error.statusCode === 400) {
      const unmatched = applyServerValidationErrors(this.form, error.messages);
      this.formError.set([INVALID_FORM_MESSAGE, ...unmatched].join(' '));
    } else {
      this.formError.set(error.messages.join(' '));
    }
    this.focusAfterRender('#new-admin-error-summary');
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
