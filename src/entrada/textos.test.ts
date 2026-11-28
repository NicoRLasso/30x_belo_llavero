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
    const todos = [...Object.values(TEXTOS).flat(), ...Object.values(DEMUESTRA_QR), ETIQUETA_PROTOTIPO];
    expect(buscarPalabrasProhibidas(todos.join(' \n '))).toEqual([]);
  });

  it.each(VARIANTES)('la variante %s lleva la etiqueta de prototipo, un solo h1 y el repositorio', (v) => {
    const h = html(v);
    expect(h).toContain('Prototipo de hackathon · datos simulados · no oficial de Belo');
    expect(h.match(/<h1[ >]/g)).toHaveLength(1);
    expect(h).toContain('Qué es real y qué es simulado');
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

  it('las listas de real y simulado dicen solo lo que es cierto', () => {
    expect(TEXTOS.real).toContain('La comprensión de mensajes con IA: solo interpreta; no decide ni paga');
    expect(TEXTOS.real).toContain('La actualización en vivo del panel');
    expect(TEXTOS.simulado).toContain('La verificación de identidad del dueño: no se hace en el prototipo; se da por hecha.');
    expect(html('normal')).not.toContain('barandas');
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

  it('real y simulado son idénticos a los de S-128', () => {
    expect(TEXTOS.real).toEqual([
      'El bot de Telegram',
      'La lectura del QR con el formato público de Bre-B',
      'Las reglas de la llave',
      'La aprobación del dueño',
      'La comprensión de mensajes con IA: solo interpreta; no decide ni paga',
      'La actualización en vivo del panel',
    ]);
    expect(TEXTOS.simulado).toEqual([
      'La cuenta Belo',
      'Los dólares digitales',
      'La conversión y el pago al comercio',
      'Los QR: son de muestra',
      'El costo de conversión (1 %): es ilustrativo',
      'La verificación de identidad del dueño: no se hace en el prototipo; se da por hecha.',
    ]);
  });

  it('la portada lleva intención, línea de IA, escena y los enlaces de ancla según la variante', () => {
    for (const v of VARIANTES) {
      const h = html(v);
      expect(h).toContain(TEXTOS.intencion);
      expect(h).toContain(TEXTOS.ia);
      expect(h).toContain(TEXTOS.escenaAfuera);
      expect(h).toContain('sobre la cuenta del dueño');
    }
    expect(html('normal')).toContain('href="#pruebalo"');
    expect(html('normal')).toContain('href="/demo/qr"');
    expect(html('lleno')).not.toContain('href="#');
    expect(html('lleno')).not.toContain('href="/demo/qr"');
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
