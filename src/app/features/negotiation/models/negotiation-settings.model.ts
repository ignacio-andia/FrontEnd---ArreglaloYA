/**
 * Parámetros de negociación (RF-23): vigencia de las ofertas y máximo de rondas; y días que un
 * pedido sigue publicado antes de vencer (RF-35). Contratos #126 a #128
 * (`docs/frontend-api-contracts/12-negotiation.md`).
 */

/** Versión vigente que puede consultar cualquier usuario con sesión (`NegotiationRulesView`). */
export interface NegotiationRules {
  version: number;
  /** Horas que dura una oferta desde la última propuesta o contraoferta. */
  offerValidityHours: number;
  /** Rondas de una negociación: la propuesta y las contraofertas. */
  maxRounds: number;
  /** RF-35: días que un pedido sigue publicado antes de vencer. */
  orderValidityDays: number;
}

/** Una versión de los parámetros (`NegotiationSettingsView`). */
export interface NegotiationSettings extends NegotiationRules {
  id: string;
  createdAt: string;
  /** `null` en la versión 1, que creó la migración. */
  createdBy: { id: string; firstName: string; lastName: string } | null;
}

/** `GET` y `PUT /admin/negotiation-settings` (`NegotiationSettingsOverview`). */
export interface NegotiationSettingsOverview {
  current: NegotiationSettings;
  /** Todas las versiones, de la más reciente a la más antigua. */
  history: NegotiationSettings[];
}

/** Cuerpo de `PUT /admin/negotiation-settings` (`UpdateNegotiationSettingsDto`). */
export type UpdateNegotiationSettingsRequest = Pick<
  NegotiationRules,
  'offerValidityHours' | 'maxRounds' | 'orderValidityDays'
>;

/** Límites de cada campo, iguales a los del DTO y a los `CHECK` de la BD. */
export const NEGOTIATION_LIMITS: Readonly<
  Record<keyof UpdateNegotiationSettingsRequest, { min: number; max: number }>
> = {
  offerValidityHours: { min: 1, max: 168 },
  maxRounds: { min: 1, max: 10 },
  orderValidityDays: { min: 1, max: 30 },
};
