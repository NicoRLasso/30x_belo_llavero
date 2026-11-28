/** Fechas del panel en hora de Colombia, con meses abreviados fijos ("3 nov"). */
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] as const;

const PARTES = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Bogota",
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: false,
});

function partes(iso: string): { dia: number; mes: string; hora: number; minuto: string } | null {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return null;
  const p = Object.fromEntries(PARTES.formatToParts(fecha).map((x) => [x.type, x.value]));
  const mes = MESES[Number(p.month) - 1];
  if (!mes) return null;
  return { dia: Number(p.day), mes, hora: Number(p.hour) % 24, minuto: p.minute ?? "00" };
}

/** "2026-11-03T15:00:00Z" -> "3 nov". */
export function fechaCorta(iso: string): string {
  const p = partes(iso);
  return p ? `${p.dia} ${p.mes}` : "";
}

/** "2026-11-03T15:00:00Z" -> "3 nov, 10:00 a. m." */
export function fechaHora(iso: string): string {
  const p = partes(iso);
  if (!p) return "";
  const sufijo = p.hora >= 12 ? "p. m." : "a. m.";
  const h12 = p.hora % 12 === 0 ? 12 : p.hora % 12;
  return `${p.dia} ${p.mes}, ${h12}:${p.minuto} ${sufijo}`;
}
