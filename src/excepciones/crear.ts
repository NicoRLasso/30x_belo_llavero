/**
 * Creación de la solicitud de excepción (S-117). SOLO PIDE PERMISO: no paga, no
 * toca reglas y no marca nada como aprobado; este módulo no importa ni llama a
 * la función de pago. La aprobación solo la da el dueño (S-118).
 *
 * Garantías:
 * - El intento se resuelve por su id Y por la llave del chat (`llave`).
 * - Solo un intento `bloqueado` cuyo resultado FRESCO del motor (reglas y
 *   estado leídos otra vez) sea `requiere_excepcion` puede pedir permiso.
 * - Una sola solicitud por intento: el intento pasa de `bloqueado` a
 *   `en_excepcion` en una operación comparar-y-cambiar y quien pierde la
 *   carrera no inserta; la restricción única de la tabla es la segunda red.
 * - El motivo de la persona es texto no confiable: se sanea y se guarda como
 *   dato. Monto, comercio y motivos salen del intento y del motor.
 */
import 'server-only';
import { z } from 'zod';
import { registrar } from '@/datos/auditoria';
import type { ClienteAdmin } from '@/datos/admin';
import { actualizarIntento, intentoPorId, nombreDeDueno, type Intento } from '@/datos/intentos';
import { estadoDeLlave, evaluarConRegistro, llavePorId, reglasDe, type Llave } from '@/datos/llaves';
import { insertarSolicitud, solicitudPorIntento, type Solicitud } from '@/datos/solicitudes';
import type { Json } from '@/datos/tipos-db';
import { nombreParaMostrar } from '@/dominio/nombre-comercio';
import type { Decision, EstadoLlave, Reglas } from '@/dominio/tipos';
import { redactarBorrador } from '@/ia/borrador';
import { validarBorrador } from '@/ia/guardia';
// Dependencia desde src/telegram: el contador del tope de IA (S-124) vive allí; se usa tal cual.
import { reservarLlamadaIa } from '@/telegram/tope-ia';
import { verificacionActiva } from '@/verificacion/interruptor';
import {
  armarBorradorPlantilla,
  calcularExceso,
  type Borrador,
  type ContextoSolicitud,
} from './borrador-plantilla';

export const MAX_MOTIVO_PERSONA = 300;
/** Tope de lo que se procesa de un texto entrante (Telegram permite 4.096). */
const MAX_ENTRADA = 4096;

/**
 * Sanea el motivo escrito por la persona: normaliza, cambia caracteres de
 * control, de formato (ancho cero, bidi), separadores de línea y saltos por un
 * espacio, junta espacios, recorta y limita a 300 puntos de código. `null` si
 * no queda nada. Nunca se interpreta como instrucción: solo se guarda y se muestra.
 */
export function limpiarMotivoPersona(texto: string | null | undefined): string | null {
  if (typeof texto !== 'string') return null;
  const limpio = Array.from(texto.slice(0, MAX_ENTRADA * 2).normalize('NFC'))
    .slice(0, MAX_ENTRADA)
    .join('')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}\p{Co}\p{Cn}]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  const recortado = Array.from(limpio).slice(0, MAX_MOTIVO_PERSONA).join('').trim();
  return recortado.length > 0 ? recortado : null;
}

type DepsDatos = Pick<{ db: ClienteAdmin; ahora: () => Date }, 'db' | 'ahora'>;

function log(mensaje: string): void {
  console.error(mensaje);
}

export type Evaluacion =
  | { tipo: 'requiere_excepcion'; llave: Llave; reglas: Reglas; estado: EstadoLlave; decision: Extract<Decision, { tipo: 'requiere_excepcion' }> }
  | { tipo: 'permitido' }
  | { tipo: 'bloqueado' };

/** Vuelve a evaluar el intento con la llave, las reglas y el estado de ahora. */
export async function reevaluar(intento: Intento, llaveChat: Llave, deps: DepsDatos): Promise<Evaluacion> {
  const depsLlaves = { cliente: () => deps.db, log };
  const llave = (await llavePorId(llaveChat.id, depsLlaves)) ?? llaveChat;
  if (llave.estado !== 'activa') return { tipo: 'bloqueado' };
  const reglas = reglasDe(llave);
  const estado = await estadoDeLlave(llave.id, deps.ahora(), depsLlaves);
  const decision = evaluarConRegistro(
    reglas,
    estado,
    { montoCop: intento.monto_cop, categoria: intento.categoria, comercioLlave: intento.comercio_llave },
    undefined,
    log,
  );
  if (decision.tipo === 'requiere_excepcion') return { tipo: 'requiere_excepcion', llave, reglas, estado, decision };
  return decision.tipo === 'permitido' ? { tipo: 'permitido' } : { tipo: 'bloqueado' };
}

const BorradorZ = z.object({
  resumen: z.string().min(1),
  opciones: z.object({
    unaVez: z.string().min(1),
    subirLimite: z.string().min(1).nullable(),
    rechazar: z.string().min(1),
  }),
});

export type Redactar = (ctx: ContextoSolicitud) => Promise<{ borrador: Borrador; origen: 'ia' | 'plantilla' }>;

/** Tiempo máximo que la creación espera a la IA; pasado esto se usa la plantilla. */
export const ESPERA_IA_MS = 8000;

/**
 * Redacción por defecto (S-125): Claude redacta y la guardia valida; si la IA
 * no llega, falla o el texto no pasa, plantilla. Nunca lanza. El motivo del
 * rechazo se registra sin el texto del modelo.
 */
export async function redactarPorDefecto(
  ctx: ContextoSolicitud,
  deps: {
    redactarBorrador: (ctx: ContextoSolicitud) => Promise<Borrador | null>;
    /** Cuenta la llamada en el tope diario de IA de la llave; `false` si está agotado o el conteo falló. */
    reservar: () => Promise<boolean>;
    esperaMs?: number;
  },
): Promise<{ borrador: Borrador; origen: 'ia' | 'plantilla' }> {
  const plantilla = { borrador: armarBorradorPlantilla(ctx), origen: 'plantilla' as const };
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  try {
    // Falla cerrado: sin tope disponible no se llama al modelo.
    if (!(await deps.reservar())) {
      console.warn('[excepciones] tope diario de IA agotado o sin conteo; se usa la plantilla');
      return plantilla;
    }
    const limite = new Promise<null>((resolver) => {
      temporizador = setTimeout(() => resolver(null), deps.esperaMs ?? ESPERA_IA_MS);
    });
    const propuesto = await Promise.race([deps.redactarBorrador(ctx), limite]);
    if (!propuesto) {
      console.warn('[excepciones] sin borrador de la IA; se usa la plantilla');
      return plantilla;
    }
    const valido = BorradorZ.safeParse(propuesto);
    if (!valido.success) {
      console.warn('[excepciones] borrador de la IA fuera de esquema; se usa la plantilla');
      return plantilla;
    }
    const revision = validarBorrador(valido.data, ctx);
    if (!revision.ok) {
      console.warn(`[excepciones] borrador de la IA rechazado por la guardia (${revision.motivo}); se usa la plantilla`);
      return plantilla;
    }
    return { borrador: valido.data, origen: 'ia' };
  } catch {
    console.warn('[excepciones] la redacción con IA falló; se usa la plantilla');
    return plantilla;
  } finally {
    clearTimeout(temporizador);
  }
}

export interface EntradaCrearSolicitud {
  /** Intento del botón; se vuelve a leer por id y por llave antes de usarlo. */
  intento: Pick<Intento, 'id'>;
  /** Llave del chat que tocó el botón (`ctx.llave`). */
  llave: Llave;
  /** Texto de la persona, SIN sanear; se sanea aquí. `null` si lo envió sin motivo. */
  motivoPersona: string | null;
  /** Por defecto, `redactarPorDefecto` (IA con guardia y, si no, la plantilla). */
  redactar?: Redactar;
}

export type ResultadoCrearSolicitud =
  | { tipo: 'creada'; solicitud: Solicitud; dueno: string }
  | { tipo: 'ya_existe'; dueno: string }
  | { tipo: 'boton_invalido' }
  | { tipo: 'no_se_puede' }
  | { tipo: 'ya_cabe' };

export async function nombreDuenoDe(db: ClienteAdmin, llave: Llave): Promise<string> {
  return (await nombreDeDueno(db, llave.dueno_id)) ?? 'quien te dio la llave';
}

export async function crearSolicitud(entrada: EntradaCrearSolicitud, deps: DepsDatos): Promise<ResultadoCrearSolicitud> {
  const { llave } = entrada;
  const intento = await intentoPorId(deps.db, entrada.intento.id, llave.id);
  if (!intento) return { tipo: 'boton_invalido' };
  const dueno = await nombreDuenoDe(deps.db, llave);

  const previa = await solicitudPorIntento(deps.db, intento.id, llave.id);
  if (previa) return previa.estado === 'pendiente' ? { tipo: 'ya_existe', dueno } : { tipo: 'boton_invalido' };
  if (intento.estado !== 'bloqueado') return { tipo: 'boton_invalido' };

  const evaluacion = await reevaluar(intento, llave, deps);
  if (evaluacion.tipo === 'bloqueado') return { tipo: 'no_se_puede' };
  if (evaluacion.tipo === 'permitido') return { tipo: 'ya_cabe' };
  const { decision, reglas, estado } = evaluacion;

  const motivoPersona = limpiarMotivoPersona(entrada.motivoPersona);
  // Comercio y ciudad del QR (suelen venir en MAYÚSCULAS) con el mismo formato
  // que el panel, solo para redactar el texto; el intento guarda el dato tal cual.
  // Solo con el interruptor encendido (regla del 28-nov: apagado, todo igual).
  const presentar = verificacionActiva() ? nombreParaMostrar : (s: string) => s;
  const base = {
    nombrePersona: evaluacion.llave.nombre,
    nombreDueno: dueno,
    comercio: presentar(intento.comercio_nombre),
    ciudad: presentar(intento.comercio_ciudad),
    categoria: intento.categoria,
    montoCop: intento.monto_cop,
    motivos: decision.motivos,
    gastadoPeriodoCop: estado.gastadoPeriodoCop,
    cupoCop: reglas.cupoCop,
    topePagoCop: reglas.topePagoCop,
    periodo: reglas.periodo,
    comercioNuevo: decision.avisos.includes('comercio_nuevo'),
    motivoPersona,
  };
  const contexto: ContextoSolicitud = { ...base, excesoCop: calcularExceso(base) };

  let redactado: { borrador: Borrador; origen: 'ia' | 'plantilla' };
  try {
    const redactar: Redactar =
      entrada.redactar ??
      ((c) =>
        redactarPorDefecto(c, {
          redactarBorrador,
          // Cuenta en el tope diario de la llave (S-124) antes de llamar al modelo.
          reservar: () => reservarLlamadaIa(evaluacion.llave, { db: deps.db, ahora: deps.ahora }),
        }));
    const r = await redactar(contexto);
    const valido = r ? BorradorZ.safeParse(r.borrador) : null;
    redactado =
      r && valido?.success && (r.origen === 'ia' || r.origen === 'plantilla')
        ? { borrador: valido.data, origen: r.origen }
        : { borrador: armarBorradorPlantilla(contexto), origen: 'plantilla' };
  } catch {
    log('[excepciones] la redacción falló; se usa la plantilla');
    redactado = { borrador: armarBorradorPlantilla(contexto), origen: 'plantilla' };
  }

  // Comparar y cambiar: solo una llamada concurrente pasa de `bloqueado` a `en_excepcion`.
  const tomado = await actualizarIntento(deps.db, intento.id, { estado: 'en_excepcion' }, ['bloqueado']);
  if (!tomado) {
    const otra = await solicitudPorIntento(deps.db, intento.id, llave.id);
    return otra?.estado === 'pendiente' ? { tipo: 'ya_existe', dueno } : { tipo: 'boton_invalido' };
  }

  let solicitud: Solicitud | 'duplicada';
  try {
    solicitud = await insertarSolicitud(deps.db, {
      duenoId: intento.dueno_id,
      llaveId: intento.llave_id,
      intentoId: intento.id,
      motivos: decision.motivos,
      motivoPersona,
      borrador: redactado.borrador as unknown as Json,
      origen: redactado.origen,
    });
  } catch (e) {
    // Sin solicitud no debe quedar el intento en excepción: se devuelve a `bloqueado`.
    await actualizarIntento(deps.db, intento.id, { estado: 'bloqueado' }, ['en_excepcion']);
    throw e;
  }
  if (solicitud === 'duplicada') return { tipo: 'ya_existe', dueno };

  await registrar(
    {
      duenoId: intento.dueno_id,
      llaveId: intento.llave_id,
      actor: 'persona',
      evento: 'excepcion_pedida',
      datos: {
        intentoId: intento.id,
        solicitudId: solicitud.id,
        montoCop: intento.monto_cop,
        motivos: decision.motivos,
        conMotivoPersona: motivoPersona !== null,
        origenBorrador: redactado.origen,
      },
    },
    { cliente: () => deps.db, log },
  );

  return { tipo: 'creada', solicitud, dueno };
}
