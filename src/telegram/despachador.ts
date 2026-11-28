/**
 * Despachador de intenciones de la IA (S-124). Tabla fija: cada intención de la
 * lista cerrada se traduce a las MISMAS funciones que ya usan los botones
 * (cupo, pagos, ayuda, pedir permiso) o a una plantilla. Este archivo NO
 * importa ni llama a `confirmarPago`, a la función de pago ni a la escritura de
 * reglas: pagar sigue exigiendo el botón. Ninguna cifra sale de la IA.
 */
import 'server-only';
import { z } from 'zod';
import { nombreDeDueno } from '@/datos/intentos';
import type { Intencion } from '@/ia';
import { esquemaIntencion } from '@/ia/esquemas';
import type { ContextoBot, DepsBot } from './contexto';
import { iniciarPermiso } from './manejadores/callback-permiso';
import { enviarMenu, responderAyuda, responderCupo, responderPagos } from './menu';

/** Ventana en la que un pago bloqueado todavía se puede pedir como permiso. */
export const VENTANA_INTENTO_MS = 15 * 60_000;

export const TEXTO_QUIERE_PAGAR = 'Para pagar, mándame la foto del QR del comercio o pega su código.';
export const TEXTO_PERMISO_SIN_QR = 'Para pedir permiso, primero mándame la foto del QR que quieres pagar.';

export function textoFueraDeAlcance(dueno: string): string {
  return `Con eso no puedo ayudarte. Las reglas de tu llave solo las cambia ${dueno} desde su app.`;
}

const FilaId = z.object({ id: z.uuid() });

/** Id del intento `bloqueado` más reciente (15 min) de la llave del chat, o `null`. */
async function intentoBloqueadoReciente(ctx: ContextoBot, deps: DepsBot): Promise<string | null> {
  const llave = ctx.llave;
  if (!llave) return null;
  const desde = new Date(deps.ahora().getTime() - VENTANA_INTENTO_MS).toISOString();
  const { data, error } = await deps.db
    .from('intentos_pago')
    .select('id')
    .eq('llave_id', llave.id)
    .eq('estado', 'bloqueado')
    .gte('creado_en', desde)
    .order('creado_en', { ascending: false })
    .limit(1);
  if (error) {
    console.error(`[despachador] no se pudo leer el intento: ${error.code ?? 'sin código'}`);
    return null;
  }
  const r = FilaId.safeParse(data?.[0]);
  return r.success ? r.data.id : null;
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
      const intentoId = await intentoBloqueadoReciente(ctx, deps);
      if (intentoId) return iniciarPermiso(ctx, intentoId, deps);
      await deps.telegram.enviar(ctx.chatId, TEXTO_PERMISO_SIN_QR);
      return;
    }
    case 'ayuda':
      return responderAyuda(ctx, deps);
    case 'fuera_de_alcance': {
      const dueno = (await nombreDeDueno(deps.db, llave.dueno_id)) ?? 'quien te dio la llave';
      await enviarMenu(ctx, deps, textoFueraDeAlcance(dueno));
      return;
    }
    default: {
      const _exhaustivo: never = intencion;
      return _exhaustivo;
    }
  }
}
