/**
 * Textos del menú (S-116). Texto plano, sin `parse_mode`. Toda cifra llega ya
 * calculada por el dominio y se formatea aquí con `formatoCop`; nada se redacta
 * con IA. Ningún texto incluye el saldo del dueño.
 */
import { formatoCop } from "@/dominio/dinero";
import type { Categoria, Periodo } from "@/dominio/tipos";
import { nombreComercioVisible } from "./comercio";

export const OPCIONES_MENU = ["cupo", "pagos", "ayuda"] as const;
export type OpcionMenu = (typeof OPCIONES_MENU)[number];

export const TEXTO_MENU = "Elige una opción:";
export const TEXTO_NO_ENTENDI = "No te entendí bien. Elige una opción:";
export const MENSAJE_SIN_PAGOS = "Todavía no tienes pagos.";
export const MENSAJE_FALLO_CONSULTA = "No pude consultar eso ahora. Intenta de nuevo en un momento.";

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

/** Ayuda de cómo pagar (S-134). Sin IA; el nombre del dueño cae a "quien te dio la llave". */
export function ayuda(primerNombreDueno: string | null): string {
  const dueno = primerNombre(primerNombreDueno);
  return (
    "Así pagas con tu llave:\n" +
    "1. Tómale una foto al QR del comercio y mándamela aquí.\n" +
    "2. Si el QR no trae el valor, te pregunto cuánto es: escríbelo, por ejemplo 18500 o 18 mil.\n" +
    "3. Revisa el comercio y el valor, y toca Pagar.\n" +
    `Si un pago no te cabe, te ayudo a pedirle permiso a ${dueno}. Las reglas de tu llave solo las cambia ${dueno}.\n` +
    "También puedes escribir /cupo, /pagos o /ayuda."
  );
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

/** Últimos pagos: `27 nov · Tienda Don Jose · $35.000`. */
export function pagos(lineas: LineaPago[]): string {
  if (lineas.length === 0) return MENSAJE_SIN_PAGOS;
  const filas = lineas.map(
    (p) => `${fechaCorta(p.creadoEn)} · ${nombreComercioVisible(p.comercioNombre)} · ${formatoCop(p.montoCop)}`,
  );
  return `Tus últimos pagos:\n${filas.join("\n")}`;
}
