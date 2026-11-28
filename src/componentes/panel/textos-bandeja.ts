/**
 * Textos de la bandeja de solicitudes (S-121). Funciones puras: toda cifra sale
 * de los datos de la solicitud, la llave y el pago, nunca del texto del
 * borrador (que puede venir de una IA).
 */
import { formatoCop } from "@/dominio/dinero";
import type { Categoria, MotivoExcepcion, Periodo } from "@/dominio/tipos";

/** Espejo de `LIMITE_MAXIMO_COP` de S-118 (ese módulo es de servidor). El servidor valida de nuevo. */
export const LIMITE_MAXIMO_COP = 5_000_000;

export const NOMBRES_CATEGORIA: Record<Categoria, string> = {
  mercado: "Mercado",
  salud: "Salud",
  servicios: "Servicios",
  transporte: "Transporte",
  restaurantes: "Restaurantes",
  licores: "Licores",
  apuestas: "Apuestas",
  otros: "Otros",
  sin_categoria: "Sin categoría",
};

export interface DatosMotivo {
  topePagoCop: number;
  cupoCop: number;
  periodo: Periodo;
  maxPagosDia: number;
  categoria: Categoria | null;
}

const NOMBRE_PERIODO: Record<Periodo, string> = { mensual: "mensual", semanal: "semanal" };

export function textoMotivo(m: MotivoExcepcion, d: DatosMotivo): string {
  switch (m) {
    case "supera_tope":
      return `Pasa su tope por pago de ${formatoCop(d.topePagoCop)}.`;
    case "supera_cupo":
      return `Pasa su cupo ${NOMBRE_PERIODO[d.periodo]} de ${formatoCop(d.cupoCop)}.`;
    case "categoria_no_permitida":
      return d.categoria
        ? `Su llave no permite pagos en ${NOMBRES_CATEGORIA[d.categoria]}.`
        : "Su llave no permite esta categoría de pago.";
    case "sin_categoria":
      return "No se sabe qué tipo de comercio es.";
    case "max_pagos_dia":
      return `Ya hizo los ${d.maxPagosDia} pagos que permite su llave hoy.`;
  }
}

/**
 * Solo se sube el límite cuando hay UN motivo de monto: `supera_tope` o
 * `supera_cupo`, no los dos (un solo valor no puede ser tope y cupo a la vez;
 * espejo de S-142). Con los dos, el dueño usa "Aprobar esta vez".
 */
export function puedeSubirLimite(motivos: readonly MotivoExcepcion[]): boolean {
  return motivos.length === 1 && (motivos[0] === "supera_tope" || motivos[0] === "supera_cupo");
}

export interface DatosRango extends Pick<DatosMotivo, "topePagoCop" | "cupoCop"> {
  montoCop: number;
  gastadoPeriodoCop: number;
}

/**
 * Valores válidos del límite nuevo. Tope: del pago al cupo actual. Cupo: de lo
 * gastado más el pago al máximo. En ambos casos, mayor que el límite actual.
 * `null` si el caso no permite subir el límite (otros motivos o los dos de monto).
 */
export function rangoLimite(
  motivos: readonly MotivoExcepcion[],
  d: DatosRango,
): { minimo: number; maximo: number } | null {
  if (!puedeSubirLimite(motivos)) return null;
  if (motivos[0] === "supera_tope") {
    return { minimo: Math.max(d.montoCop, d.topePagoCop + 1), maximo: Math.min(d.cupoCop, LIMITE_MAXIMO_COP) };
  }
  return {
    minimo: Math.max(d.gastadoPeriodoCop + d.montoCop, d.cupoCop + 1, d.topePagoCop),
    maximo: LIMITE_MAXIMO_COP,
  };
}

/** Minutos desde que la persona pidió el permiso en que la bandeja resalta la espera (decisión del 28-nov). */
export const ESPERA_VISIBLE_MIN = 5;

/** Minutos enteros de espera, o `null` si todavía no toca resaltar (o la fecha no sirve). */
export function minutosEnEspera(creadoEn: string, ahoraMs: number): number | null {
  const desde = Date.parse(creadoEn);
  if (Number.isNaN(desde) || ahoraMs <= 0) return null;
  const min = Math.floor((ahoraMs - desde) / 60_000);
  return min >= ESPERA_VISIBLE_MIN ? min : null;
}

/** Lo que sigue al nombre de la persona (el nombre va aparte, en `<bdi>`). */
export function sufijoEspera(minutos: number): string {
  return ` espera tu respuesta hace ${minutos} min`;
}

export function textoEspera(persona: string, minutos: number): string {
  return `${persona}${sufijoEspera(minutos)}`;
}

/** Qué cambia exactamente al subir el límite al valor `nuevo`. */
export function textoSubirLimite(
  motivos: readonly MotivoExcepcion[],
  d: Pick<DatosMotivo, "topePagoCop" | "cupoCop" | "periodo">,
  nuevo: number,
): string {
  const partes: string[] = [];
  if (motivos.includes("supera_tope")) {
    partes.push(`el tope por pago pasa de ${formatoCop(d.topePagoCop)} a ${formatoCop(nuevo)}`);
  }
  if (motivos.includes("supera_cupo")) {
    partes.push(`el cupo ${NOMBRE_PERIODO[d.periodo]} pasa de ${formatoCop(d.cupoCop)} a ${formatoCop(nuevo)}`);
  }
  const texto = partes.join(" y ");
  return texto ? `${texto.charAt(0).toUpperCase()}${texto.slice(1)}.` : "";
}

export type EstadoResuelto = "aprobada_una_vez" | "limite_subido" | "rechazada";

export function textoResultado(
  estado: EstadoResuelto,
  persona: string,
  montoCop: number | null,
  nuevoLimiteCop: number | null,
): string {
  const monto = montoCop === null ? "este pago" : formatoCop(montoCop);
  switch (estado) {
    case "aprobada_una_vez":
      return `Aprobada solo esta vez. ${persona} ya puede pagar ${monto}.`;
    case "limite_subido":
      return `Límite subido${nuevoLimiteCop === null ? "" : ` a ${formatoCop(nuevoLimiteCop)}`}. ${persona} ya puede pagar ${monto}.`;
    case "rechazada":
      return `Rechazada. ${persona} recibió el aviso.`;
  }
}

export const TEXTO_YA_RESUELTA = "Ya estaba resuelta.";
export const TEXTO_FALLO_ENVIO = "Resuelta, pero no pudimos avisar por Telegram.";

export function textoAyudaRango(minimo: number, maximo: number): string {
  return `Escribe un valor entre ${formatoCop(minimo)} y ${formatoCop(maximo)}.`;
}

export function textoNoAlcanza(minimoCop: number | null): string {
  return minimoCop === null
    ? "Con ese valor el pago todavía no cabe. Sube un poco más el valor."
    : `Con ese valor el pago todavía no cabe. Necesita al menos ${formatoCop(minimoCop)}.`;
}

export function textoLimiteInvalido(minimoCop: number | null, maximoCop: number | null): string {
  return minimoCop === null || maximoCop === null
    ? "Ese valor no sirve. Revisa el rango que te indicamos."
    : `Ese valor no sirve: tiene que estar entre ${formatoCop(minimoCop)} y ${formatoCop(maximoCop)}.`;
}
