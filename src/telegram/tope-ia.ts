/**
 * Topes de llamadas de IA por día (S-124, S-137): por llave, por espacio y
 * global. El conteo vive en el servidor (`uso_ia*`, función `uso_ia_consumir_v2`,
 * atómica) y
 * lo hace QUIEN llama a la IA, antes de cada llamada. Va en `src/telegram/` y
 * no en `src/ia/` porque escribe en la base. Si el conteo falla, no se llama a
 * la IA (falla cerrado) y el bot sigue con botones.
 */
import 'server-only';
import { z } from 'zod';
import { registrar } from '@/datos/auditoria';
import type { ClienteAdmin } from '@/datos/admin';

export const TOPE_LLAMADAS_IA_DIA = 30;
export const TOPE_IA_DUENO_DIA = 100;
export const TOPE_IA_GLOBAL_DIA = 2000;

const COLOMBIA_MS = 5 * 3_600_000;

/** Día calendario en hora de Colombia (UTC-5, sin horario de verano), `AAAA-MM-DD`. */
export function diaColombia(ahora: Date): string {
  return new Date(ahora.getTime() - COLOMBIA_MS).toISOString().slice(0, 10);
}

export interface DepsTopeIa {
  db: Pick<ClienteAdmin, 'from' | 'rpc'>;
  ahora: () => Date;
}

const Resultado = z.enum(['OK', 'TOPE_LLAVE', 'TOPE_DUENO', 'TOPE_GLOBAL']);
type Cual = 'llave' | 'dueno' | 'global';
const CUAL: Record<Exclude<z.infer<typeof Resultado>, 'OK'>, Cual> = {
  TOPE_LLAVE: 'llave',
  TOPE_DUENO: 'dueno',
  TOPE_GLOBAL: 'global',
};

/**
 * Cuenta una llamada de IA de la llave en `uso_ia_consumir_v2`, que comprueba en
 * una sola transacción el tope global, el del espacio (dueño) y el de la llave,
 * y solo suma si pasan los tres. `true` únicamente con `'OK'`; con cualquier tope
 * superado o si el conteo falla, `false` (falla cerrado). La primera vez del día
 * que se pasa cada tope deja auditoría `ia_tope` con `{ dia, cual }` (sin texto
 * de la persona).
 */
export async function reservarLlamadaIa(
  llave: { id: string; dueno_id: string },
  deps: DepsTopeIa,
  topes: { llave?: number; dueno?: number; global?: number } = {},
): Promise<boolean> {
  const dia = diaColombia(deps.ahora());
  let resultado: z.infer<typeof Resultado>;
  try {
    const { data, error } = await deps.db.rpc('uso_ia_consumir_v2', {
      p_dueno_id: llave.dueno_id,
      p_llave_id: llave.id,
      p_dia: dia,
      p_tope_llave: topes.llave ?? TOPE_LLAMADAS_IA_DIA,
      p_tope_dueno: topes.dueno ?? TOPE_IA_DUENO_DIA,
      p_tope_global: topes.global ?? TOPE_IA_GLOBAL_DIA,
    });
    const r = Resultado.safeParse(data);
    if (error || !r.success) {
      console.error(`[tope-ia] no se pudo contar la llamada: ${error?.code ?? 'respuesta inválida'}`);
      return false;
    }
    resultado = r.data;
  } catch (e) {
    console.error(`[tope-ia] no se pudo contar la llamada: ${e instanceof Error ? e.name : 'error'}`);
    return false;
  }
  if (resultado === 'OK') return true;
  await auditarTopeUnaVez(llave, CUAL[resultado], dia, deps);
  return false;
}

const DatosTope = z.object({ dia: z.string(), cual: z.string() });

/** Deja `ia_tope` solo si hoy no hay ya una auditoría de ese tope (alcance: llave, dueño o toda la app). */
async function auditarTopeUnaVez(
  llave: { id: string; dueno_id: string },
  cual: Cual,
  dia: string,
  deps: DepsTopeIa,
): Promise<void> {
  try {
    let consulta = deps.db.from('auditoria').select('datos').eq('evento', 'ia_tope');
    if (cual === 'llave') consulta = consulta.eq('llave_id', llave.id);
    if (cual !== 'global') consulta = consulta.eq('dueno_id', llave.dueno_id);
    const { data, error } = await consulta.order('creado_en', { ascending: false }).limit(50);
    if (!error && Array.isArray(data)) {
      const ya = data.some((f) => {
        const d = DatosTope.safeParse((f as { datos?: unknown }).datos);
        return d.success && d.data.dia === dia && d.data.cual === cual;
      });
      if (ya) return;
    }
  } catch {
    // Si no se puede comprobar, se audita igual: es solo un aviso.
  }
  await registrar(
    { duenoId: llave.dueno_id, llaveId: llave.id, actor: 'sistema', evento: 'ia_tope', datos: { dia, cual } },
    { cliente: () => deps.db, log: (m) => console.error(m) },
  );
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
