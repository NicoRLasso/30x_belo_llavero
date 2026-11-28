/**
 * Resolución de una solicitud de excepción por el dueño (S-118).
 *
 * HABILITA, NO PAGA: ningún camino de este módulo llama a la función de pago.
 * Aprobar deja el intento en `aprobado_excepcion` y le avisa a la persona con
 * el botón Pagar; quien paga sigue siendo ella, y el pago solo ocurre dentro de
 * `confirmarPago` / `belo_ejecutar_pago`.
 *
 * Garantías:
 * - La solicitud se busca por id Y por el espacio del dueño que llama (que
 *   viene de la sesión): la de otro espacio es indistinguible de una inexistente.
 * - Todo el cambio (solicitud, intento, llave si sube el límite y auditoría)
 *   ocurre en una sola transacción SQL (`belo_resolver_excepcion`) que compara
 *   y cambia sobre una solicitud `pendiente`: dos resoluciones simultáneas dan
 *   un solo resultado y la otra recibe `ya_resuelta`.
 * - El límite nuevo se valida aquí Y en SQL; nunca sale de un borrador ni de
 *   un texto de IA. La aprobación queda atada a ese intento y monto: la
 *   función de pago la deduce de la solicitud `aprobada_una_vez` del mismo
 *   intento, dueño y llave.
 * - Si el aviso a Telegram falla, la resolución no se deshace ni se repite.
 */
import 'server-only';
import { z } from 'zod';
import type { ClienteAdmin } from '@/datos/admin';
import { intentoPorId, nombreDeDueno } from '@/datos/intentos';
import { estadoDeLlave, evaluarConRegistro, llavePorId, reglasDe, type Llave } from '@/datos/llaves';
import { formatoCop } from '@/dominio/dinero';
import type { Reglas } from '@/dominio/tipos';
import type { Boton } from '@/telegram/cliente';
import { datosBoton, PREFIJOS_CALLBACK, type TelegramTolerante } from '@/telegram/contexto';
import {
  mensajeAprobadoUnaVez,
  mensajeLimiteSubido,
  mensajeLimiteSubidoNoCabe,
  mensajeRechazado,
} from '@/telegram/plantillas/excepcion';

/** Máximo de tope o cupo que el dueño puede fijar al subir el límite. */
export const LIMITE_MAXIMO_COP = 5_000_000;

export const CuerpoResolucion = z.discriminatedUnion('accion', [
  z.strictObject({ accion: z.literal('aprobar_una_vez') }),
  z.strictObject({
    accion: z.literal('subir_limite'),
    nuevoLimiteCop: z.number().int().min(1).max(LIMITE_MAXIMO_COP),
  }),
  z.strictObject({ accion: z.literal('rechazar') }),
]);
export type CuerpoResolucion = z.infer<typeof CuerpoResolucion>;

export type EstadoResolucion = 'aprobada_una_vez' | 'limite_subido' | 'rechazada';

export type ResultadoResolucion =
  | { tipo: 'ok'; estado: EstadoResolucion; aviso: 'enviado' | 'fallo_envio' }
  | { tipo: 'no_encontrada' }
  | { tipo: 'ya_resuelta' }
  | { tipo: 'invalido'; motivo: 'ACCION_NO_PERMITIDA' }
  | { tipo: 'invalido'; motivo: 'LIMITE_INVALIDO'; minimoCop: number; maximoCop: number }
  | { tipo: 'invalido'; motivo: 'NO_ALCANZA'; minimoCop: number };

export interface DepsResolver {
  db: ClienteAdmin;
  telegram: TelegramTolerante;
  ahora: () => Date;
}

const Uuid = z.uuid();

const FilaSolicitud = z.object({
  id: Uuid,
  dueno_id: Uuid,
  llave_id: Uuid,
  intento_id: Uuid,
  motivos_bloqueo: z.array(z.string()),
  estado: z.enum(['pendiente', 'aprobada_una_vez', 'limite_subido', 'rechazada']),
});

const ResultadoSql = z.object({
  estado: z.enum(['aprobada_una_vez', 'limite_subido', 'rechazada']),
  intento_estado: z.enum(['aprobado_excepcion', 'propuesto', 'cancelado']),
});

function log(mensaje: string): void {
  console.error(mensaje);
}

/** Lo que el pago aporta a la regla de "subir el límite": su monto y lo gastado en el periodo. */
export interface PagoParaLimite {
  montoCop: number;
  gastadoPeriodoCop: number;
}

type Actual = { topePagoCop: number; cupoCop: number };

/** `supera_tope` o `supera_cupo` por sí solo; con ambos (o con otro motivo) no hay un valor único. */
function motivoUnico(motivos: readonly string[]): 'tope' | 'cupo' | null {
  if (motivos.length === 0 || !motivos.every((m) => m === 'supera_tope' || m === 'supera_cupo')) return null;
  const subeTope = motivos.includes('supera_tope');
  const subeCupo = motivos.includes('supera_cupo');
  if (subeTope === subeCupo) return null;
  return subeTope ? 'tope' : 'cupo';
}

/**
 * Valor más bajo con el que subir el límite sirve (S-142), o `null` si el
 * motivo no admite subir un solo valor. Tope: el monto del pago (y más que el
 * tope de hoy). Cupo: lo gastado + el monto, sin bajar del tope (y más que el
 * cupo de hoy).
 */
export function minimoLimite(motivos: readonly string[], actual: Actual, pago: PagoParaLimite): number | null {
  const cual = motivoUnico(motivos);
  if (cual === 'tope') return Math.max(pago.montoCop, actual.topePagoCop + 1);
  if (cual === 'cupo') {
    return Math.max(pago.gastadoPeriodoCop + pago.montoCop, actual.topePagoCop, actual.cupoCop + 1);
  }
  return null;
}

/**
 * Tope y cupo que resultan de subir el límite, o `null` si el valor no es
 * válido: no deja pasar valores con los que el pago igual no cabría.
 * - Solo `supera_tope`: `nuevo >= monto` y `nuevo <= cupo` actual.
 * - Solo `supera_cupo`: `nuevo >= gastado + monto` y `nuevo >= tope` actual.
 * - Ambos motivos: no hay un valor único (null); el dueño aprueba esta vez o cambia las reglas.
 * Siempre: mayor que el actual y no más que `LIMITE_MAXIMO_COP`.
 */
export function limitesNuevos(
  motivos: readonly string[],
  actual: Actual,
  nuevoLimiteCop: number,
  pago: PagoParaLimite,
): Actual | null {
  const cual = motivoUnico(motivos);
  if (cual === null) return null;
  if (!Number.isSafeInteger(nuevoLimiteCop) || nuevoLimiteCop <= 0 || nuevoLimiteCop > LIMITE_MAXIMO_COP) return null;
  const minimo = minimoLimite(motivos, actual, pago);
  if (minimo === null || nuevoLimiteCop < minimo) return null;
  if (cual === 'tope') {
    if (nuevoLimiteCop > actual.cupoCop) return null;
    return { topePagoCop: nuevoLimiteCop, cupoCop: actual.cupoCop };
  }
  return { topePagoCop: actual.topePagoCop, cupoCop: nuevoLimiteCop };
}

async function leerSolicitud(db: ClienteAdmin, id: string, duenoId: string) {
  const { data, error } = await db
    .from('solicitudes_excepcion')
    .select('id, dueno_id, llave_id, intento_id, motivos_bloqueo, estado')
    .eq('id', id)
    .eq('dueno_id', duenoId)
    .maybeSingle();
  if (error) {
    log(`[resolver] error de base al leer la solicitud: ${error.code ?? 'sin código'}`);
    throw new Error('No se pudo leer la solicitud.');
  }
  if (!data) return null;
  const r = FilaSolicitud.safeParse(data);
  if (!r.success) {
    log('[resolver] solicitud inválida en la base');
    throw new Error('Solicitud inválida en la base.');
  }
  return r.data;
}

const botonesPagar = (intentoId: string): Boton[][] => [
  [
    { texto: 'Pagar', datos: datosBoton(PREFIJOS_CALLBACK.pagar, intentoId) },
    { texto: 'Cancelar', datos: datosBoton(PREFIJOS_CALLBACK.cancelar, intentoId) },
  ],
];

async function avisar(
  deps: DepsResolver,
  llave: Llave,
  texto: string,
  botones?: Boton[][],
): Promise<'enviado' | 'fallo_envio'> {
  if (llave.telegram_chat_id === null) return 'fallo_envio';
  try {
    const r = await deps.telegram.enviar(llave.telegram_chat_id, texto, botones);
    return r ? 'enviado' : 'fallo_envio';
  } catch {
    log('[resolver] el aviso a Telegram falló; la resolución se mantiene');
    return 'fallo_envio';
  }
}

export async function resolverExcepcion(
  entrada: { duenoId: string; solicitudId: string; cuerpo: CuerpoResolucion },
  deps: DepsResolver,
): Promise<ResultadoResolucion> {
  const { duenoId, cuerpo } = entrada;
  if (!Uuid.safeParse(duenoId).success || !Uuid.safeParse(entrada.solicitudId).success) {
    return { tipo: 'no_encontrada' };
  }
  const solicitud = await leerSolicitud(deps.db, entrada.solicitudId, duenoId);
  if (!solicitud) return { tipo: 'no_encontrada' };
  if (solicitud.estado !== 'pendiente') return { tipo: 'ya_resuelta' };

  const depsLlaves = { cliente: () => deps.db, log };
  const [intento, llave] = await Promise.all([
    intentoPorId(deps.db, solicitud.intento_id, solicitud.llave_id),
    llavePorId(solicitud.llave_id, depsLlaves),
  ]);
  if (!intento || !llave || intento.dueno_id !== duenoId || llave.dueno_id !== duenoId) {
    return { tipo: 'no_encontrada' };
  }

  // Parámetros de la función SQL según la acción.
  let params: {
    p_tope_visto?: number;
    p_cupo_visto?: number;
    p_tope_nuevo?: number;
    p_cupo_nuevo?: number;
    p_intento_final?: 'propuesto' | 'cancelado';
  } = {};
  let reglasNuevas: Reglas | null = null;
  let minimoVisto = 1;

  if (cuerpo.accion === 'subir_limite') {
    const actual = { topePagoCop: llave.tope_pago_cop, cupoCop: llave.cupo_cop };
    // El estado de ahora (gastado del periodo, llave congelada...) decide qué valores sirven.
    const estado = await estadoDeLlave(llave.id, deps.ahora(), depsLlaves);
    const pago = { montoCop: intento.monto_cop, gastadoPeriodoCop: estado.gastadoPeriodoCop };
    const minimo = minimoLimite(solicitud.motivos_bloqueo, actual, pago);
    if (minimo === null) return { tipo: 'invalido', motivo: 'ACCION_NO_PERMITIDA' };
    minimoVisto = minimo;
    const nuevos = limitesNuevos(solicitud.motivos_bloqueo, actual, cuerpo.nuevoLimiteCop, pago);
    if (!nuevos) {
      return { tipo: 'invalido', motivo: 'LIMITE_INVALIDO', minimoCop: minimo, maximoCop: LIMITE_MAXIMO_COP };
    }
    reglasNuevas = { ...reglasDe(llave), topePagoCop: nuevos.topePagoCop, cupoCop: nuevos.cupoCop };
    // ¿Cabe con las reglas nuevas y el estado de ahora? Si no (p. ej. llave congelada), no se cambia nada.
    const decision = evaluarConRegistro(
      reglasNuevas,
      estado,
      { montoCop: intento.monto_cop, categoria: intento.categoria, comercioLlave: intento.comercio_llave },
      undefined,
      log,
    );
    if (decision.tipo !== 'permitido') return { tipo: 'invalido', motivo: 'NO_ALCANZA', minimoCop: minimo };
    params = {
      p_tope_visto: llave.tope_pago_cop,
      p_cupo_visto: llave.cupo_cop,
      p_tope_nuevo: nuevos.topePagoCop,
      p_cupo_nuevo: nuevos.cupoCop,
      p_intento_final: 'propuesto',
    };
  }

  const { data, error } = await deps.db.rpc('belo_resolver_excepcion', {
    p_dueno: duenoId,
    p_solicitud: solicitud.id,
    p_accion: cuerpo.accion,
    ...params,
  });
  if (error) {
    const mensaje = error.message ?? '';
    if (mensaje.includes('SOLICITUD_NO_ENCONTRADA')) return { tipo: 'no_encontrada' };
    if (mensaje.includes('YA_RESUELTA') || mensaje.includes('INTENTO_INVALIDO') || mensaje.includes('LLAVE_CAMBIO')) {
      return { tipo: 'ya_resuelta' };
    }
    if (mensaje.includes('LIMITE_INVALIDO')) {
      return { tipo: 'invalido', motivo: 'LIMITE_INVALIDO', minimoCop: minimoVisto, maximoCop: LIMITE_MAXIMO_COP };
    }
    log(`[resolver] error de base al resolver: ${error.code ?? 'sin código'}`);
    throw new Error('No se pudo resolver la solicitud.');
  }
  const resultado = ResultadoSql.safeParse(data);
  if (!resultado.success) {
    log('[resolver] respuesta inesperada de la función de resolución');
    throw new Error('Respuesta inesperada al resolver la solicitud.');
  }

  // La resolución ya está hecha: de aquí en adelante, nada la deshace.
  let aviso: 'enviado' | 'fallo_envio' = 'fallo_envio';
  try {
    const dueno = (await nombreDeDueno(deps.db, duenoId)) ?? 'Quien te dio la llave';
    const monto = formatoCop(intento.monto_cop);
    const { estado, intento_estado } = resultado.data;
    if (estado === 'aprobada_una_vez') {
      aviso = await avisar(deps, llave, mensajeAprobadoUnaVez(dueno, monto, intento.comercio_nombre), botonesPagar(intento.id));
    } else if (estado === 'limite_subido' && intento_estado === 'propuesto') {
      aviso = await avisar(deps, llave, mensajeLimiteSubido(dueno, monto, intento.comercio_nombre), botonesPagar(intento.id));
    } else if (estado === 'limite_subido') {
      aviso = await avisar(deps, llave, mensajeLimiteSubidoNoCabe(dueno));
    } else {
      aviso = await avisar(deps, llave, mensajeRechazado(dueno, monto, intento.comercio_nombre));
    }
  } catch {
    log('[resolver] no se pudo preparar el aviso; la resolución se mantiene');
  }
  return { tipo: 'ok', estado: resultado.data.estado, aviso };
}
