/**
 * Texto libre de un chat con llave (S-116 + S-124). Orden, de lo más barato a lo
 * más caro:
 *   1. Palabras clave (`intencionBasica`): si reconoce el texto, no hay IA.
 *      Un pedido de cambiar reglas ("reglas") recibe una respuesta fija.
 *   2. Tope diario de la llave (30 llamadas, contado en el servidor).
 *   3. `interpretar` (S-123), con tiempo límite.
 * La IA solo elige una intención de una lista cerrada; `despachar` la traduce a
 * las funciones que ya usan los botones. Si la IA no está, falla, tarda o el
 * tope se agotó, el bot responde con el menú, sin error visible. Ni los
 * registros ni la auditoría guardan el texto de la persona.
 */
import 'server-only';
import { z } from 'zod';
import { registrar } from '@/datos/auditoria';
import { nombreDeDueno } from '@/datos/intentos';
import type { ContextoBot, DepsBot } from '../contexto';
import { despachar, intencionValida } from '../despachador';
import { intencionBasica } from '../intencion-basica';
import { BOTONES_MENU, enviarMenu, responderAyuda, responderCupo, responderPagos } from '../menu';
import { TEXTO_NO_ENTENDI } from '../plantillas/menu';
import { esperarIa, reservarLlamadaIa } from '../tope-ia';

export const TEXTO_TOPE_IA = 'Por hoy te respondo con el menú:';

const DUENO_POR_DEFECTO = 'quien te dio la llave';

/** Respuesta fija a un intento de cambiar reglas por chat (S-130). Sin cifras ni texto de la persona. */
export function textoReglasSoloDueno(dueno: string): string {
  return `Las reglas de tu llave solo las cambia ${dueno} desde su app. Si un pago no te cabe, mándame la foto del QR y te ayudo a pedirle permiso.`;
}

async function primerNombreDelDueno(ctx: ContextoBot, deps: DepsBot): Promise<string> {
  try {
    const nombre = ctx.llave ? await nombreDeDueno(deps.db, ctx.llave.dueno_id) : null;
    return nombre?.trim().split(/\s+/)[0] || DUENO_POR_DEFECTO;
  } catch {
    return DUENO_POR_DEFECTO;
  }
}

async function auditar(ctx: ContextoBot, deps: DepsBot, evento: string, datos: Record<string, string>): Promise<void> {
  if (!ctx.llave) return;
  await registrar(
    { duenoId: ctx.llave.dueno_id, llaveId: ctx.llave.id, actor: evento === 'ia_propuso' ? 'ia' : 'sistema', evento, datos },
    { cliente: () => deps.db, log: (m) => console.error(m) },
  );
}

/** Eventos que cuentan como "respuesta reciente" para la ayuda automática (S-134). */
const EVENTOS_RECIENTES = new Set([
  'texto_no_entendido',
  'menu_cupo',
  'menu_pagos',
  'menu_ayuda',
  'ia_propuso',
  'pago_propuesto',
  'pago_bloqueado',
  'regla_por_chat_rechazada',
]);
const VENTANA_AYUDA_MS = 10 * 60_000;
const FilasEventos = z.array(z.object({ evento: z.string(), creado_en: z.string() }));

/**
 * ¿El evento anterior de la llave (de la lista, últimos 10 min) fue un texto no
 * entendido? Si la lectura falla, `false`: se responde "No te entendí" como antes.
 */
async function anteriorNoEntendido(ctx: ContextoBot, deps: DepsBot): Promise<boolean> {
  if (!ctx.llave) return false;
  try {
    const desde = new Date(deps.ahora().getTime() - VENTANA_AYUDA_MS).toISOString();
    const { data, error } = await deps.db
      .from('auditoria')
      .select('evento, creado_en')
      .eq('llave_id', ctx.llave.id)
      .gte('creado_en', desde)
      .order('creado_en', { ascending: false })
      .limit(20);
    if (error) return false;
    const filas = FilasEventos.safeParse(data);
    if (!filas.success) return false;
    const [ultimo] = filas.data.filter((f) => EVENTOS_RECIENTES.has(f.evento)).slice(0, 2);
    return ultimo?.evento === 'texto_no_entendido';
  } catch {
    return false;
  }
}

/** "No te entendí bien…"; si el mensaje anterior tampoco se entendió, la ayuda completa. */
async function noEntendido(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  if (await anteriorNoEntendido(ctx, deps)) return responderAyuda(ctx, deps);
  await auditar(ctx, deps, 'texto_no_entendido', {});
  return enviarMenu(ctx, deps, TEXTO_NO_ENTENDI);
}

export async function manejarTexto(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const llave = ctx.llave;
  if (!llave) return; // sin llave nunca se llama a la IA
  const texto = ctx.texto ?? '';

  // 1. Reglas baratas primero.
  const basica = intencionBasica(texto);
  if (basica === 'reglas') {
    await auditar(ctx, deps, 'regla_por_chat_rechazada', {});
    await deps.telegram.enviar(ctx.chatId, textoReglasSoloDueno(await primerNombreDelDueno(ctx, deps)), BOTONES_MENU);
    return;
  }
  // Pedir permiso (S-144): mismo flujo que `pedir_excepcion`, sin gastar IA.
  if (basica === 'permiso') return despachar(ctx, 'pedir_excepcion', deps);
  if (basica === 'ayuda') return responderAyuda(ctx, deps);
  if (basica === 'cupo') return responderCupo(ctx, deps);
  if (basica === 'pagos') return responderPagos(ctx, deps);
  if (basica === 'menu') return enviarMenu(ctx, deps);

  // Sin IA configurada en el bot: el menú de siempre.
  const ia = deps.ia;
  if (!ia || texto === '') return noEntendido(ctx, deps);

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
    return noEntendido(ctx, deps);
  }
  await auditar(ctx, deps, 'ia_propuso', { intencion });
  await despachar(ctx, intencion, deps);
}
