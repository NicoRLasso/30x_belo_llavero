/**
 * Textos de la verificación simulada en el chat (S-166). Texto plano. El token
 * va solo en la URL del botón, nunca en el texto.
 */
import { formatoCop } from '@/dominio/dinero';
import { nombreComercioVisible } from './comercio';

export const TEXTO_BOTON_VERIFICAR = 'Confirmar que soy yo';

export function mensajeVerificacion(montoCop: number, comercio: string): string {
  return (
    `Para pagar ${formatoCop(montoCop)} en ${nombreComercioVisible(comercio)}, confirma que eres tú. ` +
    'Toca el botón: se abre una página y vuelves aquí. El enlace sirve 10 minutos y una sola vez.'
  );
}

/** Texto al que pasa el mensaje de un enlace reemplazado por "Pedir otro enlace" (sin teclado). */
export const MENSAJE_ENLACE_REEMPLAZADO = 'Este enlace ya no sirve. Usa el mensaje más reciente.';

/** Botón Cancelar del mensaje del enlace (mismo callback `cancelar:<intentoId>` de la propuesta). */
export const TEXTO_BOTON_CANCELAR_ENLACE = 'Cancelar';

/**
 * Botón para pedir un enlace nuevo si el anterior venció o se perdió: es el
 * mismo callback `pagar:<intentoId>[:<cotización>]` del botón que lo emitió.
 */
export const TEXTO_BOTON_OTRO_ENLACE = 'Pedir otro enlace';

/**
 * Recordatorio de las esperas cuando el intento tiene un enlace vigente: la
 * propuesta ya no tiene Pagar; el mensaje del enlace tiene "Confirmar que soy
 * yo", "Pedir otro enlace" y Cancelar.
 */
export function recordatorioPropuestaConEnlace(p: { montoCop: number; comercio: string; montoEscrito: boolean }): string {
  const valor = p.montoEscrito ? `${formatoCop(p.montoCop)} (VALOR QUE ESCRIBISTE)` : formatoCop(p.montoCop);
  return `Sigo aquí. Si quieres pagar ${valor} en ${nombreComercioVisible(p.comercio)}, toca ${TEXTO_BOTON_VERIFICAR}. Si no, toca Cancelar.`;
}

export function recordatorioAprobadoConEnlace(p: { dueno: string; montoCop: number; comercio: string }): string {
  return `Sigo aquí. ${p.dueno} ya aprobó tu pago de ${formatoCop(p.montoCop)} en ${nombreComercioVisible(p.comercio)}. Toca ${TEXTO_BOTON_VERIFICAR} cuando quieras.`;
}

/** Recordatorio cuando el enlace entregado venció sin usarse: su mensaje conserva "Pedir otro enlace". */
export function recordatorioPropuestaConEnlaceVencido(p: { montoCop: number; comercio: string; montoEscrito: boolean }): string {
  const valor = p.montoEscrito ? `${formatoCop(p.montoCop)} (VALOR QUE ESCRIBISTE)` : formatoCop(p.montoCop);
  return `Sigo aquí. Si quieres pagar ${valor} en ${nombreComercioVisible(p.comercio)}, toca ${TEXTO_BOTON_OTRO_ENLACE}. Si no, toca Cancelar.`;
}

export function recordatorioAprobadoConEnlaceVencido(p: { dueno: string; montoCop: number; comercio: string }): string {
  return `Sigo aquí. ${p.dueno} ya aprobó tu pago de ${formatoCop(p.montoCop)} en ${nombreComercioVisible(p.comercio)}. Toca ${TEXTO_BOTON_OTRO_ENLACE} cuando quieras.`;
}
