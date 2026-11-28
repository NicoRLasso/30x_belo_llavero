---
id: S-107
titulo: Siembra atómica del espacio con datos de ejemplo, reinicio propio y estado por HTTP
estado: verificado-auto   # falta: repetir contra producción; confirmar con el usuario max_pagos_dia de Gloria (5 -> 10)
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 1
  razonamiento: 1
  total: 6
modelo: sonnet
estimado_min: 50
depende_de: [S-106, S-110a]
paso_demo: 1 (estado inicial de cada visitante) y protección de la demo
---

## Objetivo

Que cada espacio nuevo arranque con el estado del recorrido (`00-recorrido-demo.md` §1 y paso 1) en menos de 1 segundo y de forma atómica; que el visitante pueda volver a ese estado con un botón sin tocar ningún otro espacio; y que el estado del espacio se pueda leer por HTTP (para el panel y para el `verificador`).

## Fuera de alcance

Crear la sesión anónima (S-110a), límites y limpieza (S-110b), el botón (S-119).

## Función SQL `sembrar_espacio(p_dueno uuid)` (`supabase/migrations/20261128000300_sembrar.sql`)

`security definer`, `set search_path = public`, `execute` revocado a `public`, `anon` y `authenticated`. Una sola transacción. Requiere que exista la fila de `espacios` (la crea S-110a). Inserta:
- `duenos`: Camilo Ríos, Houston, EE. UU.
- `belo_depositos`: ACH, 1.250 USDC, "Depósito por ACH desde su cuenta en EE. UU. (simulado)", 3-nov-2026.
- `llaves`:
  - **Gloria** (mamá, Pereira): `invitada`, sin chat, `nota_estado` = "Cambió de celular: Camilo la vuelve a invitar", mensual, cupo 800.000, tope 150.000, categorías mercado, salud, servicios, transporte; 5 pagos por día.
  - **Tía Marta** (Cali): `activa`, sin chat, semanal, cupo 200.000, tope 80.000, mercado y transporte.
  - **Julián** (hermano, Bogotá): `congelada`, sin chat, mensual, cupo 300.000, tope 100.000, transporte.
- Movimientos de noviembre de Gloria que suman **$372.000** en 5 pagos (Tienda Don José dos veces, Gas del Eje (servicios), Taxi Pereira, Panadería La Espiga), y 2 de Tía Marta que suman $90.000, cada uno con su swap `usado`, su `belo_pagos` y su movimiento, con la tasa fija de S-105 (3.630,89, spread 0,01) y los mismos redondeos de `src/belo/calculo.ts` (hacia arriba en USDC). **Tienda Don José queda como comercio ya pagado** y Droguería San Rafael **no**. Fechas del 4 al 25 de noviembre. Llaves de comercio = las de `src/qr/muestras.ts` (S-108), copiadas como literales en el SQL.
- `belo_saldos`: 1.250 USDC menos lo convertido.
Los pagos de la semilla son historia del espacio: Gloria ya pagaba con su llave y cambió de celular, por eso está `invitada` con gastos en el mes.

`reiniciar_espacio(p_dueno uuid, p_mantener_vinculo boolean)`: borra todo lo del espacio **salvo** la fila de `espacios` (en orden de dependencias o con `delete from duenos where id = p_dueno` y la cascada), guarda antes el `telegram_chat_id` de Gloria si se pide mantenerlo, vuelve a llamar a `sembrar_espacio` y, si había chat, deja a Gloria `activa` con ese chat. Mismos permisos.

Un test de paridad (`src/demo/paridad.test.ts`) recalcula en TypeScript, con `src/belo/calculo.ts`, los `usdc_micro` y costos que el SQL escribe como literales, para que los dos no se separen.

## Código

- `src/demo/espacio.ts` (`server-only`): `sembrarEspacio(duenoId)` y `reiniciarEspacio(duenoId, { mantenerVinculo })` que llaman a las funciones con el cliente admin. S-110a deja este archivo como stub; este ticket lo completa.
- `POST /api/demo/reiniciar` (`src/app/api/demo/reiniciar/route.ts`): `exigirDueno()` (S-110a); cuerpo `{ mantenerVinculo?: boolean }`; reinicia **solo el espacio de la sesión**; responde `{ ok: true, ms }`. Sin sesión → 401.
- `GET /api/panel/estado` (`src/app/api/panel/estado/route.ts`): `exigirDueno()`; JSON con saldo, llaves (estado, gastado del periodo, si tiene chat), los últimos 10 movimientos, las solicitudes pendientes y los últimos 5 intentos (id, estado, comercio, monto). Lectura por RLS con la sesión. Es lo que usan el `verificador` y `scripts/simular-update.ts` para encontrar ids.
- `scripts/reiniciar-demo.ts` (`pnpm demo:reiniciar -- --espacio <uuid> [--mantener-vinculo]`): exige el id; nunca actúa sobre todos los espacios. Lo corre solo el orquestador.

## Criterios de aceptación

### Automático (verificador)

- [ ] `supabase/pruebas/sembrar.sql` (transacción con `rollback`, usuario de prueba en `auth.users` y fila de `espacios`): `sembrar_espacio` deja 3 llaves, 7 movimientos, gastado de Gloria 372.000 y el saldo esperado; tarda menos de 1 s (`clock_timestamp()`); `reiniciar_espacio` dos veces deja el mismo estado; un segundo espacio sembrado en la misma prueba no cambia al reiniciar el primero; con `p_mantener_vinculo` Gloria queda `activa` con su chat. Imprime 5 líneas `OK`.
- [ ] `src/demo/paridad.test.ts` pasa.
- [ ] Con un espacio del verificador creado por HTTP (S-110a): `GET /api/panel/estado` devuelve 3 llaves y 7 movimientos; `POST /api/demo/reiniciar` → `{ ok: true }` en menos de 3 s; sin cookie → 401.
- [ ] `execute` de las dos funciones no está concedido a `anon` ni `authenticated`.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Tocar "Reiniciar demo" en el panel propio y ver el estado inicial.

## Verificación

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/sembrar.sql | grep -c '^OK'   # esperado: 5
pnpm test -- src/demo
pnpm espacio:crear > /tmp/espacio.env && source /tmp/espacio.env    # deja COOKIE_JAR (S-110a)
curl -s -b "$COOKIE_JAR" "$APP_URL/api/panel/estado" | jq '.llaves | length'                  # esperado: 3
curl -s -b "$COOKIE_JAR" -X POST "$APP_URL/api/demo/reiniciar" -H 'Content-Type: application/json' -d '{}' | jq .ok   # esperado: true
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$APP_URL/api/demo/reiniciar"                 # esperado: 401
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo: que el reinicio solo toque el espacio de la sesión y los permisos de las funciones.

## Archivos y contratos

Crear: `supabase/migrations/20261128000300_sembrar.sql`, `supabase/pruebas/sembrar.sql`, `src/demo/paridad.test.ts`, `src/app/api/demo/reiniciar/route.ts`, `src/app/api/panel/estado/route.ts`, `scripts/reiniciar-demo.ts`. Tocar: `src/demo/espacio.ts` (reemplaza el stub de S-110a).
Contratos nuevos: `POST /api/demo/reiniciar`, `GET /api/panel/estado`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo, dos rutas, SQL de siembra |
| Ambigüedad | 1 | Detalle de los movimientos de ejemplo |
| Novedad | 0 | Patrones de S-103 y S-106 |
| Riesgo | 2 | Borra datos y siembra con `security definer` |
| Verificabilidad | 1 | SQL y curl con salida comprobable |
| Razonamiento | 1 | Depende de S-106 y S-110a |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica |

## Shadow

Ronda 1 y adenda: siembra como función SQL atómica, reinicio solo del espacio propio, sin `DEMO_DUENO_ID`. Aplicado.

## Historial

—
