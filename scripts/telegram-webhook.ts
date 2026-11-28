/**
 * `pnpm telegram:webhook` registra el webhook del bot apuntando a
 * APP_URL + /api/telegram/webhook y muestra getWebhookInfo sin el token.
 * Solo lo corre el orquestador (plan §2.2). Necesita las variables del bot,
 * TELEGRAM_WEBHOOK_SECRET y APP_URL en .env.local.
 */
import { z } from 'zod';
import { ErrorTelegram, infoWebhook, registrarWebhook } from '../src/telegram/cliente';

const entorno = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  TELEGRAM_WEBHOOK_SECRET: z.string().regex(/^[A-Za-z0-9_-]{1,256}$/, 'debe cumplir ^[A-Za-z0-9_-]{1,256}$'),
  APP_URL: z.url().refine((u) => u.startsWith('https://'), 'debe ser https'),
});

const infoSchema = z.object({
  url: z.string().optional(),
  pending_update_count: z.number().optional(),
  allowed_updates: z.array(z.string()).optional(),
  last_error_date: z.number().optional(),
  last_error_message: z.string().optional(),
});

async function main(): Promise<void> {
  const env = entorno.safeParse(process.env);
  if (!env.success) {
    const campos = env.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    console.error(`Entorno inválido (${campos}). Revisa .env.local y .env.example.`);
    process.exit(1);
  }
  const url = `${env.data.APP_URL.replace(/\/+$/, '')}/api/telegram/webhook`;
  await registrarWebhook(url, env.data.TELEGRAM_WEBHOOK_SECRET);
  const info = infoSchema.parse(await infoWebhook());
  console.log(JSON.stringify({ registrado: true, ...info }, null, 2));
}

main().catch((e: unknown) => {
  if (e instanceof ErrorTelegram) console.error(`Telegram (${e.metodo}) ${e.codigo}: ${e.message}`);
  else console.error('Error al registrar el webhook.');
  process.exit(1);
});
