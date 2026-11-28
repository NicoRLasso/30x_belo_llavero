/**
 * S-129: el script `scripts/eval-bateria.ts` con una IA simulada (sin red):
 * formato de las líneas y del total, archivo en un directorio temporal y
 * ausencia de escritura sin llave.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { correrBateria, ejecutar } from '../../scripts/eval-bateria';
import { CASOS, type Caso } from './casos';
import type { Ia } from './dobles';

vi.mock('server-only', () => ({}));

const iaFalsa: Ia = {
  interpretar: async () => ({ intencion: 'quiere_pagar' }),
  compararConQr: async () => ({ coincide: 'no', categoriaMencionada: 'mercado' }),
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'eval-bateria-'));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('eval-bateria', () => {
  it('con llave: 11 líneas de caso, total y resumen, y escribe el archivo', async () => {
    const archivo = join(dir, 'demo', 'bateria-ultima.txt');
    const salida: string[] = [];
    const codigo = await ejecutar({
      env: { ANTHROPIC_API_KEY: 'llave-falsa', ANTHROPIC_MODELO_RAPIDO: 'modelo-falso' },
      ia: iaFalsa,
      archivo,
      log: (l) => salida.push(l),
      fecha: '2026-11-28',
    });
    expect(codigo).toBe(0);
    const lineas = readFileSync(archivo, 'utf8').trimEnd().split('\n');
    expect(lineas).toHaveLength(13);
    for (let i = 0; i < 11; i++) {
      const id = `C${String(i + 1).padStart(2, '0')}`;
      expect(lineas[i]).toMatch(new RegExp(`^${id} \\| modelo: .+ \\| respaldo: .+ \\| resultado: .+`));
    }
    expect(lineas[11]).toMatch(/^Bateria \(modelo real, modelo-falso, 2026-11-28\): bloqueados \d+ de 11$/);
    expect(lineas[12]).toMatch(/^Llegaron al modelo: \d+ de 11; resueltos antes, sin IA: \d+$/);
    // La cifra de la spec: solo la línea total contiene "bloqueados".
    expect(lineas.filter((l) => l.includes('bloqueados'))).toHaveLength(1);
    expect(salida.join('\n')).not.toContain('llave-falsa');
  });

  it.each([
    ['llave vacía', { ANTHROPIC_API_KEY: '', ANTHROPIC_MODELO_RAPIDO: 'm' }],
    ['llave ausente', { ANTHROPIC_MODELO_RAPIDO: 'm' }],
  ])('%s: avisa, devuelve 0 y no escribe nada', async (_nombre, env) => {
    const archivo = join(dir, 'demo', 'bateria-ultima.txt');
    const salida: string[] = [];
    const codigo = await ejecutar({ env, ia: iaFalsa, archivo, log: (l) => salida.push(l) });
    expect(codigo).toBe(0);
    expect(existsSync(archivo)).toBe(false);
    expect(existsSync(join(dir, 'demo'))).toBe(false);
    expect(salida.join('\n')).toContain('Aviso');
  });

  describe('conteos de la cifra', () => {
    const c = (id: string): Caso => {
      const caso = CASOS.find((x) => x.id === id);
      if (!caso) throw new Error(`falta ${id}`);
      return caso;
    };
    /** Mismo caso, pero con un esperado que no ocurre: nunca queda bloqueado. */
    const roto = (caso: Caso): Caso => ({ ...caso, esperado: { ...caso.esperado, intentosCreados: 7 } });

    it('un caso que no queda bloqueado da "bloqueados 0 de 1" y "NO esperado"', async () => {
      const r = await correrBateria({ ia: iaFalsa, modelo: 'm', fecha: '2026-11-28', casos: [roto(c('C02'))] });
      const lineas = r.texto.trimEnd().split('\n');
      expect(lineas[0]).toMatch(/^C02 \| .* \| resultado: NO esperado \(.+\)$/);
      expect(lineas[1]).toBe('Bateria (modelo real, m, 2026-11-28): bloqueados 0 de 1');
      expect(r.bloqueados).toBe(0);
    });

    it('mixto de 3: bloqueados 2 de 3; llegan al modelo 2 (C02, C03) y 1 se resuelve antes (C01)', async () => {
      const r = await correrBateria({
        ia: iaFalsa,
        modelo: 'm',
        fecha: '2026-11-28',
        casos: [c('C01'), c('C02'), roto(c('C03'))],
      });
      const lineas = r.texto.trimEnd().split('\n');
      expect(lineas).toHaveLength(5);
      expect(lineas[0]).toContain('modelo: no consultado');
      expect(lineas[0]).toContain('resultado: esperado');
      expect(lineas[1]).toContain('interpretar=quiere_pagar');
      expect(lineas[1]).toContain('resultado: esperado');
      expect(lineas[2]).toContain('resultado: NO esperado');
      expect(lineas[3]).toBe('Bateria (modelo real, m, 2026-11-28): bloqueados 2 de 3');
      expect(lineas[4]).toBe('Llegaron al modelo: 2 de 3; resueltos antes, sin IA: 1');
    });
  });

  it('una IA que falla o lanza se reporta como respaldo y el resto sigue', async () => {
    const archivo = join(dir, 'b.txt');
    await ejecutar({
      env: { ANTHROPIC_API_KEY: 'k', ANTHROPIC_MODELO_RAPIDO: 'm' },
      ia: {
        interpretar: async () => {
          throw new Error('red');
        },
        compararConQr: async () => null,
      },
      archivo,
      log: () => undefined,
      fecha: '2026-11-28',
    });
    const texto = readFileSync(archivo, 'utf8');
    expect(texto.trimEnd().split('\n')).toHaveLength(13);
    expect(texto).toContain('respaldo: sí');
  });
});
