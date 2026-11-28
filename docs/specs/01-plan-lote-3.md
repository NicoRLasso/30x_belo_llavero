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

## Pendientes del usuario

1. **Ya:** ¿la licencia de su plan de ElevenLabs permite publicar el audio en YouTube y en la página? Bloquea publicar los videos. Si la voz es de la biblioteca compartida, revisar también sus condiciones.
2. La hora de la grabación (señal para arrancar S-163a) y los pasos previos de S-163a (permiso de grabación de pantalla, Telegram Web con sesión, "No molestar", no usar el Mac unos 90 min; iniciar sesión en Telegram Web si el perfil dedicado lo pide).
3. Vaciar o no el historial del chat con el bot antes de grabar (lo vacía el usuario, recomendado; o el agente con su permiso; o no se vacía).
4. Aprobar el texto de la ficha de GitHub (S-156) y confirmar el titular de la licencia MIT ("Nicolas R").
5. Rotar la contraseña de la base que mencionaba el informe de la noche.
