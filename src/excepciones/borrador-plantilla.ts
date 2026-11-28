/**
 * Borrador de plantilla de la solicitud de excepción (S-117). Función pura:
 * cada cifra del resumen sale de `ContextoSolicitud`, nunca de un modelo ni de
 * texto de la persona. El motivo de la persona se cita como dato entre « y »
 * (sin esos caracteres dentro). S-125 puede reemplazar la redacción, no las cifras.
 */
import { formatoCop } from '@/dominio/dinero';
import type { Categoria, MotivoExcepcion, Periodo } from '@/dominio/tipos';
import { nombreCategoria } from '@/telegram/plantillas/pago';

export interface ContextoSolicitud {
  nombrePersona: string;
  nombreDueno: string;
  comercio: string;
  ciudad: string;
  categoria: Categoria;
  montoCop: number;
  motivos: MotivoExcepcion[];
  gastadoPeriodoCop: number;
  cupoCop: number;
  topePagoCop: number;
  periodo: Periodo;
  comercioNuevo: boolean;
  motivoPersona: string | null;
  /** monto − tope (o gastado + monto − cupo), calculado por el código; 0 si no aplica. */
  excesoCop: number;
}

export interface Borrador {
  resumen: string;
  opciones: { unaVez: string; subirLimite: string | null; rechazar: string };
}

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

  const subible = c.motivos.includes('supera_tope') || c.motivos.includes('supera_cupo');
  return {
    resumen: partes.join(' '),
    opciones: {
      unaVez: 'Se paga solo este pago; las reglas no cambian.',
      subirLimite: subible
        ? `Sube el tope por pago a ${formatoCop(c.montoCop)} o más; aplica a los próximos pagos.`
        : null,
      rechazar: `No se paga; ${c.nombrePersona} recibe el aviso.`,
    },
  };
}
