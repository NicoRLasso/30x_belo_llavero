/**
 * S-168: textos de cada estado de /verificar. Funcion pura: se prueba sin navegador.
 * Los estados sin datos no llevan ninguna cifra.
 */
import type { RespuestaConfirmar, RespuestaEstado } from "./contrato-provisional";

/** Estados que solo existen en el navegador, ademas de los que manda el servidor. */
export type EstadoVista = RespuestaEstado | RespuestaConfirmar | { estado: "cargando" } | { estado: "leyendo"; confirmando?: boolean }
  /** Pagina abierta sin fragmento (p. ej. al recargar): mensaje neutro, sin invitar a pagar otra vez. */
  | { estado: "sin_enlace" };

export type AccionVista = "confirmar" | "reintentar" | "leyendo" | null;

export type Vista = {
  titulo: string;
  /** Un parrafo por elemento. */
  cuerpo: string[];
  accion: AccionVista;
};

export const TEXTO_BOTON = "Confirmar con huella o Face ID";
/** Tras ~1,5 s de espera el titulo cambia: la respuesta real tarda varios segundos. */
export const TITULO_CONFIRMANDO = "Confirmando el pago…";
export const TEXTO_REINTENTAR = "Intentar de nuevo";
export const LINEA_DEMO =
  "Demo: la huella y el Face ID son simulados; no se lee ningún dato de tu celular. Prototipo, no oficial de Belo.";

/** 35000 -> "$35.000" (separador de miles colombiano, sin depender de Intl). */
export function pesos(monto: number): string {
  const entero = Math.round(monto).toString();
  return `$${entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

export function vistaDe(respuesta: EstadoVista): Vista {
  switch (respuesta.estado) {
    case "cargando":
      return { titulo: "Un momento…", cuerpo: [], accion: null };
    case "listo":
      return {
        titulo: "Confirma que eres tú",
        cuerpo: [
          `Vas a pagar ${pesos(respuesta.montoCop)} en ${respuesta.comercio}, ${respuesta.ciudad}.`,
          `Se paga con la plata de ${respuesta.dueno}.`,
        ],
        accion: "confirmar",
      };
    case "leyendo":
      return { titulo: respuesta.confirmando === true ? TITULO_CONFIRMANDO : "Leyendo…", cuerpo: [], accion: "leyendo" };
    case "sin_enlace":
      return {
        titulo: "Vuelve al chat",
        cuerpo: ["Si ya confirmaste, tu comprobante está en Telegram. Si no, toca Pedir otro enlace en el chat."],
        accion: null,
      };
    case "pagado":
      return {
        titulo: `Listo. Pagaste ${pesos(respuesta.montoCop)}`,
        cuerpo: [`En ${respuesta.comercio}. Tu comprobante ya está en el chat.`, "Pago simulado.", "Vuelve a Telegram o cierra esta ventana."],
        accion: null,
      };
    case "recotizado":
      return {
        titulo: "Actualicé la cotización",
        cuerpo: [
          `El valor sigue siendo ${pesos(respuesta.montoCop)} en ${respuesta.comercio}. Confirma aquí otra vez (no hace falta tocar Pagar).`,
        ],
        accion: "confirmar",
      };
    case "ya_pagado":
      return { titulo: "Este pago ya se hizo", cuerpo: ["Tu comprobante está en el chat. Vuelve a Telegram."], accion: null };
    case "vencido":
      return { titulo: "Este enlace venció", cuerpo: ["Vuelve al chat y toca Pedir otro enlace."], accion: null };
    case "cancelado":
      return {
        titulo: "Este pago se canceló",
        cuerpo: ["No se movió plata. Si quieres pagar, manda otra vez la foto del QR."],
        accion: null,
      };
    case "no_permitido":
      return {
        titulo: "No se pudo hacer este pago",
        cuerpo: ["En el chat te expliqué por qué. No se movió plata."],
        accion: null,
      };
    case "invalido":
    case "desactivado":
      return { titulo: "Este enlace no sirve", cuerpo: ["Vuelve al chat y toca Pedir otro enlace. Si no lo ves, manda otra vez la foto del QR."], accion: null };
    case "error":
      return {
        titulo: "No pude completar el pago",
        cuerpo: ["No se movió plata. Intenta de nuevo en unos segundos."],
        accion: "reintentar",
      };
  }
}
