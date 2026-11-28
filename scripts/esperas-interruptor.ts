/**
 * `pnpm esperas:apagar | esperas:encender | esperas:estado` (S-147): interruptor
 * del disparador programado del barrido de esperas (pg_cron + pg_net).
 *
 * Se conecta con `psql` usando SUPABASE_DB_URL de .env.local (cargada por tsx
 * con --env-file-if-exists, como los demás scripts). Nunca imprime la cadena de
 * conexión ni el secreto. `encender` reaplica la migración (exige el secreto en
 * Vault). Lo corre solo el orquestador.
 */
import { z } from "zod";
import {
  Accion,
  UrlPostgres,
  conexionPsql,
  ejecutarAccion,
  redactar,
  secretosDelEntorno,
} from "../src/operacion/esperas-interruptor";

const Entorno = z.object({ SUPABASE_DB_URL: UrlPostgres });

async function main(): Promise<void> {
  const secretos = secretosDelEntorno({
    SUPABASE_DB_URL: process.env.SUPABASE_DB_URL,
    TAREAS_SECRET: process.env.TAREAS_SECRET,
  });
  const accion = Accion.safeParse(process.argv.slice(2).filter((a) => a !== "--")[0]);
  if (!accion.success) {
    console.error(accion.error.issues.map((i) => i.message).join("; "));
    process.exit(1);
  }
  const env = Entorno.safeParse(process.env);
  if (!env.success) {
    console.error(env.error.issues.map((i) => i.message).join("; "));
    process.exit(1);
  }
  try {
    const salida = await ejecutarAccion(accion.data, conexionPsql(env.data.SUPABASE_DB_URL, secretos));
    console.log(redactar(salida, secretos));
  } catch (e: unknown) {
    const mensaje = e instanceof Error ? e.message : "Error del interruptor de esperas.";
    console.error(redactar(mensaje, secretos));
    process.exit(1);
  }
}

void main();
