---
id: S-164
titulo: Edición con ffmpeg (script y receta reproducibles) y video "cómo funciona" de 45 a 60 s para la entrada
estado: descartada   # decisión del usuario (28-nov): el pitch lo graba él y la entrada va sin video
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 1
  riesgo: 0
  verificabilidad: 2
  razonamiento: 2
  total: 7
modelo: sonnet
estimado_min: 60   # parte 1 (script y contrato de receta): 35; parte 2 (salida "cómo funciona"): 25
depende_de: [parte 1: S-160 (guion), S-162 en main (package.json), tomas de S-163a para probar; parte 2: parte 1, S-165 entregado (el pitch va primero), MP3 aprobados, S-163b si llegó]
paso_demo: entrada (§9: el video del recorrido); la parte 1 es la base del pitch (S-165)
---

## Objetivo

**Parte 1 (primero, la necesita el pitch):** un script `pnpm video:editar -- <receta>` que arma un video a partir de las tomas, los MP3 de voz y las tarjetas. S-165 lo usa antes que nadie.

**Parte 2 (después del pitch, recortable):** con el mismo script, el video "cómo funciona" de 45 a 60 s para la página de entrada.

## Antes de escribir

El constructor comprueba qué tiene el ffmpeg instalado (`ffmpeg -version`, `ffmpeg -filters | grep -E "subtitles|drawtext"`, `ffmpeg -encoders | grep -E "libx264|aac"`). Si no hay `subtitles` (libass), usa `drawtext`; si tampoco, se detiene y lo reporta. No instala nada nuevo sin avisar.

## Contrato de la receta (parte 1)

Archivo JSON con `salida` (`{ ancho, alto, ruta }`) y una lista de tramos, cada uno `{ toma | tarjeta, desde, hasta, velocidad, voz, subtitulo }`.

**Resolución y relación de aspecto (fijas):**

- **Origen:** las tomas de S-163a/S-163b son una región 16:10 grabada a densidad Retina (el doble de píxeles que puntos), ya recortada en la grabación.
- **Salidas:** "cómo funciona" 1280×720; pitch 1920×1080 (ambas 16:9).
- **Paso de 16:10 a 16:9:** por defecto, escalar al alto de la salida y poner **bandas laterales** de color `noche` (#0f0f0f): en 1920×1080 la toma ocupa 1728×1080 con 96 px a cada lado; en 1280×720, 1152×720 con 64 px a cada lado. Nada se corta. Solo si el tramo lo pide con `encuadre: { recorte: "arriba" | "centro" | "abajo" }` se escala al ancho y se recorta el alto sobrante (120 px en 1080p, 80 px en 720p) desde ese lado.
- Las tarjetas se generan directamente al tamaño de la salida.

**El script:**

1. Recorta cada tramo de la toma y aplica el encuadre de arriba.
2. Tramos con `velocidad` > 1: se aceleran las esperas sin acelerar la voz, y llevan un rótulo visible "acelerado" (por ejemplo "×2 · acelerado") durante todo el tramo. Si no se quiere el rótulo, el tramo se recorta en vez de acelerarse.
3. Tarjetas: imagen con fondo `noche` y texto blanco en Inter (ruta de la fuente que encuentre en el sistema o la de `next/font` en `.next/`, anotada).
4. Voz de cada tramo (`.media/voz/<id>.mp3`); si la voz dura más que el tramo, extiende el último fotograma, nunca corta la voz. Sin música.
5. Subtítulos quemados (los de S-160, con cifras en número), legibles a 360 px de ancho del reproductor.
6. **Cartel fijo en una esquina** "Datos simulados · no oficial de Belo" en **todos** los tramos de demo (los que vienen de una toma), legible a 360 px y sin tapar los subtítulos.
7. Tarjeta final de 2 s: "Prototipo de hackathon · datos simulados · no oficial de Belo" (la de cierre de S-160 si la receta la incluye).
8. Exporta a la ruta de `salida` (por defecto `.media/salida/`), H.264 + AAC, `-movflags +faststart`.

Receta de prueba de la parte 1: `docs/pitch/recetas/prueba.json` (dos tramos: una toma y una tarjeta, 1280×720).

## Salidas de la parte 2

- `public/video/como-funciona.mp4`: 45 a 60 s, H.264 + AAC, 1280×720, `-movflags +faststart`, ≤ 8 MB.
- `public/video/como-funciona.jpg`: póster (un fotograma de la escena o del panel), ≤ 150 KB.
- **Un solo commit** del mp4 y el póster, **después** de que el usuario apruebe el video (y de la pasada 2 de S-157 sobre esos archivos). Antes de eso se trabaja en `.media/salida/`; ninguna versión intermedia entra al historial de git.

## Fuera de alcance

El video del pitch (S-165), subir a YouTube, poner el video en la página (S-161), música.

## Criterios de aceptación

Parte 1
- [ ] `pnpm video:editar -- docs/pitch/recetas/prueba.json` produce 1280×720 con bandas laterales de 64 px en el tramo de toma; con `encuadre.recorte` produce el recorte en lugar de bandas.
- [ ] Un tramo con `velocidad` 2 muestra el rótulo "acelerado"; la voz no cambia de tono ni de velocidad.
- [ ] El cartel "Datos simulados · no oficial de Belo" aparece en todo tramo de toma y no en las tarjetas.
- [ ] `pnpm check` en verde; sin dependencias nuevas de npm.

Parte 2
- [ ] `pnpm video:editar -- docs/pitch/recetas/como-funciona.json` produce la salida de nuevo desde cero (reproducible).
- [ ] `ffprobe`: duración entre 45 y 60 s, 1280×720, H.264 y AAC; archivo ≤ 8 MB.
- [ ] Subtítulos visibles en todo tramo con voz; cartel de esquina en todo tramo de demo; la etiqueta de prototipo al final.
- [ ] Revisión humana (usuario): voz y pantalla van sincronizadas, nada se ve cortado, se entiende sin conocer el producto.
- [ ] En ningún fotograma aparece algo de la lista prohibida de S-163a (fotograma cada 2 s).
- [ ] `git log --oneline -- public/video/como-funciona.mp4` muestra un solo commit, posterior a la aprobación del usuario.

## Verificación

```bash
pnpm video:editar -- docs/pitch/recetas/prueba.json
ffprobe -v error -show_entries stream=width,height -of csv=p=0 .media/salida/prueba.mp4   # esperado: 1280,720
pnpm video:editar -- docs/pitch/recetas/como-funciona.json
ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,width,height -of compact public/video/como-funciona.mp4
ls -l public/video/como-funciona.mp4 public/video/como-funciona.jpg
git log --oneline -- public/video/como-funciona.mp4   # esperado: 1 línea
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Parte 1: crear `scripts/video-editar.ts`, `docs/pitch/recetas/prueba.json`; tocar `package.json` (solo el script `video:editar`; va después de S-162, que también toca `package.json`). Parte 2: crear `docs/pitch/recetas/como-funciona.json`, `public/video/como-funciona.mp4`, `public/video/como-funciona.jpg`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un script, recetas y dos archivos de salida |
| Ambigüedad | 1 | Guion, tramos y encuadre fijados; quedan los cortes finos |
| Novedad | 1 | ffmpeg, primer uso en el repo |
| Riesgo | 0 | Material de presentación (lo sensible lo revisan el criterio de fotogramas y S-157 pasada 2) |
| Verificabilidad | 2 | Juicio del usuario sobre el video |
| Razonamiento | 2 | Cadena de varios pasos con sincronía de voz, imagen y subtítulos |
| **Total** | **7** | Tabla 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`, se cumple. Estimado 60 (35 + 25), en el límite de la regla 4 |

## Shadow

Pendiente.

## Historial

- 28-nov: tras el shadow, contrato de resolución y aspecto (16:10 Retina a 16:9 con bandas o recorte), rótulo "acelerado", cartel de esquina en los tramos de demo, un solo commit del mp4 tras la aprobación, y partida en parte 1 (script, para el pitch) y parte 2 (salida "cómo funciona").
