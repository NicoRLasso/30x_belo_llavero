-- S-124: contador diario de llamadas a la IA por llave.
--
-- uso_ia_consumir(p_dueno_id, p_llave_id, p_dia, p_tope)
--   Una sola sentencia atomica: inserta la fila del dia o suma 1 y devuelve el
--   total. La llave debe ser del dueno. Solo para service_role (execute
--   revocado a public, anon y authenticated). Idempotente: se puede aplicar
--   varias veces.

begin;

create or replace function public.uso_ia_consumir(
  p_dueno_id uuid,
  p_llave_id uuid,
  p_dia date,
  p_tope int
) returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_llamadas int;
begin
  if p_tope is null or p_tope < 0 or p_dia is null then
    raise exception using errcode = 'P0001', message = 'PARAMETROS_INVALIDOS';
  end if;
  if not exists (select 1 from public.llaves where id = p_llave_id and dueno_id = p_dueno_id) then
    raise exception using errcode = 'P0001', message = 'LLAVE_AJENA';
  end if;

  insert into public.uso_ia (dueno_id, llave_id, dia, llamadas)
  values (p_dueno_id, p_llave_id, p_dia, 1)
  on conflict (llave_id, dia) do update
    set llamadas = public.uso_ia.llamadas + 1
  returning llamadas into v_llamadas;

  return v_llamadas;
end
$$;

revoke all on function public.uso_ia_consumir(uuid, uuid, date, int) from public, anon, authenticated;
grant execute on function public.uso_ia_consumir(uuid, uuid, date, int) to service_role;

commit;
