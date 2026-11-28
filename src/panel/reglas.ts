/**
 * Escritura del panel sobre una llave (S-120): cambiar reglas y congelar o
 * descongelar. Es el ÚNICO camino para cambiar reglas; ningún módulo de
 * `src/telegram/**` ni `src/ia/**` debe importarlo (lo comprueba S-126).
 *
 * Quien llama ya validó la sesión (`exigirDueno()`); aquí `duenoId` es el de la
 * sesión y toda consulta lo exige además del id de la llave, así que una llave
 * ajena es indistinguible de una que no existe (`NO_ENCONTRADA`).
 */
import "server-only";
import { z } from "zod";
import { crearClienteAdmin, type ClienteAdmin } from "@/datos/admin";
import { registrar, type EntradaAuditoria } from "@/datos/auditoria";
import type { EstadoLlaveDb } from "@/datos/tipos-db";
import type { Reglas } from "@/dominio/tipos";

export interface DepsReglas {
  cliente: () => Pick<ClienteAdmin, "from">;
  auditar: (entrada: EntradaAuditoria) => Promise<boolean>;
}

const depsReales: DepsReglas = { cliente: crearClienteAdmin, auditar: (e) => registrar(e) };

/** Fallo de base. El mensaje no lleva datos del visitante. */
export class ErrorEscrituraPanel extends Error {
  constructor(codigo: string) {
    super(`No se pudo escribir en la base (código ${codigo}).`);
    this.name = "ErrorEscrituraPanel";
  }
}

const Uuid = z.uuid();

const COLUMNAS = "id, estado, telegram_chat_id, periodo, cupo_cop, tope_pago_cop, categorias, max_pagos_dia";

async function leerLlave(cliente: Pick<ClienteAdmin, "from">, duenoId: string, llaveId: string) {
  const { data, error } = await cliente
    .from("llaves")
    .select(COLUMNAS)
    .eq("id", llaveId)
    .eq("dueno_id", duenoId)
    .maybeSingle();
  if (error) throw new ErrorEscrituraPanel(error.code);
  return data;
}

/** `true` si la llave existe y es del espacio. Un id mal formado es `false`. */
export async function llaveEsDelEspacio(
  duenoId: string,
  llaveId: string,
  deps: DepsReglas = depsReales,
): Promise<boolean> {
  if (!Uuid.safeParse(duenoId).success || !Uuid.safeParse(llaveId).success) return false;
  return (await leerLlave(deps.cliente(), duenoId, llaveId)) !== null;
}

export type ResultadoGuardarReglas = { ok: true; reglas: Reglas } | { ok: false; motivo: "NO_ENCONTRADA" };

/** Guarda reglas YA validadas con `validarReglas`. Deja constancia en la auditoría. */
export async function guardarReglas(
  p: { duenoId: string; llaveId: string; reglas: Reglas },
  deps: DepsReglas = depsReales,
): Promise<ResultadoGuardarReglas> {
  if (!Uuid.safeParse(p.duenoId).success || !Uuid.safeParse(p.llaveId).success) {
    return { ok: false, motivo: "NO_ENCONTRADA" };
  }
  const cliente = deps.cliente();
  const antes = await leerLlave(cliente, p.duenoId, p.llaveId);
  if (!antes) return { ok: false, motivo: "NO_ENCONTRADA" };

  const { data, error } = await cliente
    .from("llaves")
    .update({
      periodo: p.reglas.periodo,
      cupo_cop: p.reglas.cupoCop,
      tope_pago_cop: p.reglas.topePagoCop,
      categorias: p.reglas.categorias,
      max_pagos_dia: p.reglas.maxPagosDia,
    })
    .eq("id", p.llaveId)
    .eq("dueno_id", p.duenoId)
    .select("id");
  if (error) throw new ErrorEscrituraPanel(error.code);
  if (!data || data.length === 0) return { ok: false, motivo: "NO_ENCONTRADA" };

  await deps.auditar({
    duenoId: p.duenoId,
    llaveId: p.llaveId,
    actor: "dueno",
    evento: "reglas_cambiadas",
    datos: {
      antes: {
        periodo: antes.periodo,
        cupoCop: antes.cupo_cop,
        topePagoCop: antes.tope_pago_cop,
        categorias: antes.categorias,
        maxPagosDia: antes.max_pagos_dia,
      },
      despues: { ...p.reglas },
    },
  });
  return { ok: true, reglas: p.reglas };
}

export type ResultadoCambiarEstado =
  | { ok: true; estado: EstadoLlaveDb; cambio: boolean }
  | { ok: false; motivo: "NO_ENCONTRADA" };

/**
 * Congelar siempre se puede y es inmediato. Descongelar devuelve la llave a
 * `activa` si ya tiene chat de Telegram; si no (nunca abrió la invitación),
 * queda `invitada`. Ambas son idempotentes: repetirlas no cambia nada.
 */
export async function cambiarEstado(
  p: { duenoId: string; llaveId: string; estado: "congelada" | "activa" },
  deps: DepsReglas = depsReales,
): Promise<ResultadoCambiarEstado> {
  if (!Uuid.safeParse(p.duenoId).success || !Uuid.safeParse(p.llaveId).success) {
    return { ok: false, motivo: "NO_ENCONTRADA" };
  }
  const cliente = deps.cliente();
  const llave = await leerLlave(cliente, p.duenoId, p.llaveId);
  if (!llave) return { ok: false, motivo: "NO_ENCONTRADA" };

  let destino: EstadoLlaveDb;
  let soloDesde: EstadoLlaveDb | null = null;
  if (p.estado === "congelada") {
    if (llave.estado === "congelada") return { ok: true, estado: "congelada", cambio: false };
    destino = "congelada";
  } else {
    if (llave.estado !== "congelada") return { ok: true, estado: llave.estado, cambio: false };
    destino = llave.telegram_chat_id !== null ? "activa" : "invitada";
    soloDesde = "congelada";
  }

  let consulta = cliente
    .from("llaves")
    .update({ estado: destino })
    .eq("id", p.llaveId)
    .eq("dueno_id", p.duenoId);
  // Descongelar solo actúa sobre una llave que sigue congelada (no pisa un cambio concurrente).
  if (soloDesde) consulta = consulta.eq("estado", soloDesde);
  const { data, error } = await consulta.select("id");
  if (error) throw new ErrorEscrituraPanel(error.code);
  if (!data || data.length === 0) {
    const ahora = await leerLlave(cliente, p.duenoId, p.llaveId);
    if (!ahora) return { ok: false, motivo: "NO_ENCONTRADA" };
    return { ok: true, estado: ahora.estado, cambio: false };
  }

  await deps.auditar({
    duenoId: p.duenoId,
    llaveId: p.llaveId,
    actor: "dueno",
    evento: p.estado === "congelada" ? "llave_congelada" : "llave_descongelada",
    datos: { antes: llave.estado, despues: destino },
  });
  return { ok: true, estado: destino, cambio: true };
}
