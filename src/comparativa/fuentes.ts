/**
 * Textos fijos de la tarjeta "Remesa mensual frente a Llavero" (S-122) y sus fuentes.
 * Todo texto visible de la tarjeta vive aquí para que el filtro de palabras
 * prohibidas lo revise en un solo test.
 */

export const ENLACE_PORTAFOLIO =
  "https://www.portafolio.co/tecnologia/colombia-recibe-mas-de-us-1-000-millones-al-mes-en-remesas-pero-enviarlas-todavia-cuesta-casi-506694";
export const ENLACE_BELO = "https://www.belo.app/en-us/pe";
export const ENLACE_FINDEX = "https://datos.bancomundial.org/indicador/FX.OWN.TOTL.ZS";

export const TEXTOS = {
  titulo: "Remesa mensual frente a Llavero",
  subtitulo:
    "Lo que pagó este mes con su llave y lo que costaría mandarlo como remesa. Es un ejemplo con los datos de este espacio, no una promesa.",
  sinPagos: "Todavía no hay pagos este mes.",
  etiquetaPagado: "pagó este mes",
  notaPagado: "Movimientos reales del mes en este espacio.",
  etiquetaRemesa: "Como remesa habría costado",
  notaRemesa: "4,96%: costo promedio de enviar US$200 de EE. UU. a Colombia.",
  etiquetaLlavero: "Con Llavero costó",
  notaLlavero: "ilustrativo: costo de conversión registrado en tus pagos.",
  etiquetaResto: "El resto",
  sigueEnDolares: "sigue en dólares de",
  fuentesTitulo: "Fuentes",
} as const;

export interface FuenteTarjeta {
  texto: string;
  fuente: string;
  enlace: string;
}

/** 0,01 -> "1"; 0,0115 -> "1,15" (decimal con coma, como en Colombia). */
export function textoSpread(spread: number): string {
  return String(Number((spread * 100).toFixed(2))).replace(".", ",");
}

/** Fuentes a la vista, cada una con su enlace. El costo de Belo se marca como ilustrativo. */
export function fuentesTarjeta(spread: number): readonly FuenteTarjeta[] {
  return [
    {
      texto: "Costo promedio de enviar US$200 de EE. UU. a Colombia: 4,96%.",
      fuente: "Portafolio, 19-nov-2026, citando al Banco Mundial; fecha del dato no indicada.",
      enlace: ENLACE_PORTAFOLIO,
    },
    {
      texto: `Costo de conversión de Llavero: ilustrativo. Belo no publica su spread; la demo usa ${textoSpread(spread)}%.`,
      fuente: "Belo, página pública (no publica su spread).",
      enlace: ENLACE_BELO,
    },
    {
      texto: "42,9% de los adultos en Colombia no tiene cuenta.",
      fuente: "Banco Mundial, Global Findex 2025, indicador FX.OWN.TOTL.ZS (57,1% sí tiene cuenta).",
      enlace: ENLACE_FINDEX,
    },
  ];
}
