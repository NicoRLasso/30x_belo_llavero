---
id: S-149
titulo: Sistema visual - tokens de color y tipografía inspirados en Belo (tema oscuro, Inter, sin logo)
estado: verificado-auto   # tokens añadidos sin cambiar ninguna página; falta comparar capturas del panel antes y después (S-154)
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 0
  verificabilidad: 1
  razonamiento: 1
  total: 4
modelo: sonnet
estimado_min: 35
depende_de: [docs/research/belo-marca-y-pitch.md (ya existe); paleta inspirada en Belo ya aprobada por el usuario y registrada en docs/decisiones.md]
paso_demo: entrada (lo primero que ve el jurado); base de S-150, S-151 y S-153
---

## Objetivo

Dejar en `src/app/globals.css` los tokens de color y la tipografía Inter que usan la página de entrada (tema oscuro) y la escena, y una escala violeta con la que S-153 tiñe el panel (que sigue claro, como la página de empresas de Belo). El panel y `/demo/qr` no cambian en esta spec.

## Puerta de entrada

- Cumplida: el usuario aprobó la paleta inspirada en Belo (pese a la decisión del 27-nov de no confundirse con un producto oficial) y está en `docs/decisiones.md`.
- Los valores salen de `docs/research/belo-marca-y-pitch.md`, Tema 1 (leídos del sitio de Belo el 28-nov). Se permite ajustar luminosidad para cumplir contraste; cada ajuste se anota junto al token ("ajustado desde #xxxxxx por contraste").

## Antes de diseñar

El constructor carga y sigue la skill `ui-ux-pro-max:ui-ux-pro-max` y, para los tokens, `ui-ux-pro-max:design-system`. Si no puede cargarlas, se detiene y lo reporta.

## Fuera de alcance

- El logo "belo®", la "sonrisa" menta del logo, las fotos y la tarjeta del kit de prensa: no se usan, no se dibujan ni se imitan. "Belo Llavero" va en texto Inter, sin imitar el logotipo.
- El aspecto del panel o de `/demo/qr` (S-153). El `body` sigue con Geist hasta S-153.
- Textos, lógica y bot. Ningún texto del bot cambia en este lote.
- Cambio automático por `prefers-color-scheme`: la entrada es siempre oscura.

## Contrato (en `@theme` de `src/app/globals.css`, en hex, con un comentario que cita el archivo de investigación)

| Token | Valor de partida | Uso |
|---|---|---|
| `--color-noche` | #0f0f0f | Fondo de la entrada |
| `--color-carbon` | #1a1a1a | Tarjetas (radio 20 px) |
| `--color-carbon-2` | #121212 | Secciones y tarjetas secundarias |
| `--color-titular` | #ffffff | Titulares y fondo del botón primario (píldora, texto negro) |
| `--color-texto` | #e8e8e8 | Texto principal sobre oscuro |
| `--color-texto-suave` | #999999 | Cuerpo y texto secundario |
| `--color-violeta` | #5d18d1 | Marca: fondos de tarjetas destacadas y botones secundarios (nunca texto sobre oscuro) |
| `--color-violeta-2` | #5300da | Variante |
| `--color-menta` | #00ffb2 | Acento escaso: foco, visto bueno de la escena, detalles |
| `--color-menta-2` | #00e5a0 | Variante |
| `--color-lavanda` / `--color-lavanda-2` | #ede7fb / #f6f3fa | Fondos claros (panel en S-153) |
| `--color-marca-50` … `--color-marca-950` | 50 = #f6f3fa, 100 = #ede7fb, 600 = #5d18d1, 700 = #5300da, 800 = #4d00ae, 900 = #461699, 950 = #170b4d; el resto los interpola el constructor | Escala violeta que S-153 asigna a `teal` |
| `--color-plata` | lo define el constructor (gris metálico) | La línea de plata de la escena |
| `--color-aviso-fondo` / `--color-aviso-texto` | los define el constructor (ámbar sobre oscuro) | Etiqueta de prototipo: distinta del acento, para no confundirse con la marca |
| `--radius-tarjeta` | 20px | Tarjetas |
| `--font-marca` | Inter con `next/font/google` (licencia SIL OFL, según la investigación) | Tipografía |

Pares de contraste que deben cumplirse (test):

| Texto | Fondo | Mínimo |
|---|---|---|
| `titular`, `texto`, `texto-suave`, `aviso-texto` | `noche`, `carbon`, `carbon-2` | 4,5 |
| `aviso-texto` | `aviso-fondo` | 4,5 |
| #000000 | `titular`, `menta` | 4,5 |
| #ffffff | `violeta`, `violeta-2`, `marca-700`, `marca-800`, `marca-900` | 4,5 |
| `marca-900`, `marca-950` | #ffffff, `marca-50`, `marca-100` | 4,5 |
| `marca-50`, `marca-100`, `marca-200` | `marca-900` | 4,5 |
| `marca-800` | #ffffff, `marca-50` | 4,5 |
| `menta` (anillo de foco) | `noche`, `carbon` | 3 |
| `marca-600` (foco y bordes en claro) | #ffffff, `marca-50` | 3 |

## Criterios de aceptación

- [ ] `globals.css` define todos los tokens del contrato, en hex, con el comentario de fuente y las notas de ajuste.
- [ ] Test nuevo `src/estilo/contraste.test.ts`: lee `globals.css`, calcula la razón de contraste WCAG 2.x de cada par de la tabla (incluidos `marca-50/100/200` sobre `marca-900` y `marca-800` sobre blanco y sobre `marca-50`, pares que el panel usa hoy con `teal` y que S-153 hereda) y exige el mínimo; falla si falta un token.
- [ ] `src/app/layout.tsx` carga Inter con `next/font/google` y expone `--font-marca` en `<html>`; el `body` no cambia de fuente.
- [ ] Ningún archivo nuevo contiene el logo, la sonrisa, imágenes de terceros ni URLs externas de fuentes.
- [ ] Sin dependencias nuevas: `git diff main -- package.json pnpm-lock.yaml` vacío.
- [ ] Capturas de `/panel` y `/demo/qr` antes y después: sin cambio visible.
- [ ] `pnpm check` y `pnpm build` en verde.

## Verificación

```bash
pnpm vitest run src/estilo/contraste.test.ts          # esperado: todos los pares pasan
grep -c -E -- "--color-(noche|carbon|titular|texto|violeta|menta|lavanda|marca-|plata|aviso)" src/app/globals.css   # esperado: >= 25
grep -n "Inter" src/app/layout.tsx                      # esperado: 1 o más
git diff main -- package.json pnpm-lock.yaml | wc -l    # esperado: 0
pnpm check; echo "exit=$?"; pnpm build; echo "exit=$?"
```

El verificador compara cada hex con la tabla de colores de `docs/research/belo-marca-y-pitch.md`.

## Archivos y contratos

Tocar: `src/app/globals.css`, `src/app/layout.tsx`. Crear: `src/estilo/contraste.ts`, `src/estilo/contraste.test.ts`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Dos archivos existentes y un módulo pequeño nuevo |
| Ambigüedad | 1 | Valores dados por la investigación; quedan la interpolación de la escala y los ajustes de contraste |
| Novedad | 0 | Tailwind v4 `@theme` y `next/font` ya en uso |
| Riesgo | 0 | Cosmético |
| Verificabilidad | 1 | El test decide el contraste; el cotejo con la fuente es manual |
| Razonamiento | 1 | Depende de la investigación y de la confirmación del usuario |
| **Total** | **4** | Tabla 4 a 7 → `sonnet`. Ningún criterio en 2 |

## Shadow

Pendiente. Posible C7 (decisión del 27-nov). Por eso la puerta exige la confirmación del usuario y una línea en `decisiones.md`. Mitigación: sin logo ni sonrisa, etiqueta de prototipo en un color distinto del de la marca, pie "No es un producto de Belo".

## Historial

- 28-nov: actualizada con la paleta verificada (`belo-marca-y-pitch.md`) y el tema oscuro para la entrada.
- 28-nov: tras el shadow, el test de contraste cubre también los pares del panel (`marca-50/100/200` sobre `marca-900`; `marca-800` sobre blanco y `marca-50`). Paleta aprobada por el usuario (`decisiones.md`).
