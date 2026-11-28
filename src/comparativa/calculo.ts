/**
 * Comparativa "remesa mensual frente a Llavero" (S-122). Función pura: no lee la
 * base ni el entorno. Es un ejemplo con los datos de este espacio, no una promesa.
 */

/** Costo promedio de enviar US$200 de EE. UU. a Colombia: 4,96% (fuente en fuentes.ts). */
export const COSTO_REMESA_EE_UU_COLOMBIA = 0.0496;

export interface MovimientoDelMes {
  montoCop: number;
  costoConversionCop: number;
}

export interface ComparativaRemesa {
  cantidadPagos: number;
  pagadoCop: number;
  /** Suma del costo de conversión registrado. Ilustrativo: el spread de Belo lo es. */
  costoLlaveroCop: number;
  costoRemesaCop: number;
  siguenEnDolaresMicro: number;
}

export function calcularComparativaRemesa(
  movimientos: readonly MovimientoDelMes[],
  saldoMicro: number,
): ComparativaRemesa {
  const pagadoCop = movimientos.reduce((suma, m) => suma + m.montoCop, 0);
  const costoLlaveroCop = movimientos.reduce((suma, m) => suma + m.costoConversionCop, 0);
  return {
    cantidadPagos: movimientos.length,
    pagadoCop,
    costoLlaveroCop,
    costoRemesaCop: Math.round(pagadoCop * COSTO_REMESA_EE_UU_COLOMBIA),
    siguenEnDolaresMicro: saldoMicro,
  };
}
