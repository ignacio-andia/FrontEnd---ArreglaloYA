import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CLAIM_PRIORITIES,
  CLAIM_PRIORITY_LABELS,
  ClaimsSummary,
} from '../../models/claim.model';

/**
 * Resumen de reclamos pendientes (RF-51). Cada tarjeta es un enlace que abre el listado con el
 * filtro equivalente, así el número y la lista siempre coinciden.
 */
@Component({
  selector: 'app-claims-summary',
  imports: [RouterLink],
  templateUrl: './claims-summary.component.html',
  styleUrl: './claims-summary.component.scss',
})
export class ClaimsSummaryComponent {
  readonly summary = input.required<ClaimsSummary>();

  protected readonly priorities = CLAIM_PRIORITIES;
  protected readonly priorityLabels = CLAIM_PRIORITY_LABELS;
}