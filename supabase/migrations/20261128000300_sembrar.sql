-- S-107: siembra atómica del espacio con los datos de ejemplo y reinicio propio.
--
-- sembrar_espacio(p_dueno) deja el espacio en el estado inicial del recorrido
-- de la demo (00-recorrido-demo.md §1 y paso 1) en una sola transacción:
--   Camilo (Houston), depósito ACH de 1.250 USDC, tres llaves (Gloria invitada,
--   Tía Marta activa, Julián congelada), 5 pagos de Gloria por $372.000 y 2 de
--   Tía Marta por $90.000, y el saldo restante.
-- reiniciar_espacio(p_dueno, p_mantener_vinculo) borra todo lo del espacio
-- (menos la fila de `espacios`) y vuelve a sembrar.
--
-- Los montos en USDC y los costos son literales: son lo que calcula
-- src/belo/calculo.ts con la tasa fija de S-105 (3.630,89, spread 0,01, USDC
-- redondeado hacia arriba). src/demo/paridad.test.ts los recalcula y falla si
-- se separan.
--
-- Fechas (hora de Colombia, UTC-5): las compras se reparten por DÍAS hacia atrás
-- desde AYER, como mucho 2 por llave y día, con horas distintas, sin salir del
-- inicio del periodo de su llave (mes para Gloria, semana para Tía Marta) y
-- nunca en el futuro. Solo las que no caben en días anteriores del periodo
-- (día 1 o 2 del mes, lunes para la semanal) caen HOY, con marcas distintas y
-- anteriores a "ahora". Por eso Gloria tiene max_pagos_dia = 10: aun con 5
-- pagos sembrados hoy le quedan 5 para la demo.
-- sembrar_espacio_en(p_dueno, p_ahora) existe para probar con otra fecha;
-- sembrar_espacio la llama con now().
--
-- Permisos: security definer, search_path fijo, execute SOLO para service_role.
-- Nunca public, anon ni authenticated (cualquier visitante tiene un JWT
-- authenticated). Los datos de ejemplo son inventados.
--
-- Idempotente: se puede volver a aplicar.
-- Se aplica con: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <este archivo>

begin;

create or replace function public.sembrar_espacio_en(p_dueno uuid, p_ahora timestamptz)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_local      timestamp := (p_ahora at time zone 'UTC') - interval '5 hours';
  v_hoy        date := v_local::date;
  v_mes        date := date_trunc('month', v_local)::date;
  v_sem        date := date_trunc('week', v_local)::date;
  v_hoy_ini    timestamptz := (v_hoy::timestamp + interval '5 hours') at time zone 'UTC';
  v_gloria     uuid;
  v_marta      uuid;
  v_julian     uuid;
  r            record;
  v_llave      uuid;
  v_cupo       bigint;
  v_gastado    bigint;
  v_nuevo      boolean;
  v_ts         timestamptz;
  v_swap       uuid;
  v_intento    uuid;
  v_filas      int;
begin
  if p_dueno is null or p_ahora is null then
    raise exception using errcode = 'P0001', message = 'ESPACIO_INVALIDO';
  end if;
  -- Serializa siembras y reinicios del mismo espacio.
  perform pg_advisory_xact_lock(hashtextextended('espacio:' || p_dueno::text, 0));

  if not exists (select 1 from public.espacios where dueno_id = p_dueno) then
    raise exception using errcode = 'P0001', message = 'ESPACIO_INEXISTENTE';
  end if;

  insert into public.duenos (id, nombre, ciudad, pais)
  values (p_dueno, 'Camilo Ríos', 'Houston', 'EE. UU.')
  on conflict (id) do nothing;
  get diagnostics v_filas = row_count;
  if v_filas = 0 then
    return false;  -- ya sembrado: no duplica
  end if;

  insert into public.belo_saldos (dueno_id, moneda, monto_micro)
  values (p_dueno, 'USDC', 1250000000);

  insert into public.llaves (dueno_id, nombre, relacion, ciudad, estado, telegram_chat_id, periodo,
                             cupo_cop, tope_pago_cop, categorias, max_pagos_dia, nota_estado)
  values (p_dueno, 'Gloria', 'mamá', 'Pereira', 'invitada', null, 'mensual', 800000, 150000,
          array['mercado', 'salud', 'servicios', 'transporte'], 10,  -- 10: margen si hoy ya hay 5 pagos sembrados (pendiente de confirmar con el usuario)
          'Cambió de celular: Camilo la vuelve a invitar')
  returning id into v_gloria;

  insert into public.llaves (dueno_id, nombre, relacion, ciudad, estado, telegram_chat_id, periodo,
                             cupo_cop, tope_pago_cop, categorias, max_pagos_dia, nota_estado)
  values (p_dueno, 'Tía Marta', 'tía', 'Cali', 'activa', null, 'semanal', 200000, 80000,
          array['mercado', 'transporte'], 5, null)
  returning id into v_marta;

  insert into public.llaves (dueno_id, nombre, relacion, ciudad, estado, telegram_chat_id, periodo,
                             cupo_cop, tope_pago_cop, categorias, max_pagos_dia, nota_estado)
  values (p_dueno, 'Julián', 'hermano', 'Bogotá', 'congelada', null, 'mensual', 300000, 100000,
          array['transporte'], 5, null)
  returning id into v_julian;

  -- Pagos de ejemplo: llave, orden, día del mes, comercio (llave, nombre, ciudad),
  -- categoría, MCC, monto, USDC en micro y costo de conversión (literales; ver
  -- el test de paridad).
  for r in
    with p as (
      select * from (values
        ('gloria', 1, 'DEMO0000001', 'Tienda Don José',     'Pereira', 'mercado',    '5411',  85000::bigint, 23646713::bigint,  859::bigint),
        ('marta',  2, 'DEMO0000005', 'Mercado La Alameda',  'Cali',    'mercado',    '5411',  55000::bigint, 15300815::bigint,  556::bigint),
        ('gloria', 3, 'DEMO0000001', 'Tienda Don José',     'Pereira', 'mercado',    '5411',  62000::bigint, 17248191::bigint,  626::bigint),
        ('gloria', 4, 'DEMO0000007', 'Gas del Eje',         'Pereira', 'servicios',  '4900', 120000::bigint, 33383595::bigint, 1212::bigint),
        ('gloria', 5, 'DEMO0000008', 'Taxi Pereira',        'Pereira', 'transporte', '4121',  45000::bigint, 12518848::bigint,  455::bigint),
        ('marta',  6, 'DEMO0000006', 'Taxi Cali',           'Cali',    'transporte', '4121',  35000::bigint,  9736882::bigint,  354::bigint),
        ('gloria', 7, 'DEMO0000004', 'Panadería La Espiga', 'Pereira', 'mercado',    '5462',  60000::bigint, 16691798::bigint,  606::bigint)
      ) as t(quien, orden, comercio_llave, comercio_nombre, comercio_ciudad, categoria, mcc,
             monto_cop, usdc_micro, costo_cop)
    ),
    -- k = 0 es la compra más reciente de su llave; hacia atrás: 2 compras por día.
    q as (
      select p.*,
             (row_number() over (partition by quien order by orden desc) - 1)::int as k,
             case quien when 'gloria' then v_hoy - v_mes else v_hoy - v_sem end as dias_disponibles
      from p
    ),
    d as (
      select q.*, 1 + q.k / 2 as atras, (1 + q.k / 2) > q.dias_disponibles as es_hoy
      from q
    ),
    h as (
      select d.*,
             row_number() over (partition by es_hoy order by orden desc) as pos_hoy,
             count(*) over (partition by es_hoy) as n_hoy
      from d
    )
    select h.*,
      case when h.es_hoy
        then p_ahora - h.pos_hoy * greatest(
               least(interval '7 minutes', (p_ahora - v_hoy_ini) / (h.n_hoy + 1)), interval '1 second')
        else ((v_hoy - h.atras)::timestamp + (9 + h.orden) * interval '1 hour'
              + h.orden * interval '7 minutes' + interval '5 hours') at time zone 'UTC'
      end as ts
    from h
    order by orden
  loop
    v_llave := case r.quien when 'gloria' then v_gloria else v_marta end;
    select cupo_cop into v_cupo from public.llaves where id = v_llave;
    select coalesce(sum(monto_cop), 0) into v_gastado from public.movimientos where llave_id = v_llave;
    v_nuevo := not exists (
      select 1 from public.belo_pagos where llave_id = v_llave and comercio_llave = r.comercio_llave
    );
    v_ts := r.ts;

    insert into public.belo_swaps (dueno_id, llave_id, monto_cop, usdc_micro, tasa_referencia,
                                   tasa_aplicada, spread, fuente_tasa, creado_en, vence_en, estado)
    values (p_dueno, v_llave, r.monto_cop, r.usdc_micro, 3630.8900, 3594.5800, 0.0100,
            'TRM del 26-nov-2026 (Superfinanciera vía datos.gov.co), valor fijo',
            v_ts, v_ts + interval '40 seconds', 'usado')
    returning id into v_swap;

    insert into public.intentos_pago (dueno_id, llave_id, qr, comercio_llave, comercio_nombre,
                                      comercio_ciudad, mcc, categoria, monto_cop, qr_trxid, decision,
                                      swap_id, estado, creado_en)
    values (p_dueno, v_llave, '{"origen": "semilla"}'::jsonb, r.comercio_llave, r.comercio_nombre,
            r.comercio_ciudad, r.mcc, r.categoria, r.monto_cop, null,
            jsonb_build_object(
              'tipo', 'permitido',
              'avisos', case when v_nuevo then jsonb_build_array('comercio_nuevo') else '[]'::jsonb end,
              'cupoRestanteDespuesCop', v_cupo - v_gastado - r.monto_cop),
            v_swap, 'pagado', v_ts)
    returning id into v_intento;

    insert into public.belo_pagos (dueno_id, llave_id, intento_id, swap_id, comercio_llave, monto_cop,
                                   qr_trxid, creado_en)
    values (p_dueno, v_llave, v_intento, v_swap, r.comercio_llave, r.monto_cop, null, v_ts);

    insert into public.movimientos (dueno_id, llave_id, intento_id, clave_idempotencia, monto_cop,
                                    usdc_micro, tasa_aplicada, costo_conversion_cop, comercio_nombre,
                                    comercio_ciudad, categoria, comercio_nuevo, huella, creado_en)
    values (p_dueno, v_llave, v_intento, 'semilla-' || r.orden, r.monto_cop, r.usdc_micro, 3594.5800,
            r.costo_cop, r.comercio_nombre, r.comercio_ciudad, r.categoria, v_nuevo,
            jsonb_build_object('swapId', v_swap, 'comercioLlave', r.comercio_llave,
                               'qrTrxid', null, 'montoCop', r.monto_cop),
            v_ts);

    update public.belo_saldos set monto_micro = monto_micro - r.usdc_micro, actualizado_en = p_ahora
    where dueno_id = p_dueno and moneda = 'USDC';
  end loop;

  -- Depósito: el día anterior a la primera compra o el 3 del mes, lo que sea
  -- anterior; nunca en el futuro (puede caer en el mes previo; no afecta cupos).
  insert into public.belo_depositos (dueno_id, metodo, monto_micro, descripcion, creado_en)
  select p_dueno, 'ACH', 1250000000, 'Depósito por ACH desde su cuenta en EE. UU. (simulado)',
         least(min(creado_en) - interval '1 day',
               ((v_mes + 2)::timestamp + interval '15 hours' + interval '5 hours') at time zone 'UTC')
  from public.movimientos where dueno_id = p_dueno;

  return true;
end
$$;

create or replace function public.sembrar_espacio(p_dueno uuid)
returns boolean
language sql
volatile
security definer
set search_path = public
as $$
  select public.sembrar_espacio_en(p_dueno, now());
$$;

create or replace function public.reiniciar_espacio(p_dueno uuid, p_mantener_vinculo boolean default false)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_chat   bigint;
begin
  if p_dueno is null then
    raise exception using errcode = 'P0001', message = 'ESPACIO_INVALIDO';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('espacio:' || p_dueno::text, 0));

  if not exists (select 1 from public.espacios where dueno_id = p_dueno) then
    raise exception using errcode = 'P0001', message = 'ESPACIO_INEXISTENTE';
  end if;

  if coalesce(p_mantener_vinculo, false) then
    select telegram_chat_id into v_chat from public.llaves
    where dueno_id = p_dueno and nombre = 'Gloria' and telegram_chat_id is not null
    limit 1;
  end if;

  -- Solo este espacio: la cascada de duenos arrastra todo lo que cuelga de él.
  delete from public.duenos where id = p_dueno;

  perform public.sembrar_espacio(p_dueno);

  if v_chat is not null then
    update public.llaves
      set estado = 'activa', telegram_chat_id = v_chat, nota_estado = null
      where dueno_id = p_dueno and nombre = 'Gloria';
  end if;

  return v_chat is not null;
end
$$;

revoke all on function public.sembrar_espacio_en(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.sembrar_espacio(uuid) from public, anon, authenticated;
revoke all on function public.reiniciar_espacio(uuid, boolean) from public, anon, authenticated;
grant execute on function public.sembrar_espacio_en(uuid, timestamptz) to service_role;
grant execute on function public.sembrar_espacio(uuid) to service_role;
grant execute on function public.reiniciar_espacio(uuid, boolean) to service_role;

commit;

notify pgrst, 'reload schema';
