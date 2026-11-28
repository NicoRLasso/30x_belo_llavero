-- S-137: topes de IA por dueno y globales (no se reinician con "Reiniciar demo")
-- y pausa minima entre reinicios del mismo espacio.
--
--   uso_ia_dueno   (dueno_id, dia, llamadas)  tope diario por espacio
--   uso_ia_global  (dia, llamadas)            tope diario de toda la app
--   uso_ia_consumir_v2(...)  comprueba global, dueno y llave y suma 1 a los tres
--                            solo si pasan los tres; una rechazada no suma nada.
--   espacios.reiniciado_en + espacios_marcar_reinicio(dueno, min_segundos)
--
-- NOTA: uso_ia_dueno cuelga de public.espacios (no de public.duenos): reiniciar
-- el espacio borra y recrea la fila de duenos, y el contador del dueno debe
-- sobrevivir a eso. La fila de espacios se conserva en el reinicio.
-- La funcion vieja uso_ia_consumir NO se toca (conviven hasta integrar el codigo).
-- Idempotente: se puede aplicar varias veces. Solo service_role.

begin;

create table if not exists public.uso_ia_dueno (
  dueno_id  uuid not null references public.espacios (dueno_id) on delete cascade,
  dia       date not null,
  llamadas  int not null default 0,
  primary key (dueno_id, dia),
  constraint uso_ia_dueno_llamadas check (llamadas >= 0)
);

create table if not exists public.uso_ia_global (
  dia       date primary key,
  llamadas  int not null default 0,
  constraint uso_ia_global_llamadas check (llamadas >= 0)
);

alter table public.uso_ia_dueno  enable row level security;
alter table public.uso_ia_global enable row level security;
-- Sin politicas para anon/authenticated: solo el servidor.
revoke all on table public.uso_ia_dueno, public.uso_ia_global from public, anon, authenticated;
grant all on table public.uso_ia_dueno, public.uso_ia_global to service_role;

alter table public.espacios add column if not exists reiniciado_en timestamptz null;

-- ---------------------------------------------------------------------------
-- uso_ia_consumir_v2
-- ---------------------------------------------------------------------------
-- Bloquea las tres filas en orden fijo (global, dueno, llave) con for update, asi
-- que dos llamadas concurrentes no pasan ambas el ultimo cupo ni se bloquean
-- entre si. Devuelve 'OK', 'TOPE_GLOBAL', 'TOPE_DUENO' o 'TOPE_LLAVE' (el primero
-- que se pase, en ese orden). Solo con 'OK' se suma 1 a los tres contadores.
create or replace function public.uso_ia_consumir_v2(
  p_dueno_id   uuid,
  p_llave_id   uuid,
  p_dia        date,
  p_tope_llave int,
  p_tope_dueno int,
  p_tope_global int
) returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_global int;
  v_dueno  int;
  v_llave  int;
begin
  if p_dia is null
     or p_tope_llave is null or p_tope_llave < 0
     or p_tope_dueno is null or p_tope_dueno < 0
     or p_tope_global is null or p_tope_global < 0 then
    raise exception using errcode = 'P0001', message = 'PARAMETROS_INVALIDOS';
  end if;
  if not exists (select 1 from public.llaves where id = p_llave_id and dueno_id = p_dueno_id) then
    raise exception using errcode = 'P0001', message = 'LLAVE_AJENA';
  end if;

  -- Filas del dia (en cero si no existian; no cambia ningun conteo).
  insert into public.uso_ia_global (dia, llamadas) values (p_dia, 0) on conflict (dia) do nothing;
  insert into public.uso_ia_dueno (dueno_id, dia, llamadas) values (p_dueno_id, p_dia, 0)
    on conflict (dueno_id, dia) do nothing;
  insert into public.uso_ia (dueno_id, llave_id, dia, llamadas) values (p_dueno_id, p_llave_id, p_dia, 0)
    on conflict (llave_id, dia) do nothing;

  select llamadas into v_global from public.uso_ia_global where dia = p_dia for update;
  select llamadas into v_dueno from public.uso_ia_dueno where dueno_id = p_dueno_id and dia = p_dia for update;
  select llamadas into v_llave from public.uso_ia where llave_id = p_llave_id and dia = p_dia for update;

  if v_global >= p_tope_global then return 'TOPE_GLOBAL'; end if;
  if v_dueno  >= p_tope_dueno  then return 'TOPE_DUENO';  end if;
  if v_llave  >= p_tope_llave  then return 'TOPE_LLAVE';  end if;

  update public.uso_ia_global set llamadas = llamadas + 1 where dia = p_dia;
  update public.uso_ia_dueno  set llamadas = llamadas + 1 where dueno_id = p_dueno_id and dia = p_dia;
  update public.uso_ia        set llamadas = llamadas + 1 where llave_id = p_llave_id and dia = p_dia;
  return 'OK';
end
$$;

revoke all on function public.uso_ia_consumir_v2(uuid, uuid, date, int, int, int) from public, anon, authenticated;
grant execute on function public.uso_ia_consumir_v2(uuid, uuid, date, int, int, int) to service_role;

-- ---------------------------------------------------------------------------
-- espacios_marcar_reinicio
-- ---------------------------------------------------------------------------
-- true si marco el reinicio (pasaron al menos p_min_segundos desde el anterior o
-- no habia); false si es demasiado pronto o el espacio no existe. Una sola
-- sentencia: de varias llamadas concurrentes solo una devuelve true.
create or replace function public.espacios_marcar_reinicio(
  p_dueno_id    uuid,
  p_min_segundos int
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_dueno_id is null or p_min_segundos is null or p_min_segundos < 0 then
    raise exception using errcode = 'P0001', message = 'PARAMETROS_INVALIDOS';
  end if;
  update public.espacios
     set reiniciado_en = now()
   where dueno_id = p_dueno_id
     and (reiniciado_en is null or reiniciado_en < now() - make_interval(secs => p_min_segundos))
  returning dueno_id into v_id;
  return v_id is not null;
end
$$;

revoke all on function public.espacios_marcar_reinicio(uuid, int) from public, anon, authenticated;
grant execute on function public.espacios_marcar_reinicio(uuid, int) to service_role;

commit;

notify pgrst, 'reload schema';
