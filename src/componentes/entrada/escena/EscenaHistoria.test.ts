import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EscenaHistoria } from './EscenaHistoria';
import { HISTORIA } from './textosHistoria';

describe('EscenaHistoria (S-152)', () => {
  const html = renderToStaticMarkup(createElement(EscenaHistoria));

  it('cuenta la historia con las cifras de la demo', () => {
    for (const cifra of ['$800.000', '$150.000', '$428.000', '$35.000']) expect(html).toContain(cifra);
    expect(html).toContain('Tengo que enviarle plata a mi mamá.');
    expect(html).toContain('Tienda Don Jose');
    expect(html).toContain('El resto sigue en dólares digitales');
  });

  it('la figura describe la historia y lo animado va oculto a lectores de pantalla', () => {
    expect(html).toContain('role="img"');
    expect(html).toContain(HISTORIA.alt.slice(0, 40));
    expect(html).toContain('data-escena-historia');
    // lista sr-only con los cinco pasos
    expect(html.match(/<li>/g)?.length).toBe(5);
    expect(html).toContain('class="sr-only"');
  });

  it('el chat es genérico: sin marcas ni palabras vetadas', () => {
    const texto = JSON.stringify(HISTORIA).toLowerCase();
    for (const vetada of ['whatsapp', 'belo', 'agente', 'qr verificado']) expect(texto).not.toContain(vetada);
  });

  it('trae el botón de pausa, accesible y sin pulsar', () => {
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain(HISTORIA.pausar);
  });

  it('no usa dangerouslySetInnerHTML', () => {
    expect(html).not.toContain('dangerouslySetInnerHTML');
  });
});
