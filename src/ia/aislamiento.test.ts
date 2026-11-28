import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIRECTORIO = import.meta.dirname;

const PROHIBIDOS = [
  /(^|\/)pagos(\/|$)/,
  /(^|\/)belo(\/|$)/,
  /(^|\/)panel(\/|$)/,
  /(^|\/)datos(\/|$)/,
  /(^|\/)excepciones\/resolver(\/|$|\.)/,
  /(^|\/)telegram(\/|$)/,
];

function especificadores(codigo: string): string[] {
  const encontrados: string[] = [];
  const patron = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;
  for (const m of codigo.matchAll(patron)) {
    if (m[1]) encontrados.push(m[1]);
  }
  return encontrados;
}

describe('aislamiento de src/ia', () => {
  const archivos = readdirSync(DIRECTORIO).filter(
    (f) => f.endsWith('.ts') && f !== 'aislamiento.test.ts',
  );

  it('hay archivos que revisar', () => {
    expect(archivos).toEqual(expect.arrayContaining(['index.ts', 'cliente.ts', 'esquemas.ts', 'prompts.ts']));
  });

  it('ningún archivo importa pagos, belo, panel, datos, excepciones/resolver ni telegram', () => {
    const infracciones: string[] = [];
    for (const archivo of archivos) {
      const codigo = readFileSync(join(DIRECTORIO, archivo), 'utf8');
      for (const esp of especificadores(codigo)) {
        if (PROHIBIDOS.some((p) => p.test(esp))) infracciones.push(`${archivo}: ${esp}`);
      }
    }
    expect(infracciones).toEqual([]);
  });

  it('solo cliente.ts importa el SDK de Anthropic', () => {
    const conSdk = archivos.filter((f) => !f.endsWith('.test.ts')).filter((f) =>
      especificadores(readFileSync(join(DIRECTORIO, f), 'utf8')).some((e) => e.startsWith('@anthropic-ai/sdk')),
    );
    expect(conSdk).toEqual(['cliente.ts']);
  });

  it('el detector de imports sí reconoce un import prohibido', () => {
    const esp = especificadores(`import { x } from '@/belo/gateway';\nconst y = await import("../pagos/mover");`);
    expect(esp.filter((e) => PROHIBIDOS.some((p) => p.test(e)))).toEqual(['@/belo/gateway', '../pagos/mover']);
  });
});
