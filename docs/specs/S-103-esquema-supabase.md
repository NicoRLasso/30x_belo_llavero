---
id: S-103
titulo: Esquema de Supabase por espacio, acceso por fila y publicación de tiempo real
estado: aprobada
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 1
  riesgo: 2
  verificabilidad: 1
  razonamiento: 1
  total: 8
modelo: opus
estimado_min: 60
depende_de: [S-101, tecnico-llavero §6, adenda §9]
paso_demo: todos (estado compartido entre panel y bot, aislado por visitante)
---

## Objetivo

Todas las tablas del producto en una migración, **aisladas por espacio**: cada visitante es un usuario anónimo de Supabase (S-110a) y su `auth.uid()` es el `dueno_id` de su espacio. RLS activada en todas; cada sesión solo lee lo de su espacio; toda escritura pasa por el servidor con la llave secreta; borrar el usuario borra en cascada todo su espacio. Las tablas que el panel escucha quedan en la publicación de tiempo real.

## Fuera de alcance

Funciones SQL de pago (S-106), creación de espacios y sesión (S-110a), límites y limpieza (S-110b), datos de ejemplo y limpieza (S-107).

## Regla de operación

Hay **una sola base** para todos. **Solo el orquestador aplica migraciones**, y solo con `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <archivo>`, archivo por archivo en orden de nombre, tras `set -a; . ./.env.local; set +a`. Nada de `supabase db push`. Respaldo (solo con el usuario presente): pegar el SQL en el editor SQL del panel. Los constructores escriben el archivo; no lo aplican.

## Tablas (`supabase/migrations/20261128000100_esquema.sql`)

Montos en pesos: `bigint` (pesos enteros). Dólares digitales: `bigint` en micro-USDC. Tasas: `numeric(14,4)`. Fechas: `timestamptz default now()`. Ids: `uuid default gen_random_uuid()` salvo indicación. **Toda tabla con `dueno_id` lleva `references duenos(id) on delete cascade`**; `duenos` cuelga de `espacios` y `espacios` de `auth.users`, todo con `on delete cascade`: borrar el usuario anónimo borra el espacio entero.

| Tabla | Columnas | Restricciones |
|---|---|---|
| `espacios` | `dueno_id uuid pk references auth.users(id) on delete cascade`, `creado_en`, `expira_en`, `ip_hash text` | `expira_en > creado_en` |
| `duenos` | `id uuid pk references espacios(dueno_id) on delete cascade`, `nombre`, `ciudad`, `pais` | — |
| `belo_saldos` | `dueno_id`, `moneda`, `monto_micro`, `actualizado_en` | pk (`dueno_id`, `moneda`); `moneda in ('USDC')`; `monto_micro >= 0` |
| `belo_depositos` | `id`, `dueno_id`, `metodo`, `monto_micro`, `descripcion`, `creado_en` | `metodo in ('ACH')` |
| `llaves` | `id`, `dueno_id`, `nombre`, `relacion`, `ciudad`, `estado`, `telegram_chat_id bigint null`, `periodo`, `cupo_cop`, `tope_pago_cop`, `categorias text[]`, `max_pagos_dia int`, `nota_estado text null`, `creado_en` | `estado in ('invitada','activa','congelada')`; `periodo in ('mensual','semanal')`; **`telegram_chat_id` único entre todos los espacios** (un chat, un espacio a la vez); `tope_pago_cop <= cupo_cop`; montos > 0 |
| `invitaciones` | `id`, `dueno_id`, `llave_id`, `token_hash`, `expira_en`, `usada_en null`, `creado_en` | `token_hash` único |
| `belo_swaps` | `id`, `dueno_id`, `llave_id`, `monto_cop`, `usdc_micro`, `tasa_referencia`, `tasa_aplicada`, `spread`, `fuente_tasa`, `creado_en`, `vence_en`, `estado` | `estado in ('cotizado','usado')` |
| `intentos_pago` | `id`, `dueno_id`, `llave_id`, `qr jsonb` (campos leídos, nunca la imagen), `comercio_llave`, `comercio_nombre`, `comercio_ciudad`, `mcc`, `categoria`, `monto_cop`, `qr_trxid null`, `decision jsonb`, `swap_id null`, `estado`, `texto_persona null`, `telegram_message_id bigint null`, `creado_en` | `estado in ('propuesto','bloqueado','en_excepcion','aprobado_excepcion','pagado','cancelado')` |
| `belo_pagos` | `id`, `dueno_id`, `llave_id`, `intento_id`, `swap_id`, `comercio_llave`, `monto_cop`, `qr_trxid null`, `creado_en` | `intento_id` único; `swap_id` único; único (`llave_id`, `qr_trxid`) donde `qr_trxid is not null` |
| `movimientos` | `id`, `dueno_id`, `llave_id`, `intento_id`, `clave_idempotencia`, `monto_cop`, `usdc_micro`, `tasa_aplicada`, `costo_conversion_cop`, `comercio_nombre`, `comercio_ciudad`, `categoria`, `comercio_nuevo bool`, `excepcion_id null`, `creado_en` | `clave_idempotencia` única; `intento_id` único |
| `solicitudes_excepcion` | `id`, `dueno_id`, `llave_id`, `intento_id`, `motivos_bloqueo text[]`, `motivo_persona null`, `borrador jsonb`, `borrador_origen`, `estado`, `resuelta_en null`, `creado_en` | `intento_id` único; `estado in ('pendiente','aprobada_una_vez','limite_subido','rechazada')`; `borrador_origen in ('ia','plantilla')` |
| `uso_ia` | `dueno_id`, `llave_id`, `dia date`, `llamadas int` | pk (`llave_id`, `dia`) |
| `telegram_updates` | `update_id bigint pk`, `recibido_en` | sin `dueno_id` (global) |
| `conversaciones` | `chat_id bigint pk`, `dueno_id`, `estado`, `contexto jsonb`, `expira_en` | `estado in ('esperando_monto','esperando_motivo')` |
| `auditoria` | `id`, `dueno_id`, `llave_id null`, `actor`, `evento`, `datos jsonb`, `creado_en` | `actor in ('persona','dueno','sistema','ia')` |

Índices: `movimientos (llave_id, creado_en)`, `intentos_pago (llave_id, creado_en)`, `solicitudes_excepcion (dueno_id, estado)`, `espacios (expira_en)`, `espacios (ip_hash, creado_en)`.
`uso_ia` cuenta por día (`dia date`) y por llave (`llave_id`), pk (`llave_id`, `dia`), para el tope de S-124.

## Acceso

- RLS activada en **todas** las tablas.
- Política `select` `to authenticated using ((select auth.uid()) = dueno_id)` (en `duenos`, `= id`; en `espacios`, `= dueno_id`) en: `espacios`, `duenos`, `belo_saldos`, `belo_depositos`, `llaves`, `movimientos`, `solicitudes_excepcion`, `intentos_pago`, `auditoria` (adenda §9). Los visitantes con sesión anónima tienen el rol `authenticated`, así que **está prohibida cualquier política `to authenticated using (true)`** (la prueba `rls.sql` lo comprueba consultando `pg_policies`).
- **`execute` revocado a `public`, `anon` y `authenticated` en todas las funciones de `public`** (las de esta migración y las de S-106, S-107 y S-113, que repiten el `revoke` en su propia migración). Solo las llama el servidor con la llave secreta.
- Ninguna política para `anon`. Ninguna política de `insert`, `update` ni `delete` para nadie: toda escritura pasa por el servidor con `SUPABASE_SECRET_KEY`, después de validar el espacio de la sesión (S-110a) o el chat de la persona (S-112).
- `telegram_updates`, `conversaciones`, `invitaciones`, `belo_swaps`, `belo_pagos`, `uso_ia`: sin políticas (solo servidor).
- Toda política filtra siempre por `auth.uid()` (adenda I-7 §3): el rol `authenticated` solo no protege nada, porque todo visitante anónimo lo tiene.
- Tiempo real: `alter publication supabase_realtime add table movimientos, solicitudes_excepcion, llaves, belo_saldos;` (adenda §9). Los eventos **DELETE** no pasan por RLS (adenda I-7 §7): no se usa `replica identity full`, el panel no depende de ellos y ninguna fila borrada lleva datos que no deban verse.

## Código

- `src/datos/admin.ts` (`server-only`): `crearClienteAdmin()` con `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SECRET_KEY`. Error claro si falta la llave.
- `src/datos/tipos-db.ts`: tipos de las filas **escritos a mano** (sin `gen types`).
- `src/datos/auditoria.ts`: `registrar({ duenoId, llaveId?, actor, evento, datos })`, nunca lanza.
- `supabase/pruebas/rls.sql`: crea dos usuarios de prueba en `auth.users` y una llave para cada uno, dentro de una transacción con `rollback`; con `set local role authenticated` y `set local request.jwt.claims` del usuario A, `select` de `llaves` devuelve solo la de A. Imprime `OK rls_aislado`, `OK rls_sin_escritura`, `OK cascada` (borrar el usuario A de `auth.users` deja 0 filas de A en todas las tablas) y `OK sin_using_true` (ninguna fila en `pg_policies` con `qual = 'true'`).

## Criterios de aceptación

### Automático (verificador)

- [ ] La migración está aplicada (la aplica el orquestador con `psql -v ON_ERROR_STOP=1 -f`).
- [ ] `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/rls.sql` imprime 4 líneas `OK`.
- [ ] `select count(*) from information_schema.routine_privileges where routine_schema='public' and grantee in ('anon','authenticated','PUBLIC') and privilege_type='EXECUTE'` → 0.
- [ ] Ninguna tabla de `public` sin RLS.
- [ ] Las cuatro tablas están en `supabase_realtime`.
- [ ] Con la llave publicable y sin sesión: `select` de `llaves` → `[]`; `insert` → error de permiso.
- [ ] `src/datos/admin.ts` lleva `server-only`.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 0)

- Ninguno.

## Verificación

```bash
psql "$SUPABASE_DB_URL" -c "select relname from pg_class where relrowsecurity = false and relnamespace = 'public'::regnamespace and relkind='r';"   # esperado: 0 filas
psql "$SUPABASE_DB_URL" -c "select tablename from pg_publication_tables where pubname='supabase_realtime' order by 1;"   # esperado: belo_saldos, llaves, movimientos, solicitudes_excepcion
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/rls.sql | grep -c '^OK'   # esperado: 4
curl -s "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/llaves?select=id" -H "apikey: $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"   # esperado: []
curl -s -X POST "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/llaves" -H "apikey: $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" -H "Content-Type: application/json" -d '{"nombre":"x"}'   # esperado: error de permiso
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo: RLS, políticas, cascadas y `admin.ts`.

## Archivos y contratos

Crear: `supabase/migrations/20261128000100_esquema.sql`, `supabase/pruebas/rls.sql`, `src/datos/admin.ts`, `src/datos/tipos-db.ts`, `src/datos/auditoria.ts`.
Contrato: el esquema de arriba. Cambiarlo exige cambio de spec y una migración nueva, nunca editar esta.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Esquema que usan todos los módulos |
| Ambigüedad | 1 | Tipos de columnas e índices con margen local |
| Novedad | 1 | Supabase, primer uso aquí |
| Riesgo | 2 | Permisos (RLS), aislamiento entre visitantes y datos de dinero |
| Verificabilidad | 1 | Scripts SQL y curl con salida comprobable |
| Razonamiento | 1 | Depende de S-101 |
| **Total** | **8** | Tabla: 8 a 12 → `opus`. Regla 2 → `revisor-seguridad`. Regla 3 no aplica (novedad 1) |

## Shadow

Ronda 1: objeción C9 (razonamiento 1 por depender de S-101 → total 8 → `opus`). Aplicada. Cambio de alcance del usuario (espacio por visitante) incorporado.
Aprobada en segunda ronda; corrección menor aplicada (solo `psql`, tipos a mano, `auth.uid()` siempre, DELETE de tiempo real sin RLS).

## Historial

—
