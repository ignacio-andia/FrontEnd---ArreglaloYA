import { DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import { OfferParty } from '../../../offers/models/offer.model';
import { BUDGET_STATUS_LABELS, BudgetResult, Workflow } from '../../models/workflow.model';
import { BudgetResponseComponent } from '../budget-response/budget-response.component';

/** Nombre de cada parte en el historial de la negociación. */
const PARTY_LABELS: Readonly<Record<OfferParty, string>> = {
  CLIENTE: 'Cliente',
  TRABAJADOR: 'Trabajador',
};

/**
 * Presupuestos adicionales de un trabajo, como los entrega el flujo, con su negociación
 * (CU-27 A1). Quien tiene el turno responde el pendiente desde aquí; los totales los calcula el
 * backend y se muestran en «Pagos».
 */
@Component({
  selector: 'app-additional-budget-list',
  imports: [DatePipe, BudgetResponseComponent],
  templateUrl: './additional-budget-list.component.html',
  styleUrls: ['../../../offers/offer-pages.scss', './additional-budget-list.component.scss'],
})
export class AdditionalBudgetListComponent {
  readonly workflow = input.required<Workflow>();
  readonly viewer = input.required<OfferParty>();

  /** Quien tenía el turno aceptó, rechazó o contraofertó el pendiente. */
  readonly responded = output<BudgetResult>();
  readonly failed = output<string[]>();
  readonly stale = output();

  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly labels = BUDGET_STATUS_LABELS;
  protected readonly parties = PARTY_LABELS;
}
