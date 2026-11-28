/**
 * Límites de creación de espacios (S-110b), enganchados en `antesDeCrear`.
 *
 * - 20 espacios por red (IPv4, o bloque /64 en IPv6) por hora y 1.000 por día (00:00 de Colombia) en total.
 * - La IP nunca se guarda ni se registra en claro: solo `sha256(sal + ip)`.
 * - Dos capas: una comprobación previa barata (`comprobarLimites`, antes de
 *   crear el usuario anónimo, para que el rechazo no deje usuario ni fila) y
 *   una comprobación atómica al insertar (`insertarEspacioLimitado` ->
 *   función SQL `espacios_crear_limitado`, bajo candado), que cierra la
 *   carrera entre "contar" e "insertar".
 */
import "server-only";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { crearClienteAdmin } from "@/datos/admin";
import type { PeticionCreacion, ResultadoAntes } from "./crear";
import { almacenLimpiezaReal, limpiarVencidos, type AlmacenLimpieza } from "./limpieza";

export const LIMITE_POR_IP_HORA = 20;
export const LIMITE_POR_DIA = 1000;
export const HORA_MS = 60 * 60 * 1000;
/** Colombia no tiene horario de verano: UTC-5 todo el año. */
const DESFASE_COLOMBIA_MS = 5 * HORA_MS;
const DIA_MS = 24 * HORA_MS;

export type MotivoLimite = "LIMITE_IP" | "LIMITE_DIA";
export type ConfigLimites = { porIpHora: number; porDia: number };
export const CONFIG_POR_DEFECTO: ConfigLimites = { porIpHora: LIMITE_POR_IP_HORA, porDia: LIMITE_POR_DIA };

/** La función SQL rechazó la creación por un límite (la comprobación previa ya no cabía). */
export class ErrorLimite extends Error {
  constructor(readonly motivo: MotivoLimite) {
    super(motivo);
    this.name = "ErrorLimite";
  }
}

export class ErrorConfiguracionLimites extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorConfiguracionLimites";
  }
}

const EntornoLimites = z.object({ IP_HASH_SALT: z.string().trim().min(1) });

/** Lee la sal; el error nombra la variable, nunca su valor. */
export function leerSal(entorno: Readonly<Record<string, string | undefined>> = process.env): string {
  const r = EntornoLimites.safeParse({ IP_HASH_SALT: entorno.IP_HASH_SALT });
  if (!r.success) {
    throw new ErrorConfiguracionLimites("Falta o es inválida IP_HASH_SALT; no se crean espacios sin ella (ver .env.example).");
  }
  return r.data.IP_HASH_SALT;
}

/**
 * IP del cliente. Supuesto (Vercel): su borde fija `x-real-ip` y reescribe
 * `x-forwarded-for` con la IP real del cliente descartando lo que traiga la
 * petición, así que no se puede falsificar desde fuera; fuera de Vercel (local)
 * ambas cabeceras las controla el cliente y el límite no es una defensa.
 * Se prefiere `x-real-ip` (valor único) y, si falta, el ÚLTIMO valor de
 * `x-forwarded-for` (el que añade el proxy de confianza), nunca el primero,
 * que es el que un cliente puede anteponer. Sin IP válida: cubo común "sin-ip".
 */
export function obtenerIp(headers: Pick<Headers, "get">): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real && isIP(real)) return real.toLowerCase();
  const reenviada = headers.get("x-forwarded-for");
  if (reenviada) {
    const ultimo = reenviada.split(",").at(-1)?.trim();
    if (ultimo && isIP(ultimo)) return ultimo.toLowerCase();
  }
  return "sin-ip";
}

/** Expande una IPv6 válida (con o sin cola IPv4 y zona) a sus 8 grupos de 16 bits. */
function gruposIpv6(ip: string): number[] | null {
  let texto = ip.split("%")[0] ?? "";
  const cola = /^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(texto);
  if (cola) {
    const octetos = (cola[2] ?? "").split(".").map(Number);
    const [a = 0, b = 0, c = 0, d = 0] = octetos;
    texto = `${cola[1] ?? ""}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const mitades = texto.split("::");
  if (mitades.length > 2) return null;
  const separar = (t: string | undefined): string[] => (t ? t.split(":") : []);
  const cabeza = separar(mitades[0]);
  const resto = separar(mitades[1]);
  const relleno = mitades.length === 2 ? 8 - cabeza.length - resto.length : 0;
  if (relleno < 0 || (mitades.length === 1 && cabeza.length !== 8)) return null;
  const grupos = [...cabeza, ...Array<string>(relleno).fill("0"), ...resto].map((g) => (/^[0-9a-f]{1,4}$/i.test(g) ? parseInt(g, 16) : NaN));
  return grupos.length === 8 && grupos.every((g) => Number.isInteger(g)) ? grupos : null;
}

/**
 * Clave de red que se cuenta contra el límite: IPv4 tal cual; IPv6 mapeada a
 * IPv4 -> la IPv4; IPv6 -> su bloque /64 (`2001:db8:1:2::/64`); cualquier otra
 * cosa (incluido `sin-ip`) -> `sin-ip`.
 */
export function claveDeRed(ip: string): string {
  const version = isIP(ip.split("%")[0] ?? "");
  if (version === 4) return ip;
  if (version !== 6) return "sin-ip";
  const g = gruposIpv6(ip);
  if (!g) return "sin-ip";
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] = g;
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    return `${g6 >> 8}.${g6 & 255}.${g7 >> 8}.${g7 & 255}`;
  }
  return `${[g0, g1, g2, g3].map((x) => x.toString(16)).join(":")}::/64`;
}

/** SHA-256 hexadecimal de `sal + claveDeRed(ip)`: nunca se guarda la IP ni la clave en claro. */
export function hashIp(ip: string, sal: string): string {
  return createHash("sha256").update(`${sal}${claveDeRed(ip)}`).digest("hex");
}

/** Instante de las 00:00 de Colombia del día de `ahora`. */
export function inicioDiaColombia(ahora: Date): Date {
  const local = ahora.getTime() - DESFASE_COLOMBIA_MS;
  return new Date(local - (((local % DIA_MS) + DIA_MS) % DIA_MS) + DESFASE_COLOMBIA_MS);
}

export function ventanas(ahora: Date): { desdeHora: Date; desdeDia: Date } {
  return { desdeHora: new Date(ahora.getTime() - HORA_MS), desdeDia: inicioDiaColombia(ahora) };
}

export interface AlmacenLimites {
  contarPorIp(ipHash: string, desde: Date): Promise<number>;
  contarDesde(desde: Date): Promise<number>;
}

/** Comprobación previa (la atómica va al insertar). */
export async function comprobarLimites(args: {
  ipHash: string;
  ahora: Date;
  almacen: AlmacenLimites;
  config?: ConfigLimites;
}): Promise<MotivoLimite | null> {
  const config = args.config ?? CONFIG_POR_DEFECTO;
  const { desdeHora, desdeDia } = ventanas(args.ahora);
  if ((await args.almacen.contarPorIp(args.ipHash, desdeHora)) >= config.porIpHora) return "LIMITE_IP";
  if ((await args.almacen.contarDesde(desdeDia)) >= config.porDia) return "LIMITE_DIA";
  return null;
}

export type DepsLimites = {
  almacen: () => AlmacenLimites;
  almacenLimpieza: () => AlmacenLimpieza;
  sal: () => string;
  ahora: () => Date;
  config: ConfigLimites;
  log: (mensaje: string) => void;
};

/** Construye el gancho `antesDeCrear`: sal, hash, límites y limpieza perezosa. */
export function crearAntesDeCrear(deps: DepsLimites): (peticion: PeticionCreacion) => Promise<ResultadoAntes> {
  return async (peticion) => {
    let ipHash: string;
    try {
      ipHash = hashIp(obtenerIp(peticion.headers), deps.sal());
    } catch (e) {
      deps.log(e instanceof ErrorConfiguracionLimites ? e.message : "Configuración de límites inválida.");
      return { ok: false, motivo: "ERROR_CONFIGURACION", estadoHttp: 500 };
    }
    const ahora = deps.ahora();
    let motivo: MotivoLimite | null;
    try {
      motivo = await comprobarLimites({ ipHash, ahora, almacen: deps.almacen(), config: deps.config });
    } catch {
      // Falla cerrado: sin poder contar no se crea nada.
      deps.log("No se pudieron contar los espacios para aplicar los límites.");
      return { ok: false, motivo: "ERROR_LIMITES", estadoHttp: 503 };
    }
    if (motivo) return { ok: false, motivo, estadoHttp: 429 };

    // La limpieza nunca impide crear: registra sus fallos y sigue.
    try {
      await limpiarVencidos({ almacen: deps.almacenLimpieza(), ahora, log: deps.log });
    } catch {
      deps.log("Limpieza: error inesperado; se sigue con la creación.");
    }
    return { ok: true, ipHash };
  };
}

export function almacenLimitesReal(): AlmacenLimites {
  const admin = crearClienteAdmin();
  return {
    async contarPorIp(ipHash, desde) {
      const { count, error } = await admin
        .from("espacios")
        .select("dueno_id", { count: "exact", head: true })
        .eq("ip_hash", ipHash)
        .gte("creado_en", desde.toISOString());
      if (error || count === null) throw new Error("conteo por IP");
      return count;
    },
    async contarDesde(desde) {
      const { count, error } = await admin
        .from("espacios")
        .select("dueno_id", { count: "exact", head: true })
        .gte("creado_en", desde.toISOString());
      if (error || count === null) throw new Error("conteo diario");
      return count;
    },
  };
}

export function depsLimitesReales(): DepsLimites {
  return {
    almacen: almacenLimitesReal,
    almacenLimpieza: almacenLimpiezaReal,
    sal: () => leerSal(),
    ahora: () => new Date(),
    config: CONFIG_POR_DEFECTO,
    log: (mensaje) => console.error(`[espacios] ${mensaje}`),
  };
}

const RespuestaRpc = z.enum(["OK", "LIMITE_IP", "LIMITE_DIA"]);

/** Inserta la fila bajo el candado de la función SQL; lanza `ErrorLimite` si ya no cabe. */
export async function insertarEspacioLimitado(
  fila: { dueno_id: string; expira_en: string; ip_hash: string | null },
  ahora: Date,
  config: ConfigLimites = CONFIG_POR_DEFECTO,
): Promise<void> {
  const { desdeHora, desdeDia } = ventanas(ahora);
  const { data, error } = await crearClienteAdmin().rpc("espacios_crear_limitado", {
    p_dueno_id: fila.dueno_id,
    p_expira_en: fila.expira_en,
    p_ip_hash: fila.ip_hash,
    p_limite_ip: config.porIpHora,
    p_limite_dia: config.porDia,
    p_desde_hora: desdeHora.toISOString(),
    p_desde_dia: desdeDia.toISOString(),
  });
  if (error) throw new Error(`No se pudo crear la fila de espacios (código ${error.code}).`);
  const r = RespuestaRpc.safeParse(data);
  if (!r.success) throw new Error("Respuesta inesperada de espacios_crear_limitado.");
  if (r.data !== "OK") throw new ErrorLimite(r.data);
}
