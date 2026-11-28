-- S-166: enlaces de un solo uso para la verificación simulada de quien paga.
--
-- Con VERIFICACION_SIMULADA=1, tocar Pagar en el chat no paga: emite un enlace
-- `${APP_URL}/verificar#<token>` ligado a un intento. Aquí solo queda el
-- sha256 del token (hex); el token en claro existe únicamente en el botón que
-- se mandó a ese chat. El canje (S-167) reserva la fila con `en_uso_hasta`.
--
--   dueno_id / llave_id / intento_id  pertenencia; la cascada desde
--                                     intentos_pago arrastra las filas al
--                                     reiniciar o limpiar un espacio.
--   chat_id              chat al que se mandó (S-167 exige que la llave siga ahí)
--   sufijo               cotización del botón tocado (`pagar:<id>:<sufijo>`) o null
--   telegram_message_id  mensaje del enlace (S-167 lo edita con el comprobante)
--   usado_en             uso terminal o reemplazo; resultado: pagado, reemplazado…
--
-- Acceso: RLS activada SIN políticas y sin privilegios para anon ni
-- authenticated: solo el servidor (service_role). Sin publicación de Realtime.
-- Idempotente: se puede volver a aplicar sobre una base que ya la tiene.
-- Se aplica con: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <este archivo>

begin;

create table if not exists public.verificaciones_pago (
  id                  uuid primary key default gen_random_uuid(),
  dueno_id            uuid not null references public.duenos (id) on delete cascade,
  llave_id            uuid not null references public.llaves (id) on delete cascade,
  intento_id          uuid not null references public.intentos_pago (id) on delete cascade,
  chat_id             bigint not null,
  token_hash          text not null,
  sufijo              text null,
  telegram_message_id bigint null,
  expira_en           timestamptz not null,
  usado_en            timestamptz null,
  en_uso_hasta        timestamptz null,
  resultado           text null,
  creado_en           timestamptz not null default now(),
  constraint verificaciones_pago_token_hash_unico unique (token_hash),
  constraint verificaciones_pago_token_hash_formato check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint verificaciones_pago_sufijo_formato check (sufijo is null or sufijo ~ '^[0-9a-f]{8}$')
);

create index if not exists verificaciones_pago_intento_idx on public.verificaciones_pago (intento_id);
create index if not exists verificaciones_pago_dueno_idx on public.verificaciones_pago (dueno_id);
create index if not exists verificaciones_pago_llave_idx on public.verificaciones_pago (llave_id);

alter table public.verificaciones_pago enable row level security;

revoke all on table public.verificaciones_pago from public, anon, authenticated;
grant all on table public.verificaciones_pago to service_role;

commit;

-- Que PostgREST vea la tabla nueva sin esperar.
notify pgrst, 'reload schema';
