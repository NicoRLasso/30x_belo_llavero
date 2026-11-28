---
id: S-106
titulo: Belo simulado sobre Supabase con pago atómico y libro de movimientos idempotente
estado: aprobada
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 1
  riesgo: 2
  verificabilidad: 1
  razonamiento: 2
  total: 9
modelo: opus
estimado_min: 50
depende_de: [S-103, S-104, S-105]
paso_demo: 2 y 4 (el pago se registra una sola vez y el panel lo ve)
---

## Objetivo

Que el Belo simulado guarde su estado en Supabase y que un pago sea **una sola operación atómica** en la base: revisa de nuevo la llave, la cotización, el cupo, el tope y el saldo, descuenta, registra el pago de Belo y escribe el movimiento en el libro, todo o nada, sin duplicar aunque llegue dos veces. Más las lecturas que necesitan el bot y el panel.

## Fuera de alcance

Datos de ejemplo (S-107), mensajes del bot, interfaz.

## Función SQL (`supabase/migrations/20261128000200_belo_funciones.sql`)

`belo_ejecutar_pago(p_intento uuid, p_swap uuid, p_clave text) returns jsonb`, `security definer`, `set search_path = public`, `execute` revocado a `public`, `anon` y `authenticated` (solo la llama el servidor con la llave secreta). **No recibe ningún parámetro de permiso**: el permiso lo deduce la base. En una transacción:

1. Si existe un movimiento con `clave_idempotencia = p_clave` → lo devuelve con `"repetido": true`.
2. `select … for update` de la llave del intento. Si no está `activa` → error `LLAVE_NO_ACTIVA`.
3. Permiso de excepción = el intento está en `aprobado_excepcion` **y** existe una fila de `solicitudes_excepcion` con ese `intento_id`, del mismo `dueno_id` y en estado `aprobada_una_vez`. Intento en `aprobado_excepcion` sin esa solicitud → `PERMISO_INVALIDO`. Fuera de esos casos, el intento debe estar en `propuesto` → si no, `INTENTO_INVALIDO`.
4. Swap: existe (`COTIZACION_INEXISTENTE`), `cotizado` (`COTIZACION_USADA`), `now() <= vence_en` (`COTIZACION_VENCIDA`), y su `monto_cop`, `llave_id` y `dueno_id` coinciden con el intento (`COTIZACION_INVALIDA`).
5. Sin permiso: `monto_cop <= tope_pago_cop` (`SUPERA_TOPE`) y gastado del periodo + monto ≤ `cupo_cop` (`SUPERA_CUPO`), con el periodo definido como en `src/dominio/periodo.ts` (hora de Colombia). Con permiso, estas dos se saltan; las demás no.
6. `qr_trxid` repetido para la llave → `QR_YA_PAGADO`.
7. Saldo USDC con `for update` ≥ `usdc_micro` (`SALDO_INSUFICIENTE`).
8. Descuenta el saldo; swap → `usado`; inserta `belo_pagos`; inserta `movimientos` (con `costo_conversion_cop`, `comercio_nuevo` = no había movimientos previos de esa llave con esa `comercio_llave`, `excepcion_id` si aplica); intento → `pagado`.
9. Devuelve el movimiento en JSON con `"repetido": false`.

Los errores se lanzan con `raise exception using errcode = 'P0001', message = '<CODIGO>'` y el adaptador los traduce a `ErrorBelo` o a `ErrorPago`.

Esta función es la **segunda barrera**. Aunque el motor de S-104 fallara:

| Cubre (la base lo rechaza) | No cubre (solo lo controla el motor de S-104 o el código) |
|---|---|
| Llave no activa (congelada o invitada) | Categoría permitida (el MCC y la tabla viven en TypeScript) |
| Tope por pago y cupo del periodo, salvo excepción aprobada por el dueño en la base | Número máximo de pagos por día |
| Cotización inexistente, usada, vencida o de otro intento | Que el chat que toca el botón sea el de la llave (lo comprueba S-115) |
| Clave de idempotencia repetida y QR dinámico ya pagado | Que los datos del intento salgan del QR verificado (S-108, S-114) |
| Saldo USDC suficiente | Monto máximo por transacción Bre-B |
| Permiso de excepción sin solicitud aprobada | |

## Código

- `src/belo/supabase.ts`: `crearAlmacenSupabase(cliente)` que implementa `AlmacenBelo` de S-105 (saldos, depósitos, swaps) y `ejecutarPagoAtomico(...)` que llama a la función SQL.
- `src/belo/index.ts`: `obtenerBelo()` devuelve el gateway con el almacén de Supabase, `fuenteTasaFija` (TRM del 26-nov etiquetada; S-127 se eliminó) y el spread de la variable. `import 'server-only'`.
- `src/datos/llaves.ts` (lecturas del servidor): `llavePorChat(chatId)`, `llavePorId(id)`, `estadoDeLlave(llaveId, ahora): EstadoLlave` (gastado del periodo, pagos de hoy, comercios pagados), `ultimosMovimientos(llaveId, n)`.

## Criterios de aceptación

### Automático (verificador)

- [ ] Migración `supabase/migrations/20261128000200_belo_funciones.sql` aplicada por el orquestador sin errores; `execute` de la función no está concedido a `anon` ni `authenticated`.
- [ ] Script de prueba `supabase/pruebas/pago-atomico.sql` (corre en una transacción con `rollback` al final, con datos propios) que comprueba: pago feliz; misma clave dos veces → un solo movimiento y `repetido: true`; cotización vencida; llave congelada; supera tope sin permiso; supera tope con solicitud `aprobada_una_vez` → pasa; intento en `aprobado_excepcion` **sin** solicitud aprobada → `PERMISO_INVALIDO`; `qr_trxid` repetido; saldo insuficiente; llamada con el rol `authenticated` → sin permiso de `execute`. Imprime `OK <caso>` por caso (10 casos).
- [ ] Test de Vitest de `src/belo/supabase.ts` con el cliente simulado: traduce cada código de error al `ErrorBelo`/`ErrorPago` correcto.
- [ ] `estadoDeLlave` probada con datos de la prueba SQL o con un test con cliente simulado.
- [ ] `pnpm check` en verde.

### Humano (usuario)

- Ninguno.

## Verificación

```bash
# la migración la aplica el orquestador: set -a; . ./.env.local; set +a; psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261128000200_belo_funciones.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/pago-atomico.sql | grep -c '^OK'   # esperado: 10
psql "$SUPABASE_DB_URL" -c "select has_function_privilege('authenticated','belo_ejecutar_pago(uuid,uuid,text)','execute');"   # esperado: f
pnpm test -- src/belo ; pnpm check; echo "exit=$?"
```

**`revisor-seguridad` obligatorio** (regla 2), en el lote de su grupo, sobre la migración (`security definer`, `search_path`, permisos) y `src/belo/supabase.ts`.

## Archivos y contratos

Crear: `supabase/migrations/20261128000200_belo_funciones.sql`, `supabase/pruebas/pago-atomico.sql`, `src/belo/supabase.ts`, `src/belo/supabase.test.ts`, `src/belo/index.ts`, `src/datos/llaves.ts`.
Contrato nuevo: `belo_ejecutar_pago` y `ErrorPago` (`LLAVE_NO_ACTIVA`, `INTENTO_INVALIDO`, `PERMISO_INVALIDO`, `COTIZACION_INVALIDA`, `SUPERA_TOPE`, `SUPERA_CUPO`), y las lecturas de `src/datos/llaves.ts`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | SQL y TypeScript; contrato de datos que usa todo el flujo de pago |
| Ambigüedad | 1 | Detalles locales de la traducción de errores |
| Novedad | 1 | Funciones `security definer` en Supabase, primer uso |
| Riesgo | 2 | Dinero (simulado), permisos de la función, idempotencia |
| Verificabilidad | 1 | Script SQL con salida comprobable, contra el proyecto remoto |
| Razonamiento | 2 | Transacción con bloqueos, idempotencia y concurrencia |
| **Total** | **9** | Tabla: 8 a 12 → `opus`. Regla 2 → `revisor-seguridad`. Regla 3 no aplica (novedad 1). Regla 4 no aplica (total 9 < 10, 50 min) |

## Shadow

Ronda 1: objeción C6 (el permiso no puede venir como parámetro). Aplicada: la base deduce el permiso de la solicitud aprobada, se añade el caso "permiso sin solicitud" y la tabla de lo que cubre y no cubre la segunda barrera.
Aprobada en segunda ronda; corrección menor aplicada (nombre del archivo de migración y solo `psql`).

## Historial

—
