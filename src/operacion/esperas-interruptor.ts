/**
 * Interruptor del disparador programado de esperas (S-147).
 *
 * Habla con Postgres por `psql` (lo que el repo ya usa para migraciones; sin
 * dependencias nuevas), con la misma SUPABASE_DB_URL que las migraciones. Toda
 * salida y todo error pasan por `redactar`, que borra la cadena de conexión, su contraseña y TAREAS_SECRET si
 * aparecieran. Las consultas jamás seleccionan cabeceras ni cuerpos de
 * `net._http_response` ni tocan `net.http_request_queue` ni Vault.
 */
import { execFile } from "node:child_process";
import { z } from "zod";

/** Lo único que el interruptor necesita de la base: correr SQL y aplicar un archivo. */
export interface ConexionSql {
  /** Corre una sentencia y devuelve la salida sin alinear (`psql -At`). */
  consultar(sql: string): Promise<string>;
  /** Aplica un archivo SQL entero (`psql -f`), deteniéndose en el primer error. */
  aplicarArchivo(ruta: string): Promise<string>;
}

export const NOMBRE_TRABAJO = "esperas";
export const MIGRACION_CRON = "supabase/migrations/20261128000800_cron_esperas.sql";

// ---------------------------------------------------------------- redacción

/** Reemplaza cada secreto (no vacío) por `[oculto]`. */
export function redactar(texto: string, secretos: readonly (string | undefined)[]): string {
  let salida = texto;
  const ordenados = secretos
    .filter((s): s is string => typeof s === "string" && s.length >= 4)
    .sort((a, b) => b.length - a.length);
  for (const s of ordenados) salida = salida.split(s).join("[oculto]");
  return salida;
}

/**
 * Contraseña de una cadena postgres://usuario:clave@host/... sin usar `new URL`:
 * la cadena del proyecto puede llevar caracteres sin codificar que el parser
 * WHATWG interpreta distinto que libpq. Toma lo que hay entre el primer ':' de
 * las credenciales y la ÚLTIMA '@'.
 */
export function claveDeUrl(url: string): string | undefined {
  const sinEsquema = url.replace(/^postgres(ql)?:\/\//, "");
  const arroba = sinEsquema.lastIndexOf("@");
  if (arroba < 0) return undefined;
  const cred = sinEsquema.slice(0, arroba);
  const dosPuntos = cred.indexOf(":");
  if (dosPuntos < 0) return undefined;
  const clave = cred.slice(dosPuntos + 1);
  return clave || undefined;
}

/** Secretos que nunca deben salir por pantalla, sacados del entorno. */
export function secretosDelEntorno(env: { SUPABASE_DB_URL?: string; TAREAS_SECRET?: string }): string[] {
  const lista: string[] = [];
  const url = env.SUPABASE_DB_URL;
  if (url) {
    lista.push(url);
    const clave = claveDeUrl(url);
    if (clave) {
      lista.push(clave);
      try {
        lista.push(decodeURIComponent(clave));
      } catch {
        // clave con '%' suelto: basta con ocultarla tal cual.
      }
    }
  }
  if (env.TAREAS_SECRET) lista.push(env.TAREAS_SECRET);
  return lista;
}

// ---------------------------------------------------------------- conexión psql

const UrlPostgres = z
  .string({ error: "falta SUPABASE_DB_URL (cárgala con: set -a; . ./.env.local; set +a)" })
  .min(1, { error: "falta SUPABASE_DB_URL (cárgala con: set -a; . ./.env.local; set +a)" })
  .refine((v) => /^postgres(ql)?:\/\//.test(v), {
    error: "SUPABASE_DB_URL no es una cadena de conexión postgres:// (no se muestra su valor)",
  });

/**
 * La cadena se pasa tal cual a `psql -d` (libpq la interpreta igual que en las
 * migraciones). Queda en los argumentos del proceso hijo mientras corre, igual
 * que al aplicar migraciones con `psql "$SUPABASE_DB_URL"`; nunca se imprime.
 */
export function conexionPsql(url: string, secretos: readonly string[]): ConexionSql {
  const valida = UrlPostgres.parse(url);
  const envHijo: NodeJS.ProcessEnv = {
    NODE_ENV: process.env.NODE_ENV,
    PATH: process.env.PATH ?? "/usr/bin:/bin",
    HOME: process.env.HOME,
    PGCONNECT_TIMEOUT: "15",
    PGAPPNAME: "esperas-interruptor",
  };
  const correr = (args: string[]): Promise<string> =>
    new Promise((resolve, reject) => {
      execFile("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-d", valida, ...args], { env: envHijo, timeout: 60_000 }, (err, stdout, stderr) => {
        if (err) {
          const detalle = redactar(String(stderr || "").trim(), secretos).split("\n").slice(0, 3).join(" ");
          reject(new Error(detalle ? `psql falló: ${detalle}` : "psql falló (¿está instalado y la base accesible?)"));
          return;
        }
        resolve(String(stdout));
      });
    });
  return {
    consultar: (sql) => correr(["-At", "-c", sql]),
    aplicarArchivo: (ruta) => correr(["-f", ruta]),
  };
}

// ---------------------------------------------------------------- consultas

const SQL_EXTENSIONES = `select json_build_object(
  'cron', to_regclass('cron.job') is not null,
  'net', to_regclass('net._http_response') is not null)`;

const SQL_TRABAJO = `select coalesce(json_agg(json_build_object(
  'jobid', jobid, 'schedule', schedule, 'active', active)), '[]'::json)
from cron.job where jobname = '${NOMBRE_TRABAJO}'`;

const SQL_EJECUCIONES = `select coalesce(json_agg(r), '[]'::json) from (
  select status, start_time, left(coalesce(return_message, ''), 200) as return_message
  from cron.job_run_details
  where command like '%/api/tareas/esperas%'
  order by start_time desc limit 3) r`;

// Solo código, expiración, error y fecha: nunca `headers` ni `content`.
const SQL_RESPUESTAS = `select coalesce(json_agg(r), '[]'::json) from (
  select status_code, timed_out, left(error_msg, 200) as error_msg, created
  from net._http_response
  order by created desc limit 3) r`;

// unschedule por jobid dentro de la misma sentencia: 0 trabajos no falla, y si
// por error hubiera más de uno, los quita todos.
// La columna `q` se usa en el filtro para que el planificador no descarte la llamada.
const SQL_APAGAR = `select json_build_object('quitados', count(*) filter (where s.q))
from (select cron.unschedule(jobid) as q from cron.job where jobname = '${NOMBRE_TRABAJO}') s`;

const Extensiones = z.object({ cron: z.boolean(), net: z.boolean() });
const Trabajo = z.object({ jobid: z.number(), schedule: z.string(), active: z.boolean() });
const Ejecucion = z.object({ status: z.string().nullable(), start_time: z.string().nullable(), return_message: z.string() });
const Respuesta = z.object({
  status_code: z.number().nullable(),
  timed_out: z.boolean().nullable(),
  error_msg: z.string().nullable(),
  created: z.string(),
});
const Apagado = z.object({ quitados: z.number() });

async function json<T>(conexion: ConexionSql, sql: string, esquema: z.ZodType<T>): Promise<T> {
  const salida = (await conexion.consultar(sql)).trim();
  let valor: unknown;
  try {
    valor = JSON.parse(salida);
  } catch {
    throw new Error("respuesta inesperada de la base (no es JSON)");
  }
  const r = esquema.safeParse(valor);
  if (!r.success) throw new Error("respuesta inesperada de la base (forma distinta)");
  return r.data;
}

// ---------------------------------------------------------------- estado

export interface DatosEstado {
  extensiones: z.infer<typeof Extensiones>;
  trabajos: z.infer<typeof Trabajo>[];
  ejecuciones: z.infer<typeof Ejecucion>[];
  respuestas: z.infer<typeof Respuesta>[];
}

export async function leerEstado(conexion: ConexionSql): Promise<DatosEstado> {
  const extensiones = await json(conexion, SQL_EXTENSIONES, Extensiones);
  const trabajos = extensiones.cron ? await json(conexion, SQL_TRABAJO, z.array(Trabajo)) : [];
  const ejecuciones = extensiones.cron ? await json(conexion, SQL_EJECUCIONES, z.array(Ejecucion)) : [];
  const respuestas = extensiones.net ? await json(conexion, SQL_RESPUESTAS, z.array(Respuesta)) : [];
  return { extensiones, trabajos, ejecuciones, respuestas };
}

export type Veredicto = "sin-respuestas" | "ok" | "falla";

/** Una respuesta solo cuenta como buena si es 200, no expiró y no trae error. */
export function respuestaBuena(r: z.infer<typeof Respuesta>): boolean {
  return r.status_code === 200 && r.timed_out !== true && r.error_msg === null;
}

export function veredicto(respuestas: DatosEstado["respuestas"]): Veredicto {
  if (respuestas.length === 0) return "sin-respuestas";
  return respuestas.every(respuestaBuena) ? "ok" : "falla";
}

function explicar(r: z.infer<typeof Respuesta>): string {
  if (r.timed_out) return "EXPIRÓ (más de 10 s sin respuesta)";
  if (r.error_msg) return `ERROR de red: ${r.error_msg}`;
  switch (r.status_code) {
    case 200:
      return "ok";
    case 401:
      return "FALLA: la ruta rechazó el secreto (Vault y Vercel no coinciden)";
    case 503:
      return "FALLA: TAREAS_SECRET no está configurado en Vercel (o tiene menos de 32 caracteres)";
    case 500:
      return "FALLA: error interno de la ruta (ver registros de Vercel)";
    case null:
      return "FALLA: sin código HTTP";
    default:
      return `FALLA: código ${r.status_code}`;
  }
}

export function formatearEstado(d: DatosEstado): string {
  const l: string[] = [];
  if (!d.extensiones.cron) {
    l.push("pg_cron no está instalado: el disparador nunca se encendió (aplica la migración).");
  }
  const trabajo = d.trabajos[0];
  if (d.extensiones.cron) {
    if (!trabajo) l.push(`Trabajo '${NOMBRE_TRABAJO}': INACTIVO (no está programado).`);
    else if (!trabajo.active) l.push(`Trabajo '${NOMBRE_TRABAJO}': INACTIVO (programado pero desactivado, ${trabajo.schedule}).`);
    else l.push(`Trabajo '${NOMBRE_TRABAJO}': ACTIVO (${trabajo.schedule}).`);
    if (d.trabajos.length > 1) l.push(`ATENCIÓN: hay ${d.trabajos.length} trabajos '${NOMBRE_TRABAJO}' (debería haber uno).`);
  }

  l.push("", "Últimas respuestas HTTP reales (net._http_response):");
  if (!d.extensiones.net) l.push("  pg_net no está instalado.");
  else if (d.respuestas.length === 0) l.push("  ninguna en las últimas 6 h.");
  for (const r of d.respuestas) {
    l.push(`  ${r.created}  ${r.status_code ?? "---"}  ${explicar(r)}`);
  }
  const v = veredicto(d.respuestas);
  if (v === "ok") l.push(`  -> las ${d.respuestas.length} últimas llamadas respondieron 200.`);
  if (v === "falla") l.push("  -> HAY FALLAS: la ruta no está respondiendo 200.");

  if (d.extensiones.cron) {
    l.push("", "Últimas ejecuciones de pg_cron (cron.job_run_details; 'succeeded' NO prueba que la ruta respondió bien):");
    if (d.ejecuciones.length === 0) l.push("  ninguna.");
    for (const e of d.ejecuciones) {
      l.push(`  ${e.start_time ?? "?"}  ${e.status ?? "?"}${e.return_message ? `  ${e.return_message}` : ""}`);
    }
  }
  return l.join("\n");
}

// ---------------------------------------------------------------- acciones

export async function estado(conexion: ConexionSql): Promise<string> {
  return formatearEstado(await leerEstado(conexion));
}

/** Idempotente: si el trabajo no existe (o pg_cron no está), dice "ya estaba apagado". */
export async function apagar(conexion: ConexionSql): Promise<string> {
  const ext = await json(conexion, SQL_EXTENSIONES, Extensiones);
  if (!ext.cron) return "ya estaba apagado (pg_cron no está instalado).";
  const r = await json(conexion, SQL_APAGAR, Apagado);
  return r.quitados > 0 ? "apagado" : "ya estaba apagado";
}

/** Volver a encender = reaplicar la migración (idempotente; exige el secreto en Vault). */
export async function encender(conexion: ConexionSql): Promise<string> {
  await conexion.aplicarArchivo(MIGRACION_CRON);
  return `encendido\n\n${await estado(conexion)}`;
}

export const Accion = z.enum(["apagar", "encender", "estado"], {
  error: "Uso: tsx scripts/esperas-interruptor.ts <apagar|encender|estado>",
});
export type Accion = z.infer<typeof Accion>;

export async function ejecutarAccion(accion: Accion, conexion: ConexionSql): Promise<string> {
  switch (accion) {
    case "apagar":
      return apagar(conexion);
    case "encender":
      return encender(conexion);
    case "estado":
      return estado(conexion);
  }
}

export { UrlPostgres };
