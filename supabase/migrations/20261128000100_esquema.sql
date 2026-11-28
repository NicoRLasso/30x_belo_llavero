-- S-103: esquema del producto, aislado por espacio.
--
-- Cada visitante es un usuario anónimo de Supabase y su auth.uid() es el
-- dueno_id de su espacio. auth.users -> espacios -> duenos -> resto, todo con
-- on delete cascade: borrar el usuario borra el espacio entero.
--
-- Acceso: RLS en todas las tablas. Solo hay políticas SELECT, siempre
-- filtradas por auth.uid(). Ninguna política de escritura: toda escritura la
-- hace el servidor con la llave secreta (rol service_role, que salta RLS).
-- Además se retiran los privilegios de escritura de anon y authenticated, para
-- que una escritura desde la API pública falle por permiso y no dependa solo
-- de RLS.
--
-- Idempotente: se puede volver a aplicar sobre una base que ya la tiene.
-- Se aplica con: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <este archivo>

begin;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table if not exists public.espacios (
  dueno_id   uuid primary key references auth.users (id) on delete cascade,
  creado_en  timestamptz not null default now(),
  expira_en  timestamptz not null,
  ip_hash    text,
  constraint espacios_expira_despues check (expira_en > creado_en)
);

create table if not exists public.duenos (
  id      uuid primary key references public.espacios (dueno_id) on delete cascade,
  nombre  text not null,
  ciudad  text not null,
  pais    text not null
);

create table if not exists public.belo_saldos (
  dueno_id        uuid not null references public.duenos (id) on delete cascade,
  moneda          text not null,
  monto_micro     bigint not null default 0,
  actualizado_en  timestamptz not null default now(),
  primary key (dueno_id, moneda),
  constraint belo_saldos_moneda check (moneda in ('USDC')),
  constraint belo_saldos_monto check (monto_micro >= 0)
);

create table if not exists public.belo_depositos (
  id           uuid primary key default gen_random_uuid(),
  dueno_id     uuid not null references public.duenos (id) on delete cascade,
  metodo       text not null,
  monto_micro  bigint not null,
  descripcion  text not null,
  creado_en    timestamptz not null default now(),
  constraint belo_depositos_metodo check (metodo in ('ACH')),
  constraint belo_depositos_monto check (monto_micro > 0)
);

create table if not exists public.llaves (
  id                uuid primary key default gen_random_uuid(),
  dueno_id          uuid not null references public.duenos (id) on delete cascade,
  nombre            text not null,
  relacion          text not null,
  ciudad            text not null,
  estado            text not null default 'invitada',
  telegram_chat_id  bigint,
  periodo           text not null default 'mensual',
  cupo_cop          bigint not null,
  tope_pago_cop     bigint not null,
  categorias        text[] not null default '{}',
  max_pagos_dia     int not null,
  nota_estado       text,
  creado_en         timestamptz not null default now(),
  -- Un chat de Telegram pertenece a un solo espacio a la vez (varios null sí).
  constraint llaves_telegram_chat_id_unico unique (telegram_chat_id),
  constraint llaves_estado check (estado in ('invitada', 'activa', 'congelada')),
  constraint llaves_periodo check (periodo in ('mensual', 'semanal')),
  constraint llaves_cupo check (cupo_cop > 0),
  constraint llaves_tope check (tope_pago_cop > 0 and tope_pago_cop <= cupo_cop),
  constraint llaves_max_pagos check (max_pagos_dia > 0),
  constraint llaves_categorias check (
    categorias <@ array['mercado', 'salud', 'servicios', 'transporte', 'restaurantes',
                        'licores', 'apuestas', 'otros', 'sin_categoria']::text[]
  )
);

create table if not exists public.invitaciones (
  id          uuid primary key default gen_random_uuid(),
  dueno_id    uuid not null references public.duenos (id) on delete cascade,
  llave_id    uuid not null references public.llaves (id) on delete cascade,
  token_hash  text not null,
  expira_en   timestamptz not null,
  usada_en    timestamptz,
  creado_en   timestamptz not null default now(),
  constraint invitaciones_token_hash_unico unique (token_hash)
);

create table if not exists public.belo_swaps (
  id               uuid primary key default gen_random_uuid(),
  dueno_id         uuid not null references public.duenos (id) on delete cascade,
  llave_id         uuid not null references public.llaves (id) on delete cascade,
  monto_cop        bigint not null,
  usdc_micro       bigint not null,
  tasa_referencia  numeric(14, 4) not null,
  tasa_aplicada    numeric(14, 4) not null,
  spread           numeric(14, 4) not null,
  fuente_tasa      text not null,
  creado_en        timestamptz not null default now(),
  vence_en         timestamptz not null,
  estado           text not null default 'cotizado',
  constraint belo_swaps_estado check (estado in ('cotizado', 'usado')),
  constraint belo_swaps_montos check (monto_cop > 0 and usdc_micro > 0),
  constraint belo_swaps_tasas check (tasa_referencia > 0 and tasa_aplicada > 0 and spread >= 0)
);

create table if not exists public.intentos_pago (
  id                   uuid primary key default gen_random_uuid(),
  dueno_id             uuid not null references public.duenos (id) on delete cascade,
  llave_id             uuid not null references public.llaves (id) on delete cascade,
  -- Campos leídos del QR, nunca la imagen.
  qr                   jsonb not null,
  comercio_llave       text not null,
  comercio_nombre      text not null,
  comercio_ciudad      text not null,
  mcc                  text not null,
  categoria            text not null,
  monto_cop            bigint not null,
  qr_trxid             text,
  decision             jsonb not null,
  swap_id              uuid references public.belo_swaps (id) on delete set null,
  estado               text not null default 'propuesto',
  texto_persona        text,
  telegram_message_id  bigint,
  creado_en            timestamptz not null default now(),
  constraint intentos_pago_estado check (
    estado in ('propuesto', 'bloqueado', 'en_excepcion', 'aprobado_excepcion', 'pagado', 'cancelado')
  ),
  constraint intentos_pago_monto check (monto_cop > 0),
  constraint intentos_pago_categoria check (
    categoria in ('mercado', 'salud', 'servicios', 'transporte', 'restaurantes',
                  'licores', 'apuestas', 'otros', 'sin_categoria')
  )
);

create table if not exists public.belo_pagos (
  id              uuid primary key default gen_random_uuid(),
  dueno_id        uuid not null references public.duenos (id) on delete cascade,
  llave_id        uuid not null references public.llaves (id) on delete cascade,
  intento_id      uuid not null references public.intentos_pago (id) on delete cascade,
  swap_id         uuid not null references public.belo_swaps (id) on delete cascade,
  comercio_llave  text not null,
  monto_cop       bigint not null,
  qr_trxid        text,
  creado_en       timestamptz not null default now(),
  constraint belo_pagos_intento_unico unique (intento_id),
  constraint belo_pagos_swap_unico unique (swap_id),
  constraint belo_pagos_monto check (monto_cop > 0)
);

create table if not exists public.solicitudes_excepcion (
  id               uuid primary key default gen_random_uuid(),
  dueno_id         uuid not null references public.duenos (id) on delete cascade,
  llave_id         uuid not null references public.llaves (id) on delete cascade,
  intento_id       uuid not null references public.intentos_pago (id) on delete cascade,
  motivos_bloqueo  text[] not null,
  motivo_persona   text,
  borrador         jsonb not null,
  borrador_origen  text not null,
  estado           text not null default 'pendiente',
  resuelta_en      timestamptz,
  creado_en        timestamptz not null default now(),
  constraint solicitudes_excepcion_intento_unico unique (intento_id),
  constraint solicitudes_excepcion_estado check (
    estado in ('pendiente', 'aprobada_una_vez', 'limite_subido', 'rechazada')
  ),
  constraint solicitudes_excepcion_origen check (borrador_origen in ('ia', 'plantilla'))
);

create table if not exists public.movimientos (
  id                    uuid primary key default gen_random_uuid(),
  dueno_id              uuid not null references public.duenos (id) on delete cascade,
  llave_id              uuid not null references public.llaves (id) on delete cascade,
  intento_id            uuid not null references public.intentos_pago (id) on delete cascade,
  clave_idempotencia    text not null,
  monto_cop             bigint not null,
  usdc_micro            bigint not null,
  tasa_aplicada         numeric(14, 4) not null,
  costo_conversion_cop  bigint not null,
  comercio_nombre       text not null,
  comercio_ciudad       text not null,
  categoria             text not null,
  comercio_nuevo        boolean not null,
  excepcion_id          uuid references public.solicitudes_excepcion (id) on delete set null,
  creado_en             timestamptz not null default now(),
  constraint movimientos_clave_idempotencia_unica unique (clave_idempotencia),
  constraint movimientos_intento_unico unique (intento_id),
  constraint movimientos_montos check (monto_cop > 0 and usdc_micro > 0 and costo_conversion_cop >= 0),
  constraint movimientos_tasa check (tasa_aplicada > 0),
  constraint movimientos_categoria check (
    categoria in ('mercado', 'salud', 'servicios', 'transporte', 'restaurantes',
                  'licores', 'apuestas', 'otros', 'sin_categoria')
  )
);

create table if not exists public.uso_ia (
  dueno_id  uuid not null references public.duenos (id) on delete cascade,
  llave_id  uuid not null references public.llaves (id) on delete cascade,
  dia       date not null,
  llamadas  int not null default 0,
  primary key (llave_id, dia),
  constraint uso_ia_llamadas check (llamadas >= 0)
);

-- Global: sin dueno_id. Solo para descartar updates repetidos de Telegram.
create table if not exists public.telegram_updates (
  update_id    bigint primary key,
  recibido_en  timestamptz not null default now()
);

create table if not exists public.conversaciones (
  chat_id    bigint primary key,
  dueno_id   uuid not null references public.duenos (id) on delete cascade,
  estado     text not null,
  contexto   jsonb not null default '{}'::jsonb,
  expira_en  timestamptz not null,
  constraint conversaciones_estado check (estado in ('esperando_monto', 'esperando_motivo'))
);

create table if not exists public.auditoria (
  id         uuid primary key default gen_random_uuid(),
  dueno_id   uuid not null references public.duenos (id) on delete cascade,
  llave_id   uuid references public.llaves (id) on delete set null,
  actor      text not null,
  evento     text not null,
  datos      jsonb not null default '{}'::jsonb,
  creado_en  timestamptz not null default now(),
  constraint auditoria_actor check (actor in ('persona', 'dueno', 'sistema', 'ia'))
);

-- ---------------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------------

-- Pedidos por la spec.
create index if not exists movimientos_llave_creado_idx on public.movimientos (llave_id, creado_en);
create index if not exists intentos_pago_llave_creado_idx on public.intentos_pago (llave_id, creado_en);
create index if not exists solicitudes_excepcion_dueno_estado_idx on public.solicitudes_excepcion (dueno_id, estado);
create index if not exists espacios_expira_idx on public.espacios (expira_en);
create index if not exists espacios_ip_hash_creado_idx on public.espacios (ip_hash, creado_en);

-- QR dinámico: un trxid se paga una sola vez por llave.
create unique index if not exists belo_pagos_llave_qr_trxid_unico
  on public.belo_pagos (llave_id, qr_trxid) where qr_trxid is not null;

-- Columnas que filtra RLS (dueno_id) y claves foráneas que recorre la cascada.
create index if not exists belo_depositos_dueno_idx on public.belo_depositos (dueno_id);
create index if not exists llaves_dueno_idx on public.llaves (dueno_id);
create index if not exists invitaciones_dueno_idx on public.invitaciones (dueno_id);
create index if not exists invitaciones_llave_idx on public.invitaciones (llave_id);
create index if not exists belo_swaps_dueno_idx on public.belo_swaps (dueno_id);
create index if not exists belo_swaps_llave_idx on public.belo_swaps (llave_id);
create index if not exists intentos_pago_dueno_idx on public.intentos_pago (dueno_id);
create index if not exists intentos_pago_swap_idx on public.intentos_pago (swap_id);
create index if not exists belo_pagos_dueno_idx on public.belo_pagos (dueno_id);
create index if not exists solicitudes_excepcion_llave_idx on public.solicitudes_excepcion (llave_id);
create index if not exists movimientos_dueno_idx on public.movimientos (dueno_id);
create index if not exists movimientos_excepcion_idx on public.movimientos (excepcion_id);
create index if not exists uso_ia_dueno_idx on public.uso_ia (dueno_id);
create index if not exists conversaciones_dueno_idx on public.conversaciones (dueno_id);
create index if not exists auditoria_dueno_creado_idx on public.auditoria (dueno_id, creado_en);
create index if not exists auditoria_llave_idx on public.auditoria (llave_id);

-- ---------------------------------------------------------------------------
-- RLS: activada en todas las tablas
-- ---------------------------------------------------------------------------

alter table public.espacios              enable row level security;
alter table public.duenos                enable row level security;
alter table public.belo_saldos           enable row level security;
alter table public.belo_depositos        enable row level security;
alter table public.llaves                enable row level security;
alter table public.invitaciones          enable row level security;
alter table public.belo_swaps            enable row level security;
alter table public.intentos_pago         enable row level security;
alter table public.belo_pagos            enable row level security;
alter table public.solicitudes_excepcion enable row level security;
alter table public.movimientos           enable row level security;
alter table public.uso_ia                enable row level security;
alter table public.telegram_updates      enable row level security;
alter table public.conversaciones        enable row level security;
alter table public.auditoria             enable row level security;

-- ---------------------------------------------------------------------------
-- Privilegios de tabla
-- ---------------------------------------------------------------------------

-- Nada para los roles de la API pública...
revoke all on table
  public.espacios, public.duenos, public.belo_saldos, public.belo_depositos, public.llaves,
  public.invitaciones, public.belo_swaps, public.intentos_pago, public.belo_pagos,
  public.solicitudes_excepcion, public.movimientos, public.uso_ia, public.telegram_updates,
  public.conversaciones, public.auditoria
from public, anon, authenticated;

-- ...salvo SELECT en las tablas que lee el panel. Qué filas ve cada sesión lo
-- deciden las políticas de abajo; anon no tiene política, así que no ve nada.
grant select on table
  public.espacios, public.duenos, public.belo_saldos, public.belo_depositos, public.llaves,
  public.movimientos, public.solicitudes_excepcion, public.intentos_pago, public.auditoria
to anon, authenticated;

-- El servidor (llave secreta = service_role) conserva todo.
grant all on table
  public.espacios, public.duenos, public.belo_saldos, public.belo_depositos, public.llaves,
  public.invitaciones, public.belo_swaps, public.intentos_pago, public.belo_pagos,
  public.solicitudes_excepcion, public.movimientos, public.uso_ia, public.telegram_updates,
  public.conversaciones, public.auditoria
to service_role;

-- ---------------------------------------------------------------------------
-- Políticas: solo SELECT, solo authenticated, siempre por auth.uid()
-- ---------------------------------------------------------------------------
-- Sin políticas (solo servidor): invitaciones, belo_swaps, belo_pagos, uso_ia,
-- telegram_updates, conversaciones.

drop policy if exists espacios_dueno_lee on public.espacios;
create policy espacios_dueno_lee on public.espacios
  for select to authenticated using ((select auth.uid()) = dueno_id);

drop policy if exists duenos_dueno_lee on public.duenos;
create policy duenos_dueno_lee on public.duenos
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists belo_saldos_dueno_lee on public.belo_saldos;
create policy belo_saldos_dueno_lee on public.belo_saldos
  for select to authenticated using ((select auth.uid()) = dueno_id);

drop policy if exists belo_depositos_dueno_lee on public.belo_depositos;
create policy belo_depositos_dueno_lee on public.belo_depositos
  for select to authenticated using ((select auth.uid()) = dueno_id);

drop policy if exists llaves_dueno_lee on public.llaves;
create policy llaves_dueno_lee on public.llaves
  for select to authenticated using ((select auth.uid()) = dueno_id);

drop policy if exists movimientos_dueno_lee on public.movimientos;
create policy movimientos_dueno_lee on public.movimientos
  for select to authenticated using ((select auth.uid()) = dueno_id);

drop policy if exists solicitudes_excepcion_dueno_lee on public.solicitudes_excepcion;
create policy solicitudes_excepcion_dueno_lee on public.solicitudes_excepcion
  for select to authenticated using ((select auth.uid()) = dueno_id);

drop policy if exists intentos_pago_dueno_lee on public.intentos_pago;
create policy intentos_pago_dueno_lee on public.intentos_pago
  for select to authenticated using ((select auth.uid()) = dueno_id);

drop policy if exists auditoria_dueno_lee on public.auditoria;
create policy auditoria_dueno_lee on public.auditoria
  for select to authenticated using ((select auth.uid()) = dueno_id);

-- ---------------------------------------------------------------------------
-- Funciones: execute nunca para public, anon ni authenticated
-- ---------------------------------------------------------------------------
-- Esta migración no crea funciones. Se revoca el execute por defecto para las
-- funciones que cree después este mismo rol en public (S-106, S-107, S-113
-- repiten el revoke en su migración). service_role conserva su permiso.
-- El execute de PUBLIC es un valor por defecto global de Postgres: solo se
-- quita con alter default privileges sin "in schema".

alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tiempo real
-- ---------------------------------------------------------------------------
-- Sin replica identity full: los eventos DELETE no pasan por RLS y el panel no
-- depende de ellos.

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['movimientos', 'solicitudes_excepcion', 'llaves', 'belo_saldos'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;

commit;

-- Que PostgREST vea las tablas nuevas sin esperar.
notify pgrst, 'reload schema';
