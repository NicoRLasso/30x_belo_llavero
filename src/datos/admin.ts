/**
 * Cliente de Supabase con la llave secreta: salta RLS. Solo servidor.
 *
 * Toda escritura del producto pasa por aquí, después de validar el espacio de
 * la sesión (S-110a) o el chat de la persona (S-112). Nunca se importa desde
 * un componente de cliente: `server-only` rompe el build si ocurre.
 */
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { BaseDatos } from "./tipos-db";

export type ClienteAdmin = SupabaseClient<BaseDatos>;

export class ErrorConfiguracionSupabase extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorConfiguracionSupabase";
  }
}

const EntornoAdmin = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  SUPABASE_SECRET_KEY: z.string().trim().min(1),
});

/**
 * Crea el cliente admin. Lanza `ErrorConfiguracionSupabase` si falta o es
 * inválida alguna variable; el mensaje nombra la variable, nunca su valor.
 */
export function crearClienteAdmin(entorno: Readonly<Record<string, string | undefined>> = process.env): ClienteAdmin {
  const r = EntornoAdmin.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: entorno.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SECRET_KEY: entorno.SUPABASE_SECRET_KEY,
  });
  if (!r.success) {
    const variables = [...new Set(r.error.issues.map((i) => String(i.path[0])))].join(", ");
    throw new ErrorConfiguracionSupabase(
      `Falta o es inválida la configuración del servidor de Supabase: ${variables}. ` +
        "Defínela en .env.local (ver .env.example).",
    );
  }
  return createClient<BaseDatos>(r.data.NEXT_PUBLIC_SUPABASE_URL, r.data.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
