/**
 * `pnpm espacio:crear` (S-110a): POST $APP_URL/api/espacios, guarda las
 * cookies de sesión en un archivo temporal con formato de cookie jar de curl
 * (permisos 0600) e imprime:
 *
 *   COOKIE_JAR=<ruta>
 *   DUENO_ID=<uuid>
 *
 * La salida se puede cargar con `source`. Nunca imprime cookies ni tokens.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const Entorno = z.object({ APP_URL: z.url({ protocol: /^https?$/ }) });
const Respuesta = z.object({ ok: z.literal(true), duenoId: z.uuid() });
const RespuestaError = z.object({ ok: z.literal(false), motivo: z.string() });

type Cookie = { nombre: string; valor: string; ruta: string; segura: boolean; vence: number };

/** Interpreta una cabecera Set-Cookie (solo lo que necesita un cookie jar). */
function leerSetCookie(linea: string, ahoraSeg: number): Cookie | null {
  const [par, ...atributos] = linea.split(";");
  if (!par) return null;
  const igual = par.indexOf("=");
  if (igual <= 0) return null;
  const cookie: Cookie = {
    nombre: par.slice(0, igual).trim(),
    valor: par.slice(igual + 1).trim(),
    ruta: "/",
    segura: false,
    vence: 0,
  };
  for (const atributo of atributos) {
    const [claveCruda, ...resto] = atributo.split("=");
    const clave = (claveCruda ?? "").trim().toLowerCase();
    const valor = resto.join("=").trim();
    if (clave === "path" && valor.startsWith("/")) cookie.ruta = valor;
    else if (clave === "secure") cookie.segura = true;
    else if (clave === "max-age" && /^-?\d+$/.test(valor)) cookie.vence = ahoraSeg + Number(valor);
    else if (clave === "expires" && cookie.vence === 0) {
      const ms = Date.parse(valor);
      if (!Number.isNaN(ms)) cookie.vence = Math.floor(ms / 1000);
    }
  }
  // Valores vacíos o vencidos (borrado de trozos viejos) no van al jar.
  if (cookie.valor === "" || (cookie.vence !== 0 && cookie.vence <= ahoraSeg)) return null;
  if (/[\t\r\n]/.test(cookie.nombre + cookie.valor)) return null;
  return cookie;
}

function cookieJar(host: string, cookies: readonly Cookie[]): string {
  const lineas = cookies.map((c) =>
    [host, "FALSE", c.ruta, c.segura ? "TRUE" : "FALSE", String(c.vence), c.nombre, c.valor].join("\t"),
  );
  return ["# Netscape HTTP Cookie File", "# Generado por pnpm espacio:crear (S-110a). No compartir.", ...lineas, ""].join("\n");
}

async function main(): Promise<void> {
  const env = Entorno.safeParse(process.env);
  if (!env.success) {
    console.error("Falta o es inválida APP_URL. Revisa .env.local y .env.example.");
    process.exit(1);
  }
  const base = env.data.APP_URL.replace(/\/+$/, "");
  const res = await fetch(`${base}/api/espacios`, { method: "POST", redirect: "manual" });
  const cuerpo: unknown = await res.json().catch(() => null);

  const ok = Respuesta.safeParse(cuerpo);
  if (!res.ok || !ok.success) {
    const error = RespuestaError.safeParse(cuerpo);
    console.error(`No se pudo crear el espacio: HTTP ${res.status}${error.success ? ` (${error.data.motivo})` : ""}.`);
    process.exit(1);
  }

  const ahoraSeg = Math.floor(Date.now() / 1000);
  const cookies = res.headers
    .getSetCookie()
    .map((l) => leerSetCookie(l, ahoraSeg))
    .filter((c): c is Cookie => c !== null);
  if (cookies.length === 0) {
    console.error("La respuesta no trajo cookies de sesión.");
    process.exit(1);
  }

  const dir = mkdtempSync(join(tmpdir(), "espacio-"));
  const ruta = join(dir, "cookies.txt");
  writeFileSync(ruta, cookieJar(new URL(base).hostname, cookies), { mode: 0o600 });
  console.log(`COOKIE_JAR=${ruta}`);
  console.log(`DUENO_ID=${ok.data.duenoId}`);
}

main().catch(() => {
  console.error("Error al crear el espacio (¿APP_URL responde?).");
  process.exit(1);
});
