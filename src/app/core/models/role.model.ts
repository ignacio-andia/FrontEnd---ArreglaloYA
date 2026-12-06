/**
 * Roles de cuenta: literales exactos del enum `RoleName` del backend.
 * Una cuenta puede tener varios roles a la vez (por ejemplo, CLIENTE y TRABAJADOR).
 */
export const ROLE_NAMES = ['CLIENTE', 'TRABAJADOR', 'ADMINISTRADOR'] as const;

export type RoleName = (typeof ROLE_NAMES)[number];

/** Nombre de cada rol para mostrar. */
export const ROLE_LABELS: Readonly<Record<RoleName, string>> = {
  CLIENTE: 'Cliente',
  TRABAJADOR: 'Trabajador',
  ADMINISTRADOR: 'Administrador',
};

export function isRoleName(value: string): value is RoleName {
  return (ROLE_NAMES as readonly string[]).includes(value);
}
