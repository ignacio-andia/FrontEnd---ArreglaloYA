import { describe, expect, it } from 'vitest';
import { auditChanges } from './audit-changes';

describe('auditChanges', () => {
  it('muestra booleanos con Sí y No', () => {
    expect(auditChanges({ before: { isActive: true }, after: { isActive: false } })).toEqual([
      { field: 'isActive', label: 'Activa', before: 'Sí', after: 'No' },
    ]);
  });

  it('en una creación muestra solo los campos con valor', () => {
    expect(
      auditChanges({
        before: null,
        after: { name: 'Pintura', description: null, isActive: true },
      }),
    ).toEqual([
      { field: 'name', label: 'Nombre', before: 'No existía', after: 'Pintura' },
      { field: 'isActive', label: 'Activa', before: 'No existía', after: 'Sí' },
    ]);
  });

  it('solo muestra los campos que cambiaron, con su nombre legible', () => {
    expect(
      auditChanges({
        before: { reputationWeight: 50, availabilityWeight: 20, phone: '71122334' },
        after: { reputationWeight: 40, availabilityWeight: 20, phone: null },
      }),
    ).toEqual([
      { field: 'phone', label: 'Teléfono', before: '71122334', after: 'Sin valor' },
      { field: 'reputationWeight', label: 'Peso de la reputación (%)', before: '50', after: '40' },
    ]);
  });

  it('muestra los roles con su nombre', () => {
    expect(
      auditChanges({
        before: null,
        after: { email: 'lucia@example.com', roles: ['ADMINISTRADOR'] },
      }),
    ).toEqual([
      {
        field: 'email',
        label: 'Correo electrónico',
        before: 'No existía',
        after: 'lucia@example.com',
      },
      { field: 'roles', label: 'Roles', before: 'No existía', after: 'Administrador' },
    ]);
  });

  it('ordena las filas aunque la bitácora guarde los campos en otro orden', () => {
    expect(
      auditChanges({
        before: null,
        after: {
          email: 'lucia@example.com',
          roles: ['ADMINISTRADOR'],
          lastName: 'Rojas',
          firstName: 'Lucía',
        },
      }).map((change) => change.label),
    ).toEqual(['Nombre', 'Apellido', 'Correo electrónico', 'Roles']);
  });

  it('no repite los cambios de estado ni muestra identificadores internos', () => {
    expect(auditChanges({ fromStatus: 'ACTIVO', toStatus: 'SUSPENDIDO' })).toEqual([]);
    expect(auditChanges({ fromZoneId: 'a1', toZoneId: 'b2' })).toEqual([]);
  });

  it('no inventa datos ausentes', () => {
    expect(auditChanges(null)).toEqual([]);
    expect(auditChanges({ name: 'Pintura' })).toEqual([]);
  });
});
