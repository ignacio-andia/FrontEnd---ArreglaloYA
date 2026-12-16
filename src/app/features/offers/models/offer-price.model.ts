/** Dónde queda el precio frente al promedio de su categoría (`PricePosition`). */
export type PricePosition = 'POR_DEBAJO' | 'DENTRO' | 'POR_ENCIMA' | 'SIN_DATOS';

/**
 * Precio de una oferta frente al promedio de los servicios acordados de su categoría
 * (`OfferPriceComparisonView`). El promedio, la diferencia y la posición los calcula el backend.
 */
export interface OfferPriceComparison {
  offerId: string;
  amount: string;
  category: { id: string; name: string };
  /** Servicios acordados de la categoría que entran en el promedio. */
  sampleSize: number;
  /** Mínimo de servicios acordados para comparar. */
  minimumSample: number;
  /** Margen (±) en el que el precio está «dentro del promedio». */
  tolerancePercent: number;
  /** `null` si no hay servicios suficientes. */
  categoryAverage: string | null;
  /** Positiva si es más caro que el promedio; `null` si no se compara. */
  differencePercent: number | null;
  position: PricePosition;
}

export const PRICE_POSITION_LABELS: Readonly<Record<PricePosition, string>> = {
  POR_ENCIMA: 'Por encima del promedio',
  DENTRO: 'Dentro del promedio',
  POR_DEBAJO: 'Por debajo del promedio',
  SIN_DATOS: 'Sin datos suficientes',
};

/** Explicación en una frase, con los números que devolvió el backend. */
export function priceComparisonDetail(comparison: OfferPriceComparison): string {
  const { category, sampleSize, categoryAverage, differencePercent } = comparison;
  if (categoryAverage === null || differencePercent === null) {
    return (
      `En ${category.name} hay ${agreedServices(sampleSize)}; se necesitan al menos ` +
      `${comparison.minimumSample} para calcular un promedio confiable.`
    );
  }
  const average = `Promedio en ${category.name}: Bs ${categoryAverage} (${agreedServices(sampleSize)}).`;
  const difference = `${String(Math.abs(differencePercent)).replace('.', ',')} %`;
  if (comparison.position === 'DENTRO') {
    return `${average} Este precio está a ${difference} del promedio, dentro del margen de ±${comparison.tolerancePercent} %.`;
  }
  const side = comparison.position === 'POR_ENCIMA' ? 'más caro' : 'más barato';
  return `${average} Este precio es ${difference} ${side} que el promedio.`;
}

function agreedServices(count: number): string {
  return count === 1 ? '1 servicio acordado' : `${count} servicios acordados`;
}
