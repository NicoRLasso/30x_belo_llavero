-- S-106: prueba de belo_ejecutar_pago contra la base real.
--
-- Corre en UNA transacción que termina en rollback: crea sus propios usuarios,
-- espacios, llaves, swaps e intentos con identificadores nuevos y no deja nada.
-- No asume tablas vacías (la base es compartida).
--
-- Imprime "OK <caso>" por cada caso de la spec (10) y "EXTRA OK <caso>" por
-- cada comprobación adicional. Cualquier fallo aborta con ON_ERROR_STOP.
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/pago-atomico.sql | grep -c '^OK'   # 10

\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned

begin;

-- ---------------------------------------------------------------------------
-- Datos propios
-- ---------------------------------------------------------------------------

create temp table t_ctx (nombre text primary key, id uuid not null) on commit drop;

-- Dos dueños: d1 con 200 USDC, d2 con 0,001 USDC.
do $$
declare
  d uuid;
  n text;
  saldo bigint;
begin
  foreach n in array array['d1', 'd2'] loop
    d := gen_random_uuid();
    insert into t_ctx values (n, d);
    insert into auth.users (id, aud, role, is_anonymous) values (d, 'authenticated', 'authenticated', true);
    insert into public.espacios (dueno_id, expira_en) values (d, now() + interval '1 hour');
    insert into public.duenos (id, nombre, ciudad, pais) values (d, 'Prueba S-106 ' || n, 'Miami', 'US');
    saldo := case n when 'd1' then 200000000 else 1000 end;
    insert into public.belo_saldos (dueno_id, moneda, monto_micro) values (d, 'USDC', saldo);
  end loop;
end
$$;

create function pg_temp.id(p text) returns uuid language sql as $$
  select id from t_ctx where nombre = p
$$;

-- Llaves: l1 activa (tope 100.000, cupo 800.000), l_cong congelada,
-- l_cupo activa (tope 60.000, cupo 100.000), l2 activa del dueño d2.
do $$
declare
  r record;
  l uuid;
begin
  for r in
    select * from (values
      ('l1',     'd1', 'activa',    800000, 100000),
      ('l_cong', 'd1', 'congelada', 800000, 100000),
      ('l_inv',  'd1', 'invitada',  800000, 100000),
      ('l_cupo', 'd1', 'activa',    100000,  60000),
      ('l2',     'd2', 'activa',    800000, 100000)
    ) v(nombre, dueno, estado, cupo, tope)
  loop
    insert into public.llaves (dueno_id, nombre, relacion, ciudad, estado, cupo_cop, tope_pago_cop,
                               categorias, max_pagos_dia)
    values (pg_temp.id(r.dueno), 'Llave ' || r.nombre, 'mamá', 'Medellín', r.estado, r.cupo, r.tope,
            array['mercado'], 5)
    returning id into l;
    insert into t_ctx values (r.nombre, l);
  end loop;
end
$$;

-- Crea un swap (TRM 3.630,89, spread 0,01 -> 3.594,58) y un intento que lo usa.
-- Guarda los ids como <nombre> (intento) y <nombre>_swap.
create function pg_temp.intento(
  p_nombre text, p_llave text, p_monto bigint,
  p_qr text default null, p_estado text default 'propuesto',
  p_vence interval default interval '40 seconds', p_comercio text default '@tienda'
) returns uuid language plpgsql as $$
declare
  v_llave public.llaves%rowtype;
  v_swap uuid;
  v_int uuid;
begin
  select * into v_llave from public.llaves where id = pg_temp.id(p_llave);
  insert into public.belo_swaps (dueno_id, llave_id, monto_cop, usdc_micro, tasa_referencia,
                                 tasa_aplicada, spread, fuente_tasa, vence_en)
  values (v_llave.dueno_id, v_llave.id, p_monto, ceil(p_monto * 100000000.0 / 359458)::bigint,
          3630.89, 3594.58, 0.01, 'TRM fija de prueba', now() + p_vence)
  returning id into v_swap;
  insert into public.intentos_pago (dueno_id, llave_id, qr, comercio_llave, comercio_nombre,
                                    comercio_ciudad, mcc, categoria, monto_cop, qr_trxid, decision,
                                    swap_id, estado)
  values (v_llave.dueno_id, v_llave.id, '{}'::jsonb, p_comercio, 'TIENDA PRUEBA', 'MEDELLIN', '5411',
          'mercado', p_monto, p_qr, '{"tipo":"permitido"}'::jsonb, v_swap, p_estado)
  returning id into v_int;
  insert into t_ctx values (p_nombre, v_int), (p_nombre || '_swap', v_swap);
  return v_int;
end
$$;

create function pg_temp.pagar(p_nombre text, p_clave text) returns jsonb language sql as $$
  select public.belo_ejecutar_pago(pg_temp.id(p_nombre), pg_temp.id(p_nombre || '_swap'), p_clave)
$$;

-- Devuelve el código del error (o 'SIN_ERROR'); la subtransacción se deshace.
create function pg_temp.error_de(p_intento uuid, p_swap uuid, p_clave text) returns text
language plpgsql as $$
begin
  perform public.belo_ejecutar_pago(p_intento, p_swap, p_clave);
  return 'SIN_ERROR';
exception when others then
  return sqlerrm;
end
$$;

create function pg_temp.error_pago(p_nombre text, p_clave text) returns text language sql as $$
  select pg_temp.error_de(pg_temp.id(p_nombre), pg_temp.id(p_nombre || '_swap'), p_clave)
$$;

-- Saldos y libro cuadran para los dos dueños: saldo = inicial − Σ usdc de
-- movimientos; un pago por movimiento; un swap usado por pago.
create function pg_temp.cuadra() returns boolean language sql as $$
  select bool_and(
    s.monto_micro = (case d.nombre when 'd1' then 200000000 else 1000 end)
      - coalesce((select sum(usdc_micro) from public.movimientos m where m.dueno_id = d.id), 0)
    and (select count(*) from public.movimientos m where m.dueno_id = d.id)
      = (select count(*) from public.belo_pagos p where p.dueno_id = d.id)
    and (select count(*) from public.belo_pagos p where p.dueno_id = d.id)
      = (select count(*) from public.belo_swaps w where w.dueno_id = d.id and w.estado = 'usado')
    and not exists (
      select 1 from public.movimientos m join public.belo_pagos p on p.intento_id = m.intento_id
      where m.dueno_id = d.id and (m.monto_cop <> p.monto_cop or m.llave_id <> p.llave_id)
    )
  )
  from t_ctx d join public.belo_saldos s on s.dueno_id = d.id and s.moneda = 'USDC'
  where d.nombre in ('d1', 'd2')
$$;

create function pg_temp.ok(p_cond boolean, p_caso text) returns text language plpgsql as $$
begin
  if p_cond is not true then
    raise exception 'FALLO %', p_caso;
  end if;
  if not pg_temp.cuadra() then
    raise exception 'FALLO % (saldos y movimientos no cuadran)', p_caso;
  end if;
  return p_caso;
end
$$;

create function pg_temp.movs(p_nombre text) returns bigint language sql as $$
  select count(*) from public.movimientos where intento_id = pg_temp.id(p_nombre)
$$;

create function pg_temp.saldo(p_dueno text) returns bigint language sql as $$
  select monto_micro from public.belo_saldos where dueno_id = pg_temp.id(p_dueno) and moneda = 'USDC'
$$;

-- ---------------------------------------------------------------------------
-- 1. Pago feliz
-- ---------------------------------------------------------------------------

select pg_temp.intento('feliz', 'l1', 35000) \g /dev/null
create temp table t_r1 on commit drop as select pg_temp.pagar('feliz', 'k-feliz') as r;

select 'OK ' || pg_temp.ok(
  (r ->> 'repetido')::boolean = false
  and (r ->> 'usdc_micro')::bigint = 9736882
  and (r ->> 'costo_conversion_cop')::bigint = 354
  and (r ->> 'monto_cop')::bigint = 35000
  and (r ->> 'comercio_nuevo')::boolean = true
  and r -> 'pago' ->> 'comercio_llave' = '@tienda'
  and pg_temp.saldo('d1') = 200000000 - 9736882
  and (select estado from public.intentos_pago where id = pg_temp.id('feliz')) = 'pagado'
  and (select estado from public.belo_swaps where id = pg_temp.id('feliz_swap')) = 'usado'
  and pg_temp.movs('feliz') = 1,
  'pago feliz')
from t_r1;

-- ---------------------------------------------------------------------------
-- 2. Misma clave dos veces: un solo movimiento y repetido = true
-- ---------------------------------------------------------------------------

create temp table t_r2 on commit drop as select pg_temp.pagar('feliz', 'k-feliz') as r;
select 'OK ' || pg_temp.ok(
  (r ->> 'repetido')::boolean = true
  and r ->> 'id' = (select r ->> 'id' from t_r1)
  and pg_temp.movs('feliz') = 1
  and pg_temp.saldo('d1') = 200000000 - 9736882,
  'misma clave dos veces')
from t_r2;

-- ---------------------------------------------------------------------------
-- 3. Cotización vencida
-- ---------------------------------------------------------------------------

select pg_temp.intento('vencida', 'l1', 10000, p_vence => interval '-1 second') \g /dev/null
select 'OK ' || pg_temp.ok(
  pg_temp.error_pago('vencida', 'k-vencida') = 'COTIZACION_VENCIDA' and pg_temp.movs('vencida') = 0,
  'cotizacion vencida');

-- ---------------------------------------------------------------------------
-- 4. Llave congelada
-- ---------------------------------------------------------------------------

select pg_temp.intento('congelada', 'l_cong', 10000) \g /dev/null
select 'OK ' || pg_temp.ok(
  pg_temp.error_pago('congelada', 'k-congelada') = 'LLAVE_NO_ACTIVA' and pg_temp.movs('congelada') = 0,
  'llave congelada');

-- ---------------------------------------------------------------------------
-- 5. Supera el tope sin permiso
-- ---------------------------------------------------------------------------

select pg_temp.intento('tope', 'l1', 150000) \g /dev/null
select 'OK ' || pg_temp.ok(
  pg_temp.error_pago('tope', 'k-tope') = 'SUPERA_TOPE' and pg_temp.movs('tope') = 0,
  'supera tope sin permiso');

-- ---------------------------------------------------------------------------
-- 6. Supera el tope con solicitud aprobada_una_vez de ese intento: pasa
-- ---------------------------------------------------------------------------

select pg_temp.intento('excepcion', 'l1', 150000, p_estado => 'aprobado_excepcion', p_comercio => '@farmacia') \g /dev/null
insert into public.solicitudes_excepcion (dueno_id, llave_id, intento_id, motivos_bloqueo, borrador,
                                          borrador_origen, estado, resuelta_en)
values (pg_temp.id('d1'), pg_temp.id('l1'), pg_temp.id('excepcion'), array['supera_tope'], '{}'::jsonb,
        'plantilla', 'aprobada_una_vez', now());
create temp table t_r6 on commit drop as select pg_temp.pagar('excepcion', 'k-excepcion') as r;
select 'OK ' || pg_temp.ok(
  (r ->> 'repetido')::boolean = false
  and (r ->> 'monto_cop')::bigint = 150000
  and r ->> 'excepcion_id' = (select id::text from public.solicitudes_excepcion where intento_id = pg_temp.id('excepcion'))
  and pg_temp.movs('excepcion') = 1,
  'supera tope con solicitud aprobada')
from t_r6;

-- Pasa una sola vez: otro intento de pagar el mismo intento con otra clave no paga.
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_pago('excepcion', 'k-excepcion-2') = 'INTENTO_INVALIDO' and pg_temp.movs('excepcion') = 1,
  'excepcion aprobada pasa una sola vez');

-- ---------------------------------------------------------------------------
-- 7. Intento en aprobado_excepcion SIN solicitud aprobada -> PERMISO_INVALIDO
-- ---------------------------------------------------------------------------

select pg_temp.intento('sin_permiso', 'l1', 150000, p_estado => 'aprobado_excepcion') \g /dev/null
select 'OK ' || pg_temp.ok(
  pg_temp.error_pago('sin_permiso', 'k-sin-permiso') = 'PERMISO_INVALIDO' and pg_temp.movs('sin_permiso') = 0,
  'permiso sin solicitud aprobada');

-- Solicitud pendiente (no aprobada) tampoco da permiso.
insert into public.solicitudes_excepcion (dueno_id, llave_id, intento_id, motivos_bloqueo, borrador,
                                          borrador_origen, estado)
values (pg_temp.id('d1'), pg_temp.id('l1'), pg_temp.id('sin_permiso'), array['supera_tope'], '{}'::jsonb,
        'plantilla', 'pendiente');
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_pago('sin_permiso', 'k-sin-permiso') = 'PERMISO_INVALIDO',
  'solicitud pendiente no da permiso');

-- ---------------------------------------------------------------------------
-- 8. qr_trxid repetido para la llave
-- ---------------------------------------------------------------------------

select pg_temp.intento('qr1', 'l1', 20000, p_qr => 'TRX-S106-1') \g /dev/null
select 'EXTRA OK ' || pg_temp.ok((pg_temp.pagar('qr1', 'k-qr1') ->> 'repetido')::boolean = false, 'primer pago del QR');
select pg_temp.intento('qr2', 'l1', 20000, p_qr => 'TRX-S106-1') \g /dev/null
select 'OK ' || pg_temp.ok(
  pg_temp.error_pago('qr2', 'k-qr2') = 'QR_YA_PAGADO' and pg_temp.movs('qr2') = 0,
  'qr_trxid repetido');

-- ---------------------------------------------------------------------------
-- 9. Saldo insuficiente (dueño d2 tiene 0,001 USDC)
-- ---------------------------------------------------------------------------

select pg_temp.intento('sin_saldo', 'l2', 10000) \g /dev/null
select 'OK ' || pg_temp.ok(
  pg_temp.error_pago('sin_saldo', 'k-sin-saldo') = 'SALDO_INSUFICIENTE'
  and pg_temp.movs('sin_saldo') = 0 and pg_temp.saldo('d2') = 1000,
  'saldo insuficiente');

-- ---------------------------------------------------------------------------
-- 10. El rol authenticated no puede ejecutar la función
-- ---------------------------------------------------------------------------

select set_config('prueba.s106_auth', 'sin_probar', true) \g /dev/null
set local role authenticated;
do $$
begin
  perform public.belo_ejecutar_pago(gen_random_uuid(), gen_random_uuid(), 'k-authenticated');
  perform set_config('prueba.s106_auth', 'ejecuto', true);
exception
  when insufficient_privilege then
    perform set_config('prueba.s106_auth', 'sin_permiso', true);
end
$$;
reset role;
select 'OK ' || pg_temp.ok(
  current_setting('prueba.s106_auth') = 'sin_permiso'
  and not has_function_privilege('authenticated', 'public.belo_ejecutar_pago(uuid,uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.belo_ejecutar_pago(uuid,uuid,text)', 'execute')
  and not has_function_privilege('public', 'public.belo_ejecutar_pago(uuid,uuid,text)', 'execute'),
  'authenticated sin permiso de execute');

-- ---------------------------------------------------------------------------
-- Extras
-- ---------------------------------------------------------------------------

-- Clave reutilizada en otro intento del mismo dueño.
select pg_temp.intento('reuso', 'l1', 12000) \g /dev/null
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_pago('reuso', 'k-feliz') = 'CLAVE_REUTILIZADA' and pg_temp.movs('reuso') = 0,
  'clave reutilizada en otro intento');

-- Misma clave y mismo intento pero otra huella (otro swap): no devuelve el resultado guardado.
select pg_temp.intento('otra_huella', 'l1', 35000) \g /dev/null
update public.intentos_pago set swap_id = pg_temp.id('otra_huella_swap') where id = pg_temp.id('feliz');
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_de(pg_temp.id('feliz'), pg_temp.id('otra_huella_swap'), 'k-feliz') = 'CLAVE_REUTILIZADA'
  and pg_temp.movs('feliz') = 1,
  'misma clave con otra huella');
update public.intentos_pago set swap_id = pg_temp.id('feliz_swap') where id = pg_temp.id('feliz');

-- Swap de otro dueño apuntado desde un intento de d1.
select pg_temp.intento('ajeno', 'l2', 10000) \g /dev/null
select pg_temp.intento('roba', 'l1', 10000) \g /dev/null
update public.intentos_pago set swap_id = pg_temp.id('ajeno_swap') where id = pg_temp.id('roba');
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_de(pg_temp.id('roba'), pg_temp.id('ajeno_swap'), 'k-roba') = 'COTIZACION_INVALIDA'
  and pg_temp.movs('roba') = 0,
  'swap de otro dueño');

-- Swap que no es el del intento (aunque sea del mismo dueño y llave).
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_de(pg_temp.id('reuso'), pg_temp.id('otra_huella_swap'), 'k-cruce') = 'COTIZACION_INVALIDA',
  'swap de otro intento');

-- Swap inexistente.
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_de(pg_temp.id('reuso'), gen_random_uuid(), 'k-x') = 'COTIZACION_INEXISTENTE',
  'swap inexistente');

-- Cotización ya usada por otro camino.
update public.belo_swaps set estado = 'usado' where id = pg_temp.id('reuso_swap');
create temp table t_usada on commit drop as select pg_temp.error_pago('reuso', 'k-reuso') as e;
update public.belo_swaps set estado = 'cotizado' where id = pg_temp.id('reuso_swap');
select 'EXTRA OK ' || pg_temp.ok(e = 'COTIZACION_USADA' and pg_temp.movs('reuso') = 0, 'cotizacion usada')
from t_usada;

-- Llave invitada.
select pg_temp.intento('invitada', 'l_inv', 10000) \g /dev/null
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_pago('invitada', 'k-invitada') = 'LLAVE_NO_ACTIVA', 'llave invitada');

-- Intento cancelado o bloqueado.
select pg_temp.intento('cancelado', 'l1', 10000, p_estado => 'cancelado') \g /dev/null
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_pago('cancelado', 'k-cancelado') = 'INTENTO_INVALIDO', 'intento cancelado');

-- Supera el cupo del periodo sin excepción.
select pg_temp.intento('cupo1', 'l_cupo', 60000) \g /dev/null
select 'EXTRA OK ' || pg_temp.ok((pg_temp.pagar('cupo1', 'k-cupo1') ->> 'repetido')::boolean = false, 'pago dentro del cupo');
select pg_temp.intento('cupo2', 'l_cupo', 50000) \g /dev/null
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_pago('cupo2', 'k-cupo2') = 'SUPERA_CUPO' and pg_temp.movs('cupo2') = 0,
  'supera cupo sin permiso');

-- Comercio ya pagado por la llave: comercio_nuevo = false.
select pg_temp.intento('repite_comercio', 'l1', 5000) \g /dev/null
select 'EXTRA OK ' || pg_temp.ok(
  (pg_temp.pagar('repite_comercio', 'k-repite') ->> 'comercio_nuevo')::boolean = false,
  'comercio ya pagado no es nuevo');

-- Parámetros nulos o clave vacía.
select 'EXTRA OK ' || pg_temp.ok(
  pg_temp.error_de(pg_temp.id('reuso'), pg_temp.id('reuso_swap'), '  ') = 'INTENTO_INVALIDO'
  and pg_temp.error_de(null, pg_temp.id('reuso_swap'), 'k') = 'INTENTO_INVALIDO',
  'parametros invalidos');

rollback;
