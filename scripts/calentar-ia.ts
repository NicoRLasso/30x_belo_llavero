/**
 * `pnpm ia:calentar` llama una vez a cada esquema de src/ia para que la primera
 * llamada de la demo no pague la compilación de la gramática (técnico §7) e
 * imprime la latencia de cada uno. Con `--casos` comprueba además tres mensajes
 * de referencia. Usa el modelo real: necesita ANTHROPIC_API_KEY y
 * ANTHROPIC_MODELO_RAPIDO; sin ellos sale con código 1.
 * Con `--borrador` redacta el borrador de la solicitud de excepción del paso 4
 * (S-125) con ANTHROPIC_MODELO_REDACCION, lo pasa por la guardia e imprime el
 * origen que tendría (`ia` o `plantilla`) y el texto.
 */
import Anthropic from '@anthropic-ai/sdk';
import { redactarBorrador } from '../src/ia/borrador';
import { validarBorrador } from '../src/ia/guardia';
import { compararConQr, interpretar } from '../src/ia/index';
import type { ContextoSolicitud } from '../src/excepciones/borrador-plantilla';

const conBorrador = process.argv.includes('--borrador');

if (
  !process.env.ANTHROPIC_API_KEY ||
  !process.env.ANTHROPIC_MODELO_RAPIDO ||
  (conBorrador && !process.env.ANTHROPIC_MODELO_REDACCION)
) {
  console.error(
    'Falta ANTHROPIC_API_KEY, ANTHROPIC_MODELO_RAPIDO o (con --borrador) ANTHROPIC_MODELO_REDACCION. Defínelas en .env.local (ver .env.example) y vuelve a correr pnpm ia:calentar.',
  );
  process.exit(1);
}

/** Diagnóstico: status, type y message de la API (nunca cabeceras ni la llave). */
function describirError(err: unknown): string {
  if (err instanceof Anthropic.APIError) {
    const cuerpo: unknown = err.error;
    const tipo =
      typeof cuerpo === 'object' && cuerpo !== null && 'error' in cuerpo
        ? (cuerpo as { error?: { type?: unknown } }).error?.type
        : undefined;
    return `status=${String(err.status)} type=${String(tipo ?? err.name)} message=${err.message.replaceAll(/sk-ant[\w-]*/g, '[llave]')}`;
  }
  return `${err instanceof Error ? err.name : 'desconocido'}`;
}

function mostrarError(err: unknown): void {
  console.error(`  [diagnóstico] ${describirError(err)}`);
}

async function medir<T>(etiqueta: string, f: () => Promise<T | null>): Promise<T | null> {
  const t0 = performance.now();
  const r = await f();
  const ms = Math.round(performance.now() - t0);
  console.log(`${etiqueta}: ${ms} ms ${r === null ? '(sin respuesta válida)' : JSON.stringify(r)}`);
  return r;
}

function valorDe(bandera: string): string | undefined {
  const i = process.argv.indexOf(bandera);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** `--frase "<texto>" --repetir N --esperar <intencion>`: cuántas de N veces interpretar da la intención esperada. */
async function probarFrase(frase: string): Promise<void> {
  const n = Number.parseInt(valorDe('--repetir') ?? '5', 10);
  const esperada = valorDe('--esperar');
  if (!Number.isInteger(n) || n < 1 || !esperada) {
    console.error('Uso: --frase "<texto>" --repetir N --esperar <intencion>');
    process.exit(1);
  }
  let aciertos = 0;
  const vistas: string[] = [];
  for (let k = 0; k < n; k++) {
    const r = await interpretar(frase);
    vistas.push(r?.intencion ?? 'sin_respuesta');
    if (r?.intencion === esperada) aciertos++;
  }
  console.log(`frase: ${JSON.stringify(frase)}`);
  console.log(`${esperada}: ${aciertos} de ${n} (obtenidas: ${vistas.join(', ')})`);
  process.exit(aciertos === n ? 0 : 1);
}

async function main(): Promise<void> {
  let fallos = 0;

  const frase = valorDe('--frase');
  if (frase !== undefined) {
    await probarFrase(frase);
    return;
  }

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

  if (conBorrador) {
    console.log('\nBorrador de la solicitud (paso 4):');
    const ctx: ContextoSolicitud = {
      nombrePersona: 'Marta',
      nombreDueno: 'Camilo',
      comercio: 'Droguería La 30',
      ciudad: 'Medellín',
      categoria: 'salud',
      montoCop: 186000,
      motivos: ['supera_tope'],
      gastadoPeriodoCop: 120000,
      cupoCop: 400000,
      topePagoCop: 150000,
      periodo: 'semanal',
      comercioNuevo: false,
      motivoPersona: 'Es la medicina de mi tensión',
      excesoCop: 36000,
    };
    const b = await medir('borrador', () => redactarBorrador(ctx, mostrarError));
    if (b === null) {
      console.log("  origen: 'plantilla' (la IA no respondió bien)");
      fallos++;
    } else {
      const v = validarBorrador(b, ctx);
      console.log(v.ok ? "  origen: 'ia'" : `  origen: 'plantilla' (la guardia lo rechazó: ${v.motivo})`);
      if (!v.ok) fallos++;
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
