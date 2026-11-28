/**
 * S-168: copia provisional del contrato de S-167 (docs/specs/S-167-verificacion-canje-y-pago.md,
 * "Contrato que consume S-168"). PUNTO DE INTEGRACION: cuando exista `src/verificacion/contrato.ts`,
 * reemplazar TODO este archivo por una sola linea:
 *
 *   export type { RespuestaEstado, RespuestaConfirmar } from "@/verificacion/contrato";
 *
 * y borrar este comentario. Ningun otro archivo de la pagina cambia (todos importan de aqui).
 */
export type RespuestaEstado =
  | { estado: "listo"; comercio: string; ciudad: string; montoCop: number; dueno: string; venceEn: string }
  | { estado: "ya_pagado" | "vencido" | "cancelado" | "invalido" | "desactivado" };

export type RespuestaConfirmar =
  | { estado: "pagado"; comercio: string; montoCop: number }
  | { estado: "recotizado"; comercio: string; montoCop: number }
  | { estado: "ya_pagado" | "vencido" | "cancelado" | "no_permitido" | "invalido" | "desactivado" | "error" };
