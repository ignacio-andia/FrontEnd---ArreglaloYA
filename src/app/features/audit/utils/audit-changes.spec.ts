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

  it('muestra la prioridad, el responsable y la fecha límite de un reclamo', () => {
    expect(
      auditChanges({
        orderId: 'o1',
        before: {
          dueAt: '2026-12-08T16:00:00.000Z',
          priority: 'MEDIA',
          assignedToId: null,
        },
        after: {
          dueAt: '2026-12-06T16:00:00.000Z',
          priority: 'URGENTE',
          assignedToId: 'a1b2c3d4-0000-4000-8000-000000000001',
        },
      }),
    ).toEqual([
      { field: 'priority', label: 'Prioridad', before: 'Media', after: 'Urgente' },
      {
        field: 'assignedToId',
        label: 'Responsable',
        before: 'Sin responsable',
        after: 'Cuenta a1b2c3d4',
        afterPath: '/admin/usuarios/a1b2c3d4-0000-4000-8000-000000000001',
      },
      {
        field: 'dueAt',
        label: 'Fecha límite',
        before: '08/12/2026 12:00',
        after: '06/12/2026 12:00',
      },
    ]);
  });

  it('no muestra un responsable que no cambió', () => {
    const admin = 'a1b2c3d4-0000-4000-8000-000000000001';
    expect(
      auditChanges({
        before: { priority: 'ALTA', assignedToId: admin },
        after: { priority: 'BAJA', assignedToId: admin },
      }),
    ).toEqual([{ field: 'priority', label: 'Prioridad', before: 'Alta', after: 'Baja' }]);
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
