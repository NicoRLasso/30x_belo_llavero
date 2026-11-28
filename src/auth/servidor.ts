/**
 * Sesión del visitante en el servidor (S-110a).
 *
 * Cada visitante es un usuario anónimo de Supabase: su `auth.uid()` es el
 * `dueno_id` de su espacio. Cualquier visitante obtiene un JWT con rol
 * `authenticated`, así que la identidad se toma SOLO del reclamo `sub`
 * verificado por `getClaims()`, nunca de un cuerpo, cabecera o parámetro.
 *
 * Toda Server Action y todo Route Handler del panel llama a `exigirDueno()`
 * por su cuenta; el proxy no es la única barrera (ver LEEME.md).
 */
import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { z } from "zod";
import { ErrorConfiguracionSupabase } from "@/datos/admin";
import type { BaseDatos } from "@/datos/tipos-db";

export type ClienteSesion = SupabaseClient<BaseDatos>;

/** Sin sesión válida o sin espacio: la ruta responde 401 o lleva a `/`. */
export class NoAutorizado extends Error {
  constructor(mensaje = "No hay una sesión de espacio válida.") {
    super(mensaje);
    this.name = "NoAutorizado";
  }
}

const EntornoPublico = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().trim().min(1),
});

/** Lee la URL y la llave publicable; el error nombra la variable, nunca el valor. */
export function entornoSesion(
  entorno: Readonly<Record<string, string | undefined>> = process.env,
): { url: string; llavePublicable: string } {
  const r = EntornoPublico.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: entorno.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: entorno.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  if (!r.success) {
    const variables = [...new Set(r.error.issues.map((i) => String(i.path[0])))].join(", ");
    throw new ErrorConfiguracionSupabase(
      `Falta o es inválida la configuración pública de Supabase: ${variables}. ` +
        "Defínela en .env.local (ver .env.example).",
    );
  }
  return { url: r.data.NEXT_PUBLIC_SUPABASE_URL, llavePublicable: r.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
}

/**
 * Cliente de Supabase con la sesión de la petición (llave publicable, sujeto a
 * RLS). Uno nuevo por petición. En un Server Component no se pueden escribir
 * cookies: `setAll` falla y se ignora, porque el proxy ya refresca la sesión.
 */
export async function crearClienteSesion(): Promise<ClienteSesion> {
  const { url, llavePublicable } = entornoSesion();
  const almacen = await cookies();
  return createServerClient<BaseDatos>(url, llavePublicable, {
    cookies: {
      getAll() {
        return almacen.getAll();
      },
      setAll(aEscribir) {
        try {
          for (const { name, value, options } of aEscribir) almacen.set(name, value, options);
        } catch {
          // Server Component: solo lectura. El proxy escribe la sesión refrescada.
        }
      },
    },
  });
}

const Uuid = z.uuid();

/**
 * Devuelve el espacio de la sesión. Lanza `NoAutorizado` si no hay JWT válido
 * (`getClaims()` lo verifica; nunca `getSession()`) o si el usuario no tiene
 * fila en `espacios` (la lectura va por RLS, filtrada por `auth.uid()`).
 */
export async function exigirDueno(
  crearCliente: () => Promise<ClienteSesion> = crearClienteSesion,
): Promise<{ duenoId: string }> {
  const cliente = await crearCliente();
  const { data: reclamos, error } = await cliente.auth.getClaims();
  if (error || !reclamos) throw new NoAutorizado();
  const sub = Uuid.safeParse(reclamos.claims.sub);
  if (!sub.success) throw new NoAutorizado();

  const { data: espacio, error: errorEspacio } = await cliente
    .from("espacios")
    .select("dueno_id, expira_en")
    .eq("dueno_id", sub.data)
    .maybeSingle();
  if (errorEspacio || !espacio || espacio.dueno_id !== sub.data) throw new NoAutorizado();
  // Un espacio vencido (S-110b) se trata como inexistente aunque la sesión siga en el navegador.
  if (!(Date.parse(espacio.expira_en) > Date.now())) throw new NoAutorizado();
  return { duenoId: sub.data };
}
