/** RF-38: a quién le pide información el administrador. */
export type ClaimInfoTarget = 'CLIENTE' | 'TRABAJADOR';
export const CLAIM_INFO_TARGETS: readonly ClaimInfoTarget[] = ['CLIENTE', 'TRABAJADOR'];
export const CLAIM_INFO_TARGET_LABELS: Readonly<Record<ClaimInfoTarget, string>> = {
  CLIENTE: 'Cliente',
  TRABAJADOR: 'Trabajador',
};
export const CLAIM_INFO_QUESTION_MAX_LENGTH = 1000;
export const CLAIM_INFO_ANSWER_MAX_LENGTH = 2000;

/** `ClaimInfoRequestView` del backend: una pregunta y su respuesta. */
export interface ClaimInfoRequest {
  id: string;
  target: ClaimInfoTarget;
  question: string;
  askedAt: string;
  answer: string | null;
  answeredAt: string | null;
}