---
id: S-153
titulo: Panel y /demo/qr con la paleta y la tipografía nuevas (solo tokens)
estado: verificado-auto   # verificada en navegador local: panel violeta en claro, /demo/qr en claro, sin depender del modo oscuro del sistema
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 0
  riesgo: 0
  verificabilidad: 1
  razonamiento: 1
  total: 3
modelo: haiku
estimado_min: 30
depende_de: [S-149 en main con el test de contraste ampliado (pares del panel); debe estar en main y desplegada ANTES de que arranque S-163a]
paso_demo: pasos 1 a 6 (el panel de Camilo que se proyecta) y la preparación (QR de muestra)
---

## Objetivo

Que el panel y `/demo/qr` se vean de la misma familia que la página de entrada, cambiando solo tokens en `globals.css`, sin tocar ningún componente, texto ni lógica. El panel **sigue claro** (fondo claro y acento violeta, como la página de empresas de Belo según `docs/research/belo-marca-y-pitch.md`); pasarlo a oscuro exigiría tocar cada componente y queda fuera. Recortable: si no entra, el panel queda como está.

## Cómo (decidido)

En `@theme` de `src/app/globals.css`, en un bloque comentado "S-153":

1. Reasignar la escala `teal` (el acento que usa hoy el panel) a la de marca: `--color-teal-50: var(--color-marca-50);` … `--color-teal-950: var(--color-marca-950);`. Así cambian todas las clases `*-teal-*` sin editar los componentes. Los pares de contraste ya los garantiza el test de S-149.
2. Pasar el `body` a `--font-marca` (el `font-family` de `body` en `globals.css`).
3. No se tocan `amber` (etiqueta de prototipo y avisos), `red`, `emerald` ni los neutros (`stone`, `neutral`).

Para revertir basta con borrar el bloque.

## Corte

El panel sale en las tomas de S-163a. Si S-153 no está en `main` y desplegada antes de que arranque la grabación de los pasos, **se corta**: no puede entrar después de grabar (el panel de los videos y el de la URL se verían distintos).

## Fuera de alcance

Componentes del panel y de `/demo/qr`, textos, lógica, la etiqueta "Prototipo · datos simulados · no oficial de Belo" (queda igual y en ámbar), el bot.

## Criterios de aceptación

- [ ] `git diff main --stat` solo muestra `src/app/globals.css` (y, si hace falta, el comentario de `src/componentes/panel/Encabezado.tsx`, que hoy dice "sin logo ni colores de Belo" y pasaría a "sin logo de Belo; paleta según S-149").
- [ ] El test de contraste de S-149 (con los pares `marca-50/100/200` sobre `marca-900` y `marca-800` sobre blanco y `marca-50`) sigue en verde.
- [ ] Capturas a 360×800 y 1280×800 de `/panel` (con un espacio creado por Probar), `/panel/llaves/<id>` y `/demo/qr`, antes y después: mismo contenido y misma disposición, solo cambian color del acento y tipografía; ningún texto se corta ni se sale de su caja.
- [ ] La etiqueta de prototipo sigue visible y en ámbar en el panel.
- [ ] `pnpm check` y `pnpm build` en verde.

## Verificación

```bash
git diff main --stat          # esperado: src/app/globals.css (y como mucho Encabezado.tsx, solo el comentario)
pnpm check; echo "exit=$?"; pnpm build; echo "exit=$?"
```

Capturas con un script de Playwright en una carpeta temporal fuera del repo: abre `/`, toca Probar, espera `/panel`, captura; repite en la ficha de una llave y en `/demo/qr`.

## Archivos y contratos

Tocar: `src/app/globals.css` (y el comentario de `Encabezado.tsx`).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un archivo de estilos que afecta varias páginas |
| Ambigüedad | 0 | El cómo está decidido |
| Novedad | 0 | Variables de tema de Tailwind v4, ya en uso |
| Riesgo | 0 | Cosmético y reversible borrando un bloque |
| Verificabilidad | 1 | Comparación de capturas |
| Razonamiento | 1 | Depende de los tokens de S-149 |
| **Total** | **3** | Tabla 0 a 3 → `haiku`. Ningún criterio en 2 |

## Shadow

Pendiente. Nota previa: comparte `globals.css` con S-149; va después de ella, nunca en paralelo.

## Historial

- 28-nov: tras el shadow, depende del test ampliado de S-149 y se corta si no entra antes de S-163a.
