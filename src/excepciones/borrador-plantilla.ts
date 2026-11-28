/**
 * Borrador de plantilla de la solicitud de excepción (S-117). Función pura:
 * cada cifra del resumen sale de `ContextoSolicitud`, nunca de un modelo ni de
 * texto de la persona. El motivo de la persona se cita como dato entre « y »
 * (sin esos caracteres dentro). S-125 puede reemplazar la redacción, no las cifras.
 */
import { formatoCop } from '@/dominio/dinero';
import type { Borrador, ContextoSolicitud } from '@/dominio/solicitud-excepcion';
import type { MotivoExcepcion } from '@/dominio/tipos';
import { nombreCategoria } from '@/telegram/plantillas/pago';

export type { Borrador, ContextoSolicitud } from '@/dominio/solicitud-excepcion';

type DatosExceso = Pick<
  ContextoSolicitud,
  'motivos' | 'montoCop' | 'topePagoCop' | 'gastadoPeriodoCop' | 'cupoCop'
>;

function excesoCupo(c: DatosExceso): number {
  return Math.max(0, c.gastadoPeriodoCop + c.montoCop - c.cupoCop);
}

/** Exceso sobre el tope o el cupo (el tope manda), o 0 si ningún motivo es de monto. */
export function calcularExceso(c: DatosExceso): number {
  if (c.motivos.includes('supera_tope')) return Math.max(0, c.montoCop - c.topePagoCop);
  if (c.motivos.includes('supera_cupo')) return excesoCupo(c);
  return 0;
}

function lineaMotivo(m: MotivoExcepcion, c: ContextoSolicitud): string {
  switch (m) {
    case 'supera_tope':
      return `Supera su tope por pago de ${formatoCop(c.topePagoCop)} en ${formatoCop(c.excesoCop)}.`;
    case 'supera_cupo': {
      // Si el tope ya usó `excesoCop`, el del cupo se calcula aparte.
      const exceso = c.motivos.includes('supera_tope') ? excesoCupo(c) : c.excesoCop;
      return `Supera su cupo de ${formatoCop(c.cupoCop)} en ${formatoCop(exceso)}.`;
    }
    case 'categoria_no_permitida':
      return `La categoría ${nombreCategoria(c.categoria)} no está entre las permitidas de su llave.`;
    case 'sin_categoria':
      return 'No se pudo saber qué tipo de comercio es.';
    case 'max_pagos_dia':
      return 'Ya hizo los pagos que permite su llave hoy.';
  }
}

function citar(texto: string): string {
  return texto.replaceAll('«', '').replaceAll('»', '');
}

export function armarBorradorPlantilla(c: ContextoSolicitud): Borrador {
  const cuando = c.periodo === 'semanal' ? 'esta semana' : 'este mes';
  const partes = [
    `${c.nombrePersona} quiere pagar ${formatoCop(c.montoCop)} en ${c.comercio} (${c.ciudad}, ${nombreCategoria(c.categoria)}).`,
    ...c.motivos.map((m) => lineaMotivo(m, c)),
    `Lleva ${formatoCop(c.gastadoPeriodoCop)} de ${formatoCop(c.cupoCop)} ${cuando}.`,
  ];
  if (c.comercioNuevo) partes.push('Es un comercio nuevo.');
  if (c.motivoPersona !== null && c.motivoPersona.length > 0) partes.push(`Dice: «${citar(c.motivoPersona)}».`);

  // Un solo valor no puede ser tope y cupo a la vez: con ambos motivos no hay opción de subir (S-142).
  const porTope = c.motivos.includes('supera_tope');
  const porCupo = c.motivos.includes('supera_cupo');
  let subirLimite: string | null = null;
  if (porTope && !porCupo) {
    subirLimite = `Sube el tope por pago a ${formatoCop(c.montoCop)} o más; aplica a los próximos pagos.`;
  } else if (porCupo && !porTope) {
    const nombrePeriodo = c.periodo === 'semanal' ? 'semanal' : 'mensual';
    const queda = c.periodo === 'semanal' ? 'de la semana' : 'del mes';
    subirLimite = `Sube el cupo ${nombrePeriodo} a ${formatoCop(c.gastadoPeriodoCop + c.montoCop)} o más; aplica a lo que queda ${queda}.`;
  }
  return {
    resumen: partes.join(' '),
    opciones: {
      unaVez: 'Se paga solo este pago; las reglas no cambian.',
      subirLimite,
      rechazar: `No se paga; ${c.nombrePersona} recibe el aviso.`,
    },
  };
}
