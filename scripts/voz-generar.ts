/**
 * `pnpm voz:generar` (S-162): voz por segmentos con la API de ElevenLabs.
 * Uso: pnpm voz:generar -- --prueba ["frase"] | [--entrada ruta] [--solo id] [--forzar]
 * La clave solo se lee del entorno (.env.local) y nunca se imprime.
 */
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { ErrorVoz, enmascarar, ejecutar, type Dependencias } from "../src/voz/peticion";

const deps: Dependencias = {
  fetchFn: (url, init) => fetch(url, init),
  existe: (r) => access(r).then(() => true, () => false),
  leer: (r) => readFile(r, "utf8"),
  escribir: (r, d) => writeFile(r, d),
  crearCarpeta: (r) => mkdir(r, { recursive: true }).then(() => undefined),
  esperar: (ms) => new Promise((res) => setTimeout(res, ms)),
  log: (l) => console.log(l),
};

ejecutar(deps, process.env, process.argv.slice(2)).catch((e: unknown) => {
  const msg = e instanceof ErrorVoz ? e.message : "Error inesperado en voz:generar.";
  console.error(enmascarar(msg, process.env.ELEVENLABS_API_KEY));
  process.exit(1);
});
