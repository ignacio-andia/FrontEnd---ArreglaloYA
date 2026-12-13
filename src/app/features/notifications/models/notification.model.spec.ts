import { AppNotification, areaOf, notificationLink } from './notification.model';

const notice = (type: string, resourceType: AppNotification['resourceType'], id = 'x1') =>
  ({
    id: 'n',
    type,
    title: 't',
    message: 'm',
    resourceType,
    resourceId: id,
    readAt: null,
    createdAt: '2026-12-12T12:00:00.000Z',
  }) as AppNotification;

describe('notificationLink (RF-36, RF-38, RN-9, RN-10)', () => {
  it('knows the area from the route', () => {
    expect(areaOf('cliente/notificaciones')).toBe('cliente');
    expect(areaOf('/trabajador/notificaciones?filtro=no-leidas')).toBe('trabajador');
    expect(areaOf('/admin/notificaciones')).toBe('admin');
    expect(areaOf('/otra')).toBeNull();
  });

  it('takes administrators to the claim', () => {
    for (const type of ['RECLAMO_ASIGNADO', 'RECLAMO_VENCIDO', 'RECLAMO_INFO_RESPONDIDA']) {
      expect(notificationLink(notice(type, 'RECLAMO', 'c1'), 'admin')).toEqual({
        path: '/admin/reclamos/c1',
        label: 'Ver reclamo',
      });
    }
  });

  it('takes each party to its own order to answer the questions', () => {
    const asked = notice('RECLAMO_INFO_SOLICITADA', 'PEDIDO', 'o1');
    expect(notificationLink(asked, 'cliente')).toEqual({
      path: '/cliente/mis-pedidos/o1/seguimiento',
      label: 'Responder',
    });
    expect(notificationLink(asked, 'trabajador')).toEqual({
      path: '/trabajador/trabajos/o1',
      label: 'Responder',
    });
    expect(notificationLink(asked, null)).toBeNull();
  });

  it('takes the worker to the job of the no-show warning, and nobody else', () => {
    const warning = notice('INASISTENCIA_MEDIDA', 'PEDIDO', 'o2');
    expect(notificationLink(warning, 'trabajador')).toEqual({
      path: '/trabajador/trabajos/o2',
      label: 'Ver el trabajo',
    });
    expect(notificationLink(warning, 'cliente')).toBeNull();
  });

  it('has no link for the rest or without a resource', () => {
    expect(notificationLink(notice('RECLAMO_RESUELTO', 'RECLAMO'), 'cliente')).toBeNull();
    expect(notificationLink(notice('OFERTA_RECIBIDA', 'OFERTA'), 'cliente')).toBeNull();
    expect(
      notificationLink({ ...notice('RECLAMO_VENCIDO', 'RECLAMO'), resourceId: null }, 'admin'),
    ).toBeNull();
  });
});