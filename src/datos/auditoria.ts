/**
 * Registro de auditoría. `registrar` nunca lanza: un fallo de auditoría no
 * debe tumbar un pago ni un mensaje del bot. Si algo falla, deja una línea en
 * el log del servidor sin los datos del evento.
 */
import "server-only";
import { z } from "zod";
import { crearClienteAdmin, type ClienteAdmin } from "./admin";
import type { Json } from "./tipos-db";

const Uuid = z.uuid();

const json: z.ZodType<Json> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(json), z.record(z.string(), json)]),
);

export const EntradaAuditoria = z.object({
  duenoId: Uuid,
  llaveId: Uuid.nullish(),
  actor: z.enum(["persona", "dueno", "sistema", "ia"]),
  evento: z.string().trim().min(1).max(100),
  datos: z.record(z.string(), json).default({}),
});

export type EntradaAuditoria = z.input<typeof EntradaAuditoria>;

export interface DepsAuditoria {
  cliente: () => Pick<ClienteAdmin, "from">;
  log: (mensaje: string) => void;
}

const depsReales: DepsAuditoria = {
  cliente: crearClienteAdmin,
  log: (mensaje) => console.error(mensaje),
};

/** Devuelve true si quedó registrado, false si no (nunca lanza). */
export async function registrar(
  entrada: EntradaAuditoria,
  deps: DepsAuditoria = depsReales,
): Promise<boolean> {
  try {
    const r = EntradaAuditoria.safeParse(entrada);
    if (!r.success) {
      deps.log("[auditoria] entrada inválida: no se registró");
      return false;
    }
    const e = r.data;
    const { error } = await deps
      .cliente()
      .from("auditoria")
      .insert({
        dueno_id: e.duenoId,
        llave_id: e.llaveId ?? null,
        actor: e.actor,
        evento: e.evento,
        datos: e.datos,
      });
    if (error) {
      deps.log(`[auditoria] no se registró "${e.evento}": ${error.code ?? "error"}`);
      return false;
    }
    return true;
  } catch (err) {
    const nombre = err instanceof Error ? err.name : "error";
    try {
      deps.log(`[auditoria] fallo al registrar: ${nombre}`);
    } catch {
      // El log tampoco puede lanzar.
    }
    return false;
  }
}
