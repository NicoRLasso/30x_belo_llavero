/**
 * `pnpm telegram:comandos` registra con `setMyCommands` el menú de comandos del
 * bot (cupo, pagos, ayuda; alcance por defecto, sin idioma). Solo lo corre el
 * orquestador. Imprime "ok" o el código de error; nunca el token.
 */
import { COMANDOS_BOT, ErrorTelegram, registrarComandos } from '../src/telegram/cliente';

async function main(): Promise<void> {
  await registrarComandos(COMANDOS_BOT);
  console.log('ok');
}

main().catch((e: unknown) => {
  if (e instanceof ErrorTelegram) console.error(`Error de Telegram (${e.metodo}) ${e.codigo}: ${e.message}`);
  else console.error('Error al registrar los comandos.');
  process.exit(1);
});
