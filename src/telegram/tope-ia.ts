/**
 * Tope de llamadas de IA por llave y por día (S-124). El conteo vive en el
 * servidor (`uso_ia`, función `uso_ia_consumir`, una sola sentencia atómica) y
 * lo hace QUIEN llama a la IA, antes de cada llamada. Va en `src/telegram/` y
 * no en `src/ia/` porque escribe en la base. Si el conteo falla, no se llama a
 * la IA (falla cerrado) y el bot sigue con botones.
 */
import 'server-only';
import { z } from 'zod';
import { registrar } from '@/datos/auditoria';
import type { ClienteAdmin } from '@/datos/admin';

export const TOPE_LLAMADAS_IA_DIA = 30;

const COLOMBIA_MS = 5 * 3_600_000;

/** Día calendario en hora de Colombia (UTC-5, sin horario de verano), `AAAA-MM-DD`. */
export function diaColombia(ahora: Date): string {
  return new Date(ahora.getTime() - COLOMBIA_MS).toISOString().slice(0, 10);
}

export interface DepsTopeIa {
  db: Pick<ClienteAdmin, 'from' | 'rpc'>;
  ahora: () => Date;
}

const Llamadas = z.number().int().min(1);

/**
 * Cuenta una llamada de IA de la llave. `true` si todavía está dentro del tope
 * (puede llamar a la IA); `false` si lo superó o si el conteo falló. La llamada
 * número `TOPE + 1` del día deja auditoría `ia_tope` (sin texto de la persona).
 */
export async function reservarLlamadaIa(
  llave: { id: string; dueno_id: string },
  deps: DepsTopeIa,
  tope: number = TOPE_LLAMADAS_IA_DIA,
): Promise<boolean> {
  const dia = diaColombia(deps.ahora());
  let llamadas: number;
  try {
    const { data, error } = await deps.db.rpc('uso_ia_consumir', {
      p_dueno_id: llave.dueno_id,
      p_llave_id: llave.id,
      p_dia: dia,
      p_tope: tope,
    });
    const r = Llamadas.safeParse(data);
    if (error || !r.success) {
      console.error(`[tope-ia] no se pudo contar la llamada: ${error?.code ?? 'respuesta inválida'}`);
      return false;
    }
    llamadas = r.data;
  } catch (e) {
    console.error(`[tope-ia] no se pudo contar la llamada: ${e instanceof Error ? e.name : 'error'}`);
    return false;
  }
  if (llamadas <= tope) return true;
  if (llamadas === tope + 1) {
    await registrar(
      { duenoId: llave.dueno_id, llaveId: llave.id, actor: 'sistema', evento: 'ia_tope', datos: { dia, tope } },
      { cliente: () => deps.db, log: (m) => console.error(m) },
    );
  }
  return false;
}

/** Tiempo máximo de espera de una respuesta de IA (el mismo del módulo de IA). */
export const ESPERA_IA_MS = 4000;

/**
 * Espera `trabajo` como mucho `ms`. Si tarda más, o falla, devuelve `null`: la
 * IA nunca debe retrasar ni romper la respuesta del bot.
 */
export async function esperarIa<T>(trabajo: Promise<T | null>, ms: number = ESPERA_IA_MS): Promise<T | null> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<null>((resolver) => {
    temporizador = setTimeout(() => resolver(null), ms);
  });
  try {
    return await Promise.race([trabajo.catch(() => null), limite]);
  } finally {
    clearTimeout(temporizador);
  }
}
