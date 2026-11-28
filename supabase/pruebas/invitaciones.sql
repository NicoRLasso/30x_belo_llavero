-- S-113: prueba de crear_invitacion y aceptar_invitacion contra la base real.
--
-- Una transacción que termina en rollback: crea sus propios usuarios, espacios y
-- llaves (chats sintéticos altos) y no deja nada. Imprime "OK <caso>" por cada caso
-- de la spec (6) y "EXTRA OK <caso>" por cada comprobación adicional.
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/invitaciones.sql | grep -c '^OK'   # 6
-- La concurrencia va aparte: src/vinculacion/concurrencia.test.ts.

\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned

begin;

create temp table t_ctx (nombre text primary key, id uuid not null) on commit drop;
create temp table t_res (n serial, linea text not null) on commit drop;

-- Dos dueños (a, b). Llaves "Gloria": l_a (A, invitada), l_b (B, invitada),
-- l_cong (A, congelada) y l_victima (A, activa, con el chat de otra persona).
do $$
declare
  d uuid;
  n text;
  l uuid;
  r record;
begin
  foreach n in array array['a', 'b'] loop
    d := gen_random_uuid();
    insert into t_ctx values ('d_' || n, d);
    insert into auth.users (id, aud, role, is_anonymous) values (d, 'authenticated', 'authenticated', true);
    insert into public.espacios (dueno_id, expira_en) values (d, now() + interval '1 hour');
    insert into public.duenos (id, nombre, ciudad, pais) values (d, 'Prueba S-113 ' || n, 'Houston', 'US');
  end loop;

  for r in
    select * from (values
      ('l_a', 'd_a', 'invitada'),
      ('l_b', 'd_b', 'invitada'),
      ('l_cong', 'd_a', 'congelada'),
      ('l_victima', 'd_a', 'activa')
    ) v(n, d, e)
  loop
    l := gen_random_uuid();
    insert into t_ctx values (r.n, l);
    insert into public.llaves (id, dueno_id, nombre, relacion, ciudad, estado, periodo, cupo_cop, tope_pago_cop, categorias, max_pagos_dia)
    values (l, (select id from t_ctx where nombre = r.d), 'Gloria', 'madre', 'Bogotá', r.e,
            'mensual', 800000, 100000, '{mercado}', 5);
  end loop;
end
$$;

create function pg_temp.id(p text) returns uuid language sql as $$ select id from t_ctx where nombre = p $$;
create function pg_temp.hash(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

-- Chat de la víctima: 990000777. Chat del jurado: 990000101 (con una conversación abierta).
update public.llaves set telegram_chat_id = 990000777 where id = pg_temp.id('l_victima');
insert into public.conversaciones (chat_id, dueno_id, estado, expira_en)
values (990000101, pg_temp.id('d_a'), 'esperando_monto', now() + interval '1 hour');

-- Invitaciones: dos para l_a (la 1.ª queda sin efecto), una para l_b, una para l_cong y una vencida.
select public.crear_invitacion(pg_temp.id('d_a'), pg_temp.id('l_a'), pg_temp.hash('tok-a-1')) is not null as ok \gset
select public.crear_invitacion(pg_temp.id('d_a'), pg_temp.id('l_a'), pg_temp.hash('tok-a-2')) is not null as ok \gset
select public.crear_invitacion(pg_temp.id('d_b'), pg_temp.id('l_b'), pg_temp.hash('tok-b')) is not null as ok \gset
insert into public.invitaciones (dueno_id, llave_id, token_hash, expira_en)
values (pg_temp.id('d_a'), pg_temp.id('l_cong'), pg_temp.hash('tok-cong'), now() + interval '1 hour'),
       (pg_temp.id('d_a'), pg_temp.id('l_a'), pg_temp.hash('tok-vencida'), now() - interval '1 minute');

-- 1. Aceptar una vez -> ok; la llave queda activa con ese chat.
do $$
declare r jsonb; l record;
begin
  r := public.aceptar_invitacion(pg_temp.hash('tok-a-2'), 990000101);
  select * into l from public.llaves where id = pg_temp.id('l_a');
  if (r->>'ok')::boolean and r->>'llave_nombre' = 'Gloria' and l.estado = 'activa'
     and l.telegram_chat_id = 990000101 and not (r->>'movido')::boolean then
    insert into t_res (linea) values ('OK aceptar una vez');
  else raise exception 'FALLO aceptar una vez: %', r; end if;
  if exists (select 1 from public.conversaciones where chat_id = 990000101) then
    raise exception 'FALLO: la conversación del chat no se borró';
  end if;
end $$;

-- 2. Otra vez -> USADA.
do $$
declare r jsonb;
begin
  r := public.aceptar_invitacion(pg_temp.hash('tok-a-2'), 990000102);
  if not (r->>'ok')::boolean and r->>'motivo' = 'USADA' then insert into t_res (linea) values ('OK usada');
  else raise exception 'FALLO usada: %', r; end if;
end $$;

-- 3. Vencida -> VENCIDA.
do $$
declare r jsonb;
begin
  r := public.aceptar_invitacion(pg_temp.hash('tok-vencida'), 990000103);
  if not (r->>'ok')::boolean and r->>'motivo' = 'VENCIDA' then insert into t_res (linea) values ('OK vencida');
  else raise exception 'FALLO vencida: %', r; end if;
end $$;

-- 4. Token inventado -> INVALIDA.
do $$
declare r jsonb;
begin
  r := public.aceptar_invitacion(pg_temp.hash('no-existe'), 990000104);
  if not (r->>'ok')::boolean and r->>'motivo' = 'INVALIDA' then insert into t_res (linea) values ('OK invalida');
  else raise exception 'FALLO invalida: %', r; end if;
end $$;

-- 5. Llave congelada -> LLAVE_CONGELADA, sin cambios.
do $$
declare r jsonb; l record;
begin
  r := public.aceptar_invitacion(pg_temp.hash('tok-cong'), 990000105);
  select * into l from public.llaves where id = pg_temp.id('l_cong');
  if not (r->>'ok')::boolean and r->>'motivo' = 'LLAVE_CONGELADA'
     and l.estado = 'congelada' and l.telegram_chat_id is null then
    insert into t_res (linea) values ('OK congelada');
  else raise exception 'FALLO congelada: %', r; end if;
end $$;

-- 6. El chat 990000101 (en l_a, espacio A) acepta la invitación del espacio B:
--    queda en B y la llave de A queda invitada sin chat.
do $$
declare r jsonb; la record; lb record;
begin
  r := public.aceptar_invitacion(pg_temp.hash('tok-b'), 990000101);
  select * into la from public.llaves where id = pg_temp.id('l_a');
  select * into lb from public.llaves where id = pg_temp.id('l_b');
  if (r->>'ok')::boolean and (r->>'movido')::boolean
     and lb.telegram_chat_id = 990000101 and lb.estado = 'activa'
     and la.telegram_chat_id is null and la.estado = 'invitada'
     and la.nota_estado = 'El chat de Telegram se vinculó a otro espacio de prueba' then
    insert into t_res (linea) values ('OK chat movido entre espacios');
  else raise exception 'FALLO chat movido: % / % / %', r, la, lb; end if;
end $$;

-- ---- Comprobaciones adicionales ----

-- La primera invitación de l_a quedó sin efecto al crear la segunda.
do $$
declare r jsonb;
begin
  r := public.aceptar_invitacion(pg_temp.hash('tok-a-1'), 990000106);
  if not (r->>'ok')::boolean and r->>'motivo' = 'USADA' then insert into t_res (linea) values ('EXTRA OK la primera invitación queda sin efecto');
  else raise exception 'FALLO primera invitación: %', r; end if;
end $$;

-- Auditoría en los dos espacios, sin chat ni token.
do $$
begin
  if exists (select 1 from public.auditoria where dueno_id = pg_temp.id('d_b') and evento = 'llave_vinculada')
     and exists (select 1 from public.auditoria where dueno_id = pg_temp.id('d_a') and llave_id = pg_temp.id('l_a') and evento = 'chat_movido')
     and not exists (select 1 from public.auditoria where dueno_id in (pg_temp.id('d_a'), pg_temp.id('d_b'))
                      and datos::text ~ '(990000|tok-)') then
    insert into t_res (linea) values ('EXTRA OK auditoría llave_vinculada y chat_movido, sin chat ni token');
  else raise exception 'FALLO auditoría'; end if;
end $$;

-- Un atacante con un token propio NO desvincula el chat de otra persona.
do $$
declare r jsonb; v record;
begin
  perform public.crear_invitacion(pg_temp.id('d_b'), pg_temp.id('l_b'), pg_temp.hash('tok-atacante'));
  r := public.aceptar_invitacion(pg_temp.hash('tok-atacante'), 990000999);
  select * into v from public.llaves where id = pg_temp.id('l_victima');
  if v.telegram_chat_id = 990000777 and v.estado = 'activa' and not (r->>'movido')::boolean then
    insert into t_res (linea) values ('EXTRA OK un token propio no desvincula el chat de otra persona');
  else raise exception 'FALLO secuestro: % / %', r, v; end if;
end $$;

-- crear_invitacion para una llave de otro dueño -> LLAVE_AJENA.
do $$
begin
  begin
    perform public.crear_invitacion(pg_temp.id('d_b'), pg_temp.id('l_a'), pg_temp.hash('tok-ajeno'));
    raise exception 'FALLO: creó una invitación para una llave ajena';
  exception when raise_exception then
    if sqlerrm <> 'LLAVE_AJENA' then raise; end if;
    insert into t_res (linea) values ('EXTRA OK crear para llave ajena -> LLAVE_AJENA');
  end;
end $$;

-- Hash con formato inválido se rechaza; en la tabla solo hay hashes.
do $$
declare r jsonb;
begin
  r := public.aceptar_invitacion('abc', 1);
  if r->>'motivo' = 'INVALIDA'
     and not exists (select 1 from public.invitaciones
                      where dueno_id in (pg_temp.id('d_a'), pg_temp.id('d_b')) and token_hash !~ '^[0-9a-f]{64}$') then
    insert into t_res (linea) values ('EXTRA OK formato de hash validado; solo hay hashes');
  else raise exception 'FALLO formato de hash'; end if;
end $$;

-- Permisos: solo service_role puede ejecutar.
do $$
begin
  if not has_function_privilege('anon', 'public.aceptar_invitacion(text,bigint)', 'execute')
     and not has_function_privilege('authenticated', 'public.aceptar_invitacion(text,bigint)', 'execute')
     and not has_function_privilege('anon', 'public.crear_invitacion(uuid,uuid,text)', 'execute')
     and not has_function_privilege('authenticated', 'public.crear_invitacion(uuid,uuid,text)', 'execute')
     and has_function_privilege('service_role', 'public.aceptar_invitacion(text,bigint)', 'execute')
     and not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
                      where p.proname in ('aceptar_invitacion', 'crear_invitacion') and a.grantee = 0) then
    insert into t_res (linea) values ('EXTRA OK execute solo para service_role');
  else raise exception 'FALLO permisos'; end if;
end $$;

select linea from t_res order by n;

rollback;
