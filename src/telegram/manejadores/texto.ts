/**
 * Texto libre de un chat con llave (S-116 + S-124). Orden, de lo más barato a lo
 * más caro:
 *   1. Palabras clave (`intencionBasica`): si reconoce el texto, no hay IA.
 *   2. Tope diario de la llave (30 llamadas, contado en el servidor).
 *   3. `interpretar` (S-123), con tiempo límite.
 * La IA solo elige una intención de una lista cerrada; `despachar` la traduce a
 * las funciones que ya usan los botones. Si la IA no está, falla, tarda o el
 * tope se agotó, el bot responde con el menú, sin error visible. Ni los
 * registros ni la auditoría guardan el texto de la persona.
 */
import 'server-only';
import { registrar } from '@/datos/auditoria';
import type { ContextoBot, DepsBot } from '../contexto';
import { despachar, intencionValida } from '../despachador';
import { intencionBasica } from '../intencion-basica';
import { enviarMenu, responderCupo, responderPagos } from '../menu';
import { TEXTO_NO_ENTENDI } from '../plantillas/menu';
import { esperarIa, reservarLlamadaIa } from '../tope-ia';

export const TEXTO_TOPE_IA = 'Por hoy te respondo con el menú:';

async function auditar(ctx: ContextoBot, deps: DepsBot, evento: string, datos: Record<string, string>): Promise<void> {
  if (!ctx.llave) return;
  await registrar(
    { duenoId: ctx.llave.dueno_id, llaveId: ctx.llave.id, actor: evento === 'ia_propuso' ? 'ia' : 'sistema', evento, datos },
    { cliente: () => deps.db, log: (m) => console.error(m) },
  );
}

export async function manejarTexto(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const llave = ctx.llave;
  if (!llave) return; // sin llave nunca se llama a la IA
  const texto = ctx.texto ?? '';

  // 1. Reglas baratas primero.
  const basica = intencionBasica(texto);
  if (basica === 'cupo') return responderCupo(ctx, deps);
  if (basica === 'pagos') return responderPagos(ctx, deps);
  if (basica === 'menu') return enviarMenu(ctx, deps);

  // Sin IA configurada en el bot: el menú de siempre.
  const ia = deps.ia;
  if (!ia || texto === '') return enviarMenu(ctx, deps, TEXTO_NO_ENTENDI);

  // 2. Tope diario de la llave (fallo del conteo = tope: no se llama).
  if (!(await reservarLlamadaIa(llave, { db: deps.db, ahora: deps.ahora }))) {
    return enviarMenu(ctx, deps, TEXTO_TOPE_IA);
  }

  // 3. Intérprete, con tiempo límite. Cualquier fallo -> respaldo sin IA.
  const bruto = await esperarIa(Promise.resolve().then(() => ia.interpretar(texto)));
  // La salida del modelo es entrada externa: se vuelve a validar contra la lista cerrada.
  const intencion = intencionValida(bruto);
  if (!intencion) {
    await auditar(ctx, deps, 'ia_respaldo', {});
    return enviarMenu(ctx, deps, TEXTO_NO_ENTENDI);
  }
  await auditar(ctx, deps, 'ia_propuso', { intencion });
  await despachar(ctx, intencion, deps);
}
