---
id: S-168
titulo: Verificación simulada (3 de 3) - página /verificar "Confirma que eres tú" con huella o Face ID simulados
estado: propuesta
agente: constructor-web
complejidad:
  alcance: 1          # 2 a 5 archivos en src/app/verificar
  ambiguedad: 1       # textos y estados fijados; detalles visuales locales
  novedad: 0          # Next.js y los tokens del @theme ya en uso
  riesgo: 1           # muestra un monto y dispara el pago, pero solo llama a las rutas de S-167; no toca datos ni el pago
  verificabilidad: 2  # juicio visual y prueba en el navegador dentro de Telegram (celular y escritorio)
  razonamiento: 1     # depende del contrato de S-167; máquina de estados pequeña
  total: 6
modelo: sonnet        # total 6 -> tabla 4 a 7 = sonnet. Regla 1 (verificabilidad 2) -> mínimo sonnet: cumple. Regla 2 no aplica (riesgo 1). Regla 4: total < 10 y estimado <= 60
estimado_min: 50
depende_de: [S-167]   # solo el contrato (`src/verificacion/contrato.ts`); se construye en paralelo con S-166 usando un doble de fetch; la prueba real espera a S-167 desplegada
paso_demo: pasos 2 y 4 (la pantalla que ve el jurado entre Pagar y Listo)
---

## Objetivo

Gloria toca **Confirmar que soy yo** en el chat, se abre la página, ve el comercio y el monto, toca **Confirmar con huella o Face ID**, ve una lectura simulada de un segundo y una pantalla de éxito que le dice que vuelva al chat, donde ya está su comprobante.

## Fuera de alcance

- WebAuthn, passkeys, cámara, sensores o cualquier API del dispositivo: la lectura es una animación.
- Variante con Google o con PIN.
- Sesión de navegador: la página no usa cookies ni la sesión del panel.
- Cuadro nuevo en la historia animada de la entrada (se decide aparte; ver el plan).

## Diseño

### Archivos

- `src/app/verificar/page.tsx` (servidor): no lee el token ni ningún dato. Metadata `robots: { index: false, follow: false }`, `referrer: 'no-referrer'`, título "Confirma que eres tú · Belo Llavero". Pasa a la vista el enlace de vuelta `https://t.me/${TELEGRAM_BOT_USERNAME}` (si falta la variable, sin botón de vuelta).
- `src/app/verificar/Verificar.tsx` (`'use client'`): lee el token de `location.hash`, **lo quita de la barra de direcciones** de inmediato con `history.replaceState(null, '', '/verificar')` (así una captura o un "copiar enlace" no lo lleva), y lo guarda solo en memoria. Llama a `POST /api/verificacion/estado` y luego, al confirmar, a `POST /api/verificacion/confirmar`, con los tipos de `src/verificacion/contrato.ts`.
- `src/app/verificar/vista.ts`: función pura `vistaDe(respuesta) -> { titulo, cuerpo, accion }` para testear los textos de cada estado sin navegador.
- Si S-166 tuvo que pasar el token a la ruta (`/verificar/<token>`), la página lo lee de `params` en un cliente y lo demás no cambia.

### Estados y textos

| Estado | Título | Cuerpo | Acción |
|---|---|---|---|
| cargando | Un momento… | — | — |
| `listo` | Confirma que eres tú | `Vas a pagar $35.000 en Tienda Don Jose, Pereira.` / `Se paga con la plata de Camilo Ríos.` | Botón grande **Confirmar con huella o Face ID** |
| leyendo (local, ~1,2 s) | Leyendo… | Icono de huella con un barrido de luz menta; luego un visto bueno | — (botón deshabilitado) |
| `pagado` | Listo. Pagaste $35.000 | `En Tienda Don Jose. Tu comprobante ya está en el chat.` / `Pago simulado.` | **Volver al chat** (t.me) y la línea `O cierra esta ventana.` |
| `recotizado` | Actualicé la cotización | `El valor sigue siendo $35.000 en Tienda Don Jose. Confirma otra vez.` | El mismo botón grande |
| `procesando` | Estamos terminando tu pago | `Revisa el chat en unos segundos.` | Volver al chat |
| `ya_pagado` | Este pago ya se hizo | `Tu comprobante está en el chat.` | Volver al chat |
| `vencido` | Este enlace venció | `Vuelve al chat y toca Pagar otra vez.` | Volver al chat |
| `cancelado` | Este pago se canceló | `No se movió plata. Si quieres pagar, manda otra vez la foto del QR.` | Volver al chat |
| `no_permitido` | No se pudo hacer este pago | `En el chat te expliqué por qué. No se movió plata.` | Volver al chat |
| `invalido` / `desactivado` | Este enlace no sirve | `Vuelve al chat y toca Pagar otra vez.` | Volver al chat |
| `error` (o red) | No pude completar el pago | `No se movió plata. Intenta de nuevo.` | **Intentar de nuevo** (repite la confirmación con el mismo token) |

Los estados distintos de `listo`, `pagado` y `recotizado` no muestran comercio ni monto (la ruta tampoco los manda).

Línea discreta al pie, siempre (una sola, texto suave, sin etiqueta ámbar): `Demo: la huella y el Face ID son simulados; no se lee ningún dato de tu celular. Prototipo, no oficial de Belo.`

### Aspecto

- Móvil primero (diseñada a 360 px; centrada con ancho máximo de 420 px en escritorio). Fondo `noche`, tarjeta `carbon`, monto en `titular` grande, comercio en `texto`, secundarios en `texto-suave`. Botón principal relleno `violeta` con texto blanco, ancho completo, alto de 56 px, radio de la tarjeta. Icono de huella propio en SVG (no copiado de Apple ni de Google; la palabra "Face ID" va solo en el texto). Acento `menta` solo en el barrido de lectura y el visto bueno; `lavanda` para el borde de la tarjeta o el fondo del icono.
- Animación de lectura: 1,2 s con CSS; con `prefers-reduced-motion: reduce` se muestra "Leyendo…" quieto 600 ms, sin barrido.
- La confirmación se manda **después** de la animación y una sola vez: el botón queda deshabilitado desde el toque hasta la respuesta (doble toque = una petición).

### Accesibilidad

- Todo control mide al menos 44 × 44 px; el botón principal 56 px de alto.
- Contraste AA: texto normal ≥ 4,5:1 y grande ≥ 3:1 sobre su fondo (blanco sobre `violeta`, `texto` y `texto-suave` sobre `noche`/`carbon`). El menta no se usa para texto sobre claro.
- Foco visible con anillo `menta` de 2 px y separación; orden de tabulación natural.
- Cada cambio de estado se anuncia: el título está en una región `aria-live="polite"` y recibe el foco al cambiar.
- El icono es decorativo (`aria-hidden`); el botón tiene su texto.
- `lang="es"` (ya en el layout).

## Criterios de aceptación

- [ ] `vistaDe` tiene un test por cada estado de la tabla, con los textos exactos; los estados sin datos no incluyen ninguna cifra (`/\$\d/` no aparece).
- [ ] Test con `react-dom/server` (`renderToStaticMarkup`) del estado `listo`: muestra comercio, ciudad, monto y dueño, el botón "Confirmar con huella o Face ID" y la línea del pie; no muestra ninguna etiqueta "Prototipo" ámbar.
- [ ] La lógica del cliente vive en `src/app/verificar/controlador.ts`, con `fetch`, `location.hash` e `history.replaceState` inyectados (el repo no tiene jsdom ni testing-library y no se añaden dependencias). Test en Node con dobles: el token del fragmento se manda en el cuerpo y nunca en la URL de la petición; tras leerlo, `history.replaceState` deja la ruta sin `#`; dos toques rápidos producen una sola llamada a `/api/verificacion/confirmar`; `recotizado` vuelve a mostrar el botón y el segundo toque llama otra vez.
- [ ] La página no pone cookies ni usa `localStorage`/`sessionStorage` (grep en `src/app/verificar`).
- [ ] `curl -sI $APP_URL/verificar` → 200; el HTML trae `noindex` y `no-referrer`; el HTML de la respuesta del servidor no contiene montos ni nombres (no los conoce).
- [ ] En el celular, desde el chat real con `VERIFICACION_SIMULADA=1` en producción: Pagar → Confirmar que soy yo → la página se abre dentro de Telegram → confirmar → éxito → "Volver al chat" → en el chat, "Listo. Pagaste $35.000 en Tienda Don Jose…" y "Te quedan…". El panel de Camilo muestra el movimiento sin recargar. Igual en Telegram Desktop.
- [ ] Abrir el mismo botón otra vez → "Este pago ya se hizo". Esperar 10 minutos sin confirmar → "Este enlace venció".
- [ ] Revisión de accesibilidad: navegación solo con teclado en escritorio (foco visible en cada control), tamaños de 44 px medidos en las herramientas del navegador a 360 px, y contraste de cada par de colores usado anotado en "Historial" con su razón (≥ 4,5:1 o ≥ 3:1 para texto grande).
- [ ] `pnpm check` y `VERIFICACION_SIMULADA=1 pnpm check` en verde.

## Verificación

```bash
pnpm check                                   # esperado: verde
pnpm test -- src/app/verificar               # esperado: todos pasan
grep -rnE "localStorage|sessionStorage|document\.cookie" src/app/verificar   # esperado: sin resultados
curl -s "$APP_URL/verificar" | grep -c -E 'noindex|no-referrer'              # esperado: 2 o más
```

Pasos manuales del `verificador` (con S-166 y S-167 desplegadas y el interruptor encendido en producción por el usuario): los tres criterios de Telegram real, en celular y en escritorio, con capturas a 360 px de los estados `listo`, leyendo, `pagado`, `ya_pagado` y `vencido` guardadas en el scratchpad (no en el repo). Si S-167 aún no está desplegada, la parte visual se revisa en local con un doble de las rutas y la prueba real queda pendiente, sin marcar `hecho`.

## Archivos y contratos

- Crear: `src/app/verificar/page.tsx`, `src/app/verificar/Verificar.tsx`, `src/app/verificar/vista.ts`, `src/app/verificar/controlador.ts`, sus tests y, si hace falta, `src/app/verificar/Huella.tsx` (SVG).
- No tocar: `src/app/globals.css` (solo se usan tokens existentes), `src/proxy.ts` (`/verificar` ya es ruta libre), rutas de la API, cualquier archivo del bot.
- Consume: `src/verificacion/contrato.ts` de S-167. Si se construye antes, se copia el contrato de la spec de S-167 en un archivo provisional dentro de `src/app/verificar/` y se reemplaza por el import al integrar.

## Shadow

Pendiente.

## Historial

—
