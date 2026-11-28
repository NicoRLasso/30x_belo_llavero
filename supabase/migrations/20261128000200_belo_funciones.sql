-- S-106: pago atómico de Belo simulado (segunda barrera en la base).
--
-- belo_ejecutar_pago(p_intento, p_swap, p_clave) hace en UNA transacción:
-- revalida intento, swap, llave, permiso de excepción, tope, cupo, QR y saldo;
-- descuenta, marca el swap como usado, registra el pago de Belo y el
-- movimiento del libro, y deja el intento en "pagado". Todo o nada.
--
-- Cambios de esquema sobre S-103 (sin editar su migración):
-- - La clave de idempotencia es única por dueño, no global:
--   unique (dueno_id, clave_idempotencia).
-- - movimientos.huella guarda la huella de la petición (swapId, comercioLlave,
--   qrTrxid, montoCop). La misma clave con otra huella es CLAVE_REUTILIZADA,
--   nunca el resultado guardado.
--
-- Permisos: security definer, search_path fijo, execute solo para
-- service_role (la llave secreta del servidor). Nunca public, anon ni
-- authenticated: cualquier visitante de la demo tiene un JWT authenticated.
--
-- Idempotente: se puede volver a aplicar.
-- Se aplica con: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <este archivo>

begin;

-- ---------------------------------------------------------------------------
-- Esquema: unicidad por dueño y huella de la petición
-- ---------------------------------------------------------------------------

alter table public.movimientos add column if not exists huella jsonb;

-- Las filas nuevas siempre llevan huella (not valid: no revisa filas viejas).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.movimientos'::regclass and conname = 'movimientos_huella_presente'
  ) then
    alter table public.movimientos
      add constraint movimientos_huella_presente check (huella is not null) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.movimientos'::regclass and conname = 'movimientos_dueno_clave_unica'
  ) then
    alter table public.movimientos
      add constraint movimientos_dueno_clave_unica unique (dueno_id, clave_idempotencia);
  end if;
end
$$;

alter table public.movimientos drop constraint if exists movimientos_clave_idempotencia_unica;

-- "comercio_nuevo" y "comercios pagados" buscan por llave y comercio.
create index if not exists belo_pagos_llave_comercio_idx
  on public.belo_pagos (llave_id, comercio_llave);

-- ---------------------------------------------------------------------------
-- Inicio del periodo en hora de Colombia (UTC-5 fijo), como src/dominio/periodo.ts
-- ---------------------------------------------------------------------------

create or replace function public.belo_inicio_periodo(p_periodo text, p_ahora timestamptz)
returns timestamptz
language sql
stable
strict
set search_path = public
as $$
  -- Hora local de Colombia como timestamp sin zona; se trunca y se vuelve a UTC.
  select (
    date_trunc(
      case p_periodo when 'semanal' then 'week' else 'month' end,  -- week = lunes 00:00
      (p_ahora at time zone 'UTC') - interval '5 hours'
    ) + interval '5 hours'
  ) at time zone 'UTC';
$$;

-- ---------------------------------------------------------------------------
-- Pago atómico
-- ---------------------------------------------------------------------------

create or replace function public.belo_ejecutar_pago(p_intento uuid, p_swap uuid, p_clave text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_intento     public.intentos_pago%rowtype;
  v_llave       public.llaves%rowtype;
  v_swap        public.belo_swaps%rowtype;
  v_previo      public.movimientos%rowtype;
  v_mov         public.movimientos%rowtype;
  v_pago        public.belo_pagos%rowtype;
  v_huella      jsonb;
  v_excepcion   uuid;
  v_permiso     boolean := false;
  v_gastado     bigint;
  v_saldo       bigint;
  v_ref_cent    numeric;
  v_costo       bigint;
  v_nuevo       boolean;
  v_restriccion text;
begin
  if p_intento is null or p_swap is null or p_clave is null
     or length(btrim(p_clave)) = 0 or length(p_clave) > 200 then
    raise exception using errcode = 'P0001', message = 'INTENTO_INVALIDO';
  end if;

  -- Orden de bloqueo fijo (intento -> llave -> swap -> solicitud -> saldo)
  -- para que dos pagos concurrentes no se crucen en un interbloqueo.

  -- 1. Intento: lo bloquea y serializa todo reintento del mismo intento.
  select * into v_intento from public.intentos_pago where id = p_intento for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'INTENTO_INVALIDO';
  end if;

  -- 2. Propiedad del swap ANTES de mirar resultados previos: existe, es el
  --    swap de este intento y es del mismo dueño, llave y monto.
  select * into v_swap from public.belo_swaps where id = p_swap for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'COTIZACION_INEXISTENTE';
  end if;
  if v_intento.swap_id is distinct from v_swap.id
     or v_swap.dueno_id <> v_intento.dueno_id
     or v_swap.llave_id <> v_intento.llave_id
     or v_swap.monto_cop <> v_intento.monto_cop then
    raise exception using errcode = 'P0001', message = 'COTIZACION_INVALIDA';
  end if;

  -- Huella de esta petición: monto y comercio salen del intento, no de parámetros.
  v_huella := jsonb_build_object(
    'swapId', v_swap.id,
    'comercioLlave', v_intento.comercio_llave,
    'qrTrxid', v_intento.qr_trxid,
    'montoCop', v_intento.monto_cop
  );

  -- 3. Idempotencia por (dueño, clave). Misma huella e intento -> resultado
  --    guardado; cualquier diferencia -> CLAVE_REUTILIZADA.
  select * into v_previo from public.movimientos
  where dueno_id = v_intento.dueno_id and clave_idempotencia = p_clave;
  if found then
    if v_previo.intento_id <> v_intento.id or v_previo.huella is distinct from v_huella then
      raise exception using errcode = 'P0001', message = 'CLAVE_REUTILIZADA';
    end if;
    select * into v_pago from public.belo_pagos where intento_id = v_previo.intento_id;
    return (to_jsonb(v_previo) - 'huella')
      || jsonb_build_object('repetido', true, 'pago', to_jsonb(v_pago));
  end if;

  -- 4. Llave activa.
  select * into v_llave from public.llaves where id = v_intento.llave_id for update;
  if not found or v_llave.dueno_id <> v_intento.dueno_id or v_llave.estado <> 'activa' then
    raise exception using errcode = 'P0001', message = 'LLAVE_NO_ACTIVA';
  end if;

  -- 5. Estado del intento y permiso de excepción deducido por la base.
  if v_intento.estado = 'aprobado_excepcion' then
    select id into v_excepcion from public.solicitudes_excepcion
    where intento_id = v_intento.id
      and dueno_id = v_intento.dueno_id
      and llave_id = v_intento.llave_id
      and estado = 'aprobada_una_vez'
    for update;
    if not found then
      raise exception using errcode = 'P0001', message = 'PERMISO_INVALIDO';
    end if;
    v_permiso := true;
  elsif v_intento.estado <> 'propuesto' then
    raise exception using errcode = 'P0001', message = 'INTENTO_INVALIDO';
  end if;

  -- 6. Vigencia del swap.
  if v_swap.estado <> 'cotizado' then
    raise exception using errcode = 'P0001', message = 'COTIZACION_USADA';
  end if;
  if now() > v_swap.vence_en then
    raise exception using errcode = 'P0001', message = 'COTIZACION_VENCIDA';
  end if;

  -- 7. Tope y cupo (se saltan solo con excepción aprobada para ESTE intento).
  if not v_permiso then
    if v_intento.monto_cop > v_llave.tope_pago_cop then
      raise exception using errcode = 'P0001', message = 'SUPERA_TOPE';
    end if;
    select coalesce(sum(monto_cop), 0) into v_gastado from public.movimientos
    where llave_id = v_llave.id
      and creado_en >= public.belo_inicio_periodo(v_llave.periodo, now());
    if v_gastado + v_intento.monto_cop > v_llave.cupo_cop then
      raise exception using errcode = 'P0001', message = 'SUPERA_CUPO';
    end if;
  end if;

  -- 8. QR dinámico ya pagado por esta llave.
  if v_intento.qr_trxid is not null and exists (
    select 1 from public.belo_pagos
    where llave_id = v_llave.id and qr_trxid = v_intento.qr_trxid
  ) then
    raise exception using errcode = 'P0001', message = 'QR_YA_PAGADO';
  end if;

  -- 9. Saldo USDC.
  select monto_micro into v_saldo from public.belo_saldos
  where dueno_id = v_intento.dueno_id and moneda = 'USDC'
  for update;
  if not found or v_saldo < v_swap.usdc_micro then
    raise exception using errcode = 'P0001', message = 'SALDO_INSUFICIENTE';
  end if;

  -- Costo de conversión, igual que calcularConversion (src/belo/calculo.ts):
  -- round((usdc × refCent − monto × 1e8) / 1e8), mitades hacia arriba.
  v_ref_cent := round(v_swap.tasa_referencia * 100);
  v_costo := floor(
    (v_swap.usdc_micro * v_ref_cent - v_intento.monto_cop * 100000000::numeric + 50000000)
    / 100000000
  );
  if v_costo < 0 then
    v_costo := 0;
  end if;

  v_nuevo := not exists (
    select 1 from public.belo_pagos
    where llave_id = v_llave.id and comercio_llave = v_intento.comercio_llave
  );

  -- 10. Escrituras.
  begin
    update public.belo_saldos
      set monto_micro = monto_micro - v_swap.usdc_micro, actualizado_en = now()
      where dueno_id = v_intento.dueno_id and moneda = 'USDC';

    update public.belo_swaps set estado = 'usado' where id = v_swap.id;

    insert into public.belo_pagos (dueno_id, llave_id, intento_id, swap_id, comercio_llave, monto_cop, qr_trxid)
    values (v_intento.dueno_id, v_llave.id, v_intento.id, v_swap.id, v_intento.comercio_llave,
            v_intento.monto_cop, v_intento.qr_trxid)
    returning * into v_pago;

    insert into public.movimientos (
      dueno_id, llave_id, intento_id, clave_idempotencia, monto_cop, usdc_micro, tasa_aplicada,
      costo_conversion_cop, comercio_nombre, comercio_ciudad, categoria, comercio_nuevo,
      excepcion_id, huella
    ) values (
      v_intento.dueno_id, v_llave.id, v_intento.id, p_clave, v_intento.monto_cop, v_swap.usdc_micro,
      v_swap.tasa_aplicada, v_costo, v_intento.comercio_nombre, v_intento.comercio_ciudad,
      v_intento.categoria, v_nuevo, v_excepcion, v_huella
    )
    returning * into v_mov;

    update public.intentos_pago set estado = 'pagado' where id = v_intento.id;
  exception when unique_violation then
    -- Carrera que los bloqueos no serializan (otra fila con la misma clave o QR).
    -- Se relanza con un código legible; la transacción entera se deshace.
    get stacked diagnostics v_restriccion = constraint_name;
    if v_restriccion = 'movimientos_dueno_clave_unica' then
      raise exception using errcode = 'P0001', message = 'CLAVE_REUTILIZADA';
    elsif v_restriccion = 'belo_pagos_llave_qr_trxid_unico' then
      raise exception using errcode = 'P0001', message = 'QR_YA_PAGADO';
    elsif v_restriccion in ('belo_pagos_swap_unico', 'belo_pagos_intento_unico', 'movimientos_intento_unico') then
      raise exception using errcode = 'P0001', message = 'COTIZACION_USADA';
    end if;
    raise;
  end;

  return (to_jsonb(v_mov) - 'huella')
    || jsonb_build_object('repetido', false, 'pago', to_jsonb(v_pago));
end
$$;

-- ---------------------------------------------------------------------------
-- Permisos: solo service_role
-- ---------------------------------------------------------------------------

revoke all on function public.belo_inicio_periodo(text, timestamptz) from public, anon, authenticated;
revoke all on function public.belo_ejecutar_pago(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.belo_inicio_periodo(text, timestamptz) to service_role;
grant execute on function public.belo_ejecutar_pago(uuid, uuid, text) to service_role;

commit;

notify pgrst, 'reload schema';
