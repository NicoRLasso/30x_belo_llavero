/**
 * Confirmación del pago con el botón Pagar (S-115).
 *
 * Única entrada a `pagos.ejecutar` del bot; solo la importan
 * `telegram/manejadores/callback-pago.ts` y `verificacion/canjear.ts` (S-167).
 * Garantías:
 * - El intento se resuelve por su id Y por la llave del chat que tocó el botón.
 * - La clave de idempotencia sale del id del intento ya validado
 *   (`claveDePago`), nunca del botón ni de un webhook: un doble toque produce
 *   la misma clave y un solo pago.
 * - Justo antes de ejecutar se leen de nuevo llave, reglas y estado, y solo se
 *   paga si `evaluar` da `permitido` (con `excepcionAprobada` únicamente si el
 *   intento está en `aprobado_excepcion`).
 * - Si la cotización venció se cotiza de nuevo y se pide otro toque; nunca se
 *   paga con una cotización nueva sin confirmación.
 * - El comprobante usa las cifras que devuelve la función de pago.
 */
import 'server-only';
import { z } from 'zod';
import type { Json } from '@/datos/tipos-db';
import { obtenerBelo } from '@/belo';
import { ErrorBelo, type BeloGateway } from '@/belo/gateway';
import { ErrorPago } from '@/belo/supabase';
import { registrar } from '@/datos/auditoria';
import { actualizarIntento, intentoPorId, nombreDeDueno, type Intento } from '@/datos/intentos';
import { estadoDeLlave, evaluarConRegistro, llavePorId, reglasDe } from '@/datos/llaves';
import type { PagoPropuesto } from '@/dominio/tipos';
import type { Boton } from '@/telegram/cliente';
import { datosBoton, PREFIJOS_CALLBACK, type ContextoBot, type DepsBot } from '@/telegram/contexto';
import {
  comprobante,
  mensajeCupoRestante,
  mensajeLlaveCongelada,
  mensajeNoSePuedePagar,
  mensajeSaldoInsuficiente,
  MENSAJE_BOTON_INVALIDO,
  MENSAJE_PAGO_CANCELADO,
  MENSAJE_PAGO_FALLIDO,
  MENSAJE_QR_YA_PAGADO,
  MENSAJE_TASA_CAMBIO,
  MENSAJE_YA_PAGADO,
  recotizada,
  textoMotivoBloqueo,
  textoMotivoExcepcion,
  type DatosComercio,
} from '@/telegram/plantillas/pago';

/** Lo que la confirmación usa del origen (S-167): `ContextoBot` lo cumple tal cual. */
export type OrigenConfirmacion = Pick<ContextoBot, 'chatId' | 'llave'> & { mensaje: { message_id: number } | null };

export interface DepsConfirmar extends DepsBot {
  /** Gateway de Belo; por defecto el del servidor. */
  belo?: Pick<BeloGateway, 'swaps' | 'pagos'>;
}

const Uuid = z.uuid();

/**
 * Clave de idempotencia del pago: determinista y solo función del id del
 * intento (que ya se validó contra la llave del chat). Lanza si el id no es un uuid.
 */
export function claveDePago(intentoId: string): string {
  return `intento:${Uuid.parse(intentoId)}`;
}

const ESTADOS_PAGABLES = ['propuesto', 'aprobado_excepcion'] as const;
const ESTADOS_CANCELABLES = ['propuesto', 'bloqueado', 'aprobado_excepcion'] as const;
const FilaMovimiento = z.object({ movimiento: z.object({ id: z.uuid() }) });

const FilaSwap = z.object({ id: z.uuid(), vence_en: z.string(), estado: z.enum(['cotizado', 'usado']) });

function logServidor(mensaje: string): void {
  console.error(mensaje);
}

/** Intento del chat que tocó el botón, o `null` si no existe o es de otra llave. */
async function cargarIntento(ctx: OrigenConfirmacion, intentoId: string, deps: DepsBot): Promise<Intento | null> {
  const llave = ctx.llave;
  if (!llave || llave.telegram_chat_id !== ctx.chatId) return null;
  return intentoPorId(deps.db, intentoId, llave.id);
}

function datosComercio(i: Intento): DatosComercio {
  return {
    nombre: i.comercio_nombre,
    ciudad: i.comercio_ciudad,
    llave: i.comercio_llave,
    categoria: i.categoria,
    montoCop: i.monto_cop,
    montoEscrito: esMontoEscrito(i),
  };
}

/** Cambia el mensaje del botón; si Telegram no deja editarlo, envía uno nuevo. */
async function mostrar(
  ctx: OrigenConfirmacion,
  deps: DepsBot,
  intento: Intento,
  texto: string,
  botones?: Boton[][],
): Promise<void> {
  const messageId = ctx.mensaje?.message_id ?? intento.telegram_message_id;
  if (messageId !== null && messageId !== undefined) {
    const ok = await deps.telegram.editar(ctx.chatId, messageId, texto, botones);
    if (ok) return;
  }
  await deps.telegram.enviar(ctx.chatId, texto, botones);
}

async function aviso(ctx: OrigenConfirmacion, deps: DepsBot, texto: string): Promise<void> {
  await deps.telegram.enviar(ctx.chatId, texto);
}

async function cancelar(deps: DepsBot, intentoId: string): Promise<Intento | null> {
  return actualizarIntento(deps.db, intentoId, { estado: 'cancelado' }, ESTADOS_PAGABLES);
}

/** Sufijo de cotización: 8 hex del swap. Solo sirve para COMPARAR con el swap actual del intento. */
const FORMATO_SUFIJO = /^[0-9a-f]{8}$/;
export const sufijoDeSwap = (swapId: string): string => swapId.slice(0, 8).toLowerCase();

const botonesDe = (intentoId: string, swapId: string): Boton[][] => [
  [
    { texto: 'Pagar', datos: datosBoton(PREFIJOS_CALLBACK.pagar, `${intentoId}:${sufijoDeSwap(swapId)}`) },
    { texto: 'Cancelar', datos: datosBoton(PREFIJOS_CALLBACK.cancelar, intentoId) },
  ],
];

/** Marca el intento como recotizado en `decision` (sin migración). */
function decisionRecotizada(decision: unknown): Json {
  const base = z.record(z.string(), z.json()).safeParse(decision);
  return base.success ? { ...base.data, recotizado: true } : { original: z.json().catch(null).parse(decision), recotizado: true };
}

/** El valor lo escribió la persona (marca puesta al proponer); un intento antiguo sin la marca no cuenta como escrito. */
const esMontoEscrito = (i: Intento): boolean => z.object({ montoEscrito: z.literal(true) }).safeParse(i.decision).success;

const esRecotizado = (i: Intento): boolean => z.object({ recotizado: z.literal(true) }).safeParse(i.decision).success;

/**
 * Cotiza de nuevo y guarda el swap nuevo con comparar-y-cambiar sobre `swap_id`.
 * Solo quien gana edita el mensaje; quien pierde no hace nada (el callback ya
 * se respondió). Un swap huérfano de quien pierde no mueve dinero. No paga.
 */
async function recotizar(ctx: OrigenConfirmacion, deps: DepsConfirmar, intento: Intento): Promise<void> {
  // Estado fresco: si ya se pagó o canceló, o alguien ya recotizó, no crear otro swap.
  const fresco = await cargarIntento(ctx, intento.id, deps);
  if (!fresco) return aviso(ctx, deps, MENSAJE_BOTON_INVALIDO);
  if (fresco.estado === 'pagado') return aviso(ctx, deps, MENSAJE_YA_PAGADO);
  if (!ESTADOS_PAGABLES.some((e) => e === fresco.estado)) return aviso(ctx, deps, MENSAJE_BOTON_INVALIDO);
  if (fresco.swap_id !== intento.swap_id) return;

  const belo = deps.belo ?? obtenerBelo();
  try {
    const swap = await belo.swaps.cotizar({
      duenoId: intento.dueno_id,
      llaveId: intento.llave_id,
      montoCop: intento.monto_cop,
    });
    let consulta = deps.db
      .from('intentos_pago')
      .update({ swap_id: swap.id, decision: decisionRecotizada(intento.decision) })
      .eq('id', intento.id)
      .in('estado', [...ESTADOS_PAGABLES]);
    consulta = intento.swap_id === null ? consulta.is('swap_id', null) : consulta.eq('swap_id', intento.swap_id);
    const { data, error } = await consulta.select('id');
    if (error) throw new Error('No se pudo guardar la cotización.');
    if ((data ?? []).length === 0) return; // otro toque ganó la recotización
    await mostrar(ctx, deps, intento, recotizada({ comercio: datosComercio(intento), swap }), botonesDe(intento.id, swap.id));
  } catch (e) {
    logServidor(`[confirmar] no se pudo recotizar: ${e instanceof Error ? e.name : 'error'}`);
    await aviso(ctx, deps, MENSAJE_PAGO_FALLIDO);
  }
}

async function swapVigente(deps: DepsBot, intento: Intento): Promise<boolean> {
  if (intento.swap_id === null) return false;
  const { data, error } = await deps.db
    .from('belo_swaps')
    .select('id, vence_en, estado')
    .eq('id', intento.swap_id)
    .maybeSingle();
  if (error) throw new Error('No se pudo leer la cotización.');
  const r = FilaSwap.safeParse(data);
  if (!r.success) return false;
  return r.data.estado === 'cotizado' && deps.ahora().getTime() < Date.parse(r.data.vence_en);
}

/** `pagar:<intentoId>`. Nunca lanza: cualquier fallo inesperado se responde con un mensaje genérico. */
export async function confirmarPago(
  ctx: OrigenConfirmacion,
  intentoId: string,
  deps: DepsConfirmar,
  sufijo: string | null = null,
): Promise<void> {
  try {
    if (sufijo !== null && !FORMATO_SUFIJO.test(sufijo)) return await aviso(ctx, deps, MENSAJE_BOTON_INVALIDO);
    await confirmar(ctx, intentoId, deps, sufijo);
  } catch (e) {
    logServidor(`[confirmar] fallo inesperado: ${e instanceof Error ? e.name : 'error'}`);
    try {
      await aviso(ctx, deps, MENSAJE_PAGO_FALLIDO);
    } catch {
      // Sin más que hacer: el error ya quedó en el log.
    }
  }
}

async function confirmar(
  ctx: OrigenConfirmacion,
  intentoId: string,
  deps: DepsConfirmar,
  sufijo: string | null,
): Promise<void> {
  const llaveChat = ctx.llave;
  const intento = await cargarIntento(ctx, intentoId, deps);
  if (!llaveChat || !intento) return aviso(ctx, deps, MENSAJE_BOTON_INVALIDO);

  if (intento.estado === 'pagado') return aviso(ctx, deps, MENSAJE_YA_PAGADO);
  if (!ESTADOS_PAGABLES.some((e) => e === intento.estado)) return aviso(ctx, deps, MENSAJE_BOTON_INVALIDO);

  // Reglas y estado frescos (la llave puede haber cambiado desde la propuesta).
  const depsLlaves = { cliente: () => deps.db, log: logServidor };
  const llave = (await llavePorId(llaveChat.id, depsLlaves)) ?? llaveChat;
  const dueno = (await nombreDeDueno(deps.db, llave.dueno_id)) ?? 'quien te dio la llave';
  const reglas = reglasDe(llave);
  const estado = await estadoDeLlave(llave.id, deps.ahora(), depsLlaves);
  const pago: PagoPropuesto = {
    montoCop: intento.monto_cop,
    categoria: intento.categoria,
    comercioLlave: intento.comercio_llave,
  };
  const decision = evaluarConRegistro(
    reglas,
    estado,
    pago,
    { excepcionAprobada: intento.estado === 'aprobado_excepcion' },
    logServidor,
  );
  if (decision.tipo !== 'permitido') {
    // Un toque que corrió contra otro pago del mismo intento puede ver el cupo ya gastado: confirmar que no se pagó.
    const actual = await cargarIntento(ctx, intentoId, deps);
    if (actual?.estado === 'pagado') return aviso(ctx, deps, MENSAJE_YA_PAGADO);
    const lineas =
      decision.tipo === 'bloqueado'
        ? decision.motivos.map((m) => textoMotivoBloqueo(m, dueno))
        : decision.motivos.map((m) =>
            textoMotivoExcepcion(m, {
              topePagoCop: reglas.topePagoCop,
              cupoRestanteCop: decision.cupoRestanteCop,
              categoria: intento.categoria,
              maxPagosDia: reglas.maxPagosDia,
            }),
          );
    const texto =
      decision.tipo === 'bloqueado' && decision.motivos.includes('llave_congelada')
        ? mensajeLlaveCongelada(dueno)
        : mensajeNoSePuedePagar(lineas);
    await cancelar(deps, intento.id);
    return mostrar(ctx, deps, intento, texto);
  }

  // Un toque solo paga con la cotización que mostraba su mensaje.
  const vigente = await swapVigente(deps, intento);
  if (intento.swap_id === null) return recotizar(ctx, deps, intento);
  if (sufijo !== null) {
    if (sufijo !== sufijoDeSwap(intento.swap_id)) return aviso(ctx, deps, MENSAJE_TASA_CAMBIO);
    if (!vigente) return recotizar(ctx, deps, intento);
  } else if (esRecotizado(intento)) {
    // Botón sin sufijo (propuesta original) sobre un intento ya recotizado: nunca paga.
    if (!vigente) return recotizar(ctx, deps, intento);
    return aviso(ctx, deps, MENSAJE_TASA_CAMBIO);
  } else if (!vigente) {
    return recotizar(ctx, deps, intento);
  }

  const belo = deps.belo ?? obtenerBelo();
  let resultado;
  try {
    resultado = await belo.pagos.ejecutar({
      duenoId: intento.dueno_id,
      llaveId: intento.llave_id,
      intentoId: intento.id,
      swapId: intento.swap_id,
      comercioLlave: intento.comercio_llave,
      qrTrxid: intento.qr_trxid,
      claveIdempotencia: claveDePago(intento.id),
    });
  } catch (e) {
    return manejarErrorPago(ctx, deps, intento, dueno, e);
  }

  if (resultado.repetido) return aviso(ctx, deps, MENSAJE_YA_PAGADO);

  const mov = FilaMovimiento.safeParse(resultado);
  const movimientoId = mov.success ? mov.data.movimiento.id : resultado.pago.id;
  const texto = comprobante({
    montoCop: intento.monto_cop,
    comercioNombre: intento.comercio_nombre,
    usdcMicro: resultado.usdcMicro,
    costoConversionCop: resultado.costoConversionCop,
    movimientoId,
  });
  await mostrar(ctx, deps, intento, texto);

  await registrar(
    {
      duenoId: intento.dueno_id,
      llaveId: intento.llave_id,
      actor: 'persona',
      evento: 'pago_ejecutado',
      datos: {
        intentoId: intento.id,
        movimientoId,
        montoCop: intento.monto_cop,
        usdcMicro: resultado.usdcMicro,
        costoConversionCop: resultado.costoConversionCop,
      },
    },
    { cliente: () => deps.db, log: logServidor },
  );

  // Lo que le queda del cupo, con el estado ya con este pago.
  try {
    const despues = await estadoDeLlave(llave.id, deps.ahora(), depsLlaves);
    await aviso(
      ctx,
      deps,
      mensajeCupoRestante(reglas.cupoCop - despues.gastadoPeriodoCop, reglas.cupoCop, reglas.periodo),
    );
  } catch {
    logServidor('[confirmar] no se pudo leer el cupo restante tras el pago');
  }
}

async function manejarErrorPago(
  ctx: OrigenConfirmacion,
  deps: DepsConfirmar,
  intento: Intento,
  dueno: string,
  e: unknown,
): Promise<void> {
  // Otro toque pudo pagar este intento mientras tanto.
  const actual = await cargarIntento(ctx, intento.id, deps);
  if (actual?.estado === 'pagado') return aviso(ctx, deps, MENSAJE_YA_PAGADO);
  if (actual?.estado === 'cancelado') return aviso(ctx, deps, MENSAJE_BOTON_INVALIDO);

  if (e instanceof ErrorBelo) {
    switch (e.codigo) {
      case 'COTIZACION_VENCIDA':
      case 'COTIZACION_USADA':
      case 'COTIZACION_INEXISTENTE':
        return recotizar(ctx, deps, intento);
      case 'SALDO_INSUFICIENTE':
        await cancelar(deps, intento.id);
        return mostrar(ctx, deps, intento, mensajeSaldoInsuficiente(dueno));
      case 'QR_YA_PAGADO':
        await cancelar(deps, intento.id);
        return mostrar(ctx, deps, intento, MENSAJE_QR_YA_PAGADO);
      default:
        return aviso(ctx, deps, MENSAJE_PAGO_FALLIDO);
    }
  }
  if (e instanceof ErrorPago) {
    let motivo: string;
    switch (e.codigo) {
      case 'SUPERA_TOPE':
        motivo = `Este pago supera tu tope por pago.`;
        break;
      case 'SUPERA_CUPO':
        motivo = `Este pago supera tu cupo del periodo.`;
        break;
      case 'LLAVE_NO_ACTIVA':
        motivo = mensajeLlaveCongelada(dueno);
        break;
      case 'PERMISO_INVALIDO':
        motivo = 'Este pago ya no tiene el permiso aprobado.';
        break;
      default:
        return aviso(ctx, deps, MENSAJE_PAGO_FALLIDO);
    }
    await cancelar(deps, intento.id);
    return mostrar(ctx, deps, intento, mensajeNoSePuedePagar([motivo]));
  }
  logServidor(`[confirmar] error al pagar: ${e instanceof Error ? e.name : 'error'}`);
  return aviso(ctx, deps, MENSAJE_PAGO_FALLIDO);
}

/** `cancelar:<intentoId>`. */
export async function cancelarIntento(ctx: ContextoBot, intentoId: string, deps: DepsBot): Promise<void> {
  try {
    const intento = await cargarIntento(ctx, intentoId, deps);
    if (!intento) return await aviso(ctx, deps, MENSAJE_BOTON_INVALIDO);
    if (intento.estado === 'pagado') return await aviso(ctx, deps, MENSAJE_YA_PAGADO);
    if (!ESTADOS_CANCELABLES.some((e) => e === intento.estado)) {
      return await aviso(ctx, deps, MENSAJE_BOTON_INVALIDO);
    }
    const hecho = await actualizarIntento(deps.db, intento.id, { estado: 'cancelado' }, ESTADOS_CANCELABLES);
    if (!hecho) {
      const actual = await cargarIntento(ctx, intentoId, deps);
      return await aviso(ctx, deps, actual?.estado === 'pagado' ? MENSAJE_YA_PAGADO : MENSAJE_BOTON_INVALIDO);
    }
    await mostrar(ctx, deps, intento, MENSAJE_PAGO_CANCELADO);
  } catch (e) {
    logServidor(`[confirmar] fallo al cancelar: ${e instanceof Error ? e.name : 'error'}`);
    await aviso(ctx, deps, MENSAJE_PAGO_FALLIDO);
  }
}
