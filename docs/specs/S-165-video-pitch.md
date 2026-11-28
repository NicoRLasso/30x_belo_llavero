---
id: S-165
titulo: Video del pitch de 2:30 a 3:00 para YouTube (no listado), con el script de S-164
estado: descartada   # decisión del usuario (28-nov): el pitch lo graba él y la entrada va sin video
agente: constructor-backend
complejidad:
  alcance: 0
  ambiguedad: 1
  novedad: 0
  riesgo: 0
  verificabilidad: 2
  razonamiento: 1
  total: 4
modelo: sonnet
estimado_min: 45
depende_de: [S-164 parte 1 (script `video:editar`; NO la salida "cómo funciona"), tomas de S-163a, MP3 aprobados de S-162, S-160 (guion); S-163b solo si ya existe]
paso_demo: presentación ("URL del pitch" de HackRadar, obligatoria)
---

## Objetivo

El video del pitch, armado con el script de S-164 y el guion de S-160: tarjetas (problema con cifra, IA, real y simulado, cómo encaja con Belo, cierre con URLs) y las tomas de los seis pasos. Lo sube el usuario a YouTube como no listado; su URL es la "URL del pitch". Es el camino crítico del lote: va antes que "cómo funciona".

Si la toma de la entrada nueva (S-163b) no existe, el tramo "qué hace" usa la tarjeta o la entrada actual grabada en S-163a, como diga el guion.

## Salida

- `.media/salida/pitch.mp4` (no va al repo): 2:30 a 3:00, 1920×1080 (bandas o recorte según el contrato de S-164), H.264 + AAC, `-movflags +faststart`, sin música.
- `.media/salida/pitch-miniatura.jpg`: 1280×720. **No debe parecer una pieza de Belo:** sin logo ni "sonrisa", sin la palabra "Belo" como elemento gráfico grande, con el texto "Belo Llavero · prototipo de hackathon" y la etiqueta "no oficial de Belo" visible en el color de aviso (ámbar), sobre un fotograma del panel o de la escena.
- `docs/pitch/youtube.md`, para que el usuario copie y pegue:
  - Título: "Belo Llavero · prototipo de hackathon, no oficial de Belo".
  - Descripción: la descripción vigente de `docs/entrega/hackradar.md`, enlaces a la demo y al repo, y dos líneas literales: "Prototipo no oficial: no es un producto de Belo ni está respaldado por Belo. Datos simulados." y "Voz generada con ElevenLabs."
  - Visibilidad: "no listado". Miniatura: `pitch-miniatura.jpg`.

## Fuera de alcance

Subir el video (usuario). Cambiar el script más allá de lo que pida el pitch. Música. El video "cómo funciona" (S-164 parte 2).

## Criterios de aceptación

- [ ] `pnpm video:editar -- docs/pitch/recetas/pitch.json` produce el video desde cero.
- [ ] `ffprobe`: entre 150 y 180 s, 1920×1080, H.264 y AAC.
- [ ] El **verificador** coteja el texto de cada tarjeta quemada (fotograma de cada tarjeta) con `docs/pitch/guion-video.md`, palabra por palabra; las cifras coinciden con su fuente (4,96 % o 42,9 % según el guion; batería según `docs/demo/bateria-ultima.txt`).
- [ ] Etiqueta de prototipo en la primera tarjeta y al final; tarjeta de cierre con "Voz generada con ElevenLabs"; cartel de esquina en los tramos de demo.
- [ ] `docs/pitch/youtube.md` contiene "prototipo no oficial" (o "Prototipo no oficial") y "Voz generada con ElevenLabs".
- [ ] Miniatura sin logo, sin sonrisa y con la etiqueta "no oficial de Belo" visible (revisión del verificador y del usuario).
- [ ] **Antes de entregarlo al usuario**, el `revisor-seguridad` hace el barrido de fotogramas del mp4 final (uno cada 2 s): nada de la lista prohibida de S-163a. Sin ese APROBADO, el usuario no lo recibe para subir.
- [ ] Revisión humana (usuario) antes de subir.

## Verificación

```bash
pnpm video:editar -- docs/pitch/recetas/pitch.json
ffprobe -v error -show_entries format=duration -show_entries stream=codec_name,width,height -of compact .media/salida/pitch.mp4
mkdir -p "$TMPDIR/pitch-f" && ffmpeg -v error -i .media/salida/pitch.mp4 -vf fps=0.5 "$TMPDIR/pitch-f/f-%03d.png"   # barrido del revisor-seguridad y cotejo de tarjetas del verificador
grep -c -i -E "prototipo no oficial|Voz generada con ElevenLabs" docs/pitch/youtube.md   # esperado: >= 2
ffprobe -v error -show_entries stream=width,height -of csv=p=0 .media/salida/pitch-miniatura.jpg   # esperado: 1280,720
```

## Archivos y contratos

Crear: `docs/pitch/recetas/pitch.json`, `docs/pitch/youtube.md`. Salidas fuera del repo: `.media/salida/pitch.mp4`, `.media/salida/pitch-miniatura.jpg`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Una receta, un documento y una miniatura |
| Ambigüedad | 1 | Guion fijado; quedan los cortes |
| Novedad | 0 | Reusa el script de S-164 |
| Riesgo | 0 | Material de presentación (el revisor de seguridad se exige por objeción del shadow, no por la regla 2) |
| Verificabilidad | 2 | Juicio del usuario |
| Razonamiento | 1 | Depende de S-164 parte 1 |
| **Total** | **4** | Tabla 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`, se cumple |

## Shadow

Pendiente.

## Historial

- 28-nov: tras el shadow, depende solo del script de S-164; barrido de fotogramas del `revisor-seguridad` antes de entregar; cotejo de tarjetas por el verificador; título y descripción con "prototipo no oficial" y "Voz generada con ElevenLabs"; miniatura que no parezca de Belo.
