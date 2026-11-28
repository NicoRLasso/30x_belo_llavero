---
id: S-104
titulo: Tipos del dominio, categorías por MCC y motor de reglas determinista
estado: aprobada
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 0
  razonamiento: 1
  total: 6
modelo: sonnet
estimado_min: 60
depende_de: [S-101, tecnico-llavero §1, adenda §12]
paso_demo: 2, 4 y 5 (decide permitido, excepción o bloqueo)
---

## Objetivo

Una función pura `evaluar` que, con las reglas de la llave, su estado y el pago leído del QR, decide si el pago está permitido, requiere excepción o está bloqueado, con una tabla de tests que cubre cada regla. La categoría sale del MCC del QR con una tabla nuestra, sin IA.

## Fuera de alcance

Acceso a datos, Telegram, IA, formato de mensajes.

## Contratos

`src/dominio/tipos.ts`:
```ts
export type Categoria = 'mercado' | 'salud' | 'servicios' | 'transporte' | 'restaurantes'
  | 'licores' | 'apuestas' | 'otros' | 'sin_categoria';
export type Periodo = 'mensual' | 'semanal';
export interface Reglas { periodo: Periodo; cupoCop: number; topePagoCop: number;
  categorias: Categoria[]; maxPagosDia: number }
export interface EstadoLlave { estado: 'invitada' | 'activa' | 'congelada';
  gastadoPeriodoCop: number; pagosHoy: number; comerciosPagados: string[] }   // llaves de comercio
export interface PagoPropuesto { montoCop: number; categoria: Categoria; comercioLlave: string }
export type MotivoExcepcion = 'supera_tope' | 'supera_cupo' | 'categoria_no_permitida'
  | 'sin_categoria' | 'max_pagos_dia';
export type MotivoBloqueo = 'llave_congelada' | 'llave_no_activa' | 'monto_invalido';
export type Aviso = 'comercio_nuevo';
export type Decision =
  | { tipo: 'permitido'; avisos: Aviso[]; cupoRestanteDespuesCop: number }
  | { tipo: 'requiere_excepcion'; motivos: MotivoExcepcion[]; avisos: Aviso[]; cupoRestanteCop: number }
  | { tipo: 'bloqueado'; motivos: MotivoBloqueo[] };
```

`src/dominio/reglas.ts`: `evaluar(reglas, estado, pago, opciones?: { excepcionAprobada?: boolean }): Decision`
1. `estado.estado === 'congelada'` → bloqueado `llave_congelada`; `'invitada'` → bloqueado `llave_no_activa`.
2. `montoCop` no entero, ≤ 0 o > 12.110.000 → bloqueado `monto_invalido` (límite por transacción Bre-B, técnico §1, marcado [S]; se anota como tal en el código).
3. Con `excepcionAprobada: true` → permitido (se saltan los pasos 4 a 8; los pasos 1 y 2 no se saltan nunca).
4. `categoria === 'sin_categoria'` → motivo `sin_categoria`.
5. Categoría fuera de `reglas.categorias` → `categoria_no_permitida`.
6. `montoCop > topePagoCop` → `supera_tope`.
7. `gastadoPeriodoCop + montoCop > cupoCop` → `supera_cupo`.
8. `pagosHoy >= maxPagosDia` → `max_pagos_dia`.
9. Con algún motivo → `requiere_excepcion` con todos los motivos en ese orden; sin motivos → `permitido`.
10. `comercioLlave` que no está en `comerciosPagados` → aviso `comercio_nuevo` (en permitido y en requiere_excepcion).

`src/dominio/periodo.ts`: `inicioPeriodo(periodo, ahora: Date): Date` e `inicioDia(ahora)`, en hora de Colombia (UTC−5, sin horario de verano): mensual = día 1 a las 00:00; semanal = lunes 00:00. La misma definición la usa S-106 en SQL.

`src/dominio/categorias.ts`: `categoriaDeMcc(mcc: string): Categoria` con esta tabla nuestra (significados confirmados en adenda §12; 5462 es panaderías, y la tienda de barrio cae en 5411 o 5499). Agrupar 5462 (panaderías) y 5499 en `mercado` es **decisión nuestra de producto**, no del estándar: el código lo dice en un comentario junto a la tabla:

| MCC | Categoría |
|---|---|
| 5411, 5499, 5462 | mercado |
| 5912, 8062, 8011 | salud |
| 4900, 4814 | servicios |
| 4111, 4121 | transporte |
| 5812, 5814 | restaurantes |
| 5921 | licores |
| 7995 | apuestas |
| cualquier otro de 4 dígitos | otros |
| vacío o no numérico | sin_categoria |

`src/dominio/palabras-prohibidas.ts`: lista exportada (`garantiza`, `rendimiento`, `autorizad`, `superfinanciera`, `agente`, `sin verificacion`, `sin kyc`) y `buscarPalabrasProhibidas(texto): string[]`, comparando sin tildes y en minúsculas. La usan S-122, S-125 y S-128 para que ningún texto público haga afirmaciones indebidas.

`src/dominio/dinero.ts`: `formatoCop(n)` → `"$35.000"` (es-CO, sin decimales); `formatoUsdc(micro)` → `"9,74 USDC"` (dos decimales, redondeo hacia arriba); `leerMontoCop(texto)` acepta solo `^\d+$` o `^\d{1,3}(\.\d{3})+$` y devuelve entero o `null` (lo usa S-114 para QR sin monto; no interpreta "mil" ni palabras).

## Criterios de aceptación

- [ ] Tipos exportados tal cual.
- [ ] `src/dominio/reglas.test.ts` con `it.each` sobre una tabla de al menos 16 casos, uno por regla y sus bordes: congelada; invitada; monto 0, negativo, decimal y 12.110.001; exactamente en el tope (permitido) y tope + 1; exactamente al completar el cupo (permitido) y cupo + 1; categoría no permitida; sin_categoria; `pagosHoy = maxPagosDia`; dos motivos a la vez en el orden definido; comercio nuevo con y sin otros motivos; excepción aprobada que supera tope y cupo (permitido); excepción aprobada con llave congelada (bloqueado).
- [ ] Tests de `inicioPeriodo` con fechas en el borde (31-dic 23:30 hora de Colombia, domingo 23:59, lunes 00:00) y de `categoriaDeMcc` (5411 → mercado, 5921 → licores, 1234 → otros, "" → sin_categoria).
- [ ] Tests de `leerMontoCop`: "35000" y "35.000" → 35000; "35 mil", "35,5", "3.5000", "-1" → null.
- [ ] `evaluar` no importa nada fuera de `src/dominio/`.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/dominio      # esperado: todos pasan, 16 o más casos en reglas.test.ts
grep -rE "from '(@/|\.\./\.\.)" src/dominio/reglas.ts ; echo "exit=$?"   # esperado: solo imports de src/dominio
pnpm check; echo "exit=$?"
```

**`revisor-seguridad` obligatorio** (regla 2), en el lote de su grupo, sobre `src/dominio/reglas.ts`: que ningún camino permita un pago con llave congelada y que la excepción no salte los pasos 1 y 2.

## Archivos y contratos

Crear: `src/dominio/tipos.ts`, `reglas.ts`, `reglas.test.ts`, `periodo.ts`, `periodo.test.ts`, `categorias.ts`, `categorias.test.ts`, `dinero.ts`, `dinero.test.ts`, `palabras-prohibidas.ts`, `palabras-prohibidas.test.ts`.
Contrato nuevo: los tipos de arriba (los usan S-106, S-114, S-115, S-116, S-117, S-118, S-120, S-124).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Tipos compartidos por casi todos los módulos |
| Ambigüedad | 1 | Orden de los motivos y bordes con margen local, ya acotados |
| Novedad | 0 | TypeScript y Vitest |
| Riesgo | 2 | Es la compuerta que deja pasar o no un pago |
| Verificabilidad | 0 | La tabla de tests decide |
| Razonamiento | 1 | Varias reglas combinadas y periodos con zona horaria |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica (novedad 0) |

## Shadow

Pendiente.

## Historial

—
