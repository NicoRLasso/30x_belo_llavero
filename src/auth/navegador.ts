/**
 * Cliente de Supabase para el navegador (S-110a), con la llave publicable.
 *
 * Lee con la sesión anónima del visitante (cookies de `@supabase/ssr`), así
 * que todo lo que devuelve pasa por RLS. Nunca escribe: las escrituras van por
 * el servidor. Aquí no puede aparecer la llave secreta.
 */
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { BaseDatos } from "@/datos/tipos-db";

const EntornoNavegador = z.object({
  url: z.url({ protocol: /^https?$/ }),
  llavePublicable: z.string().trim().min(1),
});

export function crearClienteNavegador(): SupabaseClient<BaseDatos> {
  // Referencias literales: Next solo incrusta NEXT_PUBLIC_* escritas así.
  const r = EntornoNavegador.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    llavePublicable: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  if (!r.success) {
    throw new Error(
      "Falta o es inválida NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ver .env.example).",
    );
  }
  return createBrowserClient<BaseDatos>(r.data.url, r.data.llavePublicable);
}
