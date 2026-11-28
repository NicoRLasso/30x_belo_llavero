/**
 * Contrato compartido del bot (S-112): lo que recibe cada manejador.
 *
 * Archivo compartido (plan §2.4): después de S-112 solo S-124 lo toca, para
 * llenar `ia`. Si un ticket necesita otra dependencia, la añade como campo
 * OPCIONAL y lo anota. Los manejadores importan directamente sus módulos de
 * dominio (pagos, excepciones, vinculación); los tests los simulan con `vi.mock`.
 */
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { Json } from '@/datos/tipos-db';
import type { compararConQr, interpretar } from '@/ia';
import type { Boton } from './cliente';
import type { CallbackQuery, Mensaje, Update } from './tipos';

/**
 * Envíos tolerantes: nunca lanzan. Si Telegram falla (por ejemplo, un chat
 * sintético que no existe), se registra sin datos y el flujo sigue.
 */
export interface TelegramTolerante {
  /** `{ messageId }` si Telegram aceptó el mensaje; `null` si falló. */
  enviar(chatId: number, texto: string, botones?: Boton[][]): Promise<{ messageId: number } | null>;
  /** `true` si Telegram aceptó la edición. */
  editar(chatId: number, messageId: number, texto: string, botones?: Boton[][]): Promise<boolean>;
  /** `true` si Telegram aceptó la respuesta. Nunca corta el flujo. */
  responderCallback(callbackId: string, texto?: string): Promise<boolean>;
  /**
   * S-166 (opcional): quita el teclado de un mensaje sin tocar su texto.
   * `true` si Telegram aceptó la edición.
   */
  quitarTeclado?(chatId: number, messageId: number): Promise<boolean>;
}

export interface DepsBot {
  telegram: TelegramTolerante;
  ahora: () => Date;
  /** Cliente admin de Supabase (salta RLS): el chat ya se validó con `llavePorChat`. */
  db: ClienteAdmin;
  /** Lo llena S-124. Sin `ia`, ningún manejador llama a la IA. */
  ia?: { interpretar: typeof interpretar; compararConQr: typeof compararConQr };
}

export type EstadoConversacion = 'esperando_monto' | 'esperando_motivo';

export interface Conversacion {
  estado: EstadoConversacion;
  contexto: { [clave: string]: Json };
  expiraEn: Date;
}

/** Imagen candidata a QR: la foto mayor o un documento `image/*`. */
export interface ImagenEntrante {
  fileId: string;
  origen: 'foto' | 'documento';
  /** Tamaño declarado por Telegram, si lo trae. */
  bytes?: number;
}

export interface ContextoBot {
  update: Update;
  updateId: number;
  /** Chat al que se responde (el del mensaje, o el del mensaje del botón). */
  chatId: number;
  /**
   * Llave vinculada al chat. Solo `start` puede recibir `null` (corre antes de
   * exigir llave); todos los demás manejadores la reciben siempre.
   */
  llave: Llave | null;
  /** `message`, o el mensaje que lleva el botón en un `callback_query`. */
  mensaje: Mensaje | null;
  /** Texto del mensaje sin espacios en los extremos; `null` si no hay texto. */
  texto: string | null;
  callback: CallbackQuery | null;
  /** Datos del botón SIN el prefijo (`pagar:abc` → `abc`); `null` si no es callback. */
  datosCallback: string | null;
  imagen: ImagenEntrante | null;
  /** Conversación vigente del chat (solo se lee para textos que no son comando ni QR). */
  conversacion: Conversacion | null;
}

export type Manejador = (ctx: ContextoBot, deps: DepsBot) => Promise<void>;

/**
 * Prefijos de `callback_data` (máximo 64 bytes en total, lo valida el cliente).
 * Tras el prefijo va un id corto (por ejemplo el uuid del intento), nunca datos
 * del pago ni claves de idempotencia (requisitos G1, S-115).
 */
export const PREFIJOS_CALLBACK = {
  pagar: 'pagar:',
  cancelar: 'cancelar:',
  permiso: 'permiso:',
  menu: 'menu:',
} as const;

export type PrefijoCallback = (typeof PREFIJOS_CALLBACK)[keyof typeof PREFIJOS_CALLBACK];

/** Arma `callback_data` con un prefijo conocido: `datosBoton('pagar:', id)`. */
export function datosBoton(prefijo: PrefijoCallback, id: string): string {
  return `${prefijo}${id}`;
}
