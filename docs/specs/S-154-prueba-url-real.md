---
id: S-154
titulo: Prueba en la URL real desplegada - navegador de escritorio y 360 px, Lighthouse y capturas
estado: aprobada
agente: verificador
complejidad:
  alcance: 0
  ambiguedad: 1
  novedad: 1
  riesgo: 0
  verificabilidad: 2
  razonamiento: 1
  total: 5
modelo: sonnet   # la tabla da sonnet; además `verificador` tiene modelo fijo sonnet
estimado_min: 40   # paso 0: 10; paso 1: 30
depende_de: [paso 0: ninguna; paso 1: S-150, S-151 (o su respaldo), S-153 si entró, S-152 si entró, desplegadas]
paso_demo: entrada y paso 1 del recorrido, en producción
---

## Objetivo

Comprobar en `https://30x-belo-llavero.vercel.app` (no en local) lo que el usuario pidió con "prueba una URL real": que la página nueva carga bien en escritorio y a ancho de celular, que Probar crea un espacio y lleva al panel, y dejar capturas que sirven al README y al pitch. Lo hace un agente que no construyó nada.

## Fuera de alcance

Arreglar lo que falle (se reporta). Telegram y los seis pasos del bot (ya probados en Telegram real; ningún texto del bot cambia en este lote). Añadir dependencias al repo: Playwright y Lighthouse se usan con `npx` desde una carpeta temporal.

## Paso 0 — línea base (antes de integrar S-150; en la oleada 1)

Sobre la producción de hoy: Lighthouse móvil y de escritorio de `/` (LCP, CLS, Accesibilidad, `errors-in-console`) y tamaño del HTML (`curl -s | wc -c`, y con `gzip -c`). Se anota en el Historial de esta spec. Son las cifras contra las que se miden S-150, S-151 y S-152.

## Paso 1 — tras desplegar el lote visual

1. `curl -s $APP_URL/api/salud/version` devuelve el commit de `main` que incluye el lote.
2. Lighthouse móvil y escritorio de `/` y `/demo/qr`.
3. Playwright, a 1280×800 y a 360×800:
   - `/`, `/?vencido=1`, `/?lleno=1`: capturas de página completa; sin desplazamiento horizontal; recorrido con Tab con foco visible.
   - `/` con `reducedMotion: 'reduce'`: captura (cuadro final quieto).
   - Tocar **Probar** y llegar a `/panel` (un solo espacio por corrida; se respeta el límite de 20 por red por hora). Captura del panel.
   - `/demo/qr`: captura; "Copiar código" presente cuatro veces.
   - Consola del navegador: sin errores en ninguna de esas páginas.
4. Guarda las capturas en `docs/demo/capturas/` con nombres fijos: `entrada-escritorio.png`, `entrada-celular.png`, `entrada-quieta.png`, `panel-escritorio.png`, `panel-celular.png`, `qr-celular.png`. Si S-152 entró, también `entrada-animacion.webm` (grabación de Playwright) de 10 s como mucho y menos de 2 MB. Ninguna captura debe mostrar datos que no sean de ejemplo.

## Criterios de aceptación

- [ ] Paso 0 anotado con fecha, hora y cifras.
- [ ] Producción en el commit esperado.
- [ ] `/` móvil: Accesibilidad ≥ 95, CLS ≤ 0,05, `errors-in-console` aprobada, LCP no peor que la línea base más 10 %.
- [ ] Sin desplazamiento horizontal a 360 px en ninguna página probada.
- [ ] Probar crea el espacio y entra al panel en producción.
- [ ] Capturas guardadas con los nombres fijos.
- [ ] Veredicto con la tabla de cifras (antes y después).

## Verificación

```bash
curl -s https://30x-belo-llavero.vercel.app/api/salud/version
npx --yes lighthouse https://30x-belo-llavero.vercel.app/ --only-categories=performance,accessibility --output=json --output-path="$TMPDIR/lh-prod-movil.json" --chrome-flags="--headless=new" --quiet
npx --yes lighthouse https://30x-belo-llavero.vercel.app/ --preset=desktop --only-categories=performance,accessibility --output=json --output-path="$TMPDIR/lh-prod-escritorio.json" --chrome-flags="--headless=new" --quiet
ls docs/demo/capturas/   # esperado: los nombres fijos
```

Si Chrome o Playwright no se pueden instalar en la máquina, el veredicto es BLOQUEADO (no se da por bueno).

## Archivos y contratos

Crear: `docs/demo/capturas/*` (imágenes). Tocar: el Historial de esta spec.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | No toca código |
| Ambigüedad | 1 | Pasos fijados; queda juicio sobre lo que se ve |
| Novedad | 1 | Primer uso de Lighthouse y Playwright en este repo |
| Riesgo | 0 | Lectura y capturas |
| Verificabilidad | 2 | Integración externa (producción) y juicio visual |
| Razonamiento | 1 | Depende del despliegue del lote |
| **Total** | **5** | Tabla 4 a 7 → `sonnet`; coincide con el modelo fijo de `verificador` |

## Shadow

Pendiente.

## Historial

- 28-nov: tras el shadow, fuera `/pitch` y `pitch-escritorio.png` (S-159 descartada).
