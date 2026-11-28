import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Entrada, varianteDe, type VarianteEntrada } from '@/componentes/entrada/Entrada';
import { Escena } from '@/componentes/entrada/escena/Escena';
import { EscenaHistoria } from '@/componentes/entrada/escena/EscenaHistoria';
import { Video } from '@/componentes/entrada/Video';
import { buscarPalabrasProhibidas } from '@/dominio/palabras-prohibidas';
import { cadenaMuestra, MUESTRAS } from '@/qr/muestras';
import { DEMUESTRA_QR, ETIQUETA_PROTOTIPO, TEXTOS } from './textos';

const BOTON = createElement('button', { type: 'submit' }, TEXTOS.botonProbar);

function html(v: VarianteEntrada): string {
  return renderToStaticMarkup(createElement(Entrada, { variante: v, botonProbar: BOTON }));
}

/** Solo el texto visible, sin etiquetas ni atributos. */
function texto(v: VarianteEntrada): string {
  return html(v).replace(/<[^>]*>/g, ' ');
}

const VARIANTES: VarianteEntrada[] = ['normal', 'vencido', 'lleno'];
const NO_DEBEN_APARECER = [/agente/i, /verificado/i, /garantizado/i, /rendimiento/i, /autorizado/i, /superfinanciera/i, /QR verificado/i, /más barato/i, /Belo ofrece/i];

describe('página de entrada (S-128)', () => {
  it.each(VARIANTES)('el texto visible de la variante %s no tiene palabras prohibidas', (v) => {
    expect(buscarPalabrasProhibidas(texto(v))).toEqual([]);
    for (const patron of NO_DEBEN_APARECER) expect(texto(v)).not.toMatch(patron);
  });

  it('todos los textos fijos y los de los QR pasan el filtro', () => {
    const todos = [...Object.values(TEXTOS).flat(2).flatMap((t) => (typeof t === 'string' ? [t] : Object.values(t))), ...Object.values(DEMUESTRA_QR), ETIQUETA_PROTOTIPO];
    expect(buscarPalabrasProhibidas(todos.join(' \n '))).toEqual([]);
  });

  it.each(VARIANTES)('la variante %s lleva un solo h1, el aviso único en el pie y el repositorio', (v) => {
    const h = html(v);
    expect(h).toContain(TEXTOS.pieAviso);
    expect(h).not.toContain(ETIQUETA_PROTOTIPO);
    expect(h.match(/<h1[ >]/g)).toHaveLength(1);
    expect(h).toContain(TEXTOS.construidoTitulo);
    expect(h).toContain('https://github.com/NicoRLasso/30x_belo_llavero');
    expect(h).toContain('rel="noopener noreferrer"');
    expect(h).not.toContain('dangerouslySetInnerHTML');
  });

  it('la página ya no lleva la sección de video', () => {
    for (const v of VARIANTES) {
      expect(html(v)).not.toContain('id="video"');
      expect(html(v)).not.toContain('próximamente');
    }
  });

  it('con video https usa iframe o video; con otro esquema ignora el enlace', () => {
    expect(renderToStaticMarkup(createElement(Video, { url: 'https://example.com/embed/1' }))).toContain('<iframe');
    expect(renderToStaticMarkup(createElement(Video, { url: 'https://example.com/v.mp4' }))).toContain('<video');
    expect(renderToStaticMarkup(createElement(Video, { url: 'javascript:alert(1)' }))).toContain('próximamente');
  });

  it('normal y vencido tienen el botón Probar y los tres pasos; lleno no', () => {
    expect(html('normal')).toContain('>Probar<');
    expect(html('vencido')).toContain('>Probar<');
    expect(html('vencido')).toContain(TEXTOS.vencido);
    expect(html('normal')).not.toContain(TEXTOS.vencido);
    const lleno = html('lleno');
    expect(lleno).not.toContain('Probar');
    expect(lleno).toContain(TEXTOS.lleno);
    expect(lleno).not.toContain(TEXTOS.paso1);
  });

  it('los parámetros solo eligen entre textos fijos', () => {
    expect(varianteDe({})).toBe('normal');
    expect(varianteDe({ vencido: '1' })).toBe('vencido');
    expect(varianteDe({ lleno: '1' })).toBe('lleno');
    expect(varianteDe({ lleno: '1', vencido: '1' })).toBe('lleno');
    expect(varianteDe({ vencido: '<script>alert(1)</script>' })).toBe('normal');
    expect(varianteDe({ lleno: ['1', '1'] })).toBe('normal');
  });

  it('la lista de lo que funciona describe lo real y la IA solo interpreta', () => {
    expect(TEXTOS.construido).toHaveLength(5);
    expect(TEXTOS.construido.join(' ')).toContain('huella o Face ID, simulados en la demo');
    expect(TEXTOS.construido.join(' ')).not.toMatch(/1\.900|pruebas automáticas/);
    expect(TEXTOS.paso3Detalle).toContain('confirma que eres tú');
    expect(TEXTOS.construido.some((t) => /no paga, no aprueba ni cambia reglas/.test(t))).toBe(true);
    expect(TEXTOS.construido.some((t) => /Bre-B/.test(t))).toBe(true);
    expect(DEMUESTRA_QR.licorera).toBe('Categoría no permitida: no pasa sin el permiso del dueño.');
  });

  it('cada QR de muestra tiene su explicación y la cadena copiada es la del .txt', () => {
    for (const m of MUESTRAS) {
      expect(DEMUESTRA_QR[m.id]).toBeTruthy();
      const txt = readFileSync(join(process.cwd(), 'public', 'qr-demo', `${m.id}.txt`), 'utf8');
      expect(cadenaMuestra(m)).toBe(txt);
    }
  });
});

describe('página de entrada nueva (S-150)', () => {
  it('el titular no lleva ejemplos ni personajes', () => {
    expect(TEXTOS.frase).not.toMatch(/mam[aá]|camilo|gloria/i);
    expect(TEXTOS.frase).toBe('Comparte la plata con alguien de confianza sin entregarle la cuenta ni la tarjeta.');
  });

  it('el único aviso de que es una demo está en el pie, sin columna de carencias', () => {
    for (const v of VARIANTES) {
      const t = texto(v);
      // única excepción: la confirmación con huella o Face ID, "simulados en la demo"
      expect(t.replace('simulados en la demo', '')).not.toMatch(/simulad|prototipo|no oficial/i);
      expect(t.match(/datos de prueba/g)).toHaveLength(1);
      expect(t.match(/producto oficial de Belo/g)).toHaveLength(1);
      expect(t).not.toMatch(/rendimiento|ganancia|Superfinanciera|agente|QR verificado|más barato|Belo ofrece|cuenta verificada/i);
    }
    expect('construido' in TEXTOS && !('simulado' in TEXTOS)).toBe(true);
  });

  it('la sección de la llave explica cupo, reglas, destinatarios y qué pasa si algo se sale', () => {
    const t = TEXTOS.llaveIdeas.map((i) => `${i.titulo} ${i.texto}`).join(' ');
    expect(TEXTOS.llaveIdeas).toHaveLength(4);
    for (const palabra of ['cupo', 'tope por pago', 'botón', 'dueño', 'congelar', 'no al dueño', 'Telegram', 'solo entiende']) expect(t).toContain(palabra);
    const casos = TEXTOS.paraQuienCasos.join(' ');
    for (const palabra of ['otro país', 'estudia', 'código QR', 'Bre-B', 'No es para empresas']) expect(casos).toContain(palabra);
    expect(casos).not.toMatch(/cualquier comercio|efectivo|retiro/i);
  });

  it('la portada lleva intención, línea de IA, escena y los enlaces de ancla según la variante', () => {
    for (const v of VARIANTES) {
      const h = html(v);
      expect(h).toContain(TEXTOS.intencion);
      expect(h).toContain(TEXTOS.ia);
      expect(h).toContain(TEXTOS.escenaAfuera);
      expect(h).toContain('sobre la cuenta del dueño');
    }
    expect(html('normal')).toContain('href="#como-funciona"');
    expect(html('normal')).toContain('href="/demo/qr"');
    expect(html('lleno')).not.toContain('href="#');
    expect(html('lleno')).not.toContain('href="/demo/qr"');
  });

  it.each(VARIANTES)('la variante %s no repite ids (las anclas apuntan a un solo elemento)', (v) => {
    const ids = [...html(v).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('la escena es un figure con el texto alternativo', () => {
    const h = renderToStaticMarkup(createElement(Escena));
    expect(h).toContain('<figure');
    expect(h).toContain('role="img"');
    expect(h).toContain('aria-label="Ilustración: en otro país');
  });

  it('la portada monta la historia animada: figure con role img, rótulos y un solo botón de pausa', () => {
    const h = renderToStaticMarkup(createElement(EscenaHistoria));
    expect(h).toContain('<figure');
    expect(h).toContain('role="img"');
    expect(h).toContain('aria-label="Historia en cinco pasos');
    expect(html('normal')).toContain('data-escena-historia');
    expect(html('lleno')).toContain('data-escena-historia');
    expect(html('normal')).toContain(TEXTOS.escenaTienda);
  });
});
