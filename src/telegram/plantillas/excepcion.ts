/**
 * Textos del flujo de excepción (S-117; los amplía S-118). Texto plano, sin
 * `parse_mode`. Ninguno promete que el permiso se vaya a conceder.
 */
import { nombreComercioVisible } from './comercio';

export const MENSAJE_NO_SE_PUEDE_PEDIR = 'Este pago no se puede pedir.';
export const MENSAJE_YA_CABE_EN_REGLAS =
  'Este pago ya entra en las reglas de tu llave. Manda el QR otra vez para pagarlo.';
export const MENSAJE_MOTIVO_NO_LEGIBLE =
  'No pude leer ese texto. Escribe una frase corta o toca Enviar sin motivo.';
export const MENSAJE_MOTIVO_VENCIDO =
  'Se acabó el tiempo para escribir el motivo. Toca de nuevo el botón para pedir permiso.';
export const MENSAJE_NO_SE_PUDO_ENVIAR = 'No pude enviar tu solicitud ahora. Intenta de nuevo en un momento.';
export const TEXTO_BOTON_SIN_MOTIVO = 'Enviar sin motivo';

export function mensajeYaPediste(dueno: string): string {
  return `Ya le pediste permiso a ${dueno}. Te aviso cuando responda.`;
}

export function mensajePideMotivo(dueno: string): string {
  return `Cuéntale a ${dueno} para qué es este pago (una frase). O toca ${TEXTO_BOTON_SIN_MOTIVO}.`;
}

export function mensajeSolicitudEnviada(dueno: string): string {
  return `Le envié tu solicitud a ${dueno}. Te aviso cuando responda.`;
}

// --- Avisos de resolución del dueño (S-118) ---------------------------------

export function mensajeAprobadoUnaVez(dueno: string, monto: string, comercio: string): string {
  return `${dueno} aprobó tu pago de ${monto} en ${nombreComercioVisible(comercio)}.`;
}

export function mensajeLimiteSubido(dueno: string, monto: string, comercio: string): string {
  return `${dueno} subió tu límite. Ya puedes pagar ${monto} en ${nombreComercioVisible(comercio)}.`;
}

export function mensajeLimiteSubidoNoCabe(dueno: string): string {
  return `${dueno} subió tu límite, pero este pago todavía no cabe. Si quieres, manda otra vez la foto del QR.`;
}

export function mensajeRechazado(dueno: string, monto: string, comercio: string): string {
  return `${dueno} no aprobó el pago de ${monto} en ${nombreComercioVisible(comercio)}.`;
}
