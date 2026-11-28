---
id: S-161
titulo: Video "cómo funciona" en la página de entrada y enlace al video del pitch
estado: descartada   # decisión del usuario (28-nov): el pitch lo graba él y la entrada va sin video
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 0
  riesgo: 1
  verificabilidad: 0
  razonamiento: 1
  total: 3
modelo: haiku
estimado_min: 25
depende_de: [S-164 parte 2 (public/video/como-funciona.mp4 y .jpg), S-150; S-165 subido por el usuario para el enlace al pitch]
paso_demo: entrada (§9: "el video del recorrido")
---

## Objetivo

Que la entrada muestre el video "cómo funciona" (servido desde el propio despliegue, sin iframe de terceros) en lugar de "Video del recorrido: próximamente", y que enlace el video del pitch en YouTube cuando el usuario lo haya subido.

## Decidido

- El video corto vive en `public/video/como-funciona.mp4` (S-164, ≤ 8 MB) con póster `como-funciona.jpg`: carga liviana (`preload="metadata"`), sin cookies de terceros y sin depender de YouTube.
- `Video.tsx` acepta, además de `https://`, rutas locales que empiezan por `/video/` y terminan en `.mp4` o `.webm`; cualquier otra cosa sigue mostrando "próximamente". Añade `poster` si se le pasa.

## Cambios

1. `src/entrada/config.ts`: `URL_VIDEO = '/video/como-funciona.mp4'`, `POSTER_VIDEO = '/video/como-funciona.jpg'`, `URL_VIDEO_PITCH` = la URL de YouTube que pase el orquestador (vacía hasta entonces; no se inventa).
2. `src/componentes/entrada/Video.tsx`: la validación de arriba y el `poster`.
3. `src/componentes/entrada/Entrada.tsx`: si `URL_VIDEO_PITCH` no está vacía, un enlace "Ver el pitch en video" (`target="_blank"`, `rel="noopener noreferrer"`) junto al video.
4. `src/entrada/textos.ts`: `enlacePitch: 'Ver el pitch en video'`.
5. `src/entrada/textos.test.ts`: el test que exige `URL_VIDEO === ''` pasa a comprobar que con video se renderiza `<video` y no "próximamente"; nuevos casos: `/video/x.mp4` válido, `/otra/x.mp4`, `//evil.com/x.mp4` y `javascript:` inválidos.
6. `docs/entrega/hackradar.md` §4: "URL del pitch: <YouTube>" cuando exista.

## Fuera de alcance

El resto de la página, el panel, el bot. Alojar el video del pitch en el repo.

## Criterios de aceptación

- [ ] `curl $APP_URL/` contiene `<video` con `src="/video/como-funciona.mp4"` y `poster=`, y no contiene "próximamente".
- [ ] `curl -sI $APP_URL/video/como-funciona.mp4` devuelve 200 y `content-type: video/mp4`.
- [ ] Tests de validación de URL en verde, incluidos los inválidos.
- [ ] En navegador real (S-154 repetido solo en `/`): el video se reproduce en escritorio y a 360 px; CLS ≤ 0,05.
- [ ] `pnpm check` y `pnpm build` en verde.

## Verificación

```bash
pnpm check; echo "exit=$?"
curl -s https://30x-belo-llavero.vercel.app/ | grep -o '<video[^>]*>' 
curl -s https://30x-belo-llavero.vercel.app/ | grep -c "próximamente"     # esperado: 0
curl -sI https://30x-belo-llavero.vercel.app/video/como-funciona.mp4 | grep -i -E "^HTTP|content-type"
```

## Archivos y contratos

Tocar: `src/entrada/config.ts`, `src/componentes/entrada/Video.tsx`, `src/componentes/entrada/Entrada.tsx`, `src/entrada/textos.ts`, `src/entrada/textos.test.ts`, `docs/entrega/hackradar.md`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Cinco archivos de un módulo |
| Ambigüedad | 0 | Todo especificado |
| Novedad | 0 | El componente ya existe |
| Riesgo | 1 | Cambia la validación de URL del video (hoy protegida contra `javascript:`), con tests |
| Verificabilidad | 0 | Tests y curl deciden |
| Razonamiento | 1 | Depende de S-164 y de la subida del usuario |
| **Total** | **3** | Tabla 0 a 3 → `haiku`. Ningún criterio en 2 |

## Shadow

Pendiente.

## Historial

- 28-nov: rehecha tras la decisión del usuario (video corto en la página, pitch en YouTube).
