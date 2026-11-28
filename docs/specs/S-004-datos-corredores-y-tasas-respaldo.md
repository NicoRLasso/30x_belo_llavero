---
id: S-004
titulo: Datos de corredores, alternativas y endpoint de tasas con respaldo
estado: descartada
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 0
  novedad: 1
  riesgo: 1
  verificabilidad: 0
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 45
depende_de: [S-003]
paso_demo: 1 y 2
---

## Objetivo

Cargar los dos corredores (EE. UU. → Colombia y EE. UU. → Argentina) con sus rutas, sus alternativas tradicionales y un juego de tasas de respaldo medidas el 27 de noviembre, y exponerlas en `GET /api/tasas`. Con esto la demo funciona de punta a punta sin red; la tanda 2 cambia solo el interior de los proveedores.

## Fuera de alcance

Llamadas a servicios externos (S-012 y S-013). Tercer corredor. Interfaz.

## Datos a cargar (todos con `fuente`, `fecha` y, si hay, `url`)

Regla: todo `Dato` con `tipo: 'ilustrativo'` lleva `nota`; si el valor es de Belo, la nota contiene "Belo no publica este valor". Un costo que no aplica (por ejemplo, red en un ACH) va con `valor: 0`, `tipo: 'publicado'` y `fuente: 'No aplica'`.

**Tiempos y comisiones comunes**

| Tramo | Valor | Tipo | Fuente |
|-------|-------|------|--------|
| Cobro por ACH a Belo: comisión | 0 USD | ilustrativo | Nota: "Belo no publica este valor. Como comparación, Littio cobra 2,99 USDC por ACH entrante" (`costos-corredores.md` §3) |
| Cobro por ACH: tiempo | "Más del 95% llega en menos de 24 h; más de la mitad en menos de 20 s" (minutosMax 1440) | publicado | https://www.belo.app/en-us/br |
| USD → USDC o USDT | tasa `uno`, comisión 0, tiempo "Inmediato" (minutosMax 1) | ilustrativo | Nota: "Belo no publica este valor" |
| Conversión en Belo: comisión | 0 | publicado | "Belo: compra y venta sin comisión", https://www.belo.app/en-us/co |
| Conversión en Belo: tiempo | "Cotización bloqueada unos 40 s" (minutosMax 1) | publicado | https://www.belo.app/en-us/apis |
| Retiro por red Solana (USDC) | comisión fija 1 USDC | publicado | https://intercom.help/belo/es/articles/5215371-minimos-y-comisiones-de-transferencias-de-criptomonedas |
| Retiro por red Tron (USDT) | comisión fija 1 USDT | publicado | misma URL |
| Costo de red en retiros | 0, nota "Incluido en la comisión de retiro de Belo" | ilustrativo | Contexto: `costos-corredores.md` §5 |
| Tiempo por red | "Alrededor de 1 minuto" (minutosMax 2) | ilustrativo | Nota: "Estimación general, no medida" |
| Retiro a banco en Belo (COP por Bre-B / ARS a CBU o CVU) | comisión 0; tiempo "Unos minutos" (minutosMax 10) | ilustrativo | Nota: "Belo no publica este valor" |

**Rutas US-CO** (`monedaDestino: 'COP'`)
- `belo-banco` "Todo dentro de Belo": ACH (USD→USD) → USD→USDC (`uno`) → USDC→COP (`belo`) → retiro a banco (COP→COP).
- `red-otra-plataforma` "Sacar por red y vender en otra plataforma": ACH → USD→USDC → envío por Solana (USDC→USDC, 1 USDC) → USDC→COP (`mercado`) → retiro (COP→COP, comisión 0, `publicado`, fuente "Littio: retiro a banco colombiano sin costo desde 20.000 COP", URL de Littio en `costos-corredores.md` §3).

**Rutas US-AR** (`monedaDestino: 'ARS'`)
- `belo-banco`: ACH → USD→USDT → USDT→ARS (`belo`) → retiro a banco.
- `red-otra-plataforma`: ACH → USD→USDT → envío por Tron (1 USDT) → USDT→ARS (`mercado`) → retiro (comisión 0, ilustrativo, nota "Valor ilustrativo").

**Alternativas US-CO** (fracciones del monto, costo total)

| id | Nombre | Mín | Máx | Fuente |
|----|--------|-----|-----|--------|
| `promedio-corredor` | Promedio del corredor EE. UU. → Colombia | 0,0496 | 0,0496 | "Banco Mundial vía Portafolio, envío de 200 USD, 19-nov-2026", URL de `costos-corredores.md` §2 |
| `wise` | Wise | 0,010 | 0,012 | "cuantomecuesta.com, indicativo, abril 2026" |
| `remitly` | Remitly a Nequi | 0,010 | 0,016 | misma |
| `payoneer` | Payoneer (cobro ACH + retiro con conversión) | 0,022 | 0,050 | https://www.payoneer.com/pricing/ |
| `banco` | Transferencia bancaria internacional | 0,07 | 0,13 | "cuantomecuesta.com, abril 2026" |

**Alternativas US-AR:** solo `payoneer` (mismos valores y fuente), con `nota: "No encontramos costos publicados y verificables de otros proveedores para este corredor"`.

**Tasas de respaldo** (`src/tasas/respaldo.ts`, `estado: 'respaldo'`, fecha 2026-11-27)

| Corredor | Campo | Valor | Tipo | Fuente |
|----------|-------|-------|------|--------|
| US-CO | referencia | 3630.89 | respaldo | "TRM, Superintendencia Financiera vía datos.gov.co, vigente desde el 26-nov-2026" |
| US-CO | conversiones.belo | 3630.89 × 0,994 = 3609.10466 | ilustrativo | Nota: "Belo no publica este valor. Se usa una diferencia ilustrativa de 0,6% frente a la TRM (comparables: Littio ≈0,6%; Belo en Argentina ≈0,6% frente al punto medio)" |
| US-CO | conversiones.mercado | 3630.89 − 20 = 3610.89 | publicado | "Margen de Littio de unos 20 COP por dólar, La República, sept. 2026" |
| US-CO | informativas[0] | 3577.08, nombre "Tasa de mercado (ExchangeRate-API)" | respaldo | "open.er-api.com, 27-nov-2026" |
| US-AR | referencia | 1739.5 | respaldo | "Punto medio del dólar cripto (1.729 / 1.750), DolarApi, 27-nov-2026" |
| US-AR | conversiones.belo | 1735 | respaldo | "Cotización de compra de USDT en Belo, CriptoYa, 27-nov-2026 20:24 UTC" |
| US-AR | conversiones.mercado | 1729 | respaldo | "Compra del dólar cripto, DolarApi, 27-nov-2026" |
| US-AR | informativas[0] | 1600.5, nombre "Dólar mayorista (oficial, solo informativo)" | respaldo | "Punto medio 1.596 / 1.605, DolarApi, 27-nov-2026" |

Defaults: US-CO `montoPorDefectoUSD: 1000`, `necesidadPorDefectoLocal: 2200000`; US-AR `1000` y `1000000`.

## Endpoint

`GET /api/tasas?corredor=US-CO|US-AR` → 200 con `TasasCorredor` (JSON). Corredor ausente o inválido → 400 `{ "error": "corredor inválido" }`. Llama a `obtenerTasas(corredor)` de `src/tasas/index.ts`, que despacha a `obtenerTasasColombia()` (`src/tasas/colombia.ts`) y `obtenerTasasArgentina()` (`src/tasas/argentina.ts`). En este ticket ambos devuelven el respaldo. **Ese reparto en dos archivos es obligatorio**: permite que S-012 y S-013 trabajen en paralelo sin tocar archivos comunes.

`obtenerTasas` respeta la variable `TASAS_SOLO_RESPALDO=1`: si está, devuelve el respaldo sin llamar a los proveedores (sirve para verificar el respaldo y como plan B en vivo si falla la red del evento). Se añade `TASAS_SOLO_RESPALDO=` a `.env.example`.

## Criterios de aceptación

- [ ] `CORREDORES: Record<CorredorId, CorredorDef>` en `src/datos/corredores.ts` con las rutas y alternativas de arriba.
- [ ] Test: todo `Dato` (recorriendo corredores, alternativas y respaldo) tiene `fuente` no vacía y `fecha` ISO válida; todo `ilustrativo` tiene `nota`.
- [ ] Test: con el respaldo, `calcularRuta` corre sin error para las 4 rutas.
- [ ] Test: US-CO `belo-banco`, 1.000 USD → `montoFinal` redondeado 3.609.105. US-AR `belo-banco`, 1.000 USD → 1.735.000.
- [ ] Test: en ambos corredores la ruta `belo-banco` deja más que `red-otra-plataforma` con el respaldo.
- [ ] `curl` al endpoint devuelve 200 para los dos corredores y 400 para `corredor=XX`.
- [ ] Test: con `TASAS_SOLO_RESPALDO=1`, `obtenerTasas` devuelve el respaldo y no llama a `obtenerTasasColombia` ni a `obtenerTasasArgentina` (espías de Vitest).
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/datos src/tasas
pnpm dev &
curl -s "http://localhost:3000/api/tasas?corredor=US-CO" | jq '.referencia.valor, .estado'   # esperado: 3630.89 y "respaldo"
curl -s "http://localhost:3000/api/tasas?corredor=US-AR" | jq '.conversiones.belo.valor'     # esperado: 1735
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3000/api/tasas?corredor=XX"      # esperado: 400
pnpm check; echo "exit=$?"   # esperado: exit=0
```

## Archivos y contratos

Crear: `src/datos/corredores.ts`, `src/datos/corredores.test.ts`, `src/tasas/respaldo.ts`, `src/tasas/colombia.ts`, `src/tasas/argentina.ts`, `src/tasas/index.ts`, `src/tasas/tasas.test.ts`, `src/app/api/tasas/route.ts`.
Tocar: `.env.example` (añadir `TASAS_SOLO_RESPALDO=`).
Contrato nuevo: `GET /api/tasas` (devuelve `TasasCorredor` de S-003).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Crea un contrato de API (`/api/tasas`) y dos módulos (datos y tasas) |
| Ambigüedad | 0 | Todos los valores y la forma están en la spec |
| Novedad | 1 | Route Handlers de Next.js, primer uso aquí |
| Riesgo | 1 | Afirmaciones de costo con fuente: lógica de negocio. Sin dinero ni secretos |
| Verificabilidad | 0 | Tests y `curl` deciden |
| Razonamiento | 1 | Depende de los tipos de S-003 |
| **Total** | **5** | Tabla: 4 a 7 → `sonnet`. Regla 1 (alcance 2) exige mínimo `sonnet`: se cumple |

## Shadow

Pendiente.

## Historial

—
