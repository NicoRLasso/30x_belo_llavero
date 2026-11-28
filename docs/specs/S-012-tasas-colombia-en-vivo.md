---
id: S-012
titulo: Tasas de Colombia en vivo (TRM y ExchangeRate-API) con respaldo
estado: descartada
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 1
  riesgo: 1
  verificabilidad: 2
  razonamiento: 1
  total: 6
modelo: sonnet
estimado_min: 45
depende_de: [S-004, I-1]
paso_demo: 1 y 2 (corredor principal)
---

## Objetivo

Que la ruta de EE. UU. → Colombia use la TRM del día y muestre la tasa de ExchangeRate-API como dato informativo, con caché y respaldo automático si una fuente falla.

## Fuera de alcance

Argentina (S-013). Cambiar el contrato `TasasCorredor` o la interfaz. Medir el costo de red.

## Bloqueo

Requiere la tarea **I-1** del `investigador`: ejemplos reales de respuesta guardados en `docs/research/fixtures/trm.json` y `docs/research/fixtures/er-api-usd.json`, con los nombres de campo confirmados y el texto exacto de atribución que exige ExchangeRate-API. Sin eso, el constructor devuelve `BLOQUEADO`.

## Criterios de aceptación

- [ ] Solo cambia `src/tasas/colombia.ts` (y crea sus tests y fixtures). No toca `index.ts`, `respaldo.ts` ni la interfaz.
- [ ] Funciones puras `leerTRM(json): { valor: number; vigenciaDesde: string } | null` y `leerErApiCOP(json): { valor: number; actualizado: string } | null`, con los campos que confirme I-1. Devuelven `null` si falta el campo, no es número o queda fuera de 1.000–10.000.
- [ ] `obtenerTasasColombia()` pide en paralelo:
  - `https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=1&$order=vigenciadesde DESC` con `next: { revalidate: 3600 }`;
  - `https://open.er-api.com/v6/latest/USD` con `next: { revalidate: 86400 }` (la fuente se actualiza una vez al día y bloquea si se abusa);
  - cada una con `AbortSignal.timeout(3000)`.
- [ ] Con TRM válida: `estado: 'en-vivo'`; `referencia` = TRM con `tipo: 'en-vivo'`, fuente "TRM, Superintendencia Financiera vía datos.gov.co" y `fecha` = vigencia; `conversiones.belo` = TRM × 0,994 con `tipo: 'ilustrativo'` y la misma nota de S-004; `conversiones.mercado` = TRM − 20 con `tipo: 'publicado'` y la fuente de S-004.
- [ ] Con er-api válida: `informativas[0]` en vivo, nombre "Tasa de mercado (ExchangeRate-API)", `url` a https://www.exchangerate-api.com. Si falla: la informativa del respaldo.
- [ ] Si la TRM falla (error de red, tiempo agotado, 4xx/5xx o `null` al leer): devuelve el respaldo completo de S-004 con `estado: 'respaldo'` y registra un `console.warn` de una línea, sin lanzar.
- [ ] Tests con los fixtures de I-1 (lectura correcta), con JSON vacío, con campo de texto no numérico y con `fetch` simulado que falla o tarda más de 3 s (cae al respaldo).
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/tasas/colombia
pnpm dev &
curl -s "localhost:3000/api/tasas?corredor=US-CO" | jq '.estado, .referencia.valor, .referencia.tipo, .informativas[0].tipo'
# esperado: "en-vivo", un número entre 3000 y 5000, "en-vivo", "en-vivo"
TASAS_SOLO_RESPALDO=1 pnpm dev -p 3001 &
curl -s "localhost:3001/api/tasas?corredor=US-CO" | jq '.estado'   # esperado: "respaldo"
pnpm check; echo "exit=$?"
```

Tras desplegar: el mismo `curl` contra la URL de producción da `"en-vivo"`, y en la pantalla principal se lee "Tasas: en vivo".

## Archivos y contratos

Tocar: `src/tasas/colombia.ts`. Crear: `src/tasas/colombia.test.ts`, `src/tasas/__fixtures__/trm.json`, `src/tasas/__fixtures__/er-api-usd.json` (copias de los de I-1). Sin cambios de contrato.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un archivo de proveedor más tests y fixtures |
| Ambigüedad | 0 | Fuentes, caché, tiempos y respaldo fijados; campos los da I-1 |
| Novedad | 1 | APIs públicas documentadas (Socrata, ExchangeRate-API), primer uso |
| Riesgo | 1 | Datos externos que se muestran; sin secretos ni llaves |
| Verificabilidad | 2 | Integración externa |
| Razonamiento | 1 | Respaldo y caché; depende de S-004 e I-1 |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Regla 1 (verificabilidad 2) exige mínimo `sonnet`: se cumple |

## Shadow

Pendiente.

## Historial

—
