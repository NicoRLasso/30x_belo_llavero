---
id: S-005
titulo: Belo simulado con cotización bloqueada y ejecución con aprobación
estado: descartada
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 0
  razonamiento: 2
  total: 6
modelo: sonnet
estimado_min: 60
depende_de: [S-003]
paso_demo: 4 y 5
---

## Objetivo

Una interfaz `BeloGateway` y su adaptador simulado que imitan los módulos Swaps, Retiros y Actividad de Belo: cotizar con tasa bloqueada 40 s, ejecutar solo con aprobación explícita, y guardar saldos y operaciones en el navegador con datos semilla de Laura.

## Fuera de alcance

Interfaz (S-008, S-009). Adaptador real de Belo. Servidor o base de datos.

## Contratos (`src/belo/gateway.ts`)

```ts
export interface Saldo { moneda: Moneda; monto: number }
export interface Cotizacion {
  id: string; creadaEn: string; venceEn: string;       // venceEn = creadaEn + 40 s
  corredor: CorredorId; rutaId: string; montoUSD: number;
  resultado: ResultadoRuta;                             // calculado con calcularRuta y las tasas recibidas
  usada: boolean;
}
export interface Aprobacion { aprobadoPorUsuario: true; aprobadoEn: string }
export interface Operacion {
  id: string; creadaEn: string; aprobadaEn: string;
  corredor: CorredorId; rutaId: string; nombreRuta: string;
  montoUSD: number; monedaDestino: 'COP' | 'ARS';
  montoFinal: number; montoIdeal: number; costoTotal: number; costoPct: number;
  referencia: Dato; tasaAplicada: number;
  tramos: ResultadoTramo[];
  saldoRestanteUSDC: number;
  simulada: true;
}
export interface BeloGateway {
  saldos(): Promise<Saldo[]>;
  cotizar(p: { corredor: CorredorId; rutaId: string; montoUSD: number; tasas: TasasCorredor }): Promise<Cotizacion>;
  ejecutar(cotizacionId: string, aprobacion: Aprobacion): Promise<Operacion>;
  operaciones(): Promise<Operacion[]>;          // más reciente primero
  operacion(id: string): Promise<Operacion | null>;
  reiniciar(): Promise<void>;                   // vuelve al estado semilla
}
export class ErrorBelo extends Error {
  constructor(public codigo: 'COTIZACION_VENCIDA' | 'COTIZACION_USADA' | 'COTIZACION_INEXISTENTE'
    | 'APROBACION_FALTANTE' | 'SALDO_INSUFICIENTE' | 'MONTO_INVALIDO', mensaje: string) { super(mensaje) }
}
```

Para simplificar la demo, el saldo en dólares digitales es uno solo (`USDC`) y se usa para ambos corredores; el tramo USD→USDT de Argentina no cambia el saldo mostrado. Esto se anota como simplificación en el código.

## Comportamiento (`src/belo/simulado.ts`)

- `crearBeloSimulado({ almacen, ahora, generarId })`: dependencias inyectables para tests. Por defecto: `localStorage` (clave `belo-simulado-v1`), `Date.now`, `crypto.randomUUID`. `obtenerBelo()` devuelve una instancia única para el navegador.
- Si el almacén está vacío o su contenido no se puede leer, se carga la semilla.
- `cotizar`: rechaza `montoUSD <= 0` o mayor que el saldo USDC con `MONTO_INVALIDO` o `SALDO_INSUFICIENTE`. Guarda la cotización.
- `ejecutar`: en este orden, rechaza con `COTIZACION_INEXISTENTE`, `APROBACION_FALTANTE` (si `aprobadoPorUsuario !== true`), `COTIZACION_USADA`, `COTIZACION_VENCIDA` (si `ahora() > venceEn`), `SALDO_INSUFICIENTE`. Si pasa: descuenta `montoUSD` del saldo USDC, suma `montoFinal` al saldo de la moneda destino, marca la cotización `usada`, crea la `Operacion` y la persiste.
- Ninguna función del adaptador ejecuta operaciones por sí sola ni por temporizador.

## Semilla (`src/belo/semilla.ts`)

- Saldos: USDC 1.000 (texto asociado: "Pago de ACME LLC por ACH, 1.000 USD"), COP 0, ARS 0.
- Tres operaciones previas US-CO `belo-banco`, calculadas con `calcularRuta` y una referencia fija por fecha, marcadas `simulada: true`: 2026-08-29 (1.200 USD, TRM 4.010,00), 2026-09-30 (800 USD, TRM 3.900,00), 2026-10-31 (1.500 USD, TRM 3.750,00). Las TRM de la semilla son ficticias y la `fuente` lo dice: "Valor ficticio para la demo".

## Criterios de aceptación

- [ ] Tipos exportados tal cual.
- [ ] Tests con reloj y almacén falsos: flujo feliz (cotizar → ejecutar → saldo USDC 1.000 − monto; saldo COP = `montoFinal`; operación en `operaciones()` primera).
- [ ] Tests de cada error: vencida a los 40.001 ms; usada al ejecutar dos veces la misma cotización (la segunda no cambia saldos); sin aprobación; inexistente; saldo insuficiente; monto inválido.
- [ ] Test: `reiniciar()` vuelve exactamente a la semilla (saldos y 3 operaciones).
- [ ] Test: almacén con JSON corrupto → carga la semilla sin lanzar.
- [ ] Test: estado persiste entre dos instancias que comparten almacén.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/belo    # esperado: todos pasan, incluidos los 6 casos de error
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/belo/gateway.ts`, `src/belo/simulado.ts`, `src/belo/semilla.ts`, `src/belo/simulado.test.ts`.
Contrato nuevo: `BeloGateway` y tipos asociados (los usan S-008 y S-009).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Define el contrato `BeloGateway` que consume la interfaz |
| Ambigüedad | 1 | Detalles locales de persistencia y forma interna del estado |
| Novedad | 0 | TypeScript y Vitest ya en uso |
| Riesgo | 1 | Saldos simulados en el navegador: no hay dinero, llaves ni secretos. Si el `shadow` considera que simular movimientos cuenta como "dinero" y lo sube a 2, se añade `revisor-seguridad` (regla 2) y el modelo no cambia: total 7 → `sonnet`, y la regla 3 no aplica porque novedad es 0 |
| Verificabilidad | 0 | Tests con reloj falso deciden |
| Razonamiento | 2 | Estado, vencimiento y aprobación humana en un flujo de varios pasos |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Regla 1 (dos criterios en 2) exige mínimo `sonnet`: se cumple |

## Shadow

Pendiente.

## Historial

—
