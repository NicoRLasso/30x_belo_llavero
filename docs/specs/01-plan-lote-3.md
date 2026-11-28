# Plan del lote 3 (S-149 a S-165): presentación

Escrito: sábado 28-nov-2026, ~10:00. Rehecho tras el shadow el mismo día. Todas las specs están en `borrador` hasta que el usuario las apruebe. Ningún texto del bot cambia en este lote.

**Objetivo que manda:** la URL del pitch es obligatoria en HackRadar. El orden de abajo es el camino mínimo que la garantiza; todo lo visual va en paralelo y nunca la bloquea.

## Ya decidido por el usuario (en `docs/decisiones.md`)

Paleta inspirada en Belo y textos nuevos de la entrada, aprobados. Licencia MIT (titular "Nicolas R", a confirmar al aprobar S-156). `docs/informe-noche.md` pasa a `docs/proceso/` como histórico. La hora de la grabación la fija el usuario: el plan deja todo listo y espera su señal. Los avisos de espera son obligatorios y están encendidos en producción: se apagan solo durante la grabación y se vuelven a encender al terminar.

## Specs

| Id | Título corto | Agente | Total | Modelo | Riesgo | Min | Depende de |
|----|--------------|--------|-------|--------|--------|-----|------------|
| S-149 | Tokens y tipografía (oscuro, Inter) | constructor-web | 4 | sonnet | 0 | 35 | — |
| S-150 | Página de entrada nueva con hueco de escena | constructor-web | 7 | sonnet | 1 | 55 | S-149 |
| S-151 | Escena isométrica quieta (y respaldo) | constructor-web | 7 | sonnet | 0 | 60 | S-149; S-150 para integrar |
| S-152 | Animación de la escena | constructor-web | 6 | sonnet | 0 | 45 | S-151 |
| S-153 | Panel y `/demo/qr` con la paleta (solo tokens) | constructor-web | 3 | haiku | 0 | 30 | S-149 (test ampliado); antes de S-163a o se corta |
| S-154 | Prueba en la URL real (paso 0 y paso 1) | verificador | 5 | sonnet | 0 | 10 + 30 | paso 1: S-150, S-151 desplegadas |
| S-155 | README corto y detalle a `docs/` | pitch | 4 | sonnet | 0 | 45 | S-154 (capturas), S-156 |
| S-156 | Índice de `docs/`, LICENSE MIT, ficha de GitHub | pitch + orquestador | 4 | sonnet | 0 | 35 | aprobación de la ficha (solo el paso 4) |
| S-157 | Barrido de secretos y datos personales (2 pasadas) | revisor-seguridad | 3 | sonnet (regla 1) | 2 | 25 + 15 | pasada 2: todo en main, antes del último push |
| S-160 | Guion de los dos videos, voz por segmentos y tomas | pitch | 4 | sonnet | 0 | 50 | S-150 (blando) |
| S-162 | `pnpm voz:generar` con ElevenLabs | constructor-backend | 7 | sonnet | 2 | 45 | contrato de S-160 |
| S-163a | Grabación de los pasos 1 a 6 sobre la producción actual | orquestador + agente Opus | 8 | opus | 2 | 90 (30 + 60, regla 4) | S-160, señal del usuario, pasos del usuario |
| S-163b | Toma de la entrada nueva y la escena | orquestador + agente | 5 | sonnet | 2 | 25 | S-163a, S-150/S-151 desplegadas, S-154 paso 1 |
| S-164 | Script `video:editar` (parte 1) y video "cómo funciona" (parte 2) | constructor-backend | 7 | sonnet | 0 | 35 + 25 | parte 1: S-160, S-162 en main; parte 2: parte 1, S-165 entregado |
| S-165 | Video del pitch (2:30–3:00) | constructor-backend | 4 | sonnet | 0 | 45 | S-164 parte 1, tomas de S-163a, MP3 aprobados |
| S-161 | Video en la entrada y enlace al pitch | constructor-web | 3 | haiku | 1 | 25 | S-164 parte 2; S-165 subido |

Descartadas: S-158 (láminas) y S-159 (página `/pitch`), por la decisión del usuario de hacer el pitch en video. S-163 quedó partida en S-163a y S-163b.

Revisor de seguridad obligatorio: S-157 (es el propio revisor), S-162, S-163a, S-163b (regla 2) y S-165 (barrido de fotogramas, por objeción del shadow).

## Orden de ejecución (máximo 5 agentes a la vez, contando verificadores y revisores)

**Oleada 1 (ya):** S-160 (guion), S-162 (voz; con un `voz-segmentos.json` de ejemplo si S-160 no terminó), S-149 (tokens), S-157 pasada 1, S-154 paso 0. Cinco agentes, sin archivos compartidos.

**Oleada 2:** verificadores de la oleada 1 (y `revisor-seguridad` de S-162), S-150, S-151 (dibuja en su carpeta), S-156. Se respeta el tope de 5: los verificadores entran a medida que se libera sitio.

**Camino crítico del pitch** (arranca en cuanto S-160 y la voz estén aprobados y el usuario dé la hora):

1. `pnpm voz:generar -- --prueba` → el usuario aprueba la voz → corrida completa (con la consulta de cuota de S-162).
2. S-163a sobre la producción actual (tanda 1: preparación y toma de prueba; tanda 2: las seis tomas; al terminar, `pnpm esperas:encender` y `pnpm esperas:estado`). Mientras dure, ningún otro agente abre navegadores visibles.
3. `revisor-seguridad` de S-163a.
4. S-164 parte 1 (script `video:editar`) → S-165 (pitch) → verificador y `revisor-seguridad` del mp4.
5. El usuario revisa el pitch y lo sube a YouTube (no listado) → URL del pitch en HackRadar (borrador).

**En paralelo y sin bloquear lo anterior:** integrar S-150 y S-151 (con la prueba en producción a 10 minutos del merge de S-150), S-152, S-153 (solo si entra en `main` y desplegada antes de que arranque S-163a; si no, se corta), S-155. Después: S-154 paso 1, S-163b, S-164 parte 2 ("cómo funciona"), S-161.

**Al final:** S-155 pasada final (estado de los avisos tomado entonces), S-156 ficha de GitHub, S-157 pasada 2 justo antes del último push.

Archivos compartidos que obligan a ir en serie: `globals.css` (S-149 → S-153), `package.json` (S-162 → S-164), `.gitignore` (S-162 y S-163a: quien llegue segundo no duplica la línea), `Escena.tsx` (S-150 → S-151), `Entrada.tsx` (S-150 → S-161).

## Cortes

- **Respaldo del pitch:** si a las **21:00 del sábado** no hay mp4 del pitch aprobado, el usuario graba su pantalla con su voz siguiendo el guion de S-160, y esa es la URL del pitch.
- "Cómo funciona" (S-164 parte 2) y S-161 se recortan antes que el pitch. Respaldo de 5 minutos: poner en la entrada la URL del pitch de YouTube como `URL_VIDEO` (`Video.tsx` ya acepta `https://`).
- **Orden de recorte:** S-152, S-153, S-164 parte 2 + S-161, la parte de S-155 que reparte el detalle a `docs/`, S-151 (queda el hueco de S-150).
- **No se cortan:** S-157 (las dos pasadas), S-149, S-150, LICENSE (S-156), S-160, S-162, S-163a, S-165.

Congelamiento el domingo a las 06:00: después, solo arreglos de lo que esté roto en el recorrido. Envío final en HackRadar antes del domingo a las 10:00, con margen hasta las 12:00.

## Verificación simulada de quien paga (S-166 a S-168)

Añadido el sábado 28-nov hacia el mediodía, por la decisión del usuario del mismo día (`docs/decisiones.md`: verificación simulada en **todos** los pagos, ninguna clave en el chat). Las tres specs están en `propuesta` y esperan shadow y aprobación. Se parte en tres por la regla 4 de `seleccion-de-modelo.md` (el backend solo serían unos 115 minutos).

| Id | Título corto | Agente | Total | Modelo | Riesgo | Min | Depende de |
|----|--------------|--------|-------|--------|--------|-----|------------|
| S-166 | Pagar manda un enlace de un solo uso; interruptor `VERIFICACION_SIMULADA` | constructor-backend | 9 | opus | 2 | 55 | — |
| S-167 | Canje del enlace y pago UNA vez por `pagos/confirmar.ts` | constructor-backend | 8 | opus | 2 | 60 | S-166 |
| S-168 | Página `/verificar` "Confirma que eres tú" | constructor-web | 6 | sonnet | 1 | 50 | contrato de S-167 (se construye en paralelo con S-166) |

Revisor de seguridad obligatorio: S-166 y S-167 (regla 2).

**Orden:** S-166 y S-168 en paralelo (sin archivos compartidos: S-168 solo toca `src/app/verificar/`). Al aprobarse S-166, el orquestador aplica la migración `20261128000900_verificaciones.sql` y arranca S-167 (comparte `src/seguridad/estructura.test.ts` con S-166, por eso va después). Luego verificadores y revisores, despliegue con el interruptor **apagado** (no cambia nada en producción), y la prueba en Telegram real con el interruptor encendido.

**Interruptor:** `VERIFICACION_SIMULADA=1` activa el paso; sin la variable o con otro valor, Pagar confirma directo como hoy y las rutas del enlace responden `desactivado`. La variable la crea **el usuario** en Vercel (Production) y hay que redesplegar para que tome efecto; los agentes no tocan variables de Vercel. Volver atrás = borrar la variable o dejarla vacía y redesplegar, sin revertir código.

**Estimación:** 165 minutos de construcción; camino crítico de unas 3,5 a 4 horas con verificadores, revisores, migración, despliegue y prueba real (S-166 → S-167 → prueba). Arrancando a las 13:00, listo hacia las 17:00 en el mejor caso y las 19:00 en el realista.

**Hora límite:** si a las **21:00 del sábado** las tres specs no están verificadas, con `revisor-seguridad` aprobado en S-166 y S-167 y la prueba en Telegram real (celular y escritorio) hecha en producción, el interruptor **no se enciende** en producción. El código puede quedar en `main` apagado, porque apagado el flujo es el de hoy.

**Mínimo que entrega valor:** camino feliz (Pagar → enlace → página → confirmar → "Listo" en el chat y el panel al día), el interruptor y los estados `ya_pagado`, `vencido`, `invalido`. **Se recorta primero:** editar el mensaje del enlace viejo al reemplazarlo (S-166), el estado `procesando` con su texto propio (cae en "error"), la animación con barrido (queda "Leyendo…" quieto), el script `verificacion:enlace` (queda la integración), y el botón "Volver al chat" (queda "Cierra esta ventana"). **Fuera:** WebAuthn o passkeys reales, la variante con Google, PIN, límite de peticiones por IP.

**Riesgos:** (1) que Telegram pierda el fragmento `#token` al abrir la URL o pida confirmar la apertura: lo resuelve la prueba de humo del primer criterio de S-166, con el cambio a ruta ya autorizado; (2) cotización de 40 s: si la persona tarda, la página dice "Actualicé la cotización" y pide otro toque (no paga sin confirmar); (3) toca el pago: por eso el diff de `confirmar.ts` se limita a tipos y valores de retorno, la prueba de estructura se amplía y la batería corre en los dos modos; (4) choca con la grabación del pitch (S-163a): lo que se grabe antes de encender el interruptor muestra el flujo viejo.

**Tareas de coherencia** (cuando el interruptor esté encendido en producción; no son parte de S-166 a S-168):

1. `docs/specs/00-recorrido-demo.md` (project-manager, 15 min): pasos 2 y 4 con Pagar → "Confirmar que soy yo" → página → "Listo"; tablas real/simulado con "verificación de quien paga: simulada"; §5 "Gloria confirma cada pago con un botón" → "con un botón y una verificación simulada"; §7 cambiar "aquí se confirma con un botón" por "aquí se simula con una página; en producción sería la biometría de la app de Belo o una passkey"; §8 añadir a la lista previa "confirmar si `VERIFICACION_SIMULADA` está encendida".
2. Guion del pitch `docs/pitch/guion-pitch-para-grabar.md` (pitch, 15 min): una frase en el paso 2, y "seguridad sin fricción" sin prometer biometría real. Ojo: el usuario tiene cambios sin guardar en ese archivo, en `docs/entrega/hackradar.md` y en el `README.md`; se tocan después de que él los suba.
3. Historia animada de la entrada (paso 4, hoy "Pagar" y luego "Listo"): **no se recomienda** añadir un cuadro de huella. Costo estimado 45 a 75 minutos más verificación, sobre una animación que ya llevó cinco arreglos (S-152) y un ciclo de 13 s afinado; el beneficio para el jurado es pequeño porque la verificación se ve en la demo real. Si el usuario lo quiere, que sea una spec aparte (constructor-web, sonnet) después del congelamiento de lo demás y antes de las 23:00.
4. Textos de "Lo que ya funciona" (entrada) y "Pruébalo tú" (panel) (constructor-web, 15 min): "Confirmas cada pago en una página con tu huella o Face ID (simulados en la demo)".
5. `README.md` y `docs/entrega/hackradar.md` (pitch, 10 min): misma frase y la fila "verificación de quien paga: simulada" en lo real y lo simulado.
6. `docs/decisiones.md`: una línea con la hora en que se encendió (o se decidió no encender) el interruptor.

## Pendientes del usuario

1. **Ya:** ¿la licencia de su plan de ElevenLabs permite publicar el audio en YouTube y en la página? Bloquea publicar los videos. Si la voz es de la biblioteca compartida, revisar también sus condiciones.
2. La hora de la grabación (señal para arrancar S-163a) y los pasos previos de S-163a (permiso de grabación de pantalla, Telegram Web con sesión, "No molestar", no usar el Mac unos 90 min; iniciar sesión en Telegram Web si el perfil dedicado lo pide).
3. Vaciar o no el historial del chat con el bot antes de grabar (lo vacía el usuario, recomendado; o el agente con su permiso; o no se vacía).
4. Aprobar el texto de la ficha de GitHub (S-156) y confirmar el titular de la licencia MIT ("Nicolas R").
5. Rotar la contraseña de la base que mencionaba el informe de la noche.
6. Verificación simulada: aprobar S-166 a S-168 (tras el shadow), la hora límite de las 21:00 para encender el interruptor, y crear `VERIFICACION_SIMULADA=1` en Vercel (Production) y redesplegar cuando el orquestador lo pida.
7. Decidir si la grabación del pitch (S-163a) espera a que el interruptor esté encendido o se graba antes con el flujo actual.
8. Confirmar que no se añade el cuadro de huella a la historia animada de la entrada (recomendado: no).
