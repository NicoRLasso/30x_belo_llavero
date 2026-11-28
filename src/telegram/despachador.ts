/**
 * Despachador de intenciones de la IA (S-124). Tabla fija: cada intención de la
 * lista cerrada se traduce a las MISMAS funciones que ya usan los botones
 * (cupo, pagos, ayuda, pedir permiso) o a una plantilla. Este archivo NO
 * importa ni llama a `confirmarPago`, a la función de pago ni a la escritura de
 * reglas: pagar sigue exigiendo el botón. Ninguna cifra sale de la IA.
 */
import 'server-only';
import { z } from 'zod';
import { formatoCop } from '@/dominio/dinero';
import type { Intencion } from '@/ia';
import { esquemaIntencion } from '@/ia/esquemas';
import { datosBoton, PREFIJOS_CALLBACK, type ContextoBot, type DepsBot } from './contexto';
import { iniciarPermiso } from './manejadores/callback-permiso';
import { nombreComercioVisible } from './plantillas/comercio';
import { enviarMenu, responderAyuda, responderCupo, responderPagos } from './menu';

/** Ventana en la que un pago bloqueado todavía se puede pedir como permiso. */
export const VENTANA_INTENTO_MS = 15 * 60_000;

export const TEXTO_QUIERE_PAGAR = 'Para pagar, mándame la foto del QR del comercio o pega su código.';
export const TEXTO_PERMISO_SIN_QR = 'Para pedir permiso, primero mándame la foto del QR que quieres pagar.';

/** Respuesta neutral ante un chiste, un insulto o cualquier tema ajeno (no habla de reglas ni del dueño). */
export const TEXTO_FUERA_DE_ALCANCE =
  'Con eso no te puedo ayudar. Yo te ayudo a pagar con la foto del QR y a ver cuánto te queda.';
export const TEXTO_ELEGIR_PAGO = '¿Para cuál pago quieres pedir permiso?';

/** Máximo de intentos bloqueados que se consideran (el más reciente primero). */
const MAX_INTENTOS = 5;
/** Largo mínimo de una palabra para compararla con el nombre del comercio. */
const LARGO_MINIMO_PALABRA = 4;

const FilaIntento = z.object({
  id: z.uuid(),
  comercio_nombre: z.string(),
  monto_cop: z.number().int().min(1),
});
type IntentoBloqueado = z.infer<typeof FilaIntento>;

/** Palabras en minúsculas y sin tildes, de 4 caracteres o más. Solo para comparar. */
export function palabrasClave(texto: string): Set<string> {
  const limpio = texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
  return new Set(limpio.split(/[^\p{L}\p{N}]+/u).filter((p) => Array.from(p).length >= LARGO_MINIMO_PALABRA));
}

/**
 * Elige entre los intentos que el SERVIDOR ya tiene. El texto de la persona solo
 * ayuda a escoger; nunca crea un monto ni un comercio.
 *  - `ninguno`: no hay intentos.
 *  - `uno`: exactamente un intento nombrado, o un solo intento y ningún nombre.
 *  - `preguntar`: hay duda (varios, o ninguno/más de uno nombrado).
 */
export type EleccionIntento =
  | { tipo: 'ninguno' }
  | { tipo: 'uno'; intento: IntentoBloqueado }
  | { tipo: 'preguntar'; intentos: IntentoBloqueado[] };

export function elegirIntento(intentos: IntentoBloqueado[], texto: string): EleccionIntento {
  if (intentos.length === 0) return { tipo: 'ninguno' };
  const deTexto = palabrasClave(texto);
  const nombrados = intentos.filter((i) => [...palabrasClave(i.comercio_nombre)].some((p) => deTexto.has(p)));
  if (nombrados.length === 1 && nombrados[0]) return { tipo: 'uno', intento: nombrados[0] };
  if (nombrados.length === 0 && intentos.length === 1 && intentos[0]) return { tipo: 'uno', intento: intentos[0] };
  return { tipo: 'preguntar', intentos: nombrados.length > 1 ? nombrados : intentos };
}

/** Intentos `bloqueado` de la llave del chat en los últimos 15 min, el más reciente primero. */
async function intentosBloqueadosRecientes(ctx: ContextoBot, deps: DepsBot): Promise<IntentoBloqueado[]> {
  const llave = ctx.llave;
  if (!llave) return [];
  const desde = new Date(deps.ahora().getTime() - VENTANA_INTENTO_MS).toISOString();
  const { data, error } = await deps.db
    .from('intentos_pago')
    .select('id, comercio_nombre, monto_cop')
    .eq('llave_id', llave.id)
    .eq('estado', 'bloqueado')
    .gte('creado_en', desde)
    .order('creado_en', { ascending: false })
    .limit(MAX_INTENTOS);
  if (error) {
    console.error(`[despachador] no se pudo leer el intento: ${error.code ?? 'sin código'}`);
    return [];
  }
  const filas: IntentoBloqueado[] = [];
  for (const fila of data ?? []) {
    const r = FilaIntento.safeParse(fila);
    if (r.success) filas.push(r.data);
  }
  return filas;
}

/** Vuelve a validar la salida del intérprete (entrada externa) contra la lista cerrada. */
export function intencionValida(salida: unknown): Intencion | null {
  const r = esquemaIntencion.safeParse(salida);
  return r.success ? r.data.intencion : null;
}

export async function despachar(ctx: ContextoBot, intencion: Intencion, deps: DepsBot): Promise<void> {
  const llave = ctx.llave;
  if (!llave) return;
  switch (intencion) {
    case 'consultar_cupo':
      return responderCupo(ctx, deps);
    case 'ver_pagos':
      return responderPagos(ctx, deps);
    case 'quiere_pagar':
      await deps.telegram.enviar(ctx.chatId, TEXTO_QUIERE_PAGAR);
      return;
    case 'pedir_excepcion': {
      const eleccion = elegirIntento(await intentosBloqueadosRecientes(ctx, deps), ctx.texto ?? '');
      if (eleccion.tipo === 'uno') return iniciarPermiso(ctx, eleccion.intento.id, deps);
      if (eleccion.tipo === 'ninguno') {
        await deps.telegram.enviar(ctx.chatId, TEXTO_PERMISO_SIN_QR);
        return;
      }
      await deps.telegram.enviar(
        ctx.chatId,
        TEXTO_ELEGIR_PAGO,
        eleccion.intentos.map((i) => [
          {
            texto: `${nombreComercioVisible(i.comercio_nombre)} · ${formatoCop(i.monto_cop)}`,
            datos: datosBoton(PREFIJOS_CALLBACK.permiso, i.id),
          },
        ]),
      );
      return;
    }
    case 'ayuda':
      return responderAyuda(ctx, deps);
    case 'fuera_de_alcance':
      await enviarMenu(ctx, deps, TEXTO_FUERA_DE_ALCANCE);
      return;
    default: {
      const _exhaustivo: never = intencion;
      return _exhaustivo;
    }
  }
}
