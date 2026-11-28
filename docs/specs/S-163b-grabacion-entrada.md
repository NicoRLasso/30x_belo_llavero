---
id: S-163b
titulo: Grabación de la toma de la página de entrada nueva y de la escena (después de desplegarlas)
estado: descartada   # decisión del usuario (28-nov): el pitch lo graba él y la entrada va sin video
agente: orquestador con un agente de navegador
complejidad:
  alcance: 0
  ambiguedad: 0
  novedad: 0
  riesgo: 2
  verificabilidad: 2
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 25
depende_de: [S-163a (método, región y carpeta `.media/` ya probados), S-150 y S-151 (o su respaldo) desplegadas, S-152 si entró, S-154 paso 1 aprobado, S-160 (lista de tomas de S-163b)]
paso_demo: entrada (tramo "qué hace" del pitch y apertura de "cómo funciona")
---

## Objetivo

Una o dos tomas de la página de entrada nueva en producción, con la escena (animada si S-152 entró; si no, quieta) y el desplazamiento hasta "Pruébalo tú", para los tramos de S-160 que las piden. Si esta spec no llega, el pitch usa la tarjeta o la entrada actual grabada en S-163a (S-165 no depende de esta spec).

## Cómo

Mismas reglas de privacidad que S-163a: `screencapture -v -R x,y,w,h` en 16:10 (fuera barra de menús, Dock y barra de Chrome con el avatar); ventana dedicada con una sola pestaña; toma de prueba de 10 s revisada antes; ningún otro agente abre navegadores visibles mientras se graba. Ritmo humano; como mucho tres intentos por toma. No se toca Telegram ni los avisos de espera.

Tomas: `.media/tomas/entrada.mov` (carga de `/`, escena completa, desplazamiento lento hasta "Pruébalo tú") y, si S-160 la pide, `.media/tomas/escena.mov` (solo la escena, encuadre cerrado).

## Fuera de alcance

Los pasos 1 a 6 (S-163a). Editar, subir, cambiar la página.

## Criterios de aceptación

- [ ] Toma de prueba de 10 s revisada antes.
- [ ] Las tomas de S-160 para S-163b en `.media/tomas/`, 16:10, legibles a 1080p.
- [ ] En ninguna toma aparece nada de la lista prohibida de S-163a; el `revisor-seguridad` lo comprueba con un fotograma cada 2 s (regla 2).
- [ ] `curl -s https://30x-belo-llavero.vercel.app/api/salud/version` antes de grabar coincide con el commit aprobado por S-154 paso 1.

## Verificación

```bash
curl -s https://30x-belo-llavero.vercel.app/api/salud/version
for f in .media/tomas/entrada.mov .media/tomas/escena.mov; do [ -e "$f" ] && ffprobe -v error -select_streams v:0 -show_entries stream=width,height -show_entries format=duration -of csv=p=0 "$f"; done
mkdir -p "$TMPDIR/fotogramas-b" && for f in .media/tomas/entrada.mov .media/tomas/escena.mov; do [ -e "$f" ] && ffmpeg -v error -i "$f" -vf fps=0.5 "$TMPDIR/fotogramas-b/$(basename "$f" .mov)-%03d.png"; done
git ls-files | grep -E '\.mov$'; echo "mov=$?"   # esperado: mov=1
```

## Archivos y contratos

Crear: `.media/tomas/entrada.mov` y, si se pide, `.media/tomas/escena.mov` (ignorados). Ningún archivo del repo cambia.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | No toca código |
| Ambigüedad | 0 | Tomas fijadas por S-160 y método fijado por S-163a |
| Novedad | 0 | Reusa el método ya probado en S-163a |
| Riesgo | 2 | Pantalla del usuario grabada (aunque sin Telegram) |
| Verificabilidad | 2 | Juicio visual sobre producción |
| Razonamiento | 1 | Depende de S-163a y del despliegue del lote visual |
| **Total** | **5** | Tabla 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet` (se cumple). Regla 2 → `revisor-seguridad` obligatorio |

## Shadow

Pendiente.

## Historial

- 28-nov: nace de partir S-163 tras el shadow.
