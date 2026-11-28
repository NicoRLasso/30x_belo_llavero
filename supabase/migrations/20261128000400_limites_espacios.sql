-- S-110b: creación de espacios con límites atómicos.
--
-- Cuenta e inserta bajo un mismo candado de transacción, para que 30 creaciones
-- simultáneas desde una IP no puedan pasar todas el límite entre el "contar" y
-- el "insertar". Devuelve 'OK', 'LIMITE_IP' o 'LIMITE_DIA'. Solo service_role.
--
-- Idempotente (create or replace). Se aplica con:
-- psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <este archivo>

begin;

create or replace function public.espacios_crear_limitado(
  p_dueno_id uuid,
  p_expira_en timestamptz,
  p_ip_hash text,
  p_limite_ip integer,
  p_limite_dia integer,
  p_desde_hora timestamptz,
  p_desde_dia timestamptz
) returns text
language plpgsql
set search_path = ''
as $$
begin
  -- Un solo candado para todas las creaciones: la sección crítica es de dos
  -- conteos indexados y un insert. Se libera al terminar la transacción, y el
  -- siguiente ya ve la fila confirmada (READ COMMITTED, snapshot por sentencia).
  perform pg_advisory_xact_lock(hashtextextended('espacios_crear_limitado', 0));

  if p_ip_hash is not null
     and (select count(*) from public.espacios
          where ip_hash = p_ip_hash and creado_en >= p_desde_hora) >= p_limite_ip then
    return 'LIMITE_IP';
  end if;

  if (select count(*) from public.espacios where creado_en >= p_desde_dia) >= p_limite_dia then
    return 'LIMITE_DIA';
  end if;

  insert into public.espacios (dueno_id, expira_en, ip_hash)
  values (p_dueno_id, p_expira_en, p_ip_hash);
  return 'OK';
end
$$;

revoke all on function public.espacios_crear_limitado(uuid, timestamptz, text, integer, integer, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.espacios_crear_limitado(uuid, timestamptz, text, integer, integer, timestamptz, timestamptz)
  to service_role;

commit;

notify pgrst, 'reload schema';
