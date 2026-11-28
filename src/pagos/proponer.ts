/**
 * Propuesta de pago desde el texto de un QR (S-114). Lee el QR, aplica las
 * reglas de la llave, cotiza y responde con la propuesta, el aviso de permiso
 * o el bloqueo. PROPONE, NO PAGA: aquí no se llama a ninguna función de pago;
 * quien paga es S-115, con la clave de idempotencia que deriva el servidor.
 *
 * Seguridad: el texto del QR es entrada no confiable. Solo se usan los campos
 * que devuelve `leerQrBreB` (ya saneados); la categoría sale del MCC; la
 * llave sale del chat (`llave`), nunca del contenido del mensaje; el texto de
 * la persona se guarda para auditoría y no cambia el monto ni la decisión.
 */
import 'server-only';
import { z } from 'zod';
import { obtenerBelo } from '@/belo';
import { ErrorBelo, type BeloGateway, type Swap } from '@/belo/gateway';
import { registrar } from '@/datos/auditoria';
import { ErrorPagosQr, qrYaPagado } from '@/datos/pagos-qr';
import type { ClienteAdmin } from '@/datos/admin';
import {
  actualizarIntento,
  cancelarPendientes,
  crearIntento,
  nombreDeDueno,
  type Intento,
} from '@/datos/intentos';
import { estadoDeLlave, evaluarConRegistro, reglasDe, type Llave } from '@/datos/llaves';
import { categoriaDeMcc } from '@/dominio/categorias';
import { MAX_MONTO_TRANSACCION_COP } from '@/dominio/reglas';
import type { Categoria, Decision } from '@/dominio/tipos';
import type { compararConQr } from '@/ia';
import { leerQrBreB, type QrBreB } from '@/qr/brebe';
import type { Boton } from '@/telegram/cliente';
import { datosBoton, PREFIJOS_CALLBACK, type TelegramTolerante } from '@/telegram/contexto';
import { conversaciones } from '@/telegram/conversacion';
import { esperarIa, reservarLlamadaIa } from '@/telegram/tope-ia';
import {
  mensajeBloqueado,
  mensajeErrorQr,
  mensajeLlaveCongelada,
  mensajeRequiereExcepcion,
  MENSAJE_PIDE_MONTO,
  MENSAJE_PROPUESTA_REEMPLAZADA,
  MENSAJE_QR_YA_PAGADO_AL_LEER,
  MENSAJE_SIN_COTIZACION,
  propuesta,
  textoMotivoBloqueo,
  lineaNoCoincide,
  type DatosComercio,
} from '@/telegram/plantillas/pago';

export interface DepsProponer {
  telegram: TelegramTolerante;
  ahora: () => Date;
  db: ClienteAdmin;
  /** Gateway de Belo; por defecto el del servidor. Solo se usa `swaps.cotizar`. */
  belo?: Pick<BeloGateway, 'swaps'>;
  /** Comparador de IA (S-124). Sin él no hay aviso de no coincidencia. */
  ia?: { compararConQr: typeof compararConQr };
}

type Comparacion = Awaited<ReturnType<typeof compararConQr>>;

/**
 * Arranca la comparación texto-QR si hay texto de la persona, IA y cupo diario.
 * Nunca lanza ni espera más del tiempo límite; `null` = sin aviso. Al modelo solo
 * le llegan el texto, el nombre del comercio saneado y la categoría del QR.
 */
function iniciarComparacion(
  entrada: EntradaProponer,
  deps: DepsProponer,
  qr: QrBreB,
  categoriaQr: Categoria,
): Promise<Comparacion> {
  const texto = entrada.textoPersona?.trim();
  const ia = deps.ia;
  if (!texto || !ia) return Promise.resolve(null);
  return esperarIa(
    (async () => {
      if (!(await reservarLlamadaIa(entrada.llave, { db: deps.db, ahora: deps.ahora }))) return null;
      return ia.compararConQr({ texto, comercio: qr.nombreComercio, categoriaQr });
    })(),
  );
}

export interface EntradaProponer {
  chatId: number;
  /** Llave resuelta por el chat (`ctx.llave`), nunca por algo del mensaje. */
  llave: Llave;
  cadena: string;
  /** Pie de foto o texto que acompaña al QR; se guarda recortado a 300 caracteres. */
  textoPersona: string | null;
  /** Monto que escribió la persona; solo se usa si el QR no trae monto. */
  montoCop?: number;
}

export type ResultadoProponer =
  | { tipo: 'error_qr' }
  | { tipo: 'llave_congelada' }
  | { tipo: 'pide_monto' }
  | { tipo: 'qr_ya_pagado' }
  | { tipo: 'sin_cotizacion' }
  | { tipo: 'propuesto' | 'requiere_excepcion' | 'bloqueado'; intentoId: string };

/** Contexto de la conversación `esperando_monto`: la cadena del QR y el texto que la acompañaba. */
export const ContextoMonto = z.object({
  cadena: z.string(),
  textoPersona: z.string().nullable(),
  /** Veces que ya se escribió un monto inválido. */
  fallos: z.number().int().min(0).default(0),
});

/** `montoEscrito`: el QR no traía valor y lo escribió la persona. */
function datosComercio(qr: QrBreB, montoCop: number, montoEscrito: boolean): DatosComercio {
  return {
    montoEscrito,
    nombre: qr.nombreComercio,
    ciudad: qr.ciudad,
    llave: qr.llaveComercio,
    categoria: categoriaDeMcc(qr.mcc),
    montoCop,
  };
}

async function yaPagadoPorLlave(deps: DepsProponer, llaveId: string, trxid: string): Promise<boolean> {
  try {
    return await qrYaPagado(deps.db, llaveId, trxid);
  } catch (e) {
    console.error(`[proponer] no se pudo comprobar si el QR ya se pagó: ${e instanceof ErrorPagosQr ? e.codigo : 'error'}`);
    return false;
  }
}

export async function proponerDesdeCadena(entrada: EntradaProponer, deps: DepsProponer): Promise<ResultadoProponer> {
  const { chatId, llave, textoPersona } = entrada;
  const enviar = (texto: string, botones?: Boton[][]) => deps.telegram.enviar(chatId, texto, botones);

  // 1. Leer el QR. El lector no recorta: se recorta aquí.
  const lectura = leerQrBreB(entrada.cadena.trim());
  if (!lectura.ok) {
    await enviar(mensajeErrorQr(lectura.error));
    return { tipo: 'error_qr' };
  }
  const qr = lectura.qr;
  const dueno = (await nombreDeDueno(deps.db, llave.dueno_id)) ?? 'quien te dio la llave';

  // 2. Llave congelada: antes de cotizar y sin crear nada.
  if (llave.estado === 'congelada') {
    await enviar(mensajeLlaveCongelada(dueno));
    return { tipo: 'llave_congelada' };
  }

  // 3a. QR dinámico que esta llave ya pagó: se avisa al leerlo, no al tocar Pagar. Es solo un
  // aviso (la función de pago atómica sigue rechazando el doble pago): si la lectura falla, se sigue.
  if (qr.trxid !== null && (await yaPagadoPorLlave(deps, llave.id, qr.trxid))) {
    await enviar(MENSAJE_QR_YA_PAGADO_AL_LEER);
    return { tipo: 'qr_ya_pagado' };
  }

  // 3. QR sin monto: pedirlo. Un monto escrito por la persona solo vale si el QR no trae uno.
  let montoCop = qr.montoCop;
  if (montoCop === null) {
    if (entrada.montoCop === undefined) {
      await conversaciones(deps).fijar(chatId, 'esperando_monto', { cadena: entrada.cadena.trim(), textoPersona, fallos: 0 });
      await enviar(MENSAJE_PIDE_MONTO);
      return { tipo: 'pide_monto' };
    }
    montoCop = entrada.montoCop;
  }
  if (!Number.isSafeInteger(montoCop) || montoCop <= 0 || montoCop > MAX_MONTO_TRANSACCION_COP) {
    // Los manejadores validan antes; esto protege contra un monto fuera de rango.
    await enviar(textoMotivoBloqueo('monto_invalido', dueno));
    return { tipo: 'error_qr' };
  }

  // 4. Categoría por MCC, estado fresco de la llave y reglas.
  const comercio = datosComercio(qr, montoCop, qr.montoCop === null);
  const log = (m: string) => console.error(m);
  const estado = await estadoDeLlave(llave.id, deps.ahora(), { cliente: () => deps.db, log });
  const reglas = reglasDe(llave);
  const decision: Decision = evaluarConRegistro(
    reglas,
    estado,
    { montoCop, categoria: comercio.categoria, comercioLlave: qr.llaveComercio },
    undefined,
    log,
  );

  // Aviso de no coincidencia (S-124): en paralelo con la cotización, con el mismo tiempo límite.
  const comparacion = iniciarComparacion(entrada, deps, qr, comercio.categoria);

  // 5 y 6. Cotizar solo si está permitido; guardar el intento; responder.
  let swap: Swap | null = null;
  if (decision.tipo === 'permitido') {
    try {
      swap = await (deps.belo ?? obtenerBelo()).swaps.cotizar({
        duenoId: llave.dueno_id,
        llaveId: llave.id,
        montoCop,
      });
    } catch (e) {
      if (!(e instanceof ErrorBelo)) throw e;
      console.error(`[proponer] no se pudo cotizar: ${e.codigo}`);
      await enviar(MENSAJE_SIN_COTIZACION);
      return { tipo: 'sin_cotizacion' };
    }
  }

  const intento: Intento = await crearIntento(deps.db, {
    duenoId: llave.dueno_id,
    llaveId: llave.id,
    qr: { ...qr, montoCop },
    comercioLlave: qr.llaveComercio,
    comercioNombre: qr.nombreComercio,
    comercioCiudad: qr.ciudad,
    mcc: qr.mcc,
    categoria: comercio.categoria,
    montoCop,
    qrTrxid: qr.trxid,
    // Marca sin migración (como `recotizado`): la recotización la lee para mostrar el valor resaltado.
    decision: comercio.montoEscrito ? { ...decision, montoEscrito: true } : decision,
    swapId: swap?.id ?? null,
    estado: decision.tipo === 'permitido' ? 'propuesto' : 'bloqueado',
    textoPersona,
  });

  // Un QR nuevo reemplaza a los anteriores sin pagar: sus botones viejos dejan de servir.
  for (const viejo of await cancelarPendientes(deps.db, llave.id, intento.id)) {
    if (viejo.telegramMessageId !== null) {
      await deps.telegram.editar(chatId, viejo.telegramMessageId, MENSAJE_PROPUESTA_REEMPLAZADA);
    }
  }

  let texto: string;
  let botones: Boton[][] | undefined;
  let tipo: 'propuesto' | 'requiere_excepcion' | 'bloqueado';
  if (decision.tipo === 'permitido' && swap) {
    tipo = 'propuesto';
    texto = propuesta({ comercio, dueno, avisos: decision.avisos });
    botones = [
      [
        { texto: 'Pagar', datos: datosBoton(PREFIJOS_CALLBACK.pagar, intento.id) },
        { texto: 'Cancelar', datos: datosBoton(PREFIJOS_CALLBACK.cancelar, intento.id) },
      ],
    ];
  } else if (decision.tipo === 'requiere_excepcion') {
    tipo = 'requiere_excepcion';
    texto = mensajeRequiereExcepcion({
      comercio,
      motivos: decision.motivos,
      avisos: decision.avisos,
      contexto: {
        topePagoCop: reglas.topePagoCop,
        cupoRestanteCop: decision.cupoRestanteCop,
        categoria: comercio.categoria,
        maxPagosDia: reglas.maxPagosDia,
      },
    });
    botones = [
      [{ texto: `Pedirle permiso a ${dueno}`, datos: datosBoton(PREFIJOS_CALLBACK.permiso, intento.id) }],
      [{ texto: 'Cancelar', datos: datosBoton(PREFIJOS_CALLBACK.cancelar, intento.id) }],
    ];
  } else {
    tipo = 'bloqueado';
    texto = mensajeBloqueado({
      comercio,
      motivos: decision.tipo === 'bloqueado' ? decision.motivos : ['datos_invalidos'],
      dueno,
    });
  }

  // El aviso nunca cambia la decisión: solo añade una línea al principio.
  const cmp = await comparacion;
  if (cmp?.coincide === 'no') {
    texto = `${lineaNoCoincide({ categoriaMencionada: cmp.categoriaMencionada, comercio: qr.nombreComercio, categoriaQr: comercio.categoria })}\n${texto}`;
  }

  const enviado = await enviar(texto, botones);
  if (enviado) await actualizarIntento(deps.db, intento.id, { telegramMessageId: enviado.messageId });

  // 7. Auditoría (nunca lanza).
  const depsAud = { cliente: () => deps.db, log };
  const datos = { intentoId: intento.id, montoCop, categoria: comercio.categoria, decision };
  await registrar(
    {
      duenoId: llave.dueno_id,
      llaveId: llave.id,
      actor: 'sistema',
      evento: tipo === 'propuesto' ? 'pago_propuesto' : 'pago_bloqueado',
      datos,
    },
    depsAud,
  );
  if (cmp?.coincide === 'no') {
    await registrar(
      {
        duenoId: llave.dueno_id,
        llaveId: llave.id,
        actor: 'ia',
        evento: 'ia_aviso_no_coincide',
        datos: { intentoId: intento.id, categoriaQr: comercio.categoria, categoriaMencionada: cmp.categoriaMencionada },
      },
      depsAud,
    );
  }
  if (decision.tipo !== 'bloqueado' && decision.avisos.includes('comercio_nuevo')) {
    await registrar(
      {
        duenoId: llave.dueno_id,
        llaveId: llave.id,
        actor: 'sistema',
        evento: 'comercio_nuevo',
        datos: { intentoId: intento.id, comercioLlave: qr.llaveComercio },
      },
      depsAud,
    );
  }

  return { tipo, intentoId: intento.id };
}
