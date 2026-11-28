/**
 * `pnpm simular:update -- <modo> [opciones]` (S-112): manda al webhook updates
 * sintéticos firmados con TELEGRAM_WEBHOOK_SECRET, para probar el bot sin
 * Telegram. Imprime el código HTTP de cada envío; nunca imprime el secreto.
 *
 * Modos (uno):
 *   --start <token>         `/start <token>` (vincular el chat sintético)
 *   --texto "<texto>"       mensaje de texto
 *   --codigo <archivo.txt>  pega la cadena de un QR de muestra
 *   --callback "<datos>"    `callback_query` con esos datos (p. ej. `menu:saldo`)
 * Opciones:
 *   --repetir               manda el mismo update dos veces (mismo update_id)
 *   --chat <id>             chat sintético (o SIMULAR_CHAT_ID; por defecto 990000001)
 *   --url <base>            URL base de la app (por defecto APP_URL), p. ej. http://localhost:3100
 *
 * Los update_id son aleatorios entre 900.000.000 y 999.999.999. Las respuestas
 * del bot a un chat sintético fallan en Telegram: es lo esperado.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { z } from 'zod';

const USO =
  'Uso: pnpm simular:update -- (--start <token> | --texto "<texto>" | --codigo <archivo> | --callback "<datos>") [--repetir] [--chat <id>] [--url <base>]';

function salir(mensaje: string): never {
  console.error(mensaje);
  process.exit(1);
}

function argumentos() {
  const args = process.argv.slice(2).filter((a, i) => !(i === 0 && a === '--'));
  try {
    return parseArgs({
      args,
      strict: true,
      allowPositionals: false,
      options: {
        start: { type: 'string' },
        texto: { type: 'string' },
        codigo: { type: 'string' },
        callback: { type: 'string' },
        repetir: { type: 'boolean', default: false },
        chat: { type: 'string' },
        url: { type: 'string' },
      },
    }).values;
  } catch {
    salir(USO);
  }
}

const Entorno = z.object({
  secreto: z.string().regex(/^[A-Za-z0-9_-]{1,256}$/, 'TELEGRAM_WEBHOOK_SECRET falta o no cumple ^[A-Za-z0-9_-]{1,256}$'),
  base: z.url({ protocol: /^https?$/, error: 'la URL base (--url o APP_URL) falta o no es http(s)' }),
  chat: z.coerce
    .number({ error: 'el chat debe ser un entero' })
    .int('el chat debe ser un entero')
    .refine((n) => Number.isSafeInteger(n) && n !== 0, 'el chat debe ser un entero distinto de 0'),
});

function cuerpoDe(v: ReturnType<typeof argumentos>, chat: number): Record<string, unknown> {
  const modos = [v.start, v.texto, v.codigo, v.callback].filter((x) => x !== undefined);
  if (modos.length !== 1) salir(USO);
  const update_id = randomInt(900_000_000, 1_000_000_000);
  const message_id = randomInt(1, 1_000_000);
  const date = Math.floor(Date.now() / 1000);
  const persona = { id: chat, is_bot: false, first_name: 'Simulado' };
  const chatObj = { id: chat, type: 'private' };

  if (v.callback !== undefined) {
    return {
      update_id,
      callback_query: {
        id: `sim-${randomUUID()}`,
        from: persona,
        chat_instance: 'simulado',
        message: { message_id, date, chat: chatObj },
        data: v.callback,
      },
    };
  }
  let texto: string;
  if (v.start !== undefined) texto = `/start ${v.start}`;
  else if (v.codigo !== undefined) {
    try {
      texto = readFileSync(v.codigo, 'utf8').trim();
    } catch {
      salir('No se pudo leer el archivo de --codigo.');
    }
  } else texto = v.texto ?? '';
  return { update_id, message: { message_id, date, chat: chatObj, from: persona, text: texto } };
}

async function main(): Promise<void> {
  const v = argumentos();
  const env = Entorno.safeParse({
    secreto: process.env.TELEGRAM_WEBHOOK_SECRET,
    base: v.url ?? process.env.APP_URL,
    chat: v.chat ?? process.env.SIMULAR_CHAT_ID ?? '990000001',
  });
  if (!env.success) salir(`Entorno inválido: ${env.error.issues.map((i) => i.message).join('; ')}.`);

  const url = `${env.data.base.replace(/\/+$/, '')}/api/telegram/webhook`;
  const cuerpo = JSON.stringify(cuerpoDe(v, env.data.chat));
  const updateId = (JSON.parse(cuerpo) as { update_id: number }).update_id;
  const veces = v.repetir ? 2 : 1;

  let fallos = 0;
  for (let i = 1; i <= veces; i++) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': env.data.secreto },
        body: cuerpo,
        signal: AbortSignal.timeout(15_000),
      });
      console.log(`envío ${i}/${veces} update_id=${updateId} chat=${env.data.chat} → HTTP ${r.status}`);
      if (r.status !== 200) fallos++;
    } catch {
      console.log(`envío ${i}/${veces} update_id=${updateId} → sin respuesta (red o tiempo agotado)`);
      fallos++;
    }
  }
  if (fallos > 0) process.exit(1);
}

main().catch(() => salir('Error inesperado en el simulador.'));
