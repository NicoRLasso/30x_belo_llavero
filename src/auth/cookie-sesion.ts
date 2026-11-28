/**
 * Saca el `access_token` de las cookies de sesión de `@supabase/ssr` (S-121).
 *
 * La cookie `sb-<ref>-auth-token` puede venir entera o en trozos
 * (`sb-<ref>-auth-token.0`, `.1`, ...) que se unen en orden. Su valor puede
 * llevar el prefijo `base64-` seguido de JSON en base64url, o ser JSON directo.
 * Lo usa el script de prueba de tiempo real (Node); no imprime nada y solo
 * devuelve el token. Devuelve `null` ante cualquier forma inesperada.
 */
import { z } from "zod";

export interface ParCookie {
  name: string;
  value: string;
}

const NOMBRE = /^(sb-.+-auth-token)(?:\.(\d+))?$/;
const PREFIJO_BASE64 = "base64-";
const Sesion = z.object({ access_token: z.string().min(1) });

function unirTrozos(entero: string | undefined, trozos: Map<number, string>): string | null {
  if (entero !== undefined) return entero;
  if (trozos.size === 0) return null;
  const partes: string[] = [];
  for (let i = 0; i < trozos.size; i++) {
    const trozo = trozos.get(i);
    if (trozo === undefined) return null; // falta un trozo: no adivinar
    partes.push(trozo);
  }
  return partes.join("");
}

function tokenDe(valor: string): string | null {
  try {
    let texto = valor;
    try {
      texto = decodeURIComponent(texto);
    } catch {
      // no venía codificado como URL
    }
    if (texto.startsWith(PREFIJO_BASE64)) {
      texto = Buffer.from(texto.slice(PREFIJO_BASE64.length), "base64url").toString("utf8");
    }
    const r = Sesion.safeParse(JSON.parse(texto));
    return r.success ? r.data.access_token : null;
  } catch {
    return null;
  }
}

export function extraerAccessToken(cookies: readonly ParCookie[]): string | null {
  const grupos = new Map<string, { entero?: string; trozos: Map<number, string> }>();
  for (const { name, value } of cookies) {
    const m = NOMBRE.exec(name);
    if (!m || m[1] === undefined) continue;
    const grupo = grupos.get(m[1]) ?? { trozos: new Map<number, string>() };
    if (m[2] === undefined) grupo.entero = value;
    else grupo.trozos.set(Number(m[2]), value);
    grupos.set(m[1], grupo);
  }
  for (const grupo of grupos.values()) {
    const valor = unirTrozos(grupo.entero, grupo.trozos);
    const token = valor === null ? null : tokenDe(valor);
    if (token !== null) return token;
  }
  return null;
}
