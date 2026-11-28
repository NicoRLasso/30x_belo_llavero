/**
 * Cliente mínimo y tipado de la Bot API de Telegram con `fetch` directo
 * (S-111, técnico §3). Texto plano, sin `parse_mode`.
 *
 * Nota: la spec pide `server-only`, pero ese paquete no está instalado y no se
 * añaden dependencias; este módulo solo debe importarse desde código de servidor.
 *
 * El token vive solo en el entorno y nunca aparece en errores ni registros:
 * las URLs completas no se guardan ni se propagan. Lo mismo para la URL de un
 * botón (S-166): puede llevar el enlace de verificación.
 */
import { archivoSchema, mensajeEnviadoSchema, respuestaApiSchema } from './tipos';

/**
 * Botón de un teclado en línea: con `datos` (callback) o con `url` (S-166,
 * abre una página). El campo ausente se declara `?: undefined` para que el
 * código que lee `b.datos` siga compilando; nunca se mandan los dos.
 */
export type Boton = { texto: string; datos: string; url?: undefined } | { texto: string; url: string; datos?: undefined };

type BotonTelegram = { text: string; callback_data: string } | { text: string; url: string };
type Teclado = { inline_keyboard: BotonTelegram[][] };

const BASE = 'https://api.telegram.org';
const ESPERA_MS = 8_000;
const MAX_BYTES_DATOS = 64;
/** Espera máxima aceptada para un reintento por 429. */
const MAX_REINTENTO_S = 8;

export class ErrorTelegram extends Error {
  constructor(
    public metodo: string,
    public codigo: number,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorTelegram';
  }
}

function token(): string {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new ErrorTelegram('config', 0, 'Falta la variable de entorno del token del bot.');
  return t;
}

/** Quita el token de cualquier texto antes de que salga en un error. */
function limpiar(texto: string): string {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  let salida = texto;
  if (t) salida = salida.split(t).join('[token]');
  return salida.replace(/bot\d+:[A-Za-z0-9_-]+/g, 'bot[token]');
}

function dormir(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * URL de un botón: `https://`, o `http://localhost` fuera de producción.
 * El error nunca incluye la URL (puede llevar un token en el fragmento).
 */
function urlDeBotonValida(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.username !== '' || u.password !== '') return false;
  if (u.protocol === 'https:') return url.startsWith('https://');
  return (
    u.protocol === 'http:' && u.hostname === 'localhost' && url.startsWith('http://localhost') && process.env.NODE_ENV !== 'production'
  );
}

function teclado(botones: Boton[][] | undefined): Teclado | undefined {
  if (!botones || botones.length === 0) return undefined;
  return {
    inline_keyboard: botones.map((fila) =>
      fila.map((b): BotonTelegram => {
        if (b.url !== undefined) {
          if (!urlDeBotonValida(b.url)) {
            throw new ErrorTelegram('reply_markup', 0, 'La URL del botón no es https.');
          }
          return { text: b.texto, url: b.url };
        }
        if (new TextEncoder().encode(b.datos).length > MAX_BYTES_DATOS) {
          throw new ErrorTelegram('reply_markup', 0, `callback_data supera ${MAX_BYTES_DATOS} bytes.`);
        }
        return { text: b.texto, callback_data: b.datos };
      }),
    ),
  };
}

async function llamar(metodo: string, cuerpo: Record<string, unknown>, reintentado = false): Promise<unknown> {
  const url = `${BASE}/bot${token()}/${metodo}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(ESPERA_MS),
    });
  } catch (e) {
    // El mensaje nativo puede incluir la URL con el token: no se propaga.
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    throw new ErrorTelegram(metodo, 0, timeout ? 'Telegram no respondió a tiempo.' : 'No se pudo contactar a Telegram.');
  }
  let json: ReturnType<typeof respuestaApiSchema.safeParse>;
  try {
    json = respuestaApiSchema.safeParse(await res.json());
  } catch {
    throw new ErrorTelegram(metodo, res.status, 'Respuesta de Telegram ilegible.');
  }
  if (!json.success) throw new ErrorTelegram(metodo, res.status, 'Respuesta de Telegram con formato inesperado.');
  const r = json.data;
  if (r.ok) return r.result;
  const codigo = r.error_code ?? res.status;
  const retry = r.parameters?.retry_after;
  if (codigo === 429 && retry !== undefined && retry <= MAX_REINTENTO_S && !reintentado) {
    await dormir(retry * 1000);
    return llamar(metodo, cuerpo, true);
  }
  throw new ErrorTelegram(metodo, codigo, limpiar(r.description ?? 'Error de Telegram.'));
}

export async function enviarMensaje(
  chatId: number,
  texto: string,
  botones?: Boton[][],
): Promise<{ messageId: number }> {
  const reply_markup = teclado(botones);
  const r = await llamar('sendMessage', { chat_id: chatId, text: texto, ...(reply_markup ? { reply_markup } : {}) });
  const m = mensajeEnviadoSchema.safeParse(r);
  if (!m.success) throw new ErrorTelegram('sendMessage', 0, 'Respuesta de sendMessage sin message_id.');
  return { messageId: m.data.message_id };
}

export async function editarMensaje(
  chatId: number,
  messageId: number,
  texto: string,
  botones?: Boton[][],
): Promise<void> {
  const reply_markup = teclado(botones);
  await llamar('editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text: texto,
    ...(reply_markup ? { reply_markup } : {}),
  });
}

/**
 * Cambia solo el teclado de un mensaje (`editMessageReplyMarkup`); sin botones,
 * lo deja vacío. El texto no se toca (S-166).
 */
export async function editarTeclado(chatId: number, messageId: number, botones?: Boton[][]): Promise<void> {
  const reply_markup = teclado(botones) ?? { inline_keyboard: [] };
  await llamar('editMessageReplyMarkup', { chat_id: chatId, message_id: messageId, reply_markup });
}

export async function responderCallback(callbackId: string, texto?: string): Promise<void> {
  await llamar('answerCallbackQuery', { callback_query_id: callbackId, ...(texto !== undefined ? { text: texto } : {}) });
}

const RUTA_ARCHIVO = /^[A-Za-z0-9_\-./]+$/;
const MAX_RUTA = 256;

/** Valida `file_path` y arma la URL de descarga; lanza sin incluir token ni URL. */
function urlArchivo(filePath: string): string {
  const invalida = () => new ErrorTelegram('getFile', 0, 'Telegram devolvió una ruta de archivo no válida.');
  if (
    filePath.length === 0 ||
    filePath.length > MAX_RUTA ||
    !RUTA_ARCHIVO.test(filePath) ||
    filePath.startsWith('/') ||
    filePath.includes('//') ||
    filePath.split('/').some((s) => s === '' || s === '.' || s === '..')
  ) {
    throw invalida();
  }
  const prefijo = `/file/bot${token()}/`;
  const url = new URL(`${BASE}${prefijo}${filePath}`);
  if (url.host !== 'api.telegram.org' || url.protocol !== 'https:' || !url.pathname.startsWith(prefijo)) {
    throw invalida();
  }
  return url.toString();
}

export async function descargarArchivo(fileId: string, maxBytes = 5_000_000): Promise<Uint8Array> {
  const info = archivoSchema.safeParse(await llamar('getFile', { file_id: fileId }));
  if (!info.success) throw new ErrorTelegram('getFile', 0, 'Respuesta de getFile sin file_path.');
  const excede = `El archivo supera el máximo de ${maxBytes} bytes.`;
  if (info.data.file_size !== undefined && info.data.file_size > maxBytes) {
    throw new ErrorTelegram('getFile', 0, excede);
  }
  const urlDescarga = urlArchivo(info.data.file_path);
  let res: Response;
  try {
    res = await fetch(urlDescarga, { signal: AbortSignal.timeout(ESPERA_MS), redirect: 'error' });
  } catch {
    throw new ErrorTelegram('descarga', 0, 'No se pudo descargar el archivo de Telegram.');
  }
  if (!res.ok) throw new ErrorTelegram('descarga', res.status, 'Telegram rechazó la descarga del archivo.');
  const declarado = Number(res.headers.get('content-length') ?? '0');
  if (declarado > maxBytes) throw new ErrorTelegram('descarga', 0, excede);
  const lector = res.body?.getReader();
  if (!lector) throw new ErrorTelegram('descarga', 0, 'Descarga sin contenido.');
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    let leido: ReadableStreamReadResult<Uint8Array>;
    try {
      leido = await lector.read();
    } catch {
      throw new ErrorTelegram('descarga', 0, 'Se cortó la descarga del archivo.');
    }
    if (leido.done) break;
    total += leido.value.length;
    if (total > maxBytes) {
      await lector.cancel().catch(() => undefined);
      throw new ErrorTelegram('descarga', 0, excede);
    }
    trozos.push(leido.value);
  }
  const salida = new Uint8Array(total);
  let pos = 0;
  for (const t of trozos) {
    salida.set(t, pos);
    pos += t.length;
  }
  return salida;
}

export async function registrarWebhook(url: string, secreto: string): Promise<void> {
  await llamar('setWebhook', {
    url,
    secret_token: secreto,
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: true,
  });
}

export async function infoWebhook(): Promise<unknown> {
  return llamar('getWebhookInfo', {});
}

export type ComandoBot = { command: string; description: string };

/** Comandos del menú del bot (S-134). Nombres: minúsculas, dígitos y guion bajo. */
export const COMANDOS_BOT: readonly ComandoBot[] = [
  { command: 'cupo', description: 'Cuánto me queda' },
  { command: 'pagos', description: 'Mis pagos' },
  { command: 'ayuda', description: 'Cómo pagar con tu llave' },
];

/** `setMyCommands` con alcance por defecto y sin idioma. */
export async function registrarComandos(comandos: readonly ComandoBot[]): Promise<void> {
  await llamar('setMyCommands', { commands: comandos });
}
