import type {
  Aviso,
  Decision,
  EstadoLlave,
  MotivoExcepcion,
  PagoPropuesto,
  Reglas,
} from "./tipos";

// Límite por transacción Bre-B (técnico §1), marcado [S]: dato por confirmar.
export const MAX_MONTO_TRANSACCION_COP = 12_110_000;

function esEnteroNoNegativo(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}

// Falla cerrado: cualquier dato corrupto de reglas o estado bloquea.
function datosValidos(reglas: Reglas, estado: EstadoLlave): boolean {
  return (
    esEnteroNoNegativo(reglas.cupoCop) &&
    esEnteroNoNegativo(reglas.topePagoCop) &&
    esEnteroNoNegativo(reglas.maxPagosDia) &&
    reglas.maxPagosDia >= 1 &&
    Array.isArray(reglas.categorias) &&
    esEnteroNoNegativo(estado.gastadoPeriodoCop) &&
    esEnteroNoNegativo(estado.pagosHoy) &&
    Array.isArray(estado.comerciosPagados)
  );
}

/**
 * Decide si un pago está permitido, requiere excepción o está bloqueado.
 * Función pura. Los pasos 1 y 2 (llave no activa, monto inválido) nunca se
 * saltan, ni siquiera con `excepcionAprobada`.
 */
export function evaluar(
  reglas: Reglas,
  estado: EstadoLlave,
  pago: PagoPropuesto,
  opciones?: { excepcionAprobada?: boolean },
): Decision {
  const invalido: Decision = { tipo: "bloqueado", motivos: ["datos_invalidos"] };
  const esObjeto = (x: unknown): boolean =>
    typeof x === "object" && x !== null && !Array.isArray(x);
  // Nunca lanza: ante cualquier entrada absurda o error inesperado, bloquea.
  try {
    if (!esObjeto(reglas) || !esObjeto(estado) || !esObjeto(pago)) return invalido;
    if (opciones !== undefined && !esObjeto(opciones)) return invalido;
    return evaluarInterno(reglas, estado, pago, opciones);
  } catch {
    return invalido;
  }
}

function evaluarInterno(
  reglas: Reglas,
  estado: EstadoLlave,
  pago: PagoPropuesto,
  opciones?: { excepcionAprobada?: boolean },
): Decision {
  // 0. Datos corruptos: bloquea siempre, también con excepción aprobada
  if (!datosValidos(reglas, estado)) {
    return { tipo: "bloqueado", motivos: ["datos_invalidos"] };
  }

  // 1. Estado de la llave
  if (estado.estado === "congelada") {
    return { tipo: "bloqueado", motivos: ["llave_congelada"] };
  }
  if (estado.estado !== "activa") {
    return { tipo: "bloqueado", motivos: ["llave_no_activa"] };
  }

  // 2. Monto válido
  const { montoCop } = pago;
  if (
    !Number.isInteger(montoCop) ||
    montoCop <= 0 ||
    montoCop > MAX_MONTO_TRANSACCION_COP
  ) {
    return { tipo: "bloqueado", motivos: ["monto_invalido"] };
  }

  const avisos: Aviso[] = estado.comerciosPagados.includes(pago.comercioLlave)
    ? []
    : ["comercio_nuevo"];

  // 3. Excepción aprobada: se saltan los pasos 4 a 8
  if (opciones?.excepcionAprobada === true) {
    return {
      tipo: "permitido",
      avisos,
      cupoRestanteDespuesCop: Math.max(
        0,
        reglas.cupoCop - estado.gastadoPeriodoCop - montoCop,
      ),
    };
  }

  // 4 a 8, en este orden
  const motivos: MotivoExcepcion[] = [];
  if (pago.categoria === "sin_categoria") motivos.push("sin_categoria");
  if (!reglas.categorias.includes(pago.categoria)) {
    motivos.push("categoria_no_permitida");
  }
  if (montoCop > reglas.topePagoCop) motivos.push("supera_tope");
  if (estado.gastadoPeriodoCop + montoCop > reglas.cupoCop) {
    motivos.push("supera_cupo");
  }
  if (estado.pagosHoy >= reglas.maxPagosDia) motivos.push("max_pagos_dia");

  // 9
  if (motivos.length > 0) {
    return {
      tipo: "requiere_excepcion",
      motivos,
      avisos,
      cupoRestanteCop: Math.max(0, reglas.cupoCop - estado.gastadoPeriodoCop),
    };
  }
  return {
    tipo: "permitido",
    avisos,
    cupoRestanteDespuesCop: reglas.cupoCop - estado.gastadoPeriodoCop - montoCop,
  };
}
