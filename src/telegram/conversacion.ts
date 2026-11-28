/**
 * Estado corto de conversación por chat (S-112): `esperando_monto` o
 * `esperando_motivo`, con vencimiento. Una conversación vencida se trata como
 * inexistente. Tabla `conversaciones` (S-103), una fila por chat.
 *
 * Uso: `const c = conversaciones(deps); await c.fijar(chatId, 'esperando_monto', { intento: id });`
 */
import 'server-only';
import { z } from 'zod';
import { llavePorChat } from '@/datos/llaves';
import type { Conversacion, DepsBot, EstadoConversacion } from './contexto';

export class ErrorConversacion extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorConversacion';
  }
}

const ESTADOS = ['esperando_monto', 'esperando_motivo'] as const satisfies readonly EstadoConversacion[];

/**
 * Vigencia por defecto (minutos). S-145 cierra la espera a los 15 minutos con un
 * barrido que corre cada minuto y solo mira conversaciones vigentes: la
 * conversación tiene que seguir viva hasta entonces (antes eran 10 minutos y
 * vencía en silencio antes del cierre). Lo comprueba `src/esperas/barrido.test.ts`.
 */
export const VIGENCIA_MINUTOS = 20;

const ChatId = z.number().int().refine(Number.isSafeInteger);
const Minutos = z.number().int().min(1).max(24 * 60);
const ContextoZ = z.record(z.string(), z.json());

const FilaZ = z.object({
  estado: z.enum(ESTADOS),
  contexto: ContextoZ,
  expira_en: z.string(),
});

function falloBase(que: string, error: { code?: string | null }): never {
  console.error(`[conversacion] error de base al ${que}: ${error.code ?? 'sin código'}`);
  throw new ErrorConversacion('No se pudo acceder a la conversación.');
}

export function conversaciones(deps: Pick<DepsBot, 'db' | 'ahora'>) {
  return {
    /** Conversación vigente del chat, o `null` si no hay o ya venció. */
    async leer(chatId: number): Promise<Conversacion | null> {
      if (!ChatId.safeParse(chatId).success) return null;
      const { data, error } = await deps.db
        .from('conversaciones')
        .select('estado, contexto, expira_en')
        .eq('chat_id', chatId)
        .maybeSingle();
      if (error) falloBase('leer', error);
      if (!data) return null;
      const fila = FilaZ.safeParse(data);
      if (!fila.success) {
        console.error('[conversacion] fila inválida; se trata como inexistente');
        return null;
      }
      const expiraEn = new Date(fila.data.expira_en);
      if (Number.isNaN(expiraEn.getTime()) || expiraEn.getTime() <= deps.ahora().getTime()) return null;
      return { estado: fila.data.estado, contexto: fila.data.contexto, expiraEn };
    },

    /**
     * Crea o reemplaza la conversación del chat; vence en `minutos` (1 a 1440).
     * Cada llamada reinicia la espera (S-145): `creado_en` pasa a ahora y
     * `recordado_en` a null, así que el barrido cuenta 5 y 15 minutos desde aquí.
     */
    async fijar(
      chatId: number,
      estado: EstadoConversacion,
      contexto: Conversacion['contexto'],
      minutos = VIGENCIA_MINUTOS,
    ): Promise<void> {
      const p = z
        .object({ chatId: ChatId, estado: z.enum(ESTADOS), contexto: ContextoZ, minutos: Minutos })
        .safeParse({ chatId, estado, contexto, minutos });
      if (!p.success) throw new ErrorConversacion('Datos de conversación inválidos.');
      const llave = await llavePorChat(chatId, { cliente: () => deps.db, log: (m) => console.error(m) });
      if (!llave) throw new ErrorConversacion('El chat no tiene una llave.');
      const ahora = deps.ahora();
      const expira = new Date(ahora.getTime() + p.data.minutos * 60_000).toISOString();
      const { error } = await deps.db.from('conversaciones').upsert(
        {
          chat_id: chatId,
          dueno_id: llave.dueno_id,
          estado: p.data.estado,
          contexto: p.data.contexto,
          expira_en: expira,
          creado_en: ahora.toISOString(),
          recordado_en: null,
        },
        { onConflict: 'chat_id' },
      );
      if (error) falloBase('fijar', error);
    },

    async borrar(chatId: number): Promise<void> {
      if (!ChatId.safeParse(chatId).success) return;
      const { error } = await deps.db.from('conversaciones').delete().eq('chat_id', chatId);
      if (error) falloBase('borrar', error);
    },
  };
}
