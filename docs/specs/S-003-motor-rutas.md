---
id: S-003
titulo: Tipos del dominio y motor de rutas por tramos
estado: descartada
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 0
  novedad: 0
  riesgo: 1
  verificabilidad: 0
  razonamiento: 1
  total: 4
modelo: sonnet
estimado_min: 60
depende_de: [S-001]
paso_demo: 1, 2, 4 y 5 (todo número que se muestra sale de aquí)
---

## Objetivo

Una función pura que, dados un monto en USD, una ruta y las tasas del corredor, devuelve cada tramo con su comisión, su diferencia frente a la tasa de referencia, su costo de red, su tiempo y su costo en moneda de destino, más el monto final. Y otra que calcula lo que llegaría con cada alternativa tradicional.

## Fuera de alcance

Datos de corredores y alternativas (S-004), obtención de tasas (S-004, S-012, S-013), recomendación (S-010), interfaz.

## Contratos (`src/dominio/tipos.ts`)

```ts
export type Moneda = 'USD' | 'USDC' | 'USDT' | 'COP' | 'ARS';
export type CorredorId = 'US-CO' | 'US-AR';
export type TipoDato = 'en-vivo' | 'publicado' | 'ilustrativo' | 'respaldo';

export interface Dato<T = number> {
  valor: T;
  tipo: TipoDato;
  fuente: string;      // texto corto que se muestra
  url?: string;
  fecha: string;       // ISO 8601
  nota?: string;       // p. ej. "Belo no publica este valor"
}
export interface DatoNombrado extends Dato { nombre: string }

export type TipoTramo = 'entrada' | 'conversion' | 'envio-red' | 'retiro';
export type ClaveTasa = 'uno' | 'belo' | 'mercado';

export interface TramoDef {
  id: string;
  tipo: TipoTramo;
  titulo: string;
  monedaEntrada: Moneda;
  monedaSalida: Moneda;
  comisionFija: Dato;          // en monedaEntrada
  comisionPct: Dato;           // fracción 0..1 sobre el monto que entra al tramo
  costoRed: Dato;              // en monedaEntrada
  tasa: ClaveTasa;             // 'uno' si no hay conversión
  tiempo: Dato<string>;        // texto que se muestra
  minutosMax: number;          // para el tiempo total estimado
}
export interface RutaDef { id: string; nombre: string; descripcion: string; tramos: TramoDef[] }

export interface AlternativaDef {
  id: string; nombre: string;
  costoPctMin: Dato; costoPctMax: Dato;   // fracción 0..1 del monto, costo total frente a la referencia
  tiempo?: Dato<string>; nota?: string;
}

export interface CorredorDef {
  id: CorredorId;
  nombre: string;                                  // "EE. UU. → Colombia"
  origen: { pais: string; moneda: 'USD' };
  destino: { pais: string; moneda: 'COP' | 'ARS' };
  rutas: RutaDef[];
  alternativas: AlternativaDef[];
  montoPorDefectoUSD: number;
  necesidadPorDefectoLocal: number;
}

export interface TasasCorredor {
  corredor: CorredorId;
  estado: 'en-vivo' | 'respaldo';
  obtenidoEn: string;
  referencia: Dato;                                // moneda destino por 1 USD
  conversiones: { belo: Dato; mercado: Dato };     // moneda destino por 1 dólar digital
  informativas: DatoNombrado[];                    // se muestran, no entran al cálculo
}

export interface ResultadoTramo {
  def: TramoDef;
  montoEntrada: number;          // en monedaEntrada
  descuentos: number;            // comisionFija + comisionPct*montoEntrada + costoRed, en monedaEntrada
  tasaAplicada: number;          // 1 si tasa = 'uno'
  tasaReferencia: number;        // ver fórmulas
  diferenciaVsReferencia: number;// en moneda destino; 0 si no hay conversión a destino
  montoSalida: number;           // en monedaSalida
  costoEnDestino: number;        // descuentos convertidos + diferenciaVsReferencia
}

export interface ResultadoRuta {
  corredor: CorredorId; rutaId: string;
  montoUSD: number;
  montoIdeal: number;            // montoUSD * referencia
  montoFinal: number;            // salida del último tramo, en moneda destino
  costoTotal: number;            // montoIdeal - montoFinal
  costoPct: number;              // costoTotal / montoIdeal
  minutosMax: number;            // suma de minutosMax
  tramos: ResultadoTramo[];
  referencia: Dato;
}

export interface ResultadoAlternativa {
  def: AlternativaDef;
  recibeMin: number; recibeMax: number;   // en moneda destino
  diferenciaVsRuta: { min: number; max: number }; // ruta.montoFinal - recibe (positivo = la ruta deja más)
}
```

## Fórmulas (`src/dominio/motor.ts`)

`calcularRuta(ruta: RutaDef, tasas: TasasCorredor, montoUSD: number, monedaDestino: 'COP'|'ARS'): ResultadoRuta`

Sea `R = tasas.referencia.valor`. Para cada tramo en orden, con `m` = monto que entra (el primero recibe `montoUSD`):
1. `descuentos = comisionFija + comisionPct * m + costoRed`.
2. `neto = m - descuentos`.
3. `tasaAplicada = 1` si `tasa = 'uno'`; si no, `tasas.conversiones[tasa].valor`.
4. `tasaReferencia = R` si `monedaSalida === monedaDestino` y `monedaEntrada !== monedaDestino`; si no, `1`.
5. `montoSalida = neto * tasaAplicada`.
6. `diferenciaVsReferencia = neto * (tasaReferencia - tasaAplicada)` solo si hay conversión a destino (caso del punto 4); si no, `0`.
7. `costoEnDestino = descuentos * f + diferenciaVsReferencia`, con `f = R` si `monedaEntrada` es USD, USDC o USDT, y `f = 1` si es la moneda destino.

Luego `montoIdeal = montoUSD * R`, `montoFinal` = salida del último tramo, `costoTotal = montoIdeal - montoFinal`. Sin redondeo dentro del motor (se redondea al mostrar).

Errores: lanzar `Error` con mensaje en español si `montoUSD <= 0`, si una ruta no termina en la moneda destino, si `monedaEntrada` de un tramo no coincide con `monedaSalida` del anterior, o si algún tramo deja `neto < 0`.

`calcularAlternativas(alternativas: AlternativaDef[], tasas: TasasCorredor, montoUSD: number, ruta: ResultadoRuta): ResultadoAlternativa[]` con `recibeMin = montoUSD * R * (1 - costoPctMax)` y `recibeMax = montoUSD * R * (1 - costoPctMin)`.

`src/dominio/formato.ts`: `formatearMoneda(valor, moneda)` con `Intl.NumberFormat('es-CO')`: COP y ARS sin decimales; USD, USDC y USDT con 2 decimales; `formatearPct(fraccion)` con 1 decimal y sufijo "%" (0,006 → "0,6 %"). `formatearTasa(valor)` con 2 decimales.

## Criterios de aceptación

- [ ] Los tipos de arriba existen tal cual en `src/dominio/tipos.ts` y se exportan.
- [ ] Test "caso Laura": ruta de 4 tramos US-CO con comisiones 0, `R = 3630.89`, `belo = 3609.10466` (R × 0,994), 1.000 USD → `montoFinal` redondeado = 3.609.105, `costoTotal` redondeado = 21.785.
- [ ] Test de invariante: para 3 rutas de prueba con comisiones fijas, porcentuales y de red no nulas, `|Σ costoEnDestino − costoTotal| < 1e-6`.
- [ ] Test de ruta con tramo `envio-red` de 1 USDC: el costo del tramo en destino es `1 * R`.
- [ ] Tests de los cuatro errores listados.
- [ ] Test de `calcularAlternativas`: alternativa 1,0%–1,2% con 1.000 USD y `R = 3630.89` → `recibeMin` ≈ 3.587.319, `recibeMax` ≈ 3.594.581.
- [ ] Tests de formato: `formatearMoneda(3609104.66,'COP')` → "3.609.105" (con o sin símbolo, decidido y probado); `formatearPct(0.006)` contiene "0,6".
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/dominio    # esperado: todos los tests de motor y formato pasan
pnpm check; echo "exit=$?"  # esperado: exit=0
```

## Archivos y contratos

Crear: `src/dominio/tipos.ts`, `src/dominio/motor.ts`, `src/dominio/motor.test.ts`, `src/dominio/formato.ts`, `src/dominio/formato.test.ts`. Borrar `src/dominio/salud.test.ts` si ya hay otros tests.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Define tipos compartidos que usan backend e interfaz |
| Ambigüedad | 0 | Tipos y fórmulas escritos en la spec |
| Novedad | 0 | TypeScript puro y Vitest, ya configurado en S-001 |
| Riesgo | 1 | Lógica de negocio: calcula montos que se muestran. No mueve dinero (todo es simulado), por eso no es 2 |
| Verificabilidad | 0 | Tests automáticos deciden |
| Razonamiento | 1 | Cálculo encadenado; depende de S-001 |
| **Total** | **4** | Tabla: 4 a 7 → `sonnet`. Regla 1 (alcance 2) exige mínimo `sonnet`: se cumple |

## Shadow

Pendiente.

## Historial

—
