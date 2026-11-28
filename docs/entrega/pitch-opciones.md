# Pitch: opciones de formato

28-nov-2026. No hay información pública sobre el formato o la duración del pitch del evento (`docs/research/belo-marca-y-pitch.md`, Tema 2). HackRadar pide una "URL del pitch" obligatoria.

**Elegida por el usuario (28-nov): video en YouTube, no listado, producido por agentes**, más un video corto de "cómo funciona" en la página de entrada. Los dos salen del mismo material.

| | 1. Página `/pitch` en la app | 2. Video (elegida, producido por agentes) | 3. Diapositivas externas |
|---|---|---|---|
| Qué es | Láminas navegables con la identidad de la entrada, el video incrustado y enlaces | Pitch de 2:30 a 3:00 y "cómo funciona" de 45 a 60 s: tomas grabadas por un agente, voz de ElevenLabs, edición con ffmpeg | Google Slides o Canva con el texto que escribe `pitch` |
| Quién hace qué | `pitch` escribe las láminas; `constructor-web` hace la página (S-158 y S-159, descartadas) | `pitch` escribe guion y voz (S-160); `constructor-backend` hace la voz (S-162) y la edición (S-164, S-165); un agente Opus graba (S-163); el usuario solo sube a YouTube | `pitch` escribe; alguien arma las diapositivas en la herramienta externa |
| Tiempo de agentes | ~1,5 h | ~4,5 h, en buena parte en paralelo con la entrada | ~45 min más el armado |
| Qué necesita del usuario | Aprobar textos | Conceder el permiso de grabación de pantalla, dejar Telegram Web con sesión, no usar el Mac mientras se graba, aprobar la voz y el video, confirmar la licencia de su plan de ElevenLabs, subir a YouTube | Su cuenta, compartir el enlace en modo público, armar o revisar |
| Riesgo | Bajo (ruta nueva, no toca nada existente). La URL existe antes que el video | Medio: depende de la grabación en producción y de que la voz y el permiso funcionen. Si falla, el usuario puede grabar su pantalla y su voz como respaldo | Medio: identidad distinta, fuera del repo, permisos de compartir |
| Sirve para el Demo Day en vivo | Sí, a pantalla completa | Sí como respaldo; en vivo se presenta la demo real | Sí |

Respaldo si la opción 2 no queda a tiempo (decidir antes de las 19:00 del sábado): el usuario graba con su voz la pantalla siguiendo `docs/pitch/guion-video.md`, o se recupera la opción 1 (45 min de `constructor-web`), cuya URL puede ir a HackRadar mientras tanto.
