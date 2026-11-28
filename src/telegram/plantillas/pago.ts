/**
 * Textos del flujo de pago (S-114; los amplían S-115, S-124 y S-132). Texto
 * plano, sin `parse_mode`. Todas las cifras salen de variables del código;
 * ninguna de un modelo. El nombre del comercio va siempre detrás de la etiqueta
 * `Comercio: `, en su propio renglón y legible (`nombreComercioVisible`), para
 * que no parezca parte del mensaje del bot. El detalle de USDC, tasa y costo de
 * conversión no sale en el chat de la persona: queda en el panel del dueño.
 * Ningún texto presenta el QR como "verificado": el CRC no autentica.
 */
import type { Swap } from '@/belo/gateway';
import { formatoCop } from '@/dominio/dinero';
import { pesosEnPalabras } from '@/dominio/numero-a-palabras';
import { nombreComercioVisible } from './comercio';
import type { Aviso, Categoria, MotivoBloqueo, MotivoExcepcion } from '@/dominio/tipos';
import type { ErrorQr } from '@/qr/brebe';

export const NOMBRES_CATEGORIA: Record<Categoria, string> = {
  mercado: 'Mercado',
  salud: 'Salud',
  servicios: 'Servicios',
  transporte: 'Transporte',
  restaurantes: 'Restaurantes',
  licores: 'Licores',
  apuestas: 'Apuestas',
  otros: 'Otros',
  sin_categoria: 'Sin categoría',
};

export function nombreCategoria(c: Categoria): string {
  return NOMBRES_CATEGORIA[c];
}

export const MENSAJE_SIN_QR =
  'No encontré un QR en la foto. Tómala más cerca y con luz, o pega el código del QR.';
export const MENSAJE_CRC_INVALIDO =
  'Ese QR no pasó la verificación. No lo pagues y pídele otro al comercio.';
export const MENSAJE_MONEDA_NO_COP = 'Ese QR no es en pesos colombianos.';
export const MENSAJE_PIDE_MONTO =
  'Este QR no trae el valor. Escribe cuánto vas a pagar, por ejemplo 18500 o 18 mil.';
export const MENSAJE_MONTO_INVALIDO =
  'No entendí el monto. Escríbelo solo con números, por ejemplo 12500 o 12.500.';
export const MENSAJE_MONTO_ABANDONADO =
  'No pude entender el monto. Manda de nuevo la foto o el código del QR para empezar otra vez.';
/** Al leer un QR dinámico (con `trxid`) que esta llave ya pagó: aviso, no seguridad. */
export const MENSAJE_QR_YA_PAGADO_AL_LEER =
  'Ese QR ya se pagó. Si es un cobro nuevo, pídele al comercio un QR nuevo.';
export const MENSAJE_FOTO_NO_DESCARGADA = 'No pude descargar la foto. Intenta de nuevo en un momento.';
export const MENSAJE_FOTO_PESADA = 'La foto es muy pesada. Manda una más liviana.';
export const MENSAJE_NO_ES_IMAGEN = 'Ese archivo no es una foto que pueda leer. Manda una foto JPG o PNG del QR.';
export const MENSAJE_SIN_COTIZACION = 'Ahora no puedo preparar este pago. Intenta de nuevo en un momento.';
export const MENSAJE_PROPUESTA_REEMPLAZADA = 'Esta propuesta se canceló porque mandaste otro QR.';
export const MENSAJE_DATOS_INVALIDOS = 'No pude revisar este pago ahora. Intenta de nuevo en un momento.';

/** Mensaje para un error del lector de QR (`SIN_QR`/`NO_ES_EMV` y cualquier otro → el primero). */
export function mensajeErrorQr(error: ErrorQr): string {
  if (error === 'CRC_INVALIDO') return MENSAJE_CRC_INVALIDO;
  if (error === 'MONEDA_NO_COP') return MENSAJE_MONEDA_NO_COP;
  return MENSAJE_SIN_QR;
}

export function mensajeLlaveCongelada(dueno: string): string {
  return `Tu llave está congelada. Habla con ${dueno}.`;
}

export interface DatosComercio {
  nombre: string;
  ciudad: string;
  llave: string;
  categoria: Categoria;
  montoCop: number;
  /** El QR no traía valor y lo escribió la persona: se resalta y se escribe en palabras. */
  montoEscrito?: boolean;
}

/**
 * Encabezado que se ve SIEMPRE antes de confirmar: comercio y valor. Con valor
 * escrito por la persona son tres renglones (valor resaltado y en palabras,
 * con el mismo número que va al intento). La llave del comercio no se muestra.
 */
export function encabezadoComercio(c: DatosComercio): string {
  const comercio = `Comercio: ${nombreComercioVisible(c.nombre)}, ${nombreComercioVisible(c.ciudad)} (${nombreCategoria(c.categoria)})`;
  if (c.montoEscrito === true) {
    return [comercio, `VALOR QUE ESCRIBISTE: ${formatoCop(c.montoCop)}`, `(${pesosEnPalabras(c.montoCop)})`].join('\n');
  }
  return `${comercio}\nValor: ${formatoCop(c.montoCop)}`;
}

/** 3594.58 -> "3.594,58". */
export function formatoTasa(tasa: number): string {
  const centavos = Math.round(tasa * 100);
  const enteros = String(Math.trunc(centavos / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${enteros},${String(centavos % 100).padStart(2, '0')}`;
}

const LINEA_COMERCIO_NUEVO = 'Es la primera vez que pagas aquí.';

function lineaNuevo(avisos: readonly Aviso[]): string[] {
  return avisos.includes('comercio_nuevo') ? [LINEA_COMERCIO_NUEVO] : [];
}

export function propuesta(p: { comercio: DatosComercio; dueno: string; avisos: readonly Aviso[] }): string {
  const cierre =
    p.comercio.montoEscrito === true
      ? 'Si está bien, toca Pagar. Si no, toca Cancelar y vuelve a mandar el QR.'
      : `Se paga con la plata de ${p.dueno}. Toca Pagar para confirmar.`;
  return [encabezadoComercio(p.comercio), ...lineaNuevo(p.avisos), cierre].join('\n');
}

export interface ContextoMotivos {
  topePagoCop: number;
  cupoRestanteCop: number;
  categoria: Categoria;
  maxPagosDia: number;
}

export function textoMotivoExcepcion(m: MotivoExcepcion, c: ContextoMotivos): string {
  switch (m) {
    case 'supera_tope':
      return `Este pago supera tu tope por pago de ${formatoCop(c.topePagoCop)}.`;
    case 'supera_cupo':
      return `Con este pago te pasarías de tu cupo: te quedan ${formatoCop(c.cupoRestanteCop)}.`;
    case 'categoria_no_permitida':
      return `Tu llave no permite pagos en ${nombreCategoria(c.categoria)}.`;
    case 'sin_categoria':
      return 'No sé qué tipo de comercio es este, así que necesita permiso.';
    case 'max_pagos_dia':
      return `Ya hiciste los ${c.maxPagosDia} pagos que permite tu llave hoy.`;
  }
}

export function textoMotivoBloqueo(m: MotivoBloqueo, dueno: string): string {
  switch (m) {
    case 'llave_congelada':
      return mensajeLlaveCongelada(dueno);
    case 'llave_no_activa':
      return 'Tu llave todavía no está activa.';
    case 'monto_invalido':
      return 'Ese monto no es válido.';
    case 'datos_invalidos':
      return MENSAJE_DATOS_INVALIDOS;
  }
}

/** Mensaje de un pago que necesita permiso: encabezado, un renglón por motivo y el aviso de comercio nuevo. */
export function mensajeRequiereExcepcion(p: {
  comercio: DatosComercio;
  motivos: readonly MotivoExcepcion[];
  avisos: readonly Aviso[];
  contexto: ContextoMotivos;
}): string {
  return [
    encabezadoComercio(p.comercio),
    ...p.motivos.map((m) => textoMotivoExcepcion(m, p.contexto)),
    ...lineaNuevo(p.avisos),
  ].join('\n');
}

/** Mensaje de un pago bloqueado (sin botones). */
export function mensajeBloqueado(p: {
  comercio: DatosComercio;
  motivos: readonly MotivoBloqueo[];
  dueno: string;
}): string {
  if (p.motivos.includes('llave_congelada')) return mensajeLlaveCongelada(p.dueno);
  return [encabezadoComercio(p.comercio), ...p.motivos.map((m) => textoMotivoBloqueo(m, p.dueno))].join('\n');
}

// ---------------------------------------------------------------------------
// S-115: confirmación, recotización y comprobante
// ---------------------------------------------------------------------------

export const MENSAJE_BOTON_INVALIDO = 'Ese botón ya no es válido.';
export const MENSAJE_YA_PAGADO = 'Este pago ya se hizo.';
export const MENSAJE_PAGO_CANCELADO = 'Pago cancelado. No se movió plata.';
export const MENSAJE_QR_YA_PAGADO = 'Ese QR ya se pagó.';
export const MENSAJE_PAGO_FALLIDO =
  'No pude completar el pago ahora. No se movió plata. Intenta de nuevo en un momento.';
export const MENSAJE_TASA_CAMBIO = 'La cotización se actualizó. Toca Pagar otra vez.';
export const MENSAJE_PAGO_YA_NO_POSIBLE = 'Este pago ya no se puede hacer.';

export function mensajeSaldoInsuficiente(dueno: string): string {
  return `${dueno} no tiene saldo suficiente ahora.`;
}

/** Hora de Colombia con segundos ("10:42:15"): así cada recotización cambia el texto y Telegram no rechaza la edición. */
function horaColombia(iso: string): string | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t).toLocaleTimeString('en-GB', { timeZone: 'America/Bogota', hour12: false });
}

/** Cotización vencida: el mismo mensaje se edita con la hora de la cotización nueva; hay que confirmar otra vez. */
export function recotizada(p: { comercio: DatosComercio; swap: Swap }): string {
  const hora = horaColombia(p.swap.creadoEn);
  const actualice = hora === null ? 'Actualicé la cotización.' : `Actualicé la cotización (${hora}).`;
  return [
    encabezadoComercio({ ...p.comercio, montoEscrito: false }),
    `${actualice} Toca Pagar para confirmar.`,
  ].join('\n');
}

/** Comprobante: el monto sale del intento; el detalle de la conversión queda en el panel. */
export function comprobante(p: {
  montoCop: number;
  comercioNombre: string;
  movimientoId: string;
  /** Ya no se muestran (están en el panel); se aceptan para no cambiar a quien llama. */
  usdcMicro?: number;
  costoConversionCop?: number;
}): string {
  return (
    `Listo. Pagaste ${formatoCop(p.montoCop)} en ${nombreComercioVisible(p.comercioNombre)}. ` +
    `Pago simulado · comprobante ${p.movimientoId.slice(0, 8)}.`
  );
}

export function mensajeCupoRestante(restanteCop: number, cupoCop: number, periodo: 'mensual' | 'semanal'): string {
  const cuando = periodo === 'semanal' ? 'esta semana' : 'este mes';
  return `Te quedan ${formatoCop(Math.max(0, restanteCop))} de ${formatoCop(cupoCop)} ${cuando}.`;
}

export function mensajeNoSePuedePagar(motivos: readonly string[]): string {
  return [MENSAJE_PAGO_YA_NO_POSIBLE, ...motivos].join('\n');
}

// ---------------------------------------------------------------------------
// S-124: aviso cuando lo que dice la persona no coincide con el QR
// ---------------------------------------------------------------------------

/**
 * Línea que va al principio del mensaje del pago. Solo usa la categoría (lista
 * cerrada) y los datos del QR ya saneados; nada de lo que escribió la persona.
 * Es un aviso: no cambia la decisión, que sale del MCC.
 */
export function lineaNoCoincide(p: {
  categoriaMencionada: Categoria | null;
  comercio: string;
  categoriaQr: Categoria;
}): string {
  const que = p.categoriaMencionada ? nombreCategoria(p.categoriaMencionada).toLowerCase() : 'otra cosa';
  return `Ojo: dices que pagas ${que}, pero este QR es de ${nombreComercioVisible(p.comercio)} (${nombreCategoria(p.categoriaQr)}). Revisa antes de seguir.`;
}
