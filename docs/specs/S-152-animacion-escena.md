---
id: S-152
titulo: Animación de la escena - la llave viaja por la línea de plata y aparece el visto bueno
estado: verificado-auto   # historia animada con dos celulares; verificada en navegador local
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

- 2026-11-28 · Cambio de dirección decidido por el usuario (reemplaza el guion de 8 s y el límite de 3 repeticiones): la escena isométrica es el escenario de una historia animada en bucle infinito de 20 s (18 s de historia + 2 s de pausa), con dos celulares simulados (app de quien envía y chat de quien recibe, genéricos, texto en HTML con Inter) que se funden con la ilustración, un rótulo por paso con puntos de progreso 1 a 5 y la página en tema claro. Componente nuevo `<EscenaHistoria />` (sin tocar `Entrada.tsx`). Con `prefers-reduced-motion: reduce` se muestra el cuadro final fijo (paso 5). Botón de pausa/reanudar (`BotonPausa.tsx`, único `'use client'`). Los criterios "tras 30 s no queda animación" y "cuadro final tras 3 repeticiones" ya no aplican (el bucle es infinito y se detiene con el botón o con movimiento reducido). Línea de tiempo (s): 0-3 pensamiento de la persona ("Tengo que enviarle plata a mi mamá.") y su celular se enciende (2,4); 3-7,5 aparece la app, "Invitar" se presiona (4,5) y la llave sale (5,0) y viaja por el arco de la línea hasta 7,5; 7,5-11 el chat recibe la invitación (8,2); 11-15 foto del QR (11,3), el cartel parpadea (11,8), cobro con "Pagar" (12,9), "Pagar" se presiona (14,0); 15-18 "Listo. Pagaste $35.000." (15,0), pantalla menta (15,2), visto bueno con rebote (15,4), tendero levanta el brazo (15,8-17,4), movimiento en la app (15,8); 18-20 pausa; 19,5-20 fundido para reiniciar. Estilos en `escena.css` (no `escena.module.css`: `next.config.ts` manda todo `*.css` por el cargador de Tailwind de Turbopack y lo vuelve global; las clases llevan el prefijo `esc-`).
- 2026-11-28 · Ritmo (usuario: "muy lenta"): el ciclo baja de 20 s a 13 s (mismos porcentajes de keyframes) y se redistribuyen los mensajes del chat para que cada texto nuevo quede quieto al menos ~1,5 s. Línea de tiempo (s, ciclo de 13): 0-1,9 pensamiento; 1,9-5,1 app, "Invitar" se presiona (2,9-3,2) y la llave viaja; 5,1-7,4 chat con la invitación (5,2), foto del QR (6,5); 7,4-10,0 cobro con "Pagar" (7,4; quieto 1,5 s), "Pagar" se presiona (9,1-9,4), "Listo. Pagaste $35.000." (9,4; en celular el chat se queda hasta 11,4 y recién entonces entra la app); 10,0-12,7 visto bueno, brazo y movimiento en la app; 12,7-13 fundido para reiniciar. El desplazamiento del chat es uno solo (7 em).
