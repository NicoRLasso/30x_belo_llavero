import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { verificacionActiva } from './interruptor';

vi.mock('server-only', () => ({}));

/** Quita comentarios (mismo criterio que `src/seguridad/estructura.test.ts`). */
function sinComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

afterEach(() => vi.unstubAllEnvs());

describe('verificacionActiva', () => {
  it('solo "1" la enciende', () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    expect(verificacionActiva()).toBe(true);
  });

  it.each([undefined, '', '0', 'true', 'yes', ' 1', '1 ', 'TRUE'])('%j la deja apagada', (valor) => {
    vi.stubEnv('VERIFICACION_SIMULADA', valor);
    expect(verificacionActiva()).toBe(false);
  });

  it('se lee en cada llamada (no queda fijada al cargar el módulo)', () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    expect(verificacionActiva()).toBe(true);
    vi.stubEnv('VERIFICACION_SIMULADA', '0');
    expect(verificacionActiva()).toBe(false);
  });
});

/** Archivos de producción de src/verificacion (sin tests ni dobles). */
function archivosDeVerificacion(): string[] {
  const raiz = resolve(import.meta.dirname);
  const salida: string[] = [];
  const recorrer = (dir: string) => {
    for (const n of readdirSync(dir)) {
      const c = join(dir, n);
      if (statSync(c).isDirectory()) {
        if (n !== 'testing') recorrer(c);
      } else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) salida.push(c);
    }
  };
  recorrer(raiz);
  return salida;
}

/** Código fuera de cualquier bloque `{ … }` (nivel superior del módulo). */
function nivelSuperior(codigo: string): string {
  let profundidad = 0;
  let salida = '';
  for (const ch of sinComentarios(codigo)) {
    if (ch === '{') profundidad++;
    if (profundidad === 0) salida += ch;
    if (ch === '}') profundidad = Math.max(0, profundidad - 1);
  }
  return salida;
}

describe('src/verificacion no lee el entorno al cargarse', () => {
  const archivos = archivosDeVerificacion();

  it('hay archivos que revisar', () => {
    expect(archivos.map((a) => a.split('/').pop()).sort()).toEqual(
      expect.arrayContaining(['emitir.ts', 'interruptor.ts', 'tokens.ts']),
    );
  });

  it.each(archivos)('%s no menciona process.env en el nivel superior', (archivo) => {
    expect(nivelSuperior(readFileSync(archivo, 'utf8'))).not.toMatch(/process\s*\.\s*env/);
  });

  it('el detector sí ve un process.env en el nivel superior', () => {
    expect(nivelSuperior("const x = process.env.APP_URL;\nfunction f() { return process.env.Y; }")).toMatch(/process\.env/);
    expect(nivelSuperior('function f() { return process.env.Y; }')).not.toMatch(/process\.env/);
  });

  it('se importan con APP_URL y VERIFICACION_SIMULADA sin definir sin lanzar', async () => {
    vi.stubEnv('APP_URL', undefined);
    vi.stubEnv('VERIFICACION_SIMULADA', undefined);
    vi.resetModules();
    await expect(import('./interruptor')).resolves.toBeDefined();
    await expect(import('./tokens')).resolves.toBeDefined();
    await expect(import('./emitir')).resolves.toBeDefined();
  });
});
