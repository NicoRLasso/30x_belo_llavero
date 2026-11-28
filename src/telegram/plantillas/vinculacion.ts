/**
 * Textos de la vinculación por invitación (S-113). Sin `parse_mode`: texto plano.
 * Ninguno incluye el token.
 */
import { formatoCop } from "@/dominio/dinero";
import type { MotivoRechazo } from "@/vinculacion/invitaciones";

/** Mismo mensaje para token usado, vencido, inexistente o mal formado: no revela cuál es. */
export const MENSAJE_INVITACION_INVALIDA =
  "Este enlace ya no sirve. Pídele a quien te dio la llave que te mande uno nuevo.";
export const MENSAJE_LLAVE_CONGELADA = "Tu llave está congelada por ahora. Habla con quien te la dio.";
export const MENSAJE_YA_TIENES_LLAVE = "Ya tienes tu llave activa.";
export const MENSAJE_LLAVE_NO_ACTIVA = "Tu llave no está activa por ahora. Habla con quien te la dio.";
export const MENSAJE_CHAT_MOVIDO = "Este chat estaba vinculado a otro espacio de prueba; ahora quedó en este.";

export function mensajeRechazo(motivo: MotivoRechazo): string {
  return motivo === "LLAVE_CONGELADA" ? MENSAJE_LLAVE_CONGELADA : MENSAJE_INVITACION_INVALIDA;
}

export function mensajeBienvenida(p: {
  nombreLlave: string;
  nombreDueno: string;
  disponibleCop: number;
  movidoDesdeOtroEspacio: boolean;
}): string {
  const dueno = p.nombreDueno.trim().split(/\s+/)[0] || "Quien te invitó";
  const lineas = [
    `Hola, ${p.nombreLlave}. Te damos la bienvenida a Belo Llavero.`,
    `${dueno} te dio una llave: puedes pagar en tiendas con su plata, sin tener cuenta ni tarjeta.`,
    `Tienes ${formatoCop(p.disponibleCop)} disponibles este mes.`,
    "Para pagar, mándame la foto del código QR de la tienda. Yo leo cuánto es y tú confirmas.",
    `${dueno} ve cada pago y decide lo que se salga de las reglas.`,
  ];
  if (p.movidoDesdeOtroEspacio) lineas.push(MENSAJE_CHAT_MOVIDO);
  return lineas.join("\n");
}
