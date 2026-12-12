import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import {
  ImageLoader,
  PrivateImageComponent,
} from '../../../../shared/components/private-image/private-image.component';
import { DISPLAY_TIMEZONE } from '../../../../shared/utils/display-timezone';
import { CONCEPT_LABELS, METHOD_LABELS, PARTY_LABELS, Receipts } from '../../models/payment.model';
import { PaymentsApiService } from '../../services/payments-api.service';

/**
 * Constancias que entrega el backend: la del servicio (emitida al acordar) y una por cada
 * declaración. Son registros de lo declarado, no comprobantes bancarios. Si una declaración trae
 * comprobante (RF-41) se muestra con `referenceNotice`: es solo una referencia.
 */
@Component({
  selector: 'app-receipts-list',
  imports: [DatePipe, PrivateImageComponent],
  templateUrl: './receipts-list.component.html',
  styleUrl: './receipts-list.component.scss',
})
export class ReceiptsListComponent {
  private readonly paymentsApi = inject(PaymentsApiService);

  readonly receipts = input.required<Receipts>();

  protected readonly timezone = DISPLAY_TIMEZONE;
  protected readonly concepts = CONCEPT_LABELS;
  protected readonly methods = METHOD_LABELS;
  protected readonly parties = PARTY_LABELS;

  /** Descarga el comprobante de una declaración del pedido (#135); estable por pedido. */
  protected readonly referenceLoader = computed<ImageLoader>(() => {
    const orderId = this.receipts().orderId;
    return (declarationId) => this.paymentsApi.getReference(orderId, declarationId);
  });
  protected readonly anyReference = computed(() =>
    this.receipts().payments.some((item) => item.declaration.hasReference),
  );
}
