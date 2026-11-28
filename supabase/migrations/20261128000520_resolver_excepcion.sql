-- S-118: resolución atómica de una solicitud de excepción por el dueño.
--
-- Una sola transacción: bloquea intento -> llave -> solicitud (mismo orden que
-- belo_ejecutar_pago), exige que la solicitud sea del dueño y siga `pendiente`
-- y que el intento esté `en_excepcion`; cambia solicitud, intento y (si sube el
-- límite) la llave, y deja la auditoría. Dos resoluciones simultáneas: la
-- segunda espera el candado, ve la solicitud ya resuelta y falla con
-- YA_RESUELTA. Nunca queda una solicitud resuelta con el intento sin cambiar.
--
-- No ejecuta ningún pago. Errores (P0001): SOLICITUD_NO_ENCONTRADA, YA_RESUELTA,
-- INTENTO_INVALIDO, ACCION_INVALIDA, LIMITE_INVALIDO, LLAVE_CAMBIO.
-- Solo service_role. Idempotente (create or replace). Se aplica con:
-- psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <este archivo>

begin;

create or replace function public.belo_resolver_excepcion(
  p_dueno          uuid,
  p_solicitud      uuid,
  p_accion         text,
  p_tope_visto     bigint default null,
  p_cupo_visto     bigint default null,
  p_tope_nuevo     bigint default null,
  p_cupo_nuevo     bigint default null,
  p_intento_final  text default null
) returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_ref        public.solicitudes_excepcion%rowtype;
  v_sol        public.solicitudes_excepcion%rowtype;
  v_intento    public.intentos_pago%rowtype;
  v_llave      public.llaves%rowtype;
  v_estado_sol text;
  v_estado_int text;
  v_datos      jsonb;
begin
  if p_dueno is null or p_solicitud is null
     or p_accion is null or p_accion not in ('aprobar_una_vez', 'subir_limite', 'rechazar') then
    raise exception using errcode = 'P0001', message = 'ACCION_INVALIDA';
  end if;

  -- 1. La solicitud debe ser del dueño; si no, es como si no existiera.
  select * into v_ref from public.solicitudes_excepcion
  where id = p_solicitud and dueno_id = p_dueno;
  if not found then
    raise exception using errcode = 'P0001', message = 'SOLICITUD_NO_ENCONTRADA';
  end if;

  -- 2. Bloqueos en orden fijo: intento -> llave -> solicitud.
  select * into v_intento from public.intentos_pago
  where id = v_ref.intento_id and dueno_id = p_dueno and llave_id = v_ref.llave_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'SOLICITUD_NO_ENCONTRADA';
  end if;
  select * into v_llave from public.llaves
  where id = v_ref.llave_id and dueno_id = p_dueno for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'SOLICITUD_NO_ENCONTRADA';
  end if;
  select * into v_sol from public.solicitudes_excepcion
  where id = p_solicitud and dueno_id = p_dueno for update;

  -- 3. Comparar y cambiar: solo se resuelve una solicitud pendiente.
  if v_sol.estado <> 'pendiente' then
    raise exception using errcode = 'P0001', message = 'YA_RESUELTA';
  end if;
  if v_intento.estado <> 'en_excepcion' then
    raise exception using errcode = 'P0001', message = 'INTENTO_INVALIDO';
  end if;

  v_datos := jsonb_build_object(
    'accion', p_accion,
    'solicitudId', v_sol.id,
    'intentoId', v_intento.id,
    'montoCop', v_intento.monto_cop
  );

  if p_accion = 'aprobar_una_vez' then
    v_estado_sol := 'aprobada_una_vez';
    v_estado_int := 'aprobado_excepcion';

  elsif p_accion = 'rechazar' then
    v_estado_sol := 'rechazada';
    v_estado_int := 'cancelado';

  else
    -- subir_limite: solo por tope y/o cupo, con márgenes validados aquí.
    if not (v_sol.motivos_bloqueo <@ array['supera_tope', 'supera_cupo']::text[])
       or cardinality(v_sol.motivos_bloqueo) = 0 then
      raise exception using errcode = 'P0001', message = 'LIMITE_INVALIDO';
    end if;
    if p_tope_visto is null or p_cupo_visto is null or p_tope_nuevo is null or p_cupo_nuevo is null
       or p_intento_final is null or p_intento_final not in ('propuesto', 'cancelado') then
      raise exception using errcode = 'P0001', message = 'LIMITE_INVALIDO';
    end if;
    -- La llave no cambió desde que el servidor evaluó el intento.
    if v_llave.tope_pago_cop <> p_tope_visto or v_llave.cupo_cop <> p_cupo_visto then
      raise exception using errcode = 'P0001', message = 'LLAVE_CAMBIO';
    end if;
    -- Solo sube lo que motivó el bloqueo, con enteros positivos, tope <= cupo y máximo 5.000.000.
    if p_tope_nuevo < p_tope_visto or p_cupo_nuevo < p_cupo_visto
       or (p_tope_nuevo <> p_tope_visto and not ('supera_tope' = any (v_sol.motivos_bloqueo)))
       or (p_cupo_nuevo <> p_cupo_visto and not ('supera_cupo' = any (v_sol.motivos_bloqueo)))
       or (p_tope_nuevo = p_tope_visto and p_cupo_nuevo = p_cupo_visto)
       or p_tope_nuevo <= 0 or p_cupo_nuevo <= 0
       or (p_tope_nuevo <> p_tope_visto and p_tope_nuevo > 5000000)
       or (p_cupo_nuevo <> p_cupo_visto and p_cupo_nuevo > 5000000)
       or p_tope_nuevo > p_cupo_nuevo then
      raise exception using errcode = 'P0001', message = 'LIMITE_INVALIDO';
    end if;

    update public.llaves
    set tope_pago_cop = p_tope_nuevo, cupo_cop = p_cupo_nuevo
    where id = v_llave.id;

    v_estado_sol := 'limite_subido';
    v_estado_int := p_intento_final;
    v_datos := v_datos || jsonb_build_object(
      'topeAnteriorCop', p_tope_visto, 'topeNuevoCop', p_tope_nuevo,
      'cupoAnteriorCop', p_cupo_visto, 'cupoNuevoCop', p_cupo_nuevo
    );
  end if;

  update public.solicitudes_excepcion
  set estado = v_estado_sol, resuelta_en = now()
  where id = v_sol.id;
  update public.intentos_pago set estado = v_estado_int where id = v_intento.id;

  v_datos := v_datos || jsonb_build_object('estadoSolicitud', v_estado_sol, 'estadoIntento', v_estado_int);
  insert into public.auditoria (dueno_id, llave_id, actor, evento, datos)
  values (p_dueno, v_llave.id, 'dueno', 'excepcion_resuelta', v_datos);

  return jsonb_build_object('estado', v_estado_sol, 'intento_estado', v_estado_int);
end;
$$;

revoke all on function public.belo_resolver_excepcion(uuid, uuid, text, bigint, bigint, bigint, bigint, text)
  from public, anon, authenticated;
grant execute on function public.belo_resolver_excepcion(uuid, uuid, text, bigint, bigint, bigint, bigint, text)
  to service_role;

commit;
