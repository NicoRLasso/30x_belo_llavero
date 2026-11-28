---
id: S-152
titulo: Animación de la escena - la llave viaja por la línea de plata y aparece el visto bueno
estado: aprobada
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 1
  riesgo: 0
  verificabilidad: 2
  razonamiento: 1
  total: 6
modelo: sonnet
estimado_min: 45
depende_de: [S-151]
paso_demo: entrada (la historia en movimiento)
---

## Objetivo

Animar la escena de S-151 con CSS para que cuente la historia en unos 8 segundos, sin JavaScript para la animación, sin bloquear la carga y con una versión quieta para quien prefiere menos movimiento.

## Guion de la animación (un ciclo de unos 8 s)

| Tiempo | Qué pasa |
|---|---|
| 0 a 1 s | Quietud: titilan dos o tres ventanas de la ciudad; la señora mira su celular frente al QR |
| 1 a 2 s | La persona de afuera toca su celular; el celular brilla |
| 2 a 4,5 s | La llave con la moneda viaja por la línea de plata (la línea se dibuja a su paso) |
| 4,5 a 5,5 s | La llave llega al celular de la señora frente al QR |
| 5,5 a 7 s | Aparece el visto bueno en ese celular; el tendero hace un gesto |
| 7 a 8 s | Pausa en el cuadro final |

Movimiento con `steps()` para el aire de pixel art. Se repite **como mucho 3 veces** y queda quieto en el cuadro final (el mismo de S-151).

## Fuera de alcance

Cambiar el dibujo de S-151 (salvo clases o `id` para animar), la página (S-150), sonido, librerías de animación, canvas.

## Requisitos

- Animación solo con CSS (`@keyframes` en `escena.module.css`), sobre `transform` y `opacity` (no animar `width`, `height`, `top` ni `left`).
- `@media (prefers-reduced-motion: reduce)`: sin animación, se ve el cuadro final.
- Botón **Pausar animación** / **Reanudar animación** (componente cliente pequeño, `BotonPausa.tsx`), con `aria-pressed`, foco visible y alcanzable con teclado; cambia `animation-play-state` por una clase. Es el único JavaScript nuevo. No aparece con `prefers-reduced-motion`.
- La animación empieza sin esperar a que cargue JavaScript; el botón se hidrata después.
- Sin saltos de diseño: nada de la animación cambia el tamaño de la caja.

## Criterios de aceptación

- [ ] Con `reducedMotion: 'reduce'` (Playwright), ningún elemento de la escena tiene animación activa (`getAnimations()` vacío) y se ve el visto bueno.
- [ ] Sin preferencia, tras 30 s no queda ninguna animación en curso (`getAnimations()` sin estados `running`).
- [ ] El botón pausa y reanuda; se activa con Enter y con Espacio; `aria-pressed` cambia.
- [ ] Lighthouse móvil: CLS ≤ 0,05; Accesibilidad ≥ 95; `errors-in-console` aprobada; LCP no peor que la línea base de S-154 más 10 %.
- [ ] El JavaScript de cliente nuevo es solo `BotonPausa.tsx` (`grep -rl "'use client'" src/componentes/entrada/escena/` devuelve un archivo).
- [ ] `pnpm check` y `pnpm build` en verde.
- [ ] Revisión humana (usuario, con un video corto de pantalla o un GIF que adjunta el verificador): la historia se entiende sin leer.

## Verificación

```bash
pnpm check; echo "exit=$?"; pnpm build; echo "exit=$?"
grep -rl "'use client'" src/componentes/entrada/escena/ | wc -l   # esperado: 1
grep -rnE "animation[^;]*(width|height|top|left)" src/componentes/entrada/escena/; echo "grep=$?"   # esperado: grep=1
```

Lighthouse como en S-150. Movimiento reducido, fin de la animación y botón con un script de Playwright en carpeta temporal fuera del repo; grabación con `recordVideo` de Playwright para la revisión humana.

## Archivos y contratos

Crear: `src/componentes/entrada/escena/escena.module.css`, `src/componentes/entrada/escena/BotonPausa.tsx`. Tocar: `EscenaIsometrica.tsx` (clases) y, si hace falta, los cuartos de S-151.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Una carpeta, dos archivos nuevos y clases en los de S-151 |
| Ambigüedad | 1 | Guion por segundos fijado; quedan detalles de movimiento |
| Novedad | 1 | Primera animación de SVG con CSS en el repo |
| Riesgo | 0 | Cosmético |
| Verificabilidad | 2 | Juicio cualitativo, además de las medidas automáticas |
| Razonamiento | 1 | Depende de S-151 |
| **Total** | **6** | Tabla 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet` (se cumple) |

## Corte

Si a las **15:30** no está aprobada, se descarta y queda la versión quieta de S-151. No se reintenta después.

## Shadow

Pendiente.

## Historial

—
