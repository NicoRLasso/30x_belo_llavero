-- S-147: disparador programado del barrido de esperas (S-145).
--
-- Cada minuto, pg_cron encola con pg_net un POST a la ruta de produccion
--   https://30x-belo-llavero.vercel.app/api/tareas/esperas
-- con la cabecera Authorization: Bearer <secreto>. El secreto se lee de Vault
-- POR NOMBRE ('tareas_secret') en cada ejecucion: su valor no esta en este
-- archivo (el repo es publico) ni en la definicion del trabajo (cron.job.command
-- solo guarda la subconsulta).
--
-- Requisito previo (paso manual, ver docs/proceso/esperas-disparador.md): el
-- secreto 'tareas_secret' existe en Vault con el MISMO valor que TAREAS_SECRET
-- en Vercel. Sin el, esta migracion falla y no deja nada instalado ni programado.
--
-- Idempotente: aplicarla de nuevo deja un solo trabajo 'esperas' (tambien es
-- la forma de volver a encenderlo tras `pnpm esperas:apagar`).
-- Apagar: select cron.unschedule('esperas');

begin;

-- 1. Guardia: primero, para que un fallo no deje extensiones a medias.
do $$
declare
  largo integer;
begin
  select length(decrypted_secret) into largo
  from vault.decrypted_secrets
  where name = 'tareas_secret';

  if not found then
    raise exception 'falta el secreto tareas_secret en Vault'
      using hint = 'Guardalo en Vault desde el editor SQL de Supabase (docs/proceso/esperas-disparador.md, paso 2) y reaplica.';
  end if;
  if largo is null or largo < 32 then
    raise exception 'el secreto tareas_secret en Vault tiene menos de 32 caracteres'
      using hint = 'Debe ser el mismo valor que TAREAS_SECRET en Vercel (32 o mas caracteres).';
  end if;
end
$$;

-- 2. Extensiones, SOLO si faltan. pg_cron con la forma de la guia de Supabase
--    (https://supabase.com/docs/guides/cron/install); crea su propio esquema `cron`.
--    pg_net crea su propio esquema `net`.
--    No se usa `create extension if not exists` suelto: aunque la extension ya
--    exista, dispara el disparador de eventos de Supabase que reconfigura los
--    permisos de `cron`, y choca con los grant de la primera pasada
--    ("dependent privileges exist"). Con las dos ya instaladas, este bloque no
--    ejecuta nada y la migracion se reduce a guardia + unschedule + schedule.
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute 'create extension pg_cron with schema pg_catalog';
    execute 'grant usage on schema cron to postgres';
    execute 'grant all privileges on all tables in schema cron to postgres';
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    execute 'create extension pg_net with schema extensions';
  end if;
end
$$;

-- 3. Un solo trabajo 'esperas': se quita el anterior si existe y se programa de nuevo.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'esperas') then
    perform cron.unschedule('esperas');
  end if;
end
$$;

select cron.schedule(
  'esperas',
  '* * * * *',
  $cmd$
  select net.http_post(
    url := 'https://30x-belo-llavero.vercel.app/api/tareas/esperas',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'tareas_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  ) as request_id;
  $cmd$
);

commit;
