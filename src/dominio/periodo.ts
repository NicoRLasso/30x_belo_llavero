import type { Periodo } from "./tipos";

// Hora de Colombia: UTC-5 fijo, sin horario de verano. La misma definición
// la usa S-106 en SQL.
const OFFSET_HORAS = 5;

function aLocal(ahora: Date): Date {
  return new Date(ahora.getTime() - OFFSET_HORAS * 3_600_000);
}

function medianocheLocal(anio: number, mes: number, dia: number): Date {
  return new Date(Date.UTC(anio, mes, dia, OFFSET_HORAS));
}

/** Mensual: día 1 a las 00:00; semanal: lunes 00:00 (hora de Colombia). */
export function inicioPeriodo(periodo: Periodo, ahora: Date): Date {
  const l = aLocal(ahora);
  const anio = l.getUTCFullYear();
  const mes = l.getUTCMonth();
  if (periodo === "mensual") return medianocheLocal(anio, mes, 1);
  const diasDesdeLunes = (l.getUTCDay() + 6) % 7;
  return medianocheLocal(anio, mes, l.getUTCDate() - diasDesdeLunes);
}

/** Hoy a las 00:00 hora de Colombia. */
export function inicioDia(ahora: Date): Date {
  const l = aLocal(ahora);
  return medianocheLocal(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate());
}
