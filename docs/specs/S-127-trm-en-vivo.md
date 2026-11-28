---
id: S-127
titulo: TRM en vivo como tasa de referencia del swap simulado, con respaldo
estado: descartada   # eliminada por objeción del shadow (ronda 1): la TRM en vivo cambia las cifras del guion; queda la TRM fija etiquetada de S-105
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 1
  riesgo: 1
  verificabilidad: 1
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 30
depende_de: [S-106, tecnico-llavero §8]
paso_demo: 2 y 4 (la tasa que se muestra es la oficial del día)
---

## Objetivo

Que la tasa de referencia de cada cotización sea la TRM vigente publicada en datos.gov.co (técnico §8), cacheada una hora, con respaldo fijo si la fuente falla. El spread sigue siendo ilustrativo. Es el primer recorte si falta tiempo: sin esto se usa la TRM fija del 26-nov (S-105).

## Fuera de alcance

Otras fuentes de tasas, spread real de Belo.

## Contrato (`src/belo/trm.ts`, `server-only`)

`fuenteTasaTrm: FuenteTasa` (S-105):
- `GET https://www.datos.gov.co/resource/32sa-8pi3.json?$order=vigenciadesde%20DESC&$limit=1` (técnico §8), tiempo de espera 2 s.
- `copPorUsd = Number(fila.valor)` (el campo es una cadena, técnico §8); válido si es finito y está entre 2.000 y 8.000; si no, respaldo.
- `fuente = "TRM vigente desde <vigenciadesde, AAAA-MM-DD> (Superfinanciera vía datos.gov.co)"`.
- Caché en memoria de 1 hora por instancia; si falla, `fuenteTasaFija` (S-105) con su texto y `console.warn` sin datos.
- `src/belo/index.ts`: `obtenerBelo()` usa `fuenteTasaTrm`.
- El `fuente_tasa` queda guardado en cada swap (S-103) y el movimiento del panel puede mostrarlo en el `title` de la tasa (sin tocar S-121: se lee de la base cuando exista).

## Criterios de aceptación

- [ ] Tests con `fetch` simulado: respuesta de técnico §8 (`"3630.89"`) → 3630.89 con la fuente correcta; JSON vacío, 500, tiempo agotado y valor "abc" → respaldo; segunda llamada dentro de la hora no vuelve a pedir.
- [ ] Real: `pnpm tsx -e "import('./src/belo/trm.ts').then(m=>m.fuenteTasaTrm.obtener()).then(console.log)"` imprime la TRM vigente de hoy.
- [ ] Una cotización nueva en Telegram guarda `fuente_tasa` con "TRM vigente desde".
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/belo/trm     # esperado: todos pasan
psql "$SUPABASE_DB_URL" -c "select fuente_tasa from belo_swaps order by creado_en desc limit 1;"   # esperado: TRM vigente desde …
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/belo/trm.ts`, `src/belo/trm.test.ts`. Tocar: `src/belo/index.ts` (una línea).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un archivo nuevo y una línea |
| Ambigüedad | 0 | Endpoint y campos verificados (técnico §8) |
| Novedad | 1 | Primera fuente externa de datos |
| Riesgo | 1 | Afecta la tasa simulada; sin dinero real ni secretos |
| Verificabilidad | 1 | Tests más una comprobación real |
| Razonamiento | 1 | Caché y respaldo |
| **Total** | **5** | Tabla: 4 a 7 → `sonnet`. Ningún criterio en 2 |

## Shadow

Pendiente.

## Historial

Reutiliza la idea de S-012 (descartada).
