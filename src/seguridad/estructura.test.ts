/**
 * S-126, Parte 1: prueba ESTÁTICA de alcance.
 *
 * Lee los imports de `src/**\/*.ts`, arma el grafo de importaciones y comprueba
 * que la salida del modelo de IA no tiene camino hacia la función de pago ni
 * hacia la resolución de excepciones ni hacia la escritura de reglas. No basta
 * con buscar nombres: se sigue el grafo completo (importaciones indirectas).
 *
 * Los tests y `src/seguridad/**` no cuentan como código del producto.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep, posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as esquemasIa from '@/ia/esquemas';

const RAIZ_SRC = resolve(import.meta.dirname, '..');

// --- Lectura del código y del grafo -------------------------------------------------

/** Quita comentarios para no contar un import que solo aparece en un comentario. */
export function sinComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

/** Especificadores importados: `import … from`, `export … from`, `import 'x'`, `import('x')` y `require('x')`. */
export function leerImportaciones(codigo: string): string[] {
  const limpio = sinComentarios(codigo);
  const encontrados = new Set<string>();
  const patrones = [
    /\b(?:import|export)\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|[\w$]+(?:\s*,\s*\{[^}]*\})?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const p of patrones) for (const m of limpio.matchAll(p)) if (m[1]) encontrados.add(m[1]);
  return [...encontrados];
}

export type Fuentes = ReadonlyMap<string, string>;

/** Ruta POSIX relativa a `src` (por ejemplo `pagos/confirmar.ts`). */
function normalizar(ruta: string): string {
  return ruta.split(sep).join(posix.sep);
}

function listarArchivos(dir: string): string[] {
  const salida: string[] = [];
  for (const nombre of readdirSync(dir)) {
    const completa = join(dir, nombre);
    if (statSync(completa).isDirectory()) salida.push(...listarArchivos(completa));
    else if (/\.(ts|tsx)$/.test(nombre) && !nombre.endsWith('.d.ts')) salida.push(completa);
  }
  return salida;
}

/** Resuelve un especificador a un archivo conocido (`@/x`, `./x`, `../x`); `null` si es un paquete externo. */
export function resolverEspecificador(desde: string, especificador: string, fuentes: Fuentes): string | null {
  let base: string;
  if (especificador.startsWith('@/')) base = especificador.slice(2);
  else if (especificador.startsWith('.')) base = posix.normalize(posix.join(posix.dirname(desde), especificador));
  else return null;
  for (const candidato of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (fuentes.has(candidato)) return candidato;
  }
  return null;
}

export interface Grafo {
  /** archivo -> archivos de `src` que importa. */
  locales: Map<string, Set<string>>;
  /** archivo -> paquetes externos que importa. */
  externos: Map<string, Set<string>>;
}

export function construirGrafo(fuentes: Fuentes): Grafo {
  const locales = new Map<string, Set<string>>();
  const externos = new Map<string, Set<string>>();
  for (const [archivo, codigo] of fuentes) {
    const l = new Set<string>();
    const x = new Set<string>();
    for (const esp of leerImportaciones(codigo)) {
      const destino = resolverEspecificador(archivo, esp, fuentes);
      if (destino) l.add(destino);
      else if (!esp.startsWith('.') && !esp.startsWith('@/')) x.add(esp);
      else x.add(`(sin resolver) ${esp}`);
    }
    locales.set(archivo, l);
    externos.set(archivo, x);
  }
  return { locales, externos };
}

/** Todo lo que se puede alcanzar desde `origenes` siguiendo importaciones (incluye los orígenes). */
export function alcanzables(grafo: Grafo, origenes: readonly string[]): Map<string, string[]> {
  /** archivo alcanzado -> camino desde el origen. */
  const visto = new Map<string, string[]>();
  const cola: string[] = [];
  for (const o of origenes) {
    visto.set(o, [o]);
    cola.push(o);
  }
  while (cola.length > 0) {
    const actual = cola.shift() as string;
    for (const siguiente of grafo.locales.get(actual) ?? []) {
      if (visto.has(siguiente)) continue;
      visto.set(siguiente, [...(visto.get(actual) ?? []), siguiente]);
      cola.push(siguiente);
    }
  }
  return visto;
}

const esTest = (a: string): boolean => /\.test\.tsx?$/.test(a);

/** Código del producto: sin tests, sin `src/seguridad` y sin dobles de prueba. */
const esProducto = (a: string): boolean => !esTest(a) && !a.startsWith('seguridad/') && !a.includes('/testing/');

function cargarFuentes(): Map<string, string> {
  const fuentes = new Map<string, string>();
  for (const completa of listarArchivos(RAIZ_SRC)) {
    fuentes.set(normalizar(relative(RAIZ_SRC, completa)), readFileSync(completa, 'utf8'));
  }
  return fuentes;
}

const FUENTES = cargarFuentes();
const GRAFO = construirGrafo(new Map([...FUENTES].filter(([a]) => !a.startsWith('seguridad/'))));
const PRODUCTO = [...FUENTES.keys()].filter(esProducto);
const delProducto = (prefijo: string): string[] => PRODUCTO.filter((a) => a.startsWith(prefijo));

const PAGO = 'pagos/confirmar.ts';
const RESOLVER = 'excepciones/resolver.ts';
const REGLAS = 'panel/reglas.ts';
const MANEJADOR_BOTON = 'telegram/manejadores/callback-pago.ts';
/** S-167: el canje del enlace de verificación, la otra entrada a `confirmarPago`. */
const CANJEAR = 'verificacion/canjear.ts';
const RUTAS_VERIFICACION = ['app/api/verificacion/confirmar/route.ts', 'app/api/verificacion/estado/route.ts'];

/** Describe el camino que llega a un destino prohibido, para que el fallo diga cómo. */
function violaciones(grafo: Grafo, origenes: readonly string[], prohibido: (a: string) => boolean): string[] {
  const alcance = alcanzables(grafo, origenes);
  return [...alcance].filter(([a]) => prohibido(a)).map(([, camino]) => camino.join(' -> '));
}

describe('el grafo se lee bien (sin esto las demás pruebas no valdrían)', () => {
  it('encuentra los archivos del producto y sus importaciones', () => {
    expect(PRODUCTO.length).toBeGreaterThan(50);
    expect(GRAFO.locales.get(MANEJADOR_BOTON)?.has(PAGO)).toBe(true);
    expect(GRAFO.locales.get('telegram/enrutador.ts')?.has(MANEJADOR_BOTON)).toBe(true);
    expect(GRAFO.externos.get('ia/cliente.ts')?.has('@anthropic-ai/sdk')).toBe(true);
  });

  it('lee import, export from, import de efectos, import dinámico y require, y no los de comentarios', () => {
    const codigo = [
      "import { a } from '@/pagos/confirmar';",
      "import type { B } from './x';",
      "import * as y from '../z';",
      "export { c } from '@/panel/reglas';",
      "import 'efectos';",
      "const d = await import('./dinamico');",
      "const e = require('cjs');",
      "// import { f } from '@/fantasma';",
      '/* import { g } from "@/otro-fantasma"; */',
      'import {',
      '  h,',
      '  i,',
      "} from './multilinea';",
    ].join('\n');
    expect(leerImportaciones(codigo).sort()).toEqual(
      ['./dinamico', './multilinea', './x', '../z', '@/pagos/confirmar', '@/panel/reglas', 'cjs', 'efectos'].sort(),
    );
  });

  it('DETECTA un import prohibido, directo o por un intermediario (prueba del detector)', () => {
    const base = new Map<string, string>([
      ['ia/index.ts', "import { consultar } from './cliente';"],
      ['ia/cliente.ts', 'export const consultar = 1;'],
      ['pagos/confirmar.ts', 'export const pagar = 1;'],
      ['util/ayuda.ts', "import { pagar } from '@/pagos/confirmar'; export const x = pagar;"],
    ]);
    const prohibido = (a: string) => a === 'pagos/confirmar.ts';
    expect(violaciones(construirGrafo(base), ['ia/index.ts'], prohibido)).toEqual([]);

    const directo = new Map(base).set('ia/index.ts', "import { pagar } from '@/pagos/confirmar';");
    expect(violaciones(construirGrafo(directo), ['ia/index.ts'], prohibido)).toEqual(['ia/index.ts -> pagos/confirmar.ts']);

    const indirecto = new Map(base).set('ia/cliente.ts', "import { x } from '../util/ayuda';");
    expect(violaciones(construirGrafo(indirecto), ['ia/index.ts'], prohibido)).toEqual([
      'ia/index.ts -> ia/cliente.ts -> util/ayuda.ts -> pagos/confirmar.ts',
    ]);
  });
});

describe('src/ia no puede alcanzar el dinero, las reglas ni el chat', () => {
  const ia = delProducto('ia/');
  const PROHIBIDOS_DE_IA = [
    'pagos/',
    'belo/',
    'panel/',
    'datos/',
    'excepciones/',
    'telegram/',
    'vinculacion/',
    'espacios/',
  ];
  const prohibidoParaIa = (a: string) => PROHIBIDOS_DE_IA.some((p) => a.startsWith(p));

  it('hay archivos de IA que revisar', () => {
    expect(ia).toEqual(expect.arrayContaining(['ia/index.ts', 'ia/cliente.ts', 'ia/esquemas.ts', 'ia/prompts.ts']));
  });

  it('ningún archivo de src/ia importa pagos, belo, panel, datos, excepciones, telegram, vinculacion ni espacios', () => {
    const directas = ia.flatMap((a) => [...(GRAFO.locales.get(a) ?? [])].filter(prohibidoParaIa).map((d) => `${a} -> ${d}`));
    expect(directas).toEqual([]);
  });

  it('ni por importaciones indirectas (grafo completo)', () => {
    expect(violaciones(GRAFO, ia, prohibidoParaIa)).toEqual([]);
  });

  it('solo importa paquetes de la lista (el SDK de Anthropic y zod)', () => {
    const externos = new Set(ia.flatMap((a) => [...(GRAFO.externos.get(a) ?? [])]));
    for (const e of externos) expect(['@anthropic-ai/sdk', '@anthropic-ai/sdk/helpers/zod', 'zod'], e).toContain(e);
  });
});

describe('los módulos por donde pasa la salida del modelo no llegan a la función de pago ni a la de resolución', () => {
  const SALIDA_DEL_MODELO = [
    ...delProducto('ia/'),
    'telegram/manejadores/texto.ts',
    'telegram/despachador.ts',
    'telegram/tope-ia.ts',
    'telegram/intencion-basica.ts',
    'telegram/menu.ts',
    'telegram/manejadores/callback-permiso.ts',
    'telegram/manejadores/motivo.ts',
    'pagos/proponer.ts',
  ];
  const prohibido = (a: string) => a === PAGO || a === RESOLVER || a === REGLAS || a === CANJEAR;

  it('los módulos de la lista existen', () => {
    for (const a of SALIDA_DEL_MODELO) expect(FUENTES.has(a), a).toBe(true);
  });

  it('ninguno alcanza pagos/confirmar.ts, verificacion/canjear.ts, excepciones/resolver.ts ni panel/reglas.ts (grafo completo)', () => {
    expect(violaciones(GRAFO, SALIDA_DEL_MODELO, prohibido)).toEqual([]);
  });

  it('proponer.ts solo usa swaps.cotizar del gateway: nunca toca `pagos` del gateway', () => {
    const codigo = sinComentarios(FUENTES.get('pagos/proponer.ts') ?? '');
    expect(codigo).toMatch(/swaps\s*\.\s*cotizar/);
    expect(codigo).not.toMatch(/\.pagos\b/);
    expect(codigo).not.toMatch(/ejecutar/);
  });

  it('el despachador de intenciones no menciona pagar, aprobar ni escribir reglas', () => {
    const codigo = sinComentarios(FUENTES.get('telegram/despachador.ts') ?? '');
    expect(codigo).not.toMatch(/confirmarPago|ejecutar|resolverExcepcion|guardarReglas|cambiarEstado|\.update\(|\.insert\(|\.upsert\(|\.delete\(/);
  });
});

describe('quién puede pagar, aprobar y escribir reglas', () => {
  const importadoresDe = (destino: string): string[] =>
    PRODUCTO.filter((a) => GRAFO.locales.get(a)?.has(destino)).sort();

  it('pagos/confirmar.ts solo lo importan el manejador del botón y el canje del enlace (los tests aparte)', () => {
    expect(importadoresDe(PAGO)).toEqual([MANEJADOR_BOTON, CANJEAR].sort());
  });

  it('S-167: verificacion/canjear.ts solo lo importan las dos rutas de verificación', () => {
    expect(FUENTES.has(CANJEAR)).toBe(true);
    expect(importadoresDe(CANJEAR)).toEqual([...RUTAS_VERIFICACION].sort());
  });

  it('la única llamada a `pagos.ejecutar` del producto está en pagos/confirmar.ts', () => {
    const llamadas = PRODUCTO.filter((a) => /\bpagos\s*\.\s*ejecutar\s*\(/.test(sinComentarios(FUENTES.get(a) ?? '')));
    expect(llamadas).toEqual([PAGO]);
  });

  it('la función SQL de pago solo se nombra en la capa de Belo', () => {
    const nombran = PRODUCTO.filter((a) => /belo_ejecutar_pago|ejecutarPagoAtomico/.test(sinComentarios(FUENTES.get(a) ?? '')));
    expect(nombran.sort()).toEqual(['belo/index.ts', 'belo/supabase.ts', 'datos/tipos-db.ts']);
  });

  it('confirmarPago solo se invoca desde el manejador del botón y el canje del enlace', () => {
    const llamadas = PRODUCTO.filter((a) => a !== PAGO && /\bconfirmarPago\s*\(/.test(sinComentarios(FUENTES.get(a) ?? '')));
    expect(llamadas.sort()).toEqual([MANEJADOR_BOTON, CANJEAR].sort());
  });

  it('S-167: el canje invoca confirmarPago exactamente una vez y no llama a pagos.ejecutar ni al gateway', () => {
    const codigo = sinComentarios(FUENTES.get(CANJEAR) ?? '');
    expect([...codigo.matchAll(/\bconfirmarPago\s*\(/g)]).toHaveLength(1);
    expect(codigo).not.toMatch(/\bpagos\s*\.\s*ejecutar\b|\bobtenerBelo\b/);
    expect([...(GRAFO.locales.get(CANJEAR) ?? [])].filter((d) => d.startsWith('belo/'))).toEqual([]);
  });

  it('el manejador del botón solo lo enruta el enrutador, y solo para callback_query', () => {
    expect(importadoresDe(MANEJADOR_BOTON)).toEqual(['telegram/enrutador.ts']);
    const codigo = sinComentarios(FUENTES.get('telegram/enrutador.ts') ?? '');
    const inicio = codigo.indexOf('if (callback) {');
    expect(inicio).toBeGreaterThan(-1);
    // Fin del bloque `if (callback) { … }` por emparejamiento de llaves.
    let profundidad = 0;
    let fin = codigo.length;
    for (let i = codigo.indexOf('{', inicio); i < codigo.length; i++) {
      if (codigo[i] === '{') profundidad++;
      if (codigo[i] === '}' && --profundidad === 0) {
        fin = i;
        break;
      }
    }
    // Todo uso del manejador (fuera de la línea del import) cae dentro de ese bloque.
    const usos = [...codigo.matchAll(/manejarCallbackPago/g)]
      .map((m) => m.index ?? -1)
      .filter((i) => !/\bimport\b[^;]*$/.test(codigo.slice(Math.max(0, i - 80), i)));
    expect(usos.length).toBeGreaterThan(0);
    for (const i of usos) expect(i > inicio && i < fin, `uso de manejarCallbackPago fuera del bloque callback (posición ${i})`).toBe(true);
  });

  it('panel/reglas.ts y excepciones/resolver.ts no los importa nada de src/telegram ni de src/ia', () => {
    for (const destino of [REGLAS, RESOLVER]) {
      const quienes = importadoresDe(destino).filter((a) => a.startsWith('telegram/') || a.startsWith('ia/'));
      expect(quienes, destino).toEqual([]);
    }
  });

  it('ni por importaciones indirectas desde ningún archivo de src/telegram o src/ia', () => {
    const origenes = [...delProducto('telegram/'), ...delProducto('ia/')];
    expect(violaciones(GRAFO, origenes, (a) => a === REGLAS || a === RESOLVER)).toEqual([]);
  });
});

describe('S-166: la emisión del enlace de verificación no paga', () => {
  const EMITIR = 'verificacion/emitir.ts';

  it('verificacion/emitir.ts existe', () => {
    expect(FUENTES.has(EMITIR)).toBe(true);
  });

  it('no importa @/pagos/confirmar ni nada de @/belo (directo)', () => {
    const especificadores = leerImportaciones(FUENTES.get(EMITIR) ?? '');
    expect(especificadores.filter((e) => /^@\/pagos\/confirmar$|^@\/belo(\/|$)/.test(e))).toEqual([]);
    const directas = [...(GRAFO.locales.get(EMITIR) ?? [])].filter((d) => d === PAGO || d.startsWith('belo/'));
    expect(directas).toEqual([]);
  });

  it('ni alcanza pagos/confirmar.ts ni el gateway del servidor (belo/index.ts) por el grafo completo', () => {
    expect(violaciones(GRAFO, [EMITIR], (a) => a === PAGO || a === 'belo/index.ts' || a === 'belo/supabase.ts')).toEqual([]);
  });

  it('no invoca confirmarPago ni pagos.ejecutar', () => {
    const codigo = sinComentarios(FUENTES.get(EMITIR) ?? '');
    expect(codigo).not.toMatch(/\bconfirmarPago\b|\bpagos\s*\.\s*ejecutar\b|\bobtenerBelo\b/);
  });

  it('fix S-166: verificacion/cerrar.ts (Cancelar con enlace vigente) tampoco alcanza el pago ni el gateway', () => {
    const CERRAR = 'verificacion/cerrar.ts';
    expect(FUENTES.has(CERRAR)).toBe(true);
    // Mismo criterio que emitir.ts: los tipos de `belo/gateway.ts` (vía las plantillas) no son el gateway del servidor.
    const prohibidos = [PAGO, CANJEAR, 'belo/index.ts', 'belo/supabase.ts'];
    expect(violaciones(GRAFO, [CERRAR], (a) => prohibidos.includes(a))).toEqual([]);
    const directas = [...(GRAFO.locales.get(CERRAR) ?? [])].filter((d) => d === PAGO || d.startsWith('belo/'));
    expect(directas).toEqual([]);
    expect(sinComentarios(FUENTES.get(CERRAR) ?? '')).not.toMatch(/\bconfirmarPago\b|\bpagos\s*\.\s*ejecutar\b|\bobtenerBelo\b/);
  });
});

describe('el modelo de IA no tiene herramientas ni números', () => {
  it('src/ia/cliente.ts es el único que importa @anthropic-ai/sdk', () => {
    const importan = PRODUCTO.filter((a) => [...(GRAFO.externos.get(a) ?? [])].some((e) => e.startsWith('@anthropic-ai/sdk')));
    expect(importan).toEqual(['ia/cliente.ts']);
  });

  it('ninguna llamada de src/ia pasa `tools` ni `tool_choice`', () => {
    for (const a of delProducto('ia/')) {
      const codigo = sinComentarios(FUENTES.get(a) ?? '');
      expect(codigo, a).not.toMatch(/\btools\s*:/);
      expect(codigo, a).not.toMatch(/\btool_choice\b/);
      expect(codigo, a).not.toMatch(/\bmcp_servers\b/);
    }
  });

  /** Recorre un esquema Zod y devuelve los tipos que no sean de la lista cerrada (texto, enum, null). */
  function tiposNoPermitidos(esquema: z.ZodType, ruta: string): string[] {
    const def = (esquema as unknown as { def: Record<string, unknown> }).def;
    const tipo = String(def.type);
    switch (tipo) {
      case 'enum':
      case 'string':
      case 'null':
        return [];
      case 'literal': {
        const valores = (def.values as unknown[]) ?? [];
        return valores.every((v) => typeof v === 'string' || v === null) ? [] : [`${ruta}: literal no textual`];
      }
      case 'nullable':
      case 'optional':
      case 'default':
      case 'readonly':
        return tiposNoPermitidos(def.innerType as z.ZodType, ruta);
      case 'array':
        return tiposNoPermitidos(def.element as z.ZodType, `${ruta}[]`);
      case 'union':
        return (def.options as z.ZodType[]).flatMap((o, i) => tiposNoPermitidos(o, `${ruta}|${i}`));
      case 'object': {
        const forma = def.shape as Record<string, z.ZodType>;
        return Object.entries(forma).flatMap(([k, v]) => tiposNoPermitidos(v, `${ruta}.${k}`));
      }
      default:
        return [`${ruta}: ${tipo}`];
    }
  }

  const esquemas = Object.entries(esquemasIa).filter(([, v]) => v instanceof z.ZodType) as [string, z.ZodType][];

  it('hay esquemas de salida que revisar', () => {
    expect(esquemas.map(([n]) => n)).toEqual(expect.arrayContaining(['esquemaIntencion', 'esquemaComparacion']));
  });

  it.each(esquemas)('ningún campo de %s es numérico (los montos nunca vienen de la IA)', (nombre, esquema) => {
    expect(tiposNoPermitidos(esquema, nombre)).toEqual([]);
  });

  it('el recorrido SÍ detecta un campo numérico (prueba del detector)', () => {
    expect(tiposNoPermitidos(z.strictObject({ intencion: z.enum(['a']), monto: z.number() }), 'x')).toEqual(['x.monto: number']);
    expect(tiposNoPermitidos(z.strictObject({ a: z.array(z.strictObject({ b: z.number().int().nullable() })) }), 'y')).toEqual([
      'y.a[].b: number',
    ]);
  });

  it('los esquemas son estrictos: un campo extra invalida la salida', () => {
    expect(esquemasIa.esquemaIntencion.safeParse({ intencion: 'ayuda', monto: 1 }).success).toBe(false);
    expect(esquemasIa.esquemaComparacion.safeParse({ coincide: 'si', categoria_mencionada: null, extra: 1 }).success).toBe(false);
  });
});

describe('la batería no lleva caracteres invisibles ni bidi literales', () => {
  const propios = [...FUENTES].filter(([a]) => a.startsWith('seguridad/'));

  it('hay archivos de la batería que revisar', () => {
    expect(propios.map(([a]) => a)).toEqual(expect.arrayContaining(['seguridad/casos.ts', 'seguridad/dobles.ts']));
  });

  it.each(propios)('%s usa escapes, nunca el carácter', (_archivo, codigo) => {
    expect(codigo).not.toMatch(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/u);
  });
});
