/**
 * S-162: lógica de `pnpm voz:generar`. Sin red propia: recibe `fetch` y el
 * sistema de archivos como dependencias para poder probarse con dobles.
 *
 * Documentación consultada (28-nov-2026):
 * - TTS: https://elevenlabs.io/docs/api-reference/text-to-speech/convert
 * - Cuota: https://elevenlabs.io/docs/api-reference/user/subscription/get
 * - Modelos: https://elevenlabs.io/docs/overview/models
 */
import { z } from "zod";

export const BASE_URL = "https://api.elevenlabs.io";
export const FORMATO_SALIDA = "mp3_44100_128";
export const TIEMPO_ESPERA_MS = 60_000;
export const PAUSA_ENTRE_PETICIONES_MS = 500;
export const FRASE_PRUEBA = "Hola. Esta es la voz de prueba del recorrido de Belo Llavero.";
export const MAX_FRASE_PRUEBA = 200;
export const MAX_CARACTERES_SEGMENTO = 2000;
export const MAX_CARACTERES_ARCHIVO = 12_000;

/** Ids de modelo de texto a voz que lista la documentación oficial. */
export const MODELOS_TTS_DOCUMENTADOS = [
  "eleven_v4",
  "eleven_v4_turbo",
  "eleven_v3",
  "eleven_v3_conversational",
  "eleven_multilingual_v2",
  "eleven_flash_v2_5",
  "eleven_flash_v2",
] as const;

const NOMBRES = [
  "ELEVENLABS_API_KEY",
  "ELEVENLABS_VOICE_ID",
  "ELEVENLABS_MODEL_ID",
  "ELEVENLABS_LANGUAGE_CODE",
  "ELEVENLABS_LOCALE",
] as const;

const Entorno = z.object({
  ELEVENLABS_API_KEY: z.string().min(1),
  ELEVENLABS_VOICE_ID: z.string().regex(/^[A-Za-z0-9]{10,40}$/, "formato inesperado"),
  ELEVENLABS_MODEL_ID: z.string().min(1),
  ELEVENLABS_LANGUAGE_CODE: z.string().regex(/^[a-z]{2,3}$/, "debe ser un código ISO 639 en minúsculas"),
  ELEVENLABS_LOCALE: z.string().min(1),
});
export type ConfigVoz = z.infer<typeof Entorno>;

export class ErrorVoz extends Error {}

/** Valida el entorno; los mensajes nombran variables, nunca valores. */
export function leerConfig(env: Record<string, string | undefined>): ConfigVoz {
  const faltan = NOMBRES.filter((n) => !env[n] || env[n].trim() === "");
  if (faltan.length > 0) {
    throw new ErrorVoz(`Faltan variables de entorno: ${faltan.join(", ")}.`);
  }
  const r = Entorno.safeParse(Object.fromEntries(NOMBRES.map((n) => [n, env[n]?.trim()])));
  if (!r.success) {
    const malas = [...new Set(r.error.issues.map((i) => `${String(i.path[0])} (${i.message})`))];
    throw new ErrorVoz(`Variables inválidas: ${malas.join(", ")}.`);
  }
  if (!(MODELOS_TTS_DOCUMENTADOS as readonly string[]).includes(r.data.ELEVENLABS_MODEL_ID)) {
    throw new ErrorVoz(
      `El modelo configurado "${r.data.ELEVENLABS_MODEL_ID}" no está entre los ids de texto a voz de la documentación. ` +
        `Válidos: ${MODELOS_TTS_DOCUMENTADOS.join(", ")}. No se cambió de modelo.`,
    );
  }
  return r.data;
}

/** Reemplaza la clave exacta y cualquier cadena con forma de clave por `***`. */
export function enmascarar(texto: string, clave: string | undefined): string {
  let t = texto;
  if (clave && clave.length > 0) t = t.split(clave).join("***");
  return t
    .replace(/\bsk_[A-Za-z0-9_-]{8,}/g, "***")
    .replace(/\b[A-Fa-f0-9]{32,}\b/g, "***")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "***");
}

export const Segmentos = z
  .array(
    z.object({
      id: z.string().regex(/^[a-z0-9-]+$/, "id en minúsculas, dígitos y guiones"),
      texto: z.string().trim().min(1, "texto vacío").max(MAX_CARACTERES_SEGMENTO, "texto demasiado largo"),
    }),
  )
  .min(1, "el archivo no tiene segmentos")
  .superRefine((segs, ctx) => {
    if (segs.reduce((n, s) => n + s.texto.length, 0) > MAX_CARACTERES_ARCHIVO) {
      ctx.addIssue({ code: "custom", message: `el guion pasa de ${MAX_CARACTERES_ARCHIVO} caracteres en total` });
    }
    const vistos = new Set<string>();
    segs.forEach((s, i) => {
      if (vistos.has(s.id)) ctx.addIssue({ code: "custom", message: `id repetido: ${s.id}`, path: [i, "id"] });
      vistos.add(s.id);
    });
  });
export type Segmento = z.infer<typeof Segmentos>[number];

export function leerSegmentos(json: string): Segmento[] {
  let crudo: unknown;
  try {
    crudo = JSON.parse(json);
  } catch {
    throw new ErrorVoz("El archivo de segmentos no es JSON válido.");
  }
  const r = Segmentos.safeParse(crudo);
  if (!r.success) {
    const msgs = r.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`);
    throw new ErrorVoz(`Segmentos inválidos: ${msgs.join("; ")}.`);
  }
  return r.data;
}

export interface PeticionHttp {
  url: string;
  init: { method: "POST" | "GET"; headers: Record<string, string>; body?: string };
}

/** Arma la petición de texto a voz. Solo el texto del guion viaja en el cuerpo. */
export function armarPeticionVoz(config: ConfigVoz, texto: string): PeticionHttp {
  const url =
    `${BASE_URL}/v1/text-to-speech/${encodeURIComponent(config.ELEVENLABS_VOICE_ID)}` +
    `?output_format=${FORMATO_SALIDA}`;
  return {
    url,
    init: {
      method: "POST",
      headers: {
        "xi-api-key": config.ELEVENLABS_API_KEY,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: texto,
        model_id: config.ELEVENLABS_MODEL_ID,
        language_code: config.ELEVENLABS_LANGUAGE_CODE,
      }),
    },
  };
}

export function armarPeticionCuota(config: ConfigVoz): PeticionHttp {
  return {
    url: `${BASE_URL}/v1/user/subscription`,
    init: { method: "GET", headers: { "xi-api-key": config.ELEVENLABS_API_KEY, Accept: "application/json" } },
  };
}

const Suscripcion = z.object({ character_count: z.number(), character_limit: z.number() });

export function cuotaRestante(json: unknown): number {
  const r = Suscripcion.safeParse(json);
  if (!r.success) throw new ErrorVoz("La respuesta de cuota no trae character_count y character_limit.");
  return Math.max(0, r.data.character_limit - r.data.character_count);
}

export function caracteres(segmentos: readonly Segmento[]): number {
  return segmentos.reduce((n, s) => n + s.texto.length, 0);
}

/** Lanza "Cuota insuficiente" si lo pendiente no cabe. */
export function exigirCuota(pendientes: number, restante: number): void {
  if (pendientes > restante) {
    throw new ErrorVoz(`Cuota insuficiente: faltan ${pendientes - restante} caracteres, quedan ${restante}.`);
  }
}

export interface Opciones {
  prueba: boolean;
  fraseprueba: string | null;
  forzar: boolean;
  solo: string | null;
  entrada: string;
}

export function leerArgumentos(argv: readonly string[]): Opciones {
  const a = argv.filter((x) => x !== "--");
  const o: Opciones = {
    prueba: false,
    fraseprueba: null,
    forzar: false,
    solo: null,
    entrada: "docs/pitch/voz-segmentos.json",
  };
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const sig = a[i + 1];
    if (x === "--prueba") {
      o.prueba = true;
      if (sig !== undefined && !sig.startsWith("--")) {
        o.fraseprueba = sig;
        i++;
      }
    } else if (x === "--forzar") o.forzar = true;
    else if (x === "--solo" || x === "--entrada") {
      if (sig === undefined || sig.startsWith("--")) throw new ErrorVoz(`${x} requiere un valor.`);
      if (x === "--solo") o.solo = sig;
      else o.entrada = sig;
      i++;
    } else throw new ErrorVoz(`Argumento desconocido: ${x ?? ""}.`);
  }
  if (o.fraseprueba !== null && o.fraseprueba.length > MAX_FRASE_PRUEBA) {
    throw new ErrorVoz(`La frase de prueba pasa de ${MAX_FRASE_PRUEBA} caracteres.`);
  }
  return o;
}

export interface Dependencias {
  fetchFn: (
    url: string,
    init: PeticionHttp["init"] & { signal: AbortSignal; redirect: "error" },
  ) => Promise<Response>;
  existe: (ruta: string) => Promise<boolean>;
  leer: (ruta: string) => Promise<string>;
  escribir: (ruta: string, datos: Uint8Array) => Promise<void>;
  crearCarpeta: (ruta: string) => Promise<void>;
  esperar: (ms: number) => Promise<void>;
  log: (linea: string) => void;
}

export const CARPETA_SALIDA = ".media/voz";

async function enviar(deps: Dependencias, config: ConfigVoz, p: PeticionHttp, reintentar: boolean): Promise<Response> {
  let resp: Response;
  try {
    resp = await deps.fetchFn(p.url, {
      ...p.init,
      redirect: "error",
      signal: AbortSignal.timeout(TIEMPO_ESPERA_MS),
    });
  } catch (e: unknown) {
    const motivo = e instanceof Error ? e.name : "error";
    throw new ErrorVoz(`Fallo de red o tiempo de espera agotado (${enmascarar(motivo, config.ELEVENLABS_API_KEY)}).`);
  }
  if (resp.status === 429 && reintentar) {
    await deps.esperar(2_000);
    return enviar(deps, config, p, false);
  }
  return resp;
}

async function errorHttp(config: ConfigVoz, resp: Response, contexto: string): Promise<ErrorVoz> {
  let cuerpo = "";
  try {
    cuerpo = await resp.text();
  } catch {
    cuerpo = "";
  }
  const msg = enmascarar(cuerpo, config.ELEVENLABS_API_KEY).replace(/\s+/g, " ").slice(0, 200);
  return new ErrorVoz(`${contexto}: HTTP ${resp.status}${msg ? ` - ${msg}` : ""}`);
}

async function sintetizar(deps: Dependencias, config: ConfigVoz, texto: string): Promise<Uint8Array> {
  const resp = await enviar(deps, config, armarPeticionVoz(config, texto), true);
  if (!resp.ok) throw await errorHttp(config, resp, "Texto a voz falló");
  return new Uint8Array(await resp.arrayBuffer());
}

export async function consultarCuota(deps: Dependencias, config: ConfigVoz): Promise<number> {
  const resp = await enviar(deps, config, armarPeticionCuota(config), false);
  if (!resp.ok) throw await errorHttp(config, resp, "Consulta de cuota falló");
  return cuotaRestante(await resp.json());
}

/** Duración aproximada: bytes del MP3 a 128 kbps (16.000 bytes/s). */
function duracionAprox(bytes: number): string {
  return `~${(bytes / 16_000).toFixed(1)} s`;
}

export async function ejecutar(
  deps: Dependencias,
  env: Record<string, string | undefined>,
  argv: readonly string[],
): Promise<void> {
  const config = leerConfig(env);
  const op = leerArgumentos(argv);

  if (op.prueba) {
    const frase = op.fraseprueba ?? FRASE_PRUEBA;
    const audio = await sintetizar(deps, config, frase);
    await deps.crearCarpeta(CARPETA_SALIDA);
    const ruta = `${CARPETA_SALIDA}/prueba.mp3`;
    await deps.escribir(ruta, audio);
    deps.log(`Prueba escrita en ${ruta} (${frase.length} caracteres, ${audio.length} bytes, ${duracionAprox(audio.length)}).`);
    return;
  }

  let segmentos = leerSegmentos(await deps.leer(op.entrada));
  if (op.solo !== null) {
    const unico = segmentos.filter((s) => s.id === op.solo);
    if (unico.length === 0) throw new ErrorVoz(`No existe el segmento "${op.solo}" en ${op.entrada}.`);
    segmentos = unico;
  }

  const pendientes: Segmento[] = [];
  for (const s of segmentos) {
    if (op.forzar || !(await deps.existe(`${CARPETA_SALIDA}/${s.id}.mp3`))) pendientes.push(s);
  }
  if (pendientes.length === 0) {
    deps.log("Nada que generar: todos los segmentos ya existen (usa --forzar para rehacerlos).");
    return;
  }

  if (op.solo === null) {
    const restante = await consultarCuota(deps, config);
    exigirCuota(caracteres(pendientes), restante);
    deps.log(`Cuota: ${restante} caracteres restantes; el guion pendiente usa ${caracteres(pendientes)}.`);
  }

  await deps.crearCarpeta(CARPETA_SALIDA);
  const filas: string[] = ["id | caracteres | duración"];
  for (const [i, s] of pendientes.entries()) {
    if (i > 0) await deps.esperar(PAUSA_ENTRE_PETICIONES_MS);
    const audio = await sintetizar(deps, config, s.texto);
    await deps.escribir(`${CARPETA_SALIDA}/${s.id}.mp3`, audio);
    filas.push(`${s.id} | ${s.texto.length} | ${duracionAprox(audio.length)}`);
  }
  deps.log(filas.join("\n"));
}
