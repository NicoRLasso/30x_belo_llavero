/**
 * Textos del menú (S-116). Texto plano, sin `parse_mode`. Toda cifra llega ya
 * calculada por el dominio y se formatea aquí con `formatoCop`; nada se redacta
 * con IA. Ningún texto incluye el saldo del dueño.
 */
import { formatoCop } from "@/dominio/dinero";
import type { Categoria, Periodo } from "@/dominio/tipos";

export const OPCIONES_MENU = ["cupo", "pagos", "ayuda"] as const;
export type OpcionMenu = (typeof OPCIONES_MENU)[number];

export const TEXTO_MENU = "Elige una opción:";
export const TEXTO_NO_ENTENDI = "No te entendí bien. Elige una opción:";
export const MENSAJE_SIN_PAGOS = "Todavía no tienes pagos.";
export const MENSAJE_FALLO_CONSULTA = "No pude consultar eso ahora. Intenta de nuevo en un momento.";

export const AYUDA =
  "Así funciona tu llave:\n" +
  "- Para pagar, mándame la foto del QR del comercio o pega el código.\n" +
  "- Cada pago se confirma con un botón antes de hacerse.\n" +
  "- Si algo supera tus reglas, puedes pedirle permiso a quien te dio la llave.\n" +
  "- Las reglas solo las cambia quien te dio la llave.";

const NOMBRE_CATEGORIA: Record<Categoria, string> = {
  mercado: "Mercado",
  salud: "Salud",
  servicios: "Servicios",
  transporte: "Transporte",
  restaurantes: "Restaurantes",
  licores: "Licores",
  apuestas: "Apuestas",
  otros: "Otros",
  sin_categoria: "Sin categoría",
};

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] as const;

function unirY(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

function cuando(periodo: Periodo): string {
  return periodo === "mensual" ? "este mes" : "esta semana";
}

function primerNombre(nombre: string | null): string {
  const n = (nombre ?? "").trim().split(/\s+/)[0];
  return n ? n : "quien te dio la llave";
}

export interface DatosCupo {
  estado: "invitada" | "activa" | "congelada";
  periodo: Periodo;
  cupoCop: number;
  gastadoCop: number;
  topePagoCop: number;
  categorias: Categoria[];
  /** Nombre del dueño; solo se usa si la llave no está activa. */
  nombreDueno: string | null;
}

/** Texto de "¿Cuánto me queda?". El restante nunca es negativo. */
export function cupo(d: DatosCupo): string {
  const restante = Math.max(0, d.cupoCop - d.gastadoCop);
  const resumen = `Te quedan ${formatoCop(restante)} de ${formatoCop(d.cupoCop)} ${cuando(d.periodo)}.`;
  if (d.estado === "congelada") {
    return `Tu llave está congelada. Habla con ${primerNombre(d.nombreDueno)}.\n${resumen}`;
  }
  if (d.estado === "invitada") {
    return `Tu llave todavía no está activa. Habla con ${primerNombre(d.nombreDueno)}.\n${resumen}`;
  }
  const cats = d.categorias.map((c) => NOMBRE_CATEGORIA[c]);
  const donde = cats.length > 0 ? `Puedes pagar en: ${unirY(cats)}.` : "Por ahora no tienes categorías habilitadas.";
  return `${resumen} Tope por pago: ${formatoCop(d.topePagoCop)}. ${donde}`;
}

export interface LineaPago {
  creadoEn: string;
  comercioNombre: string;
  montoCop: number;
}

/** "27 nov" en hora de Colombia (UTC-5), o "—" si la fecha no es válida. */
export function fechaCorta(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  const l = new Date(t - 5 * 3_600_000);
  return `${l.getUTCDate()} ${MESES[l.getUTCMonth()] ?? ""}`;
}

function limpiarComercio(nombre: string): string {
  // Sin saltos de línea ni comillas que rompan el formato; largo acotado.
  const limpio = nombre.replace(/[\p{Cc}\p{Cf}"]/gu, " ").replace(/\s+/g, " ").trim();
  return limpio.length > 40 ? `${limpio.slice(0, 39)}…` : limpio;
}

/** Últimos pagos: `27 nov · "TIENDA DON JOSE" · $35.000`. */
export function pagos(lineas: LineaPago[]): string {
  if (lineas.length === 0) return MENSAJE_SIN_PAGOS;
  const filas = lineas.map(
    (p) => `${fechaCorta(p.creadoEn)} · "${limpiarComercio(p.comercioNombre)}" · ${formatoCop(p.montoCop)}`,
  );
  return `Tus últimos pagos:\n${filas.join("\n")}`;
}
