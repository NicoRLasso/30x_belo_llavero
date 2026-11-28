/**
 * `pnpm tsx --env-file-if-exists=.env.local scripts/probar-tiempo-real.ts` (S-121).
 *
 * Prueba de aislamiento del tiempo real: crea dos espacios (A y B) con
 * `POST /api/espacios`, se suscribe con la sesión de cada uno (llave publicable,
 * `realtime.setAuth` antes de suscribir), congela la llave de Tía Marta de A por
 * la ruta del panel con la cookie de A y comprueba que:
 *   - A recibe el evento de `llaves` en menos de 5 s;
 *   - B no recibe ninguno en 10 s, ni con el filtro `dueno_id` de B ni SIN filtro
 *     (este último canal depende solo de RLS).
 * Imprime `OK aislado` o sale con código 1. Nunca imprime cookies ni tokens.
 *
 * Variables: APP_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
 * Los espacios creados vencen solos (las pruebas no tocan datos de otros).
 */
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { extraerAccessToken, type ParCookie } from "@/auth/cookie-sesion";

const Entorno = z.object({
  APP_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().trim().min(1),
});
const RespuestaEspacio = z.object({ ok: z.literal(true), duenoId: z.uuid() });
const RespuestaEstado = z.object({
  ok: z.literal(true),
  llaves: z.array(z.object({ id: z.uuid(), nombre: z.string(), estado: z.string() })),
});

const LIMITE_A_MS = 5_000;
const VENTANA_B_MS = 10_000;
const ESPERA_SUSCRIPCION_MS = 15_000;

interface Participante {
  duenoId: string;
  cookies: ParCookie[];
  cliente: SupabaseClient;
  canales: RealtimeChannel[];
  eventos: { filtrado: number; sinFiltro: number };
}

function fallar(mensaje: string): never {
  console.error(`FALLO: ${mensaje}`);
  process.exit(1);
}

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function leerCookies(res: Response): ParCookie[] {
  return res.headers
    .getSetCookie()
    .map((linea) => {
      const par = linea.split(";")[0] ?? "";
      const i = par.indexOf("=");
      return { name: par.slice(0, i).trim(), value: par.slice(i + 1).trim() };
    })
    .filter((c) => c.name !== "" && c.value !== "");
}

const cabeceraCookie = (cookies: readonly ParCookie[]) => cookies.map((c) => `${c.name}=${c.value}`).join("; ");

async function crearEspacio(base: string): Promise<{ duenoId: string; cookies: ParCookie[] }> {
  // Cada espacio sale de una IP de documentación distinta para no chocar con el límite por IP.
  const ip = `198.51.100.${1 + Math.floor(Math.random() * 253)}`;
  const res = await fetch(`${base}/api/espacios`, { method: "POST", redirect: "manual", headers: { "x-real-ip": ip } });
  const cuerpo = RespuestaEspacio.safeParse(await res.json().catch(() => null));
  if (!res.ok || !cuerpo.success) fallar(`no se pudo crear un espacio (HTTP ${res.status}).`);
  const cookies = leerCookies(res);
  if (cookies.length === 0) fallar("la respuesta no trajo cookies de sesión.");
  return { duenoId: cuerpo.data.duenoId, cookies };
}

async function suscribir(
  env: z.infer<typeof Entorno>,
  espacio: { duenoId: string; cookies: ParCookie[] },
  conCanalSinFiltro: boolean,
): Promise<Participante> {
  const token = extraerAccessToken(espacio.cookies);
  if (token === null) fallar("no se pudo sacar el access_token de las cookies de sesión.");
  const cliente = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await cliente.realtime.setAuth(token); // antes de suscribir
  const p: Participante = { ...espacio, cliente, canales: [], eventos: { filtrado: 0, sinFiltro: 0 } };

  const abrir = (nombre: string, filtro: string | undefined, contar: () => void) =>
    new Promise<void>((resolver, rechazar) => {
      const canal = cliente.channel(nombre);
      canal.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "llaves", ...(filtro ? { filter: filtro } : {}) },
        contar,
      );
      p.canales.push(canal);
      const t = setTimeout(() => rechazar(new Error("tiempo agotado")), ESPERA_SUSCRIPCION_MS);
      canal.subscribe((estado) => {
        if (estado === "SUBSCRIBED") {
          clearTimeout(t);
          resolver();
        } else if (estado === "CHANNEL_ERROR" || estado === "TIMED_OUT") {
          clearTimeout(t);
          rechazar(new Error(estado));
        }
      });
    });

  try {
    await abrir(`filtrado-${espacio.duenoId}`, `dueno_id=eq.${espacio.duenoId}`, () => {
      p.eventos.filtrado += 1;
    });
    if (conCanalSinFiltro) {
      await abrir(`sin-filtro-${espacio.duenoId}`, undefined, () => {
        p.eventos.sinFiltro += 1;
      });
    }
  } catch (e) {
    fallar(`no se pudo suscribir al tiempo real (${e instanceof Error ? e.message : "error"}).`);
  }
  return p;
}

async function main(): Promise<void> {
  const r = Entorno.safeParse(process.env);
  if (!r.success) fallar("faltan APP_URL, NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  const env = r.data;
  const base = env.APP_URL.replace(/\/+$/, "");

  const [espacioA, espacioB] = [await crearEspacio(base), await crearEspacio(base)];
  if (espacioA.duenoId === espacioB.duenoId) fallar("los dos espacios son el mismo.");
  // Los ids no son secretos: sirven para borrar a mano los dos espacios si hace falta.
  console.log(`Espacios de prueba: A=${espacioA.duenoId} B=${espacioB.duenoId} (vencen solos)`);
  const a = await suscribir(env, espacioA, false);
  const b = await suscribir(env, espacioB, true);

  const estado = RespuestaEstado.safeParse(
    await (
      await fetch(`${base}/api/panel/estado`, { headers: { cookie: cabeceraCookie(a.cookies) } })
    )
      .json()
      .catch(() => null),
  );
  if (!estado.success) fallar("no se pudo leer el estado del espacio A.");
  const marta = estado.data.llaves.find((l) => l.nombre === "Tía Marta");
  if (!marta) fallar("el espacio A no trae la llave de Tía Marta.");

  await esperar(1_000); // el canal ya confirmó; un respiro para el primer arranque de Realtime
  const inicio = Date.now();
  const congelar = await fetch(`${base}/api/panel/llaves/${encodeURIComponent(marta.id)}/estado`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: cabeceraCookie(a.cookies) },
    body: JSON.stringify({ estado: "congelada" }),
  });
  if (!congelar.ok) fallar(`no se pudo congelar la llave de A (HTTP ${congelar.status}).`);

  // A debe recibir el evento en menos de 5 s.
  while (a.eventos.filtrado === 0 && Date.now() - inicio < LIMITE_A_MS) await esperar(50);
  if (a.eventos.filtrado === 0) fallar(`A no recibió el evento de llaves en ${LIMITE_A_MS / 1000} s.`);
  const tardo = Date.now() - inicio;

  // B no debe recibir nada en 10 s desde el cambio.
  while (Date.now() - inicio < VENTANA_B_MS) await esperar(100);
  if (b.eventos.filtrado > 0 || b.eventos.sinFiltro > 0) {
    fallar(`B recibió eventos del espacio de A (con filtro: ${b.eventos.filtrado}, sin filtro: ${b.eventos.sinFiltro}).`);
  }

  for (const p of [a, b]) {
    for (const canal of p.canales) await p.cliente.removeChannel(canal);
  }
  console.log(`A recibió el evento en ${tardo} ms; B no recibió ninguno en ${VENTANA_B_MS / 1000} s (con y sin filtro).`);
  console.log("OK aislado");
  process.exit(0);
}

main().catch(() => fallar("error inesperado al probar el tiempo real."));
