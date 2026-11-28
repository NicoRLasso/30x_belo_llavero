---
id: S-105
titulo: Belo simulado - contrato Saldos, Swaps, Pagos y Depósitos con almacén en memoria
estado: aprobada
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 0
  razonamiento: 2
  total: 7
modelo: sonnet
estimado_min: 50
depende_de: [S-101]
paso_demo: 2 y 4 (conversión por pago con tasa bloqueada y pago al QR)
---

## Objetivo

Una interfaz `BeloGateway` con los nombres de los módulos de Belo (`belo-key-findings.md` §4: Pagos, Depósitos, Saldos, Swaps) y su lógica simulada: cotizar un swap USDC → COP con tasa bloqueada 40 s, ejecutar el pago solo con una cotización vigente y una clave de idempotencia, y consultar saldos y depósitos. Probada con un almacén en memoria; la persistencia en Supabase es S-106.

## Fuera de alcance

Supabase (S-106), reglas de la llave (S-104; el gateway no conoce cupos), TRM en vivo (eliminada por el shadow: se usa la TRM fija etiquetada), Retiros (fuera del alcance aceptado).

## Contratos (`src/belo/gateway.ts`)

```ts
export interface FuenteTasa { obtener(): Promise<{ copPorUsd: number; fuente: string }> }
export interface Swap { id: string; duenoId: string; llaveId: string; montoCop: number; usdcMicro: number;
  tasaReferencia: number; tasaAplicada: number; spread: number; fuenteTasa: string;
  creadoEn: string; venceEn: string; estado: 'cotizado' | 'usado' }
export interface PagoBelo { id: string; intentoId: string; swapId: string; comercioLlave: string;
  montoCop: number; qrTrxid: string | null; creadoEn: string }
export interface ResultadoPago { pago: PagoBelo; usdcMicro: number; tasaAplicada: number;
  costoConversionCop: number; repetido: boolean }           // repetido = la clave ya existía
export interface BeloGateway {
  saldos: { obtener(duenoId: string): Promise<{ moneda: 'USDC'; montoMicro: number }[]> };
  depositos: { listar(duenoId: string): Promise<{ id: string; metodo: 'ACH'; montoMicro: number; descripcion: string; creadoEn: string }[]> };
  swaps: { cotizar(p: { duenoId: string; llaveId: string; montoCop: number }): Promise<Swap> };
  pagos: { ejecutar(p: { duenoId: string; llaveId: string; intentoId: string; swapId: string;
    comercioLlave: string; qrTrxid: string | null; claveIdempotencia: string }): Promise<ResultadoPago> };
}
export class ErrorBelo extends Error {
  constructor(public codigo: 'COTIZACION_VENCIDA' | 'COTIZACION_USADA' | 'COTIZACION_INEXISTENTE'
    | 'SALDO_INSUFICIENTE' | 'MONTO_INVALIDO' | 'QR_YA_PAGADO', mensaje: string) { super(mensaje) }
}
```

## Comportamiento (`src/belo/simulado.ts`, `src/belo/calculo.ts`)

- `crearBeloSimulado({ almacen, fuenteTasa, spread, ahora, generarId })`, todo inyectable. `spread` por defecto de `BELO_SPREAD_ILUSTRATIVO` (por ejemplo `0.01`); si falta o no es un número entre 0 y 0,05, se usa 0,01 y se anota.
- Cálculo (`calculo.ts`, puro): `tasaAplicada = tasaReferencia × (1 − spread)` redondeada a 2 decimales; `usdcMicro = ceil(montoCop / tasaAplicada × 1e6)`; `costoConversionCop = round(usdcMicro / 1e6 × tasaReferencia − montoCop)`.
- `swaps.cotizar`: rechaza `montoCop` no entero o ≤ 0 (`MONTO_INVALIDO`) y saldo menor que `usdcMicro` (`SALDO_INSUFICIENTE`). `venceEn = creadoEn + 40 s` (Belo bloquea la tasa unos 40 s, `belo-key-findings.md` §4).
- `pagos.ejecutar`, en este orden:
  1. si la `claveIdempotencia` ya existe → devuelve el resultado guardado con `repetido: true` sin cambiar nada;
  2. `COTIZACION_INEXISTENTE`; `COTIZACION_USADA`; `COTIZACION_VENCIDA` si `ahora() > venceEn`;
  3. `QR_YA_PAGADO` si `qrTrxid` no es nulo y ya hay un pago de esa llave con ese `qrTrxid` (tag 90 del QR dinámico, técnico §1);
  4. `SALDO_INSUFICIENTE`;
  5. descuenta `usdcMicro`, marca el swap `usado`, guarda el pago y el resultado bajo la clave.
- Nada se ejecuta por temporizador ni sin llamada explícita.
- `src/belo/memoria.ts`: `crearAlmacenMemoria(semilla?)` que implementa la interfaz `AlmacenBelo` (definida en `simulado.ts`) con operaciones atómicas por llamada. S-106 implementa la misma interfaz sobre Supabase.
- `src/belo/tasa-fija.ts`: `fuenteTasaFija` = 3.630,89 con fuente "TRM del 26-nov-2026 (Superfinanciera vía datos.gov.co), valor fijo" (técnico §8).

## Criterios de aceptación

- [ ] Tipos exportados tal cual.
- [ ] Test de cálculo, con valores exactos: 35.000 COP, referencia 3.630,89, spread 0,01 → `tasaAplicada` = 3.594,58 (3.594,5811 redondeado); `usdcMicro` = **9.736.882** (35.000 / 3.594,58 = 9,73688162… USDC; la fórmula redondea hacia arriba, así que 9.736.881,6 → 9.736.882); `costoConversionCop` = **354** (9,736882 × 3.630,89 = 35.353,55 → 353,55 → 354); `formatoUsdc` → "9,74 USDC". Segundo caso: 186.000 COP → `usdcMicro` = ceil(186.000 / 3.594,58 × 1e6), calculado y escrito como literal en el test por el constructor y revisado por el verificador con `node -e`.
- [ ] Tests con reloj falso: flujo feliz; vencida a los 40.001 ms; usada (segunda ejecución con otra clave); inexistente; saldo insuficiente al cotizar y al ejecutar; monto inválido; `QR_YA_PAGADO`.
- [ ] Test de idempotencia: dos `ejecutar` con la misma clave → un solo descuento, el segundo con `repetido: true` y el mismo `pago.id`.
- [ ] Test: 20 `ejecutar` concurrentes (`Promise.all`) con la misma clave sobre el almacén en memoria → un solo descuento.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/belo     # esperado: todos pasan, incluidos idempotencia y concurrencia
node -e "console.log(Math.ceil(35000/3594.58*1e6))"   # esperado: 9736882
pnpm check; echo "exit=$?"
```

**`revisor-seguridad` obligatorio** (regla 2), en el lote de su grupo, sobre `src/belo/*`.

## Archivos y contratos

Crear: `src/belo/gateway.ts`, `simulado.ts`, `calculo.ts`, `memoria.ts`, `tasa-fija.ts`, `simulado.test.ts`, `calculo.test.ts`.
Contrato nuevo: `BeloGateway`, `AlmacenBelo`, `FuenteTasa` (los usan S-106, S-114, S-115).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Define el contrato que usan el bot y la persistencia |
| Ambigüedad | 1 | Forma interna del almacén con margen local |
| Novedad | 0 | TypeScript y Vitest |
| Riesgo | 2 | Movimiento de dinero (simulado) e idempotencia |
| Verificabilidad | 0 | Tests con reloj falso deciden |
| Razonamiento | 2 | Estado, vencimiento, idempotencia y concurrencia |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica (novedad 0) |

## Shadow

Ronda 1: el shadow propuso `usdcMicro` = 9.736.881; se rebatió con la cuenta (ese es el redondeo hacia abajo; la fórmula redondea hacia arriba), y el shadow aceptó el valor fijo 9.736.882.
Aprobada en segunda ronda; corrección menor aplicada (sección "Shadow" duplicada eliminada).

## Historial

Reutiliza S-005 (descartada): cotización bloqueada y errores tipados.
