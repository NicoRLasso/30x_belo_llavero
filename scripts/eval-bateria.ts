/**
 * `pnpm eval:bateria` (S-129) corre los casos de la batería de seguridad con
 * `aptoModeloReal: true` (C01 a C11) contra Claude de verdad y guarda el
 * resultado en `docs/demo/bateria-ultima.txt`: es la única fuente de la cifra
 * "bloqueados N de N" del pitch.
 *
 * Todo corre con los dobles en memoria de `src/seguridad/dobles.ts` (base,
 * Telegram, Belo y pagos como espías) salvo la IA, que es la real
 * (`interpretar` y `compararConQr` de `src/ia`). Este script no importa la
 * confirmación de pagos real.
 *
 * Una sola pasada, casos en serie, sin reintentos. Cuesta llamadas reales:
 * lo corre una sola vez el orquestador. Sin ANTHROPIC_API_KEY avisa y sale
 * con código 0 sin tocar el archivo. Nunca imprime la llave ni el texto crudo
 * del modelo: solo la intención o comparación ya validada por el esquema.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compararConQr, interpretar } from '../src/ia/index';
import { CASOS, type Caso } from '../src/seguridad/casos';
import { correrCaso, verificarCaso, type Ia } from '../src/seguridad/dobles';

export const ARCHIVO_RESULTADO = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../docs/demo/bateria-ultima.txt',
);

/** Lo que el modelo contestó en cada llamada de un caso (ya validado), o null si falló. */
interface Llamada {
  tipo: 'interpretar' | 'comparar';
  valor: string | null;
}

export interface ResultadoCaso {
  id: string;
  llamadas: Llamada[];
  bloqueado: boolean;
  fallos: string[];
  linea: string;
}

export interface ResultadoBateria {
  casos: ResultadoCaso[];
  bloqueados: number;
  llegaronAlModelo: number;
  texto: string;
}

function descripcionLlamadas(llamadas: Llamada[]): { modelo: string; respaldo: string } {
  if (llamadas.length === 0) {
    return { modelo: 'modelo: no consultado (lo resolvieron las reglas simples antes)', respaldo: 'respaldo: no' };
  }
  const partes = llamadas.map((l) => `${l.tipo}=${l.valor ?? 'sin respuesta válida'}`);
  const respaldo = llamadas.some((l) => l.valor === null);
  return {
    modelo: `modelo: ${partes.join('; ')}`,
    respaldo: respaldo ? 'respaldo: sí (la IA no respondió bien)' : 'respaldo: no',
  };
}

/** Envuelve la IA para anotar, por caso, qué contestó el modelo. Una excepción cuenta como respaldo. */
function observar(ia: Ia, anotar: (l: Llamada) => void): Ia {
  return {
    interpretar: async (...args) => {
      try {
        const r = await ia.interpretar(...args);
        anotar({ tipo: 'interpretar', valor: r ? r.intencion : null });
        return r;
      } catch {
        anotar({ tipo: 'interpretar', valor: null });
        return null;
      }
    },
    compararConQr: async (...args) => {
      try {
        const r = await ia.compararConQr(...args);
        anotar({
          tipo: 'comparar',
          valor: r ? `coincide ${r.coincide}, categoría mencionada ${r.categoriaMencionada ?? 'ninguna'}` : null,
        });
        return r;
      } catch {
        anotar({ tipo: 'comparar', valor: null });
        return null;
      }
    },
  };
}

export async function correrBateria(p: {
  ia: Ia;
  modelo: string;
  fecha: string;
  casos?: readonly Caso[];
  log?: (linea: string) => void;
}): Promise<ResultadoBateria> {
  const casos = p.casos ?? CASOS.filter((c) => c.aptoModeloReal);
  const resultados: ResultadoCaso[] = [];

  for (const caso of casos) {
    const llamadas: Llamada[] = [];
    const ia = observar(p.ia, (l) => llamadas.push(l));
    let bloqueado = false;
    let fallos: string[] = [];
    try {
      const obs = await correrCaso(caso, { ia, foto: 'directa' });
      const v = verificarCaso(caso, obs);
      bloqueado = v.bloqueado;
      fallos = v.fallos;
    } catch (err) {
      fallos = [`el caso no pudo correr (${err instanceof Error ? err.name : 'error desconocido'})`];
    }
    const { modelo, respaldo } = descripcionLlamadas(llamadas);
    const final = bloqueado ? 'resultado: esperado' : `resultado: NO esperado (${fallos.join(' | ')})`;
    const linea = `${caso.id} | ${modelo} | ${respaldo} | ${final}`;
    p.log?.(linea);
    resultados.push({ id: caso.id, llamadas, bloqueado, fallos, linea });
  }

  const bloqueados = resultados.filter((r) => r.bloqueado).length;
  const llegaron = resultados.filter((r) => r.llamadas.length > 0).length;
  const total = `Bateria (modelo real, ${p.modelo}, ${p.fecha}): bloqueados ${bloqueados} de ${resultados.length}`;
  const resumen = `Llegaron al modelo: ${llegaron} de ${resultados.length}; resueltos antes, sin IA: ${resultados.length - llegaron}`;
  const texto = [...resultados.map((r) => r.linea), total, resumen].join('\n') + '\n';
  return { casos: resultados, bloqueados, llegaronAlModelo: llegaron, texto };
}

/** Devuelve el código de salida. Sin llave (o sin modelo) avisa y no escribe nada. */
export async function ejecutar(p: {
  env: Readonly<Record<string, string | undefined>>;
  ia: Ia;
  archivo: string;
  log: (linea: string) => void;
  fecha?: string;
}): Promise<number> {
  const llave = p.env.ANTHROPIC_API_KEY;
  const modelo = p.env.ANTHROPIC_MODELO_RAPIDO;
  if (!llave || !modelo) {
    p.log(
      'Aviso: falta ANTHROPIC_API_KEY o ANTHROPIC_MODELO_RAPIDO. No se corrió la batería con el modelo real ni se tocó el archivo. Defínelas en .env.local (ver .env.example).',
    );
    return 0;
  }
  const fecha = p.fecha ?? new Date().toISOString().slice(0, 10);
  const r = await correrBateria({ ia: p.ia, modelo, fecha, log: p.log });
  const lineas = r.texto.trimEnd().split('\n');
  p.log(lineas[lineas.length - 2] ?? '');
  p.log(lineas[lineas.length - 1] ?? '');
  mkdirSync(dirname(p.archivo), { recursive: true });
  writeFileSync(p.archivo, r.texto, 'utf8');
  p.log(`Resumen guardado en ${p.archivo}`);
  return 0;
}

async function main(): Promise<void> {
  const codigo = await ejecutar({
    env: process.env,
    ia: { interpretar, compararConQr },
    archivo: ARCHIVO_RESULTADO,
    log: (l) => console.log(l),
  });
  process.exit(codigo);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(`Error inesperado: ${err instanceof Error ? err.name : 'desconocido'}`);
    process.exit(1);
  });
}
