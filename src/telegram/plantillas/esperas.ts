/**
 * Textos del barrido de esperas (S-145). Texto plano, sin `parse_mode`. Los
 * montos y nombres salen de la base (intento y dueño), nunca de un modelo; el
 * comercio pasa por `nombreComercioVisible`. Sin cifras de USDC, tasa ni costo
 * de conversión: eso queda en el panel del dueño.
 */
import { formatoCop } from '@/dominio/dinero';
import { nombreComercioVisible } from './comercio';
import { TEXTO_BOTON_SIN_MOTIVO } from './excepcion';

/** Recordatorio de una propuesta con botón Pagar. Con valor escrito por la persona, se resalta. */
export function recordatorioPropuesta(p: { montoCop: number; comercio: string; montoEscrito: boolean }): string {
  const valor = p.montoEscrito ? `${formatoCop(p.montoCop)} (VALOR QUE ESCRIBISTE)` : formatoCop(p.montoCop);
  return `Sigo aquí. Si quieres pagar ${valor} en ${nombreComercioVisible(p.comercio)}, toca Pagar. Si no, toca Cancelar.`;
}

/** Recordatorio de un pago que el dueño ya aprobó (nunca se cierra por tiempo). */
export function recordatorioAprobado(p: { dueno: string; montoCop: number; comercio: string }): string {
  return `Sigo aquí. ${p.dueno} ya aprobó tu pago de ${formatoCop(p.montoCop)} en ${nombreComercioVisible(p.comercio)}. Toca Pagar cuando quieras.`;
}

export const RECORDATORIO_VALOR = 'Sigo aquí. Escribe el valor que vas a pagar, por ejemplo 18500 o 18 mil.';

export function recordatorioMotivo(dueno: string): string {
  return `Sigo aquí. Cuéntale a ${dueno} para qué es el pago, o toca ${TEXTO_BOTON_SIN_MOTIVO}.`;
}

/** Cierre de una propuesta o de la espera del valor. */
export const CIERRE_PAGO =
  'No recibí respuesta, cancelé este pago. No se movió plata. Cuando quieras, mándame otra vez la foto del QR.';

/** Texto con el que se edita el mensaje original de la propuesta (su botón Pagar desaparece). */
export const PROPUESTA_CERRADA = 'Pago cancelado por falta de respuesta. No se movió plata.';

export function cierreMotivo(dueno: string): string {
  return `No recibí respuesta, así que no le envié la solicitud a ${dueno}. No se movió plata. Si la necesitas, manda otra vez la foto del QR.`;
}

/**
 * Aviso único a la persona cuando el dueño todavía no responde su solicitud de
 * excepción (S-146). No promete plazos ni dice qué decidirá el dueño.
 */
export function avisoEsperaDueno(p: { dueno: string; montoCop: number; comercio: string }): string {
  return `${p.dueno} todavía no responde. Tu solicitud de ${formatoCop(p.montoCop)} en ${nombreComercioVisible(p.comercio)} sigue en espera; te aviso apenas decida.`;
}
