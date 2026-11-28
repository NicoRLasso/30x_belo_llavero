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

/** Solo se puede subir el límite cuando todos los motivos son de monto (como valida S-118). */
export function puedeSubirLimite(motivos: readonly MotivoExcepcion[]): boolean {
  return motivos.length > 0 && motivos.every((m) => m === "supera_tope" || m === "supera_cupo");
}

/** Valor mínimo aceptable del límite nuevo: mayor que el actual de cada regla que sube. */
export function limiteMinimo(motivos: readonly MotivoExcepcion[], d: Pick<DatosMotivo, "topePagoCop" | "cupoCop">): number {
  const actuales: number[] = [];
  if (motivos.includes("supera_tope")) actuales.push(d.topePagoCop);
  if (motivos.includes("supera_cupo")) actuales.push(d.cupoCop);
  return Math.max(0, ...actuales) + 1;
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
export const TEXTO_LIMITE_INVALIDO = `Ese límite no se puede aplicar: tiene que ser mayor al actual, el tope por pago no puede pasar del cupo y el máximo es ${formatoCop(LIMITE_MAXIMO_COP)}.`;
