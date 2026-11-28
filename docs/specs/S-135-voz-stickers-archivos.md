---
id: S-135
titulo: Notas de voz, audios, stickers y archivos - respuesta amable que dice qué hacer
estado: verificado-auto   # falta: nota de voz y sticker en Telegram real
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 0
  riesgo: 0
  verificabilidad: 0
  razonamiento: 1
  total: 2
modelo: haiku
estimado_min: 20
depende_de: [S-134]   # comparte enrutador.ts. Cambia el paso 8 del enrutador de S-112
paso_demo: respaldo (prueba del jurado)
---

## Objetivo

Que una nota de voz, un audio, un sticker o un archivo que no es imagen reciban un texto amable que diga qué hacer, en lugar de "Por ahora solo entiendo texto, botones y fotos de QR.".

## Fuera de alcance

Transcribir la voz (fuera de alcance desde el 27-nov; va en la lámina de "siguiente paso"). Descargar o leer el archivo.

## Comportamiento

- `src/telegram/tipos.ts`: `mensajeSchema` admite, opcionales y sin validar su contenido, `voice`, `audio`, `video_note`, `sticker`, `animation` (solo se mira si están presentes). El `document` que no es `image/*` ya llega.
- Paso 8 del enrutador, con los botones del menú:
  - `voice`, `audio`, `video_note`: `Todavía no puedo escuchar audios. Escríbeme con palabras, o mándame la foto del QR para pagar.`
  - `sticker`, `animation`: `Para pagar, mándame la foto del QR del comercio. Si necesitas algo más, toca un botón.`
  - `document` que no es imagen: `Ese archivo no lo puedo abrir. Mándame una foto del QR del comercio.`
  - cualquier otro (ubicación, contacto…): `Eso no lo puedo leer. Escríbeme o mándame la foto del QR del comercio.`
- Chat sin llave: igual que hoy (mensaje fijo de sin llave).

## Criterios de aceptación

- [ ] Tests del enrutador con un update de cada tipo → su texto y los botones del menú; ningún tipo llama a la IA ni descarga archivos.
- [ ] Un update con `voice` pasa el esquema del webhook (test de `updateSchema`).
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/telegram/enrutador src/telegram/tipos   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

Humano: mandar una nota de voz y un sticker al bot en Telegram real.

## Archivos y contratos

Tocar: `src/telegram/tipos.ts`, `src/telegram/enrutador.ts` (+tests). Textos como constantes exportadas en `enrutador.ts` (reemplazan `MENSAJE_TIPO_NO_SOPORTADO`; si algo lo importa, se actualiza).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Dos archivos de un módulo |
| Ambigüedad | 0 | Textos fijados |
| Novedad | 0 | Patrón existente |
| Riesgo | 0 | Solo textos |
| Verificabilidad | 0 | Tests deciden |
| Razonamiento | 1 | Va después de S-134 (mismo archivo) |
| **Total** | **2** | Tabla 0-3 → `haiku` |

## Shadow

Pendiente.

## Historial

—
