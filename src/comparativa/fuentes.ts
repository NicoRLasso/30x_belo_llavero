/**
 * Textos fijos de la tarjeta "Remesa mensual frente a Llavero" (S-122) y sus fuentes.
 * Todo texto visible de la tarjeta sale de aquí o de sus funciones, para que el
 * filtro de palabras prohibidas lo revise en un solo test.
 */
import type { Periodo } from "@/dominio/tipos";

export const ENLACE_PORTAFOLIO =
  "https://www.portafolio.co/tecnologia/colombia-recibe-mas-de-us-1-000-millones-al-mes-en-remesas-pero-enviarlas-todavia-cuesta-casi-506694";
export const ENLACE_BELO = "https://www.belo.app/en-us/pe";
export const ENLACE_FINDEX = "https://datos.bancomundial.org/indicador/FX.OWN.TOTL.ZS";

export const TEXTOS = {
  titulo: "Remesa mensual frente a Llavero",
  subtitulo: "Un ejemplo con los datos de este espacio. No es una comparación de precios de Belo.",
  etiquetaSaldo: "Sigue en dólares digitales",
  notaSaldo: "Lo que no se ha gastado no se convirtió. Es el saldo de",
  notaPagado: "Movimientos reales de este espacio. Solo se convirtió a pesos lo que se pagó.",
  notaCosto: "Supuesto ilustrativo de esta demo. Belo no publica su spread: no es un precio de Belo.",
  referenciaInicio:
    "Como referencia, enviar una remesa de US$200 de EE. UU. a Colombia cuesta en promedio 4,96%. Aplicado como aproximación al total pagado, serían",
  fuentesTitulo: "Fuentes",
} as const;

/** "este mes" o "esta semana", según el periodo de la llave. */
export function textoPeriodo(periodo: Periodo): string {
  return periodo === "semanal" ? "esta semana" : "este mes";
}

export function etiquetaPagado(nombreLlave: string, periodo: Periodo): string {
  return `${nombreLlave} pagó ${textoPeriodo(periodo)}`;
}

export function sinPagos(periodo: Periodo): string {
  return `Todavía no hay pagos ${textoPeriodo(periodo)}.`;
}

/** Etiqueta de la cifra de costo: el porcentaje sale del spread recibido. */
export function etiquetaCosto(spread: number): string {
  return `Costo de conversión de esos pagos, con un supuesto de ${textoSpread(spread)}%`;
}

/** 0,01 -> "1"; 0,0115 -> "1,15" (decimal con coma, como en Colombia). */
export function textoSpread(spread: number): string {
  return String(Number((spread * 100).toFixed(2))).replace(".", ",");
}

export interface FuenteTarjeta {
  texto: string;
  fuente: string;
  enlace: string;
}

/** Fuentes al pie, cada una con su enlace. El spread de Belo no es fuente de ninguna cifra. */
export function fuentesTarjeta(): readonly FuenteTarjeta[] {
  return [
    {
      texto: "Costo promedio de enviar US$200 de EE. UU. a Colombia: 4,96%.",
      fuente: "Portafolio, 19-nov-2026, citando al Banco Mundial; fecha del dato no indicada.",
      enlace: ENLACE_PORTAFOLIO,
    },
    {
      texto: "Belo no publica su spread en su sitio.",
      fuente: "Página pública de Belo",
      enlace: ENLACE_BELO,
    },
    {
      texto: "42,9% de los adultos en Colombia no tiene cuenta.",
      fuente: "Banco Mundial, Global Findex 2025, indicador FX.OWN.TOTL.ZS (57,1% sí tiene cuenta).",
      enlace: ENLACE_FINDEX,
    },
  ];
}
