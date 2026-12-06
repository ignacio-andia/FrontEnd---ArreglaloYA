import { RegisterRequest, UserStatus } from '../../../core/auth/auth.models';
import { PageQuery } from '../../../core/models/pagination.model';
import { RoleName } from '../../../core/models/role.model';

/** Cuentas por página en «Usuarios». */
export const ADMIN_USERS_PAGE_SIZE = 20;

/** `@MaxLength(100)` de `search` en `ListUsersQueryDto`. */
export const USER_SEARCH_MAX_LENGTH = 100;

/**
 * Query de `GET /users` (solo administrador). Los filtros se combinan: `search` exige que cada
 * palabra aparezca en el nombre, el apellido o el correo.
 */
export interface AdminUsersQuery extends PageQuery {
  search?: string;
  role?: RoleName;
  status?: UserStatus;
}

/**
 * Cuerpo de `POST /users/administrators` (`CreateAdministratorDto`, RF-04): los mismos datos y
 * reglas que el registro. `password` es la contraseña inicial de la nueva cuenta.
 */
export type CreateAdministratorRequest = RegisterRequest;

/** Cambios de estado que el administrador hace desde el detalle de una cuenta. */
export type AccountStatusAction = 'reactivate' | 'suspend' | 'deactivate';

export const ACCOUNT_STATUS_ACTIONS: Readonly<
  Record<
    AccountStatusAction,
    { status: UserStatus; label: string; heading: string; explanation: string; done: string }
  >
> = {
  reactivate: {
    status: 'ACTIVO',
    label: 'Reactivar la cuenta',
    heading: '¿Reactivar la cuenta?',
    explanation: 'La persona podrá volver a iniciar sesión.',
    done: 'La cuenta quedó activa.',
  },
  suspend: {
    status: 'SUSPENDIDO',
    label: 'Suspender',
    heading: '¿Suspender la cuenta?',
    explanation:
      'La persona no podrá iniciar sesión mientras dure la suspensión. Si es trabajador y tiene una solicitud de cambio de zona pendiente, se cancela.',
    done: 'La cuenta quedó suspendida.',
  },
  deactivate: {
    status: 'INACTIVO',
    label: 'Desactivar',
    heading: '¿Desactivar la cuenta?',
    explanation:
      'La persona no podrá iniciar sesión hasta que un administrador la reactive. No se borra ningún dato.',
    done: 'La cuenta quedó inactiva.',
  },
};

/** Qué cambios de estado se ofrecen según el estado actual. */
export const ACCOUNT_STATUS_OPTIONS: Readonly<Record<UserStatus, readonly AccountStatusAction[]>> =
  {
    ACTIVO: ['suspend', 'deactivate'],
    SUSPENDIDO: ['reactivate', 'deactivate'],
    INACTIVO: ['reactivate'],
  };
