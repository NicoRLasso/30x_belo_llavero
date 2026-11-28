-- S-145: marcas del barrido de esperas (recordatorio a los 5 min, cierre a los 15).
--
--   intentos_pago.recordado_en          cuándo se reclamó el recordatorio (una vez)
--   intentos_pago.cerrado_por_espera_en cuándo el barrido canceló el intento por falta de respuesta
--   conversaciones.recordado_en         cuándo se reclamó el recordatorio de la conversación
--   conversaciones.creado_en            inicio de la espera; `fijar` lo reinicia en cada upsert
--   solicitudes_excepcion.aviso_espera_en  para S-146 (aviso "el dueño todavía no responde")
--
-- Solo columnas nuevas que admiten null o tienen valor por defecto: el código
-- actual de main no las lee ni las escribe y sigue funcionando igual. El código
-- de S-145 SÍ las escribe (`fijar`), así que esta migración va ANTES del despliegue.
--
-- Acceso: no cambia. RLS ya está activa en las tres tablas; los privilegios son
-- de tabla (S-103), así que las columnas nuevas heredan lo mismo: el panel
-- (authenticated) puede leer las de intentos_pago y solicitudes_excepcion por
-- sus políticas de SELECT; conversaciones sigue siendo solo del servidor.
-- Nadie fuera de service_role puede escribirlas.
--
-- No programa nada: el disparador (pg_cron + pg_net) es S-147.
-- Idempotente: se puede volver a aplicar sobre una base que ya la tiene.
-- Se aplica con: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <este archivo>

begin;

alter table public.intentos_pago
  add column if not exists recordado_en timestamptz null,
  add column if not exists cerrado_por_espera_en timestamptz null;

-- Las filas que ya existan toman la hora de la migración. Las vencidas no
-- entran al barrido (solo mira conversaciones con expira_en en el futuro).
alter table public.conversaciones
  add column if not exists recordado_en timestamptz null,
  add column if not exists creado_en timestamptz not null default now();

alter table public.solicitudes_excepcion
  add column if not exists aviso_espera_en timestamptz null;

commit;

-- Que PostgREST vea las columnas nuevas sin esperar.
notify pgrst, 'reload schema';
