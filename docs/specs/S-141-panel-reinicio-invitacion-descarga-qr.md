---
id: S-141
titulo: Panel y página de QR - reinicio que no desvincula por accidente, textos de invitación por llave y botón para descargar cada QR
estado: verificado-auto   # falta: confirmación de reinicio, QR de Julián y Tía Marta y descarga, en navegador real
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 0
  riesgo: 1
  verificabilidad: 1
  razonamiento: 0
  total: 3
modelo: haiku
estimado_min: 30
depende_de: []   # cambia S-107 (botón de reinicio), S-120 (invitación) y S-128 (página /demo/qr y la frase de entrada, decidida por el usuario)
paso_demo: protección de la demo (§8), paso 1 y prueba del jurado (§9)
---

## Objetivo

Tres arreglos de interfaz que se notan en vivo: que "Reiniciar demo" no desvincule el chat de Gloria por accidente y no use el diálogo nativo del navegador; que el QR y el texto de invitación nombren a la llave correcta; y que cada QR de muestra se pueda descargar para arrastrarlo al chat desde el computador.

## Fuera de alcance

Mensaje específico para el reinicio rechazado por la pausa de S-137 (se ve el error genérico de hoy). Cambios en el servidor.

## Comportamiento

1. **`BotonReinicio.tsx`**
   - La casilla "Mantener vinculado el chat de Gloria" viene **marcada** por defecto.
   - Sin `window.confirm`: el primer toque muestra, en el mismo recuadro, `¿Reiniciar la demo? Se borra lo que hiciste en este espacio.` y dos botones, **Sí, reiniciar** y **No**. Debajo, según la casilla: **marcada** → `El chat de Gloria seguirá vinculado; el paso 1 no se repite.`; **desmarcada** → `El chat de Gloria quedará desvinculado.`. Así la confirmación siempre dice qué pasa con el chat. **No** vuelve al estado inicial. El foco pasa a **No** al abrir la confirmación (teclado y lector de pantalla).
2. **`Invitacion.tsx`**
   - `EnlaceInvitacion` recibe `nombre` y el pie del QR dice `Escanéalo con el celular de <nombre>.`
   - Texto sin chat: `Crea un enlace para que <nombre> abra el bot en Telegram con esta llave.` (sin "vinculada").
3. **`src/app/demo/qr/page.tsx`**: debajo de "Copiar código", un enlace **Descargar imagen** (`<a href="/qr-demo/<id>.png" download="qr-<id>.png">`), con estilo de botón secundario y nombre accesible `Descargar imagen del QR de <comercio>`. Oculto al imprimir.
4. **Texto de entrada** (decidido por el usuario el 28-nov, `docs/decisiones.md`): `src/entrada/textos.ts` cambia "sobre la cuenta verificada del dueño" por "sobre la cuenta del dueño". El guion lo cambia S-148.

## Criterios de aceptación

- [ ] Al cargar el panel, la casilla está marcada (test de componente o comprobación en el navegador).
- [ ] `grep -n "window.confirm" src/componentes/panel/BotonReinicio.tsx` no devuelve nada.
- [ ] Tocar Reiniciar → aparece la confirmación; No → no se llama a `/api/demo/reiniciar`; Sí → se llama con `mantenerVinculo: true` si la casilla sigue marcada.
- [ ] Con la casilla marcada, la confirmación dice `El chat de Gloria seguirá vinculado; el paso 1 no se repite.`; desmarcada, `El chat de Gloria quedará desvinculado.`.
- [ ] `grep -rn "cuenta verificada" src/` no devuelve nada y la página de entrada dice "sobre la cuenta del dueño".
- [ ] En las llaves de Julián y Tía Marta, el pie del QR y el texto de invitación nombran a Julián y a Tía Marta.
- [ ] En `/demo/qr`, cada QR tiene "Descargar imagen" y el archivo descargado es el PNG de ese QR.
- [ ] `pnpm check` en verde.

## Verificación

```bash
grep -n "window.confirm" src/componentes/panel/BotonReinicio.tsx; echo "grep=$?"   # esperado: grep=1
grep -rn "cuenta verificada" src/; echo "grep=$?"                                   # esperado: grep=1
pnpm check; echo "exit=$?"
```

Navegador (verificador): `pnpm dev`, crear espacio, abrir el panel, probar la confirmación con teclado; abrir la llave de Julián y tocar "Mostrar QR"; en `/demo/qr`, descargar el QR de Panadería La Espiga y arrastrarlo a Telegram Desktop.

## Archivos y contratos

Tocar: `src/componentes/panel/BotonReinicio.tsx`, `src/componentes/panel/Invitacion.tsx`, `src/app/demo/qr/page.tsx`, `src/entrada/textos.ts` (y su test si compara el texto). Sin contratos nuevos.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Tres componentes de interfaz |
| Ambigüedad | 0 | Textos fijados |
| Novedad | 0 | Patrones existentes |
| Riesgo | 1 | El reinicio borra datos del espacio |
| Verificabilidad | 1 | Comprobación manual simple en el navegador |
| Razonamiento | 0 | Independiente |
| **Total** | **3** | Tabla 0-3 → `haiku` |

## Shadow

Revisada el 28-nov. Corregido: con la casilla marcada por defecto, la confirmación dice que el chat sigue vinculado; el texto de entrada ya no es condicional (decisión del usuario). Desmarcar la casilla antes del reinicio final va en la lista previa del guion (S-148).

## Historial

—
