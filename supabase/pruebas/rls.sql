-- S-103: prueba de acceso por fila, permisos y cascada.
--
-- Corre dentro de una transacción que termina en rollback: no deja datos.
-- Uso: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/rls.sql
-- Salida esperada (stdout): 4 líneas OK. Cualquier fallo aborta con un error.

\set ON_ERROR_STOP 1
\set QUIET 1

begin;

-- Dos usuarios de prueba (A y B) con un espacio completo cada uno: una fila en
-- cada tabla que tiene dueño.
insert into auth.users (id, aud, role, is_anonymous) values
  ('a0000000-0000-4000-8000-00000000000a', 'authenticated', 'authenticated', true),
  ('b0000000-0000-4000-8000-00000000000b', 'authenticated', 'authenticated', true);

do $$
declare
  u uuid;
  n int := 0;
  v_llave uuid;
  v_swap uuid;
  v_intento uuid;
  v_solicitud uuid;
begin
  foreach u in array array[
    'a0000000-0000-4000-8000-00000000000a'::uuid,
    'b0000000-0000-4000-8000-00000000000b'::uuid
  ] loop
    n := n + 1;
    insert into public.espacios (dueno_id, expira_en, ip_hash)
      values (u, now() + interval '72 hours', null);
    insert into public.duenos (id, nombre, ciudad, pais)
      values (u, 'Dueño ' || n, 'Houston', 'EE. UU.');
    insert into public.belo_saldos (dueno_id, moneda, monto_micro)
      values (u, 'USDC', 500000000);
    insert into public.belo_depositos (dueno_id, metodo, monto_micro, descripcion)
      values (u, 'ACH', 500000000, 'Depósito de prueba');
    insert into public.llaves (dueno_id, nombre, relacion, ciudad, estado, telegram_chat_id,
                               periodo, cupo_cop, tope_pago_cop, categorias, max_pagos_dia)
      values (u, 'Llave ' || n, 'mamá', 'Pereira', 'activa', -900000000 - n,
              'mensual', 800000, 150000, array['mercado', 'salud'], 5)
      returning id into v_llave;
    insert into public.invitaciones (dueno_id, llave_id, token_hash, expira_en)
      values (u, v_llave, 'hash-prueba-rls-' || n, now() + interval '1 day');
    insert into public.belo_swaps (dueno_id, llave_id, monto_cop, usdc_micro, tasa_referencia,
                                   tasa_aplicada, spread, fuente_tasa, vence_en)
      values (u, v_llave, 50000, 12500000, 4000.0000, 4040.0000, 0.0100, 'prueba',
              now() + interval '5 minutes')
      returning id into v_swap;
    insert into public.intentos_pago (dueno_id, llave_id, qr, comercio_llave, comercio_nombre,
                                      comercio_ciudad, mcc, categoria, monto_cop, qr_trxid,
                                      decision, swap_id, estado)
      values (u, v_llave, '{"prueba": true}', '@tienda' || n, 'Tienda ' || n, 'Pereira', '5411',
              'mercado', 50000, 'trx-' || n, '{"tipo": "permitido"}', v_swap, 'pagado')
      returning id into v_intento;
    insert into public.belo_pagos (dueno_id, llave_id, intento_id, swap_id, comercio_llave,
                                   monto_cop, qr_trxid)
      values (u, v_llave, v_intento, v_swap, '@tienda' || n, 50000, 'trx-' || n);
    insert into public.solicitudes_excepcion (dueno_id, llave_id, intento_id, motivos_bloqueo,
                                              borrador, borrador_origen)
      values (u, v_llave, v_intento, array['supera_tope'], '{}', 'plantilla')
      returning id into v_solicitud;
    insert into public.movimientos (dueno_id, llave_id, intento_id, clave_idempotencia, monto_cop,
                                    usdc_micro, tasa_aplicada, costo_conversion_cop,
                                    comercio_nombre, comercio_ciudad, categoria, comercio_nuevo,
                                    excepcion_id)
      values (u, v_llave, v_intento, 'clave-prueba-rls-' || n, 50000, 12500000, 4040.0000, 500,
              'Tienda ' || n, 'Pereira', 'mercado', true, v_solicitud);
    insert into public.uso_ia (dueno_id, llave_id, dia, llamadas)
      values (u, v_llave, current_date, 1);
    insert into public.conversaciones (chat_id, dueno_id, estado, contexto, expira_en)
      values (-900000000 - n, u, 'esperando_monto', '{}', now() + interval '10 minutes');
    insert into public.auditoria (dueno_id, llave_id, actor, evento, datos)
      values (u, v_llave, 'sistema', 'prueba_rls', '{}');
  end loop;
  insert into public.telegram_updates (update_id) values (-900000001);
end
$$;

-- Tablas del producto y su columna de dueño (null = tabla global).
create temporary table _tablas (tabla text primary key, dueno text, legible boolean) on commit drop;
insert into _tablas values
  ('espacios', 'dueno_id', true),
  ('duenos', 'id', true),
  ('belo_saldos', 'dueno_id', true),
  ('belo_depositos', 'dueno_id', true),
  ('llaves', 'dueno_id', true),
  ('movimientos', 'dueno_id', true),
  ('solicitudes_excepcion', 'dueno_id', true),
  ('intentos_pago', 'dueno_id', true),
  ('auditoria', 'dueno_id', true),
  ('invitaciones', 'dueno_id', false),
  ('belo_swaps', 'dueno_id', false),
  ('belo_pagos', 'dueno_id', false),
  ('uso_ia', 'dueno_id', false),
  ('conversaciones', 'dueno_id', false),
  ('telegram_updates', null, false);
grant select on _tablas to anon, authenticated;

-- Las 15 tablas de public son exactamente las de la lista.
do $$
begin
  if (select count(*) from pg_tables where schemaname = 'public') <> 15
     or exists (select 1 from pg_tables p where schemaname = 'public'
                and not exists (select 1 from _tablas t where t.tabla = p.tablename)) then
    raise exception 'FALLO: las tablas de public no coinciden con la lista de la prueba';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 1. rls_aislado: A solo ve lo suyo; anon no ve nada
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims =
  '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated", "is_anonymous": true}';

do $$
declare
  r record;
  total int;
  propias int;
  ids uuid[];
begin
  -- La comprobación pedida por la spec: select de llaves devuelve solo la de A.
  select array_agg(dueno_id) into ids from public.llaves;
  if ids is distinct from array['a0000000-0000-4000-8000-00000000000a'::uuid] then
    raise exception 'FALLO rls_aislado: llaves devuelve %', ids;
  end if;

  for r in select * from _tablas loop
    if r.legible then
      execute format('select count(*), count(*) filter (where %I = $1) from public.%I', r.dueno, r.tabla)
        into total, propias using 'a0000000-0000-4000-8000-00000000000a'::uuid;
      if total = 0 or total <> propias then
        raise exception 'FALLO rls_aislado: % devuelve % filas, % de A', r.tabla, total, propias;
      end if;
    else
      begin
        execute format('select count(*) from public.%I', r.tabla) into total;
        raise exception 'FALLO rls_aislado: authenticated puede leer %', r.tabla;
      exception when insufficient_privilege then
        null;
      end;
    end if;
  end loop;
end
$$;

reset role;
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';

do $$
declare
  r record;
  total int;
begin
  for r in select * from _tablas loop
    begin
      execute format('select count(*) from public.%I', r.tabla) into total;
      if total <> 0 then
        raise exception 'FALLO rls_aislado: anon ve % filas de %', total, r.tabla;
      end if;
    exception when insufficient_privilege then
      null;
    end;
  end loop;
end
$$;

reset role;
\echo OK rls_aislado

-- ---------------------------------------------------------------------------
-- 2. rls_sin_escritura: ni authenticated ni anon escriben en ninguna tabla,
--    ni siquiera sobre sus propias filas
-- ---------------------------------------------------------------------------

do $$
declare
  r record;
  rol text;
  sentencia text;
  columna text;
begin
  foreach rol in array array['authenticated', 'anon'] loop
    execute format('set local role %I', rol);
    perform set_config('request.jwt.claims',
      '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "' || rol || '"}', true);
    for r in select * from _tablas loop
      columna := coalesce(r.dueno, 'update_id');
      foreach sentencia in array array[
        format('insert into public.%I default values', r.tabla),
        format('update public.%I set %I = %I', r.tabla, columna, columna),
        format('delete from public.%I', r.tabla),
        format('truncate public.%I cascade', r.tabla)
      ] loop
        begin
          execute sentencia;
          raise exception 'FALLO rls_sin_escritura: % pudo ejecutar: %', rol, sentencia;
        exception when insufficient_privilege then
          null;
        end;
      end loop;
    end loop;
    reset role;
  end loop;
end
$$;

reset role;
\echo OK rls_sin_escritura

-- ---------------------------------------------------------------------------
-- 3. cascada: borrar el usuario A deja 0 filas de A y no toca las de B
-- ---------------------------------------------------------------------------

delete from auth.users where id = 'a0000000-0000-4000-8000-00000000000a';

do $$
declare
  r record;
  de_a int;
  de_b int;
begin
  for r in select * from _tablas where dueno is not null loop
    execute format('select count(*) filter (where %I = $1), count(*) filter (where %I = $2) from public.%I',
                   r.dueno, r.dueno, r.tabla)
      into de_a, de_b
      using 'a0000000-0000-4000-8000-00000000000a'::uuid, 'b0000000-0000-4000-8000-00000000000b'::uuid;
    if de_a <> 0 then
      raise exception 'FALLO cascada: quedan % filas de A en %', de_a, r.tabla;
    end if;
    if de_b = 0 then
      raise exception 'FALLO cascada: se borraron las filas de B en %', r.tabla;
    end if;
  end loop;
end
$$;

\echo OK cascada

-- ---------------------------------------------------------------------------
-- 4. sin_using_true: ninguna política abierta; todas filtran por auth.uid()
-- ---------------------------------------------------------------------------

do $$
declare
  abiertas int;
  raras int;
  sin_rls int;
begin
  select count(*) into abiertas from pg_policies
   where schemaname = 'public' and (qual = 'true' or with_check = 'true');
  if abiertas <> 0 then
    raise exception 'FALLO sin_using_true: % políticas con true', abiertas;
  end if;

  select count(*) into raras from pg_policies
   where schemaname = 'public'
     and (cmd <> 'SELECT' or roles <> array['authenticated']::name[]
          or qual is null or qual not like '%auth.uid()%');
  if raras <> 0 then
    raise exception 'FALLO sin_using_true: % políticas que no son SELECT por auth.uid()', raras;
  end if;

  select count(*) into sin_rls from pg_class
   where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity;
  if sin_rls <> 0 then
    raise exception 'FALLO sin_using_true: % tablas sin RLS', sin_rls;
  end if;
end
$$;

\echo OK sin_using_true

rollback;
