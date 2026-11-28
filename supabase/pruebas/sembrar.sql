-- S-107: prueba de la siembra y el reinicio.
--
-- Corre dentro de una transacción que termina en rollback: no deja datos.
-- Uso: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/sembrar.sql
-- Salida esperada (stdout): 5 líneas OK. Cualquier fallo aborta con un error.

\set ON_ERROR_STOP 1
\set QUIET 1

begin;

insert into auth.users (id, aud, role, is_anonymous) values
  ('a0000000-0000-4000-8000-0000000000a7', 'authenticated', 'authenticated', true),
  ('b0000000-0000-4000-8000-0000000000b7', 'authenticated', 'authenticated', true);

insert into public.espacios (dueno_id, expira_en) values
  ('a0000000-0000-4000-8000-0000000000a7', now() + interval '72 hours'),
  ('b0000000-0000-4000-8000-0000000000b7', now() + interval '72 hours');

-- Resumen de un espacio, para comparar estados.
create function pg_temp.resumen(p uuid) returns text language sql as $$
  select concat_ws('|',
    (select count(*) from public.llaves where dueno_id = p),
    (select count(*) from public.movimientos where dueno_id = p),
    (select count(*) from public.belo_pagos where dueno_id = p),
    (select count(*) from public.belo_swaps where dueno_id = p),
    (select count(*) from public.intentos_pago where dueno_id = p),
    (select count(*) from public.belo_depositos where dueno_id = p),
    (select monto_micro from public.belo_saldos where dueno_id = p and moneda = 'USDC'),
    (select coalesce(sum(monto_cop), 0) from public.movimientos m join public.llaves l on l.id = m.llave_id
       where m.dueno_id = p and l.nombre = 'Gloria'),
    (select string_agg(nombre || ':' || estado, ',' order by nombre) from public.llaves where dueno_id = p))
$$;

-- 1. Siembra: 3 llaves, 7 movimientos, gastado de Gloria 372.000, saldo esperado, < 1 s.
do $$
declare
  t0 timestamptz;
  ms numeric;
  v_gastado bigint;
  v_saldo bigint;
  v_sembro boolean;
begin
  t0 := clock_timestamp();
  v_sembro := public.sembrar_espacio('a0000000-0000-4000-8000-0000000000a7');
  ms := extract(epoch from clock_timestamp() - t0) * 1000;

  assert v_sembro, 'sembrar_espacio debía devolver true';
  assert (select count(*) from public.llaves where dueno_id = 'a0000000-0000-4000-8000-0000000000a7') = 3, 'llaves <> 3';
  assert (select count(*) from public.movimientos where dueno_id = 'a0000000-0000-4000-8000-0000000000a7') = 7, 'movimientos <> 7';
  select sum(m.monto_cop) into v_gastado from public.movimientos m join public.llaves l on l.id = m.llave_id
    where m.dueno_id = 'a0000000-0000-4000-8000-0000000000a7' and l.nombre = 'Gloria';
  assert v_gastado = 372000, 'gastado de Gloria <> 372000';
  select monto_micro into v_saldo from public.belo_saldos where dueno_id = 'a0000000-0000-4000-8000-0000000000a7';
  assert v_saldo = 1121473158, 'saldo inesperado: ' || v_saldo;
  assert (select count(*) from public.belo_pagos where dueno_id = 'a0000000-0000-4000-8000-0000000000a7') = 7, 'pagos <> 7';
  assert (select count(*) from public.belo_swaps where dueno_id = 'a0000000-0000-4000-8000-0000000000a7' and estado = 'usado') = 7, 'swaps no usados';
  assert (select count(*) from public.movimientos m join public.llaves l on l.id = m.llave_id
          where m.dueno_id = 'a0000000-0000-4000-8000-0000000000a7' and l.nombre = 'Gloria'
            and m.comercio_nombre = 'Tienda Don José') = 2, 'Don José debía estar pagado dos veces';
  assert not exists (select 1 from public.belo_pagos where dueno_id = 'a0000000-0000-4000-8000-0000000000a7'
                     and comercio_llave = 'DEMO0000002'), 'Droguería no debía estar pagada';
  assert (select sum(monto_cop) from public.movimientos m join public.llaves l on l.id = m.llave_id
          where m.dueno_id = 'a0000000-0000-4000-8000-0000000000a7' and l.nombre = 'Tía Marta') = 90000, 'Tía Marta <> 90000';
  assert ms < 1000, 'la siembra tardó ' || ms || ' ms';
  raise notice 'siembra: % ms', round(ms, 1);
end
$$;
\echo OK siembra: 3 llaves, 7 movimientos, gastado de Gloria 372.000, saldo esperado, menos de 1 s

-- 2. Sembrar otra vez el mismo espacio no duplica.
do $$
declare
  antes text := pg_temp.resumen('a0000000-0000-4000-8000-0000000000a7');
begin
  assert not public.sembrar_espacio('a0000000-0000-4000-8000-0000000000a7'), 'la segunda siembra debía devolver false';
  assert pg_temp.resumen('a0000000-0000-4000-8000-0000000000a7') = antes, 'la segunda siembra cambió el espacio';
end
$$;
\echo OK sembrar dos veces el mismo espacio no duplica filas

-- 3. Reiniciar dos veces deja el mismo estado, y no toca a otro espacio.
do $$
declare
  a text;
  b_antes text;
begin
  perform public.sembrar_espacio('b0000000-0000-4000-8000-0000000000b7');
  b_antes := pg_temp.resumen('b0000000-0000-4000-8000-0000000000b7');
  -- B con un cambio propio que el reinicio de A no debe deshacer.
  update public.llaves set estado = 'activa', telegram_chat_id = -900700001
    where dueno_id = 'b0000000-0000-4000-8000-0000000000b7' and nombre = 'Gloria';
  b_antes := pg_temp.resumen('b0000000-0000-4000-8000-0000000000b7');

  a := pg_temp.resumen('a0000000-0000-4000-8000-0000000000a7');
  perform public.reiniciar_espacio('a0000000-0000-4000-8000-0000000000a7', false);
  assert pg_temp.resumen('a0000000-0000-4000-8000-0000000000a7') = a, 'el primer reinicio cambió la forma del estado';
  perform public.reiniciar_espacio('a0000000-0000-4000-8000-0000000000a7', false);
  assert pg_temp.resumen('a0000000-0000-4000-8000-0000000000a7') = a, 'el segundo reinicio cambió el estado';
  assert pg_temp.resumen('b0000000-0000-4000-8000-0000000000b7') = b_antes, 'reiniciar A tocó a B';
  assert (select telegram_chat_id from public.llaves
          where dueno_id = 'b0000000-0000-4000-8000-0000000000b7' and nombre = 'Gloria') = -900700001, 'B perdió su chat';
end
$$;
\echo OK reiniciar dos veces deja el mismo estado y no toca a otro espacio

-- 4. Reiniciar con vínculo: Gloria queda activa con su chat; sin vínculo, invitada sin chat.
do $$
declare
  v_a uuid := 'a0000000-0000-4000-8000-0000000000a7';
  r boolean;
begin
  update public.llaves set estado = 'activa', telegram_chat_id = -900700002, nota_estado = null
    where dueno_id = v_a and nombre = 'Gloria';
  update public.llaves set estado = 'congelada' where dueno_id = v_a and nombre = 'Tía Marta';

  r := public.reiniciar_espacio(v_a, true);
  assert r, 'reiniciar con vínculo debía devolver true';
  assert (select estado from public.llaves where dueno_id = v_a and nombre = 'Gloria') = 'activa', 'Gloria no quedó activa';
  assert (select telegram_chat_id from public.llaves where dueno_id = v_a and nombre = 'Gloria') = -900700002, 'Gloria perdió el chat';
  assert (select estado from public.llaves where dueno_id = v_a and nombre = 'Tía Marta') = 'activa', 'Tía Marta no volvió a activa';
  assert (select count(*) from public.movimientos where dueno_id = v_a) = 7, 'movimientos <> 7 tras el reinicio';

  r := public.reiniciar_espacio(v_a, false);
  assert not r, 'reiniciar sin vínculo debía devolver false';
  assert (select estado from public.llaves where dueno_id = v_a and nombre = 'Gloria') = 'invitada', 'Gloria no quedó invitada';
  assert (select telegram_chat_id from public.llaves where dueno_id = v_a and nombre = 'Gloria') is null, 'Gloria conservó el chat';
end
$$;
\echo OK reiniciar con mantener vínculo deja a Gloria activa con su chat

-- 5. Permisos: execute no es de public, anon ni authenticated; sí de service_role.
do $$
declare
  f text;
begin
  foreach f in array array['public.sembrar_espacio(uuid)', 'public.sembrar_espacio_en(uuid, timestamptz)', 'public.reiniciar_espacio(uuid, boolean)'] loop
    assert not has_function_privilege('anon', f, 'execute'), f || ' ejecutable por anon';
    assert not has_function_privilege('authenticated', f, 'execute'), f || ' ejecutable por authenticated';
    assert not has_function_privilege('public', f, 'execute'), f || ' ejecutable por public';
    assert has_function_privilege('service_role', f, 'execute'), f || ' no ejecutable por service_role';
  end loop;
end
$$;
\echo OK execute de las dos funciones solo para service_role

rollback;
