import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buscarPalabrasProhibidas } from '@/dominio/palabras-prohibidas';
import { TEXTOS } from '@/entrada/textos';

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : [p];
  });
}

const raiz = process.cwd();
const fuentes = [...archivos(join(raiz, 'src/app/panel')), ...archivos(join(raiz, 'src/componentes/panel'))].filter(
  (f) => /\.tsx?$/.test(f) && !/\.test\./.test(f),
);

describe('aviso de demo en el panel (S-153)', () => {
  it('el aviso aparece una sola vez, en el pie del marco, y ya no hay etiqueta de prototipo arriba', () => {
    const usos = fuentes.filter((f) => readFileSync(f, 'utf8').includes('TEXTOS.pieAviso'));
    expect(usos).toHaveLength(1);
    expect(usos[0]).toMatch(/app[\\/]panel[\\/]layout\.tsx$/);
    for (const f of fuentes) {
      expect(readFileSync(f, 'utf8')).not.toMatch(/datos simulados|no oficial de Belo|Prototipo ·/);
    }
  });

  it('el texto del pie es el de la entrada y pasa el filtro de frases prohibidas', () => {
    expect(TEXTOS.pieAviso).toContain('Demo con datos de prueba');
    expect(buscarPalabrasProhibidas(TEXTOS.pieAviso)).toEqual([]);
  });

  it('el recuadro Pruébalo tú ya no usa el amarillo', () => {
    expect(readFileSync(join(raiz, 'src/componentes/panel/PruebaloTu.tsx'), 'utf8')).not.toMatch(/amber/);
  });
});
