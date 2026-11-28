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
  | { tipo: 'invalido'; motivo: 'ACCION_NO_PERMITIDA' | 'LIMITE_INVALIDO' };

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

/** Tope y cupo que resultan de subir el límite, o `null` si el valor no es válido. */
export function limitesNuevos(
  motivos: readonly string[],
  actual: { topePagoCop: number; cupoCop: number },
  nuevoLimiteCop: number,
): { topePagoCop: number; cupoCop: number } | null {
  if (motivos.length === 0 || !motivos.every((m) => m === 'supera_tope' || m === 'supera_cupo')) return null;
  if (!Number.isSafeInteger(nuevoLimiteCop) || nuevoLimiteCop <= 0 || nuevoLimiteCop > LIMITE_MAXIMO_COP) return null;
  const subeTope = motivos.includes('supera_tope');
  const subeCupo = motivos.includes('supera_cupo');
  const topePagoCop = subeTope ? nuevoLimiteCop : actual.topePagoCop;
  const cupoCop = subeCupo ? nuevoLimiteCop : actual.cupoCop;
  if (subeTope && nuevoLimiteCop <= actual.topePagoCop) return null;
  if (subeCupo && nuevoLimiteCop <= actual.cupoCop) return null;
  if (topePagoCop > cupoCop) return null;
  return { topePagoCop, cupoCop };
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

  if (cuerpo.accion === 'subir_limite') {
    const nuevos = limitesNuevos(
      solicitud.motivos_bloqueo,
      { topePagoCop: llave.tope_pago_cop, cupoCop: llave.cupo_cop },
      cuerpo.nuevoLimiteCop,
    );
    if (!nuevos) {
      const soloLimites =
        solicitud.motivos_bloqueo.length > 0 &&
        solicitud.motivos_bloqueo.every((m) => m === 'supera_tope' || m === 'supera_cupo');
      return { tipo: 'invalido', motivo: soloLimites ? 'LIMITE_INVALIDO' : 'ACCION_NO_PERMITIDA' };
    }
    reglasNuevas = { ...reglasDe(llave), topePagoCop: nuevos.topePagoCop, cupoCop: nuevos.cupoCop };
    // ¿Cabe con las reglas nuevas y el estado de ahora? Si la llave está congelada, no.
    const estado = await estadoDeLlave(llave.id, deps.ahora(), depsLlaves);
    const decision = evaluarConRegistro(
      reglasNuevas,
      estado,
      { montoCop: intento.monto_cop, categoria: intento.categoria, comercioLlave: intento.comercio_llave },
      undefined,
      log,
    );
    params = {
      p_tope_visto: llave.tope_pago_cop,
      p_cupo_visto: llave.cupo_cop,
      p_tope_nuevo: nuevos.topePagoCop,
      p_cupo_nuevo: nuevos.cupoCop,
      p_intento_final: decision.tipo === 'permitido' ? 'propuesto' : 'cancelado',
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
    if (mensaje.includes('LIMITE_INVALIDO')) return { tipo: 'invalido', motivo: 'LIMITE_INVALIDO' };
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
