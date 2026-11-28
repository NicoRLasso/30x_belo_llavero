-- S-107: fechas de la siembra para distintos "ahora" (hora de Colombia, UTC-5).
--
-- Usa sembrar_espacio_en(p_dueno, p_ahora), la función interna que permite
-- inyectar la fecha. Corre dentro de una transacción con rollback: no deja datos.
-- Uso: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/sembrar-fechas.sql
-- Salida: una tabla con las fechas por caso y una línea OK por caso.
-- Comprueba, para cada "ahora": ninguna fecha futura; Gloria dentro de su mes y
-- Tía Marta dentro de su semana; 7 marcas de tiempo distintas; como mucho 2
-- compras por llave y día; depósito anterior a la primera compra; gastado de
-- Gloria 372.000 y de Tía Marta 90.000; pagos de hoy de Gloria + 3 <= max_pagos_dia;
-- y 0 pagos de hoy de Gloria a partir del día 4 del mes.

\set ON_ERROR_STOP 1
\set QUIET 1

begin;

create temp table casos (n int, ahora timestamptz, dueno uuid);
insert into casos (n, ahora)
select row_number() over (order by a), a from (values
  ('2026-11-28 12:00:00-05'::timestamptz),
  ('2026-11-30 23:00:00-05'),
  ('2026-12-01 00:03:00-05'),
  ('2026-12-01 10:00:00-05'),
  ('2026-12-02 12:00:00-05'),
  ('2026-12-04 00:30:00-05'),
  ('2026-12-05 12:00:00-05'),
  ('2026-12-07 00:30:00-05'),   -- lunes
  ('2026-11-23 00:30:00-05')    -- lunes
) as t(a);
update casos set dueno = gen_random_uuid();

insert into auth.users (id, aud, role, is_anonymous)
select dueno, 'authenticated', 'authenticated', true from casos;
insert into public.espacios (dueno_id, creado_en, expira_en)
select dueno, ahora - interval '1 hour', ahora + interval '72 hours' from casos;

create temp table resultado (
  ahora_col text, gloria_fechas text, marta_fechas text, deposito text, hoy_gloria int, hoy_marta int
);

do $$
declare
  c record;
  v_loc timestamp;
  v_hoy_ini timestamptz;
  v_mes_ini timestamptz;
  v_sem_ini timestamptz;
  v_hoy_g int;
  v_hoy_m int;
  v_max int;
  v_min_compra timestamptz;
begin
  for c in select * from casos order by n loop
    perform public.sembrar_espacio_en(c.dueno, c.ahora);

    v_loc := (c.ahora at time zone 'UTC') - interval '5 hours';
    v_hoy_ini := (date_trunc('day', v_loc) + interval '5 hours') at time zone 'UTC';
    v_mes_ini := (date_trunc('month', v_loc) + interval '5 hours') at time zone 'UTC';
    v_sem_ini := (date_trunc('week', v_loc) + interval '5 hours') at time zone 'UTC';

    create temp table if not exists m (llave text, ts timestamptz) on commit drop;
    truncate m;
    insert into m select l.nombre, x.creado_en from public.movimientos x
      join public.llaves l on l.id = x.llave_id where x.dueno_id = c.dueno;

    assert (select count(*) from m) = 7, c.n || ': movimientos <> 7';
    assert (select count(distinct ts) from m) = 7, c.n || ': marcas de tiempo repetidas';
    assert not exists (select 1 from m where ts > c.ahora), c.n || ': fecha futura en movimientos';
    assert not exists (select 1 from public.belo_swaps where dueno_id = c.dueno and (creado_en > c.ahora)), c.n || ': swap futuro';
    assert not exists (select 1 from public.intentos_pago where dueno_id = c.dueno and creado_en > c.ahora), c.n || ': intento futuro';
    assert not exists (select 1 from public.belo_pagos where dueno_id = c.dueno and creado_en > c.ahora), c.n || ': pago futuro';
    assert not exists (select 1 from m where llave = 'Gloria' and ts < v_mes_ini), c.n || ': Gloria fuera de su mes';
    assert not exists (select 1 from m where llave = 'Tía Marta' and ts < v_sem_ini), c.n || ': Marta fuera de su semana';
    assert not exists (
      select 1 from (select llave, count(*) n from m where ts < v_hoy_ini
                     group by llave, date_trunc('day', (ts at time zone 'UTC') - interval '5 hours')) q where n > 2),
      c.n || ': más de 2 compras de una llave en un día';

    assert (select sum(x.monto_cop) from public.movimientos x join public.llaves l on l.id = x.llave_id
            where x.dueno_id = c.dueno and l.nombre = 'Gloria') = 372000, c.n || ': gastado de Gloria';
    assert (select sum(x.monto_cop) from public.movimientos x join public.llaves l on l.id = x.llave_id
            where x.dueno_id = c.dueno and l.nombre = 'Tía Marta') = 90000, c.n || ': gastado de Marta';
    assert (select monto_micro from public.belo_saldos where dueno_id = c.dueno) = 1121473158, c.n || ': saldo';

    select count(*) into v_hoy_g from m where llave = 'Gloria' and ts >= v_hoy_ini;
    select count(*) into v_hoy_m from m where llave = 'Tía Marta' and ts >= v_hoy_ini;
    select max_pagos_dia into v_max from public.llaves where dueno_id = c.dueno and nombre = 'Gloria';
    assert v_hoy_g + 3 <= v_max, c.n || ': Gloria no tendría 3 pagos libres hoy';
    if extract(day from v_loc) >= 4 then
      assert v_hoy_g = 0, c.n || ': Gloria con pagos hoy a partir del día 4';
    end if;

    select min(ts) into v_min_compra from m;
    assert (select max(creado_en) from public.belo_depositos where dueno_id = c.dueno) < v_min_compra, c.n || ': depósito no anterior a la primera compra';
    assert (select max(creado_en) from public.belo_depositos where dueno_id = c.dueno) <= c.ahora, c.n || ': depósito futuro';

    insert into resultado
    select to_char(v_loc, 'DD-Mon HH24:MI'),
      (select string_agg(to_char((ts at time zone 'UTC') - interval '5 hours', 'DD-Mon HH24:MI'), ' ' order by ts) from m where llave = 'Gloria'),
      (select string_agg(to_char((ts at time zone 'UTC') - interval '5 hours', 'DD-Mon HH24:MI'), ' ' order by ts) from m where llave = 'Tía Marta'),
      (select to_char((max(creado_en) at time zone 'UTC') - interval '5 hours', 'DD-Mon HH24:MI') from public.belo_depositos where dueno_id = c.dueno),
      v_hoy_g, v_hoy_m;
    raise notice 'caso % ok', c.n;
  end loop;
end
$$;

\echo
\echo Fechas resultantes (hora de Colombia):
\pset format aligned
select ahora_col as ahora, hoy_gloria as hoy_g, hoy_marta as hoy_m, deposito, gloria_fechas as gloria, marta_fechas as marta from resultado;

\echo OK fechas: ningun caso con fechas futuras, fuera del periodo, repetidas ni sin margen diario

rollback;
