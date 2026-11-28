-- S-113: invitaciones de un solo uso para vincular el chat de Telegram a una llave.
--
-- Dos funciones, ambas solo para service_role (execute revocado a public, anon y
-- authenticated). Idempotente: se puede aplicar varias veces.
--
--   crear_invitacion(p_dueno_id, p_llave_id, p_token_hash)
--     La llave debe ser del dueño; deja sin efecto las invitaciones anteriores sin
--     usar de esa llave e inserta la nueva (vence en 24 h). Solo recibe el hash.
--   aceptar_invitacion(p_token_hash, p_chat)
--     Canje atómico: bloquea la fila de la invitación, de modo que dos canjes
--     simultáneos con el mismo token se serializan y solo el primero vincula.
--     Si el chat ya estaba en otra llave (de este u otro espacio), esa llave
--     queda sin chat antes de vincular. Solo mueve el chat que presenta el token.

begin;

create or replace function public.crear_invitacion(
  p_dueno_id uuid,
  p_llave_id uuid,
  p_token_hash text
) returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_llave uuid;
  v_expira timestamptz := now() + interval '24 hours';
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = 'P0001', message = 'HASH_INVALIDO';
  end if;

  -- Bloquea la llave: dos creaciones simultáneas para la misma llave se serializan.
  select id into v_llave from public.llaves
   where id = p_llave_id and dueno_id = p_dueno_id
   for update;
  if v_llave is null then
    raise exception using errcode = 'P0001', message = 'LLAVE_AJENA';
  end if;

  update public.invitaciones
     set usada_en = now()
   where llave_id = v_llave and usada_en is null;

  insert into public.invitaciones (dueno_id, llave_id, token_hash, expira_en)
  values (p_dueno_id, v_llave, p_token_hash, v_expira);

  return v_expira;
end
$$;

create or replace function public.aceptar_invitacion(
  p_token_hash text,
  p_chat bigint
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.invitaciones%rowtype;
  v_llave public.llaves%rowtype;
  v_otra public.llaves%rowtype;
  v_dueno_nombre text;
  v_movido boolean := false;
begin
  if p_chat is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'motivo', 'INVALIDA');
  end if;

  -- El bloqueo de la fila serializa los canjes simultáneos del mismo token.
  select * into v_inv from public.invitaciones where token_hash = p_token_hash for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'INVALIDA');
  end if;
  if v_inv.usada_en is not null then
    return jsonb_build_object('ok', false, 'motivo', 'USADA');
  end if;
  if v_inv.expira_en <= now() then
    return jsonb_build_object('ok', false, 'motivo', 'VENCIDA');
  end if;

  select * into v_llave from public.llaves where id = v_inv.llave_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'INVALIDA');
  end if;
  if v_llave.estado = 'congelada' then
    return jsonb_build_object('ok', false, 'motivo', 'LLAVE_CONGELADA');
  end if;

  -- El chat ya estaba en otra llave: esa llave pierde el chat ANTES de vincular
  -- (telegram_chat_id es único entre espacios). Una llave congelada sigue congelada.
  select * into v_otra from public.llaves
   where telegram_chat_id = p_chat and id <> v_llave.id
   for update;
  if found then
    update public.llaves
       set telegram_chat_id = null,
           estado = case when estado = 'congelada' then estado else 'invitada' end,
           nota_estado = 'El chat de Telegram se vinculó a otro espacio de prueba'
     where id = v_otra.id;
    v_movido := true;
  end if;

  -- El chat que se vincula empieza sin conversación pendiente.
  delete from public.conversaciones where chat_id = p_chat;

  -- Si la llave estaba en otro chat (otro celular), la conversación vieja se descarta.
  if v_llave.telegram_chat_id is not null and v_llave.telegram_chat_id <> p_chat then
    delete from public.conversaciones where chat_id = v_llave.telegram_chat_id;
  end if;

  update public.invitaciones set usada_en = now() where id = v_inv.id;

  update public.llaves
     set telegram_chat_id = p_chat, estado = 'activa', nota_estado = null
   where id = v_llave.id;

  insert into public.auditoria (dueno_id, llave_id, actor, evento, datos)
  values (v_llave.dueno_id, v_llave.id, 'sistema', 'llave_vinculada',
          jsonb_build_object('movido_desde_otro_espacio', v_movido));
  if v_movido then
    insert into public.auditoria (dueno_id, llave_id, actor, evento, datos)
    values (v_otra.dueno_id, v_otra.id, 'sistema', 'chat_movido', '{}'::jsonb);
  end if;

  select nombre into v_dueno_nombre from public.duenos where id = v_llave.dueno_id;

  return jsonb_build_object(
    'ok', true,
    'llave_id', v_llave.id,
    'llave_nombre', v_llave.nombre,
    'dueno_nombre', coalesce(v_dueno_nombre, ''),
    'cupo_cop', v_llave.cupo_cop,
    'movido', v_movido
  );
end
$$;

revoke all on function public.crear_invitacion(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.aceptar_invitacion(text, bigint) from public, anon, authenticated;
grant execute on function public.crear_invitacion(uuid, uuid, text) to service_role;
grant execute on function public.aceptar_invitacion(text, bigint) to service_role;

commit;
