/**
 * Invitaciones de un solo uso para vincular el chat de Telegram a una llave (S-113).
 *
 * - El token son 32 bytes aleatorios en base64url (43 caracteres). En la base
 *   solo queda su hash SHA-256; el token en claro existe únicamente en el
 *   enlace que recibe quien lo pidió. Nunca se registra ni se audita.
 * - Crear exige que la llave sea del dueño (lo comprueba la función SQL
 *   `crear_invitacion`; el dueño sale de la sesión, `exigirDueno()`).
 * - Canjear es una sola función SQL atómica (`aceptar_invitacion`).
 */
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { exigirDueno } from "@/auth/servidor";
import { crearClienteAdmin } from "@/datos/admin";
import { estadoDeLlave } from "@/datos/llaves";

export type MotivoRechazo = "INVALIDA" | "VENCIDA" | "USADA" | "LLAVE_CONGELADA";

export type ResultadoAceptar =
  | {
      ok: true;
      llave: { id: string; nombre: string };
      nombreDueno: string;
      disponibleCop: number;
      movidoDesdeOtroEspacio: boolean;
    }
  | { ok: false; motivo: MotivoRechazo };

export type CodigoErrorInvitacion = "LLAVE_AJENA" | "CONFIGURACION" | "ERROR_BASE";

/** Fallo al crear o canjear. El mensaje es legible y nunca lleva token, hash ni chat. */
export class ErrorInvitacion extends Error {
  constructor(
    readonly codigo: CodigoErrorInvitacion,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorInvitacion";
  }
}

/** Alfabeto base64url y longitud exacta de 32 bytes (43 caracteres); máximo de Telegram: 64. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const USUARIO_BOT = z.string().regex(/^[A-Za-z0-9_]{5,32}$/);
const Uuid = z.uuid();

const RespuestaAceptar = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    llave_id: Uuid,
    llave_nombre: z.string(),
    dueno_nombre: z.string(),
    cupo_cop: z.number().int().min(0),
    movido: z.boolean(),
  }),
  z.object({ ok: z.literal(false), motivo: z.enum(["INVALIDA", "VENCIDA", "USADA", "LLAVE_CONGELADA"]) }),
]);

interface ErrorRpc {
  code?: string | null;
  message?: string | null;
}
interface RespuestaRpc {
  data: unknown;
  error: ErrorRpc | null;
}

export interface DepsInvitaciones {
  crearRpc: (a: { duenoId: string; llaveId: string; tokenHash: string }) => Promise<RespuestaRpc>;
  aceptarRpc: (a: { tokenHash: string; chat: number }) => Promise<RespuestaRpc>;
  gastadoPeriodoCop: (llaveId: string, ahora: Date) => Promise<number>;
  generarToken: () => string;
  usuarioBot: () => string | undefined;
  ahora: () => Date;
  log: (mensaje: string) => void;
}

export const depsInvitacionesReales: DepsInvitaciones = {
  async crearRpc({ duenoId, llaveId, tokenHash }) {
    const r = await crearClienteAdmin().rpc("crear_invitacion", {
      p_dueno_id: duenoId,
      p_llave_id: llaveId,
      p_token_hash: tokenHash,
    });
    return { data: r.data, error: r.error };
  },
  async aceptarRpc({ tokenHash, chat }) {
    const r = await crearClienteAdmin().rpc("aceptar_invitacion", { p_token_hash: tokenHash, p_chat: chat });
    return { data: r.data, error: r.error };
  },
  async gastadoPeriodoCop(llaveId, ahora) {
    return (await estadoDeLlave(llaveId, ahora)).gastadoPeriodoCop;
  },
  generarToken: () => randomBytes(32).toString("base64url"),
  usuarioBot: () => process.env.TELEGRAM_BOT_USERNAME,
  ahora: () => new Date(),
  log: (m) => console.error(m),
};

export function hashDeToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** `true` si el texto puede ser un token (sin tocar la base). */
export function tokenBienFormado(token: string): boolean {
  return TOKEN.test(token);
}

/**
 * Crea la invitación de una llave del dueño. Deja sin efecto las anteriores sin
 * usar de esa llave. Devuelve el enlace (con el token en claro, para mostrarlo
 * una sola vez) y cuándo vence.
 */
export async function crearInvitacion(
  p: { duenoId: string; llaveId: string },
  deps: DepsInvitaciones = depsInvitacionesReales,
): Promise<{ enlace: string; expiraEn: string }> {
  const ids = z.object({ duenoId: Uuid, llaveId: Uuid }).safeParse(p);
  if (!ids.success) throw new ErrorInvitacion("LLAVE_AJENA", "La llave no pertenece a este espacio.");

  const usuario = USUARIO_BOT.safeParse(deps.usuarioBot());
  if (!usuario.success) {
    deps.log("[invitaciones] falta o es inválida TELEGRAM_BOT_USERNAME");
    throw new ErrorInvitacion("CONFIGURACION", "Falta configurar el usuario del bot de Telegram.");
  }

  const token = deps.generarToken();
  const { data, error } = await deps.crearRpc({
    duenoId: ids.data.duenoId,
    llaveId: ids.data.llaveId,
    tokenHash: hashDeToken(token),
  });
  if (error) {
    if (error.message === "LLAVE_AJENA") {
      throw new ErrorInvitacion("LLAVE_AJENA", "La llave no pertenece a este espacio.");
    }
    deps.log(`[invitaciones] error de base al crear: ${error.code ?? "sin código"}`);
    throw new ErrorInvitacion("ERROR_BASE", "No se pudo crear la invitación.");
  }
  const expira = z.string().safeParse(data);
  const fecha = expira.success ? new Date(expira.data) : null;
  if (!fecha || Number.isNaN(fecha.getTime())) {
    deps.log("[invitaciones] la base devolvió una fecha de vencimiento inválida");
    throw new ErrorInvitacion("ERROR_BASE", "No se pudo crear la invitación.");
  }
  return { enlace: `https://t.me/${usuario.data}?start=${token}`, expiraEn: fecha.toISOString() };
}

/**
 * Para el panel (S-120): el espacio sale de la sesión, nunca de la petición.
 * Lanza `NoAutorizado` sin sesión (la ruta responde 401) y `ErrorInvitacion`
 * `LLAVE_AJENA` si la llave no es del espacio de la sesión.
 */
export async function crearInvitacionDeSesion(
  llaveId: string,
  deps: DepsInvitaciones = depsInvitacionesReales,
  sesion: () => Promise<{ duenoId: string }> = exigirDueno,
): Promise<{ enlace: string; expiraEn: string }> {
  const { duenoId } = await sesion();
  return crearInvitacion({ duenoId, llaveId }, deps);
}

/**
 * Canjea el token desde un chat. Una sola llamada atómica en la base; un token
 * mal formado se rechaza sin consultarla.
 */
export async function aceptarInvitacion(
  p: { token: string; chatId: number },
  deps: DepsInvitaciones = depsInvitacionesReales,
): Promise<ResultadoAceptar> {
  if (typeof p.token !== "string" || !tokenBienFormado(p.token) || !Number.isSafeInteger(p.chatId) || p.chatId === 0) {
    return { ok: false, motivo: "INVALIDA" };
  }
  const { data, error } = await deps.aceptarRpc({ tokenHash: hashDeToken(p.token), chat: p.chatId });
  if (error) {
    deps.log(`[invitaciones] error de base al canjear: ${error.code ?? "sin código"}`);
    throw new ErrorInvitacion("ERROR_BASE", "No se pudo canjear la invitación.");
  }
  const r = RespuestaAceptar.safeParse(data);
  if (!r.success) {
    deps.log("[invitaciones] respuesta inesperada de aceptar_invitacion");
    throw new ErrorInvitacion("ERROR_BASE", "No se pudo canjear la invitación.");
  }
  if (!r.data.ok) return { ok: false, motivo: r.data.motivo };

  const gastado = await deps.gastadoPeriodoCop(r.data.llave_id, deps.ahora());
  return {
    ok: true,
    llave: { id: r.data.llave_id, nombre: r.data.llave_nombre },
    nombreDueno: r.data.dueno_nombre,
    disponibleCop: Math.max(0, r.data.cupo_cop - gastado),
    movidoDesdeOtroEspacio: r.data.movido,
  };
}
