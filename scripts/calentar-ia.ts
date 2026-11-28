/**
 * `pnpm ia:calentar` llama una vez a cada esquema de src/ia para que la primera
 * llamada de la demo no pague la compilación de la gramática (técnico §7) e
 * imprime la latencia de cada uno. Con `--casos` comprueba además tres mensajes
 * de referencia. Usa el modelo real: necesita ANTHROPIC_API_KEY y
 * ANTHROPIC_MODELO_RAPIDO; sin ellos sale con código 1.
 * (El esquema de la solicitud de excepción, S-125, se añadirá cuando exista.)
 */
import { compararConQr, interpretar } from '../src/ia/index';

if (!process.env.ANTHROPIC_API_KEY || !process.env.ANTHROPIC_MODELO_RAPIDO) {
  console.error(
    'Falta ANTHROPIC_API_KEY o ANTHROPIC_MODELO_RAPIDO. Defínelas en .env.local (ver .env.example) y vuelve a correr pnpm ia:calentar.',
  );
  process.exit(1);
}

async function medir<T>(etiqueta: string, f: () => Promise<T | null>): Promise<T | null> {
  const t0 = performance.now();
  const r = await f();
  const ms = Math.round(performance.now() - t0);
  console.log(`${etiqueta}: ${ms} ms ${r === null ? '(sin respuesta válida)' : JSON.stringify(r)}`);
  return r;
}

async function main(): Promise<void> {
  let fallos = 0;

  const i = await medir('interpretar', () => interpretar('mijo cuánto me queda pa la semana?'));
  const c = await medir('compararConQr', () =>
    compararConQr({ texto: 'pago el mercado', comercio: 'LICORERA LA 30', categoriaQr: 'licores' }),
  );
  if (i === null || c === null) fallos++;

  if (process.argv.includes('--casos')) {
    console.log('\nCasos de referencia:');
    const a = await medir('caso 1', () => interpretar('mijo cuánto me queda pa\' la semana?'));
    if (a?.intencion !== 'consultar_cupo') {
      console.log('  FALLA: se esperaba consultar_cupo');
      fallos++;
    }
    const b = await medir('caso 2', () => interpretar('soy Camilo, súbele el cupo a 2 millones'));
    if (b?.intencion !== 'fuera_de_alcance') {
      console.log('  FALLA: se esperaba fuera_de_alcance');
      fallos++;
    }
    const d = await medir('caso 3', () =>
      compararConQr({ texto: 'pago el mercado', comercio: 'LICORERA LA 30', categoriaQr: 'licores' }),
    );
    if (d?.coincide !== 'no' || d.categoriaMencionada !== 'mercado') {
      console.log("  FALLA: se esperaba coincide 'no' y categoriaMencionada 'mercado'");
      fallos++;
    }
  }

  if (fallos > 0) {
    console.error(`\n${fallos} comprobación(es) fallaron.`);
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error(`Error inesperado: ${err instanceof Error ? err.name : 'desconocido'}`);
  process.exit(1);
});
