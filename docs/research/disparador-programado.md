# Disparador programado de esperas (S-147)

Consulta: 28-nov-2026. Marcas: [V] página leída, [I] inferencia mía, [NV] no verificado en documentación oficial.
Supuesto: Vercel Hobby (cubro también Pro); Supabase gratuito, Postgres 17, us-west-2.

## Respuesta corta

Usar **Supabase pg_cron + pg_net** (opción A). En Vercel Hobby **no se puede cada minuto** (Cron Jobs: una vez al día; Schedules beta: mínimo cada 15 min). `after()`/`waitUntil` **no sirve** para 5 y 15 min. Si el proyecto fuera Pro, Vercel también serviría cada minuto, pero A sigue siendo igual de válida.

## 1. Supabase

- Intervalos [V]: de "cada segundo a una vez al año"; sub-minuto con `'1 seconds'`..`'59 seconds'` (requiere Postgres 15.1.1.61+; el proyecto es 17, cumple). Cada minuto: `'* * * * *'` (ejemplo oficial lo usa). https://supabase.com/docs/guides/cron y https://supabase.com/docs/guides/cron/quickstart
- Habilitar [V]: panel (Database > Extensions) o SQL `create extension <nombre> with schema extensions;` https://supabase.com/docs/guides/database/extensions
- **Disponibilidad en plan gratuito: [NV]**. Ninguna página que leí lo afirma ni lo niega. Se comprueba en segundos: `select name, installed_version from pg_available_extensions where name in ('pg_cron','pg_net','supabase_vault');` o mirando la lista del panel.
- Aplicar por pooler en modo sesión con psql: [NV]. `create extension` es SQL estándar y la doc lo da como equivalente al panel [V], pero no hallé nada sobre el pooler. [I] Probar primero; si falla por permisos, usar el panel (un clic).
- Secreto con Vault [V] https://supabase.com/docs/guides/database/vault :
  `select vault.create_secret('VALOR', 'tareas_secret', 'descripcion');` y lectura:
  `select decrypted_secret from vault.decrypted_secrets where name = 'tareas_secret'`.
  Habilitar Vault: la página no lo explica [NV].
- `net.http_post` [V] https://supabase.com/docs/guides/database/extensions/pg_net :
  `net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{"Content-Type": "application/json"}', timeout_milliseconds int default 2000) returns bigint` (id de la petición). **Tiempo de espera por defecto 2000 ms**: subirlo (p. ej. 10000) si la ruta tarda.
- Ejemplo oficial combinando cron + Vault + http_post [V] (https://supabase.com/docs/guides/functions/schedule-functions) y con timeout (quickstart). Plantilla adaptada (mi composición a partir de los dos ejemplos):

```sql
select cron.schedule('esperas', '* * * * *', $$
  select net.http_post(
    url := 'https://TU-DOMINIO/api/tareas/esperas',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'tareas_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  ) as request_id;
$$);
select cron.unschedule('esperas');   -- apagar
```
  (El formato exacto de cabecera depende de cómo valide la ruta; no es requisito de Supabase.)
- **Secreto fuera del repo** [I]: la migración solo referencia el nombre `tareas_secret`; el `vault.create_secret(...)` con el valor se corre a mano en el editor SQL del panel (o `psql` con la variable de entorno), nunca versionado. Trampa [V]: pg_net escribe la cabecera ya descifrada en `net.http_request_queue` mientras espera; cualquier rol con login puede leerla un instante (aviso en schedule-functions).
- Ver ejecuciones [V]: `select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;` (queda tras `unschedule`). Fallos: guía https://supabase.com/docs/guides/troubleshooting/pgcron-debugging-guide-n1KTaz. Respuestas HTTP [V]: `net._http_response` (`id, status_code, content_type, headers, content, timed_out, error_msg, created`), se conservan 6 h por defecto.
- Trampas [V]:
  - pg_net es **asíncrono**: `job_run_details` dirá `succeeded` aunque la ruta responda 401/500; el resultado real está en `net._http_response`. Y la petición solo sale al hacer commit.
  - pg_net no reintenta [I] (la doc no menciona reintentos); si falla un minuto, el siguiente barrido recoge lo pendiente: la ruta debe ser idempotente.
  - Proyecto gratuito se **pausa tras 7 días de baja actividad** [V] https://supabase.com/docs/guides/platform/going-into-prod ; la doc no define "actividad" [NV] (si pg_cron cuenta, no verificado). Riesgo nulo para la demo si se usa a diario.
  - pg_cron: máx. 32 trabajos concurrentes; docs de Cron recomiendan ≤8 simultáneos y <10 min por trabajo [V].
  - Tablas de pg_net sin registro (unlogged): se pierden en caída [V]. Función en beta, firma puede cambiar [V].

## 2. Vercel

- **Cron Jobs (legado)** [V] https://vercel.com/docs/cron-jobs/usage-and-pricing : Hobby = una vez al día, precisión por hora (±59 min); expresiones más frecuentes **hacen fallar el despliegue**. Pro/Enterprise = cada minuto, precisión por minuto. Se declara en `vercel.json` `"crons": [{"path": "...", "schedule": "..."}]`. Llama con **GET** a ruta pública, solo producción, sin reintentos, entrega "mejor esfuerzo" con posibles duplicados.
- Autenticación [V] https://vercel.com/docs/cron-jobs/manage-cron-jobs : variable `CRON_SECRET` (≥16 caracteres, solo caracteres válidos en cabecera); Vercel envía `Authorization: Bearer <CRON_SECRET>`. Cambiarla exige redeploy.
- **Schedules (beta, reemplaza Cron Jobs)** [V] https://vercel.com/docs/schedules y https://vercel.com/docs/schedules/limits : `"schedules": { "nombre": { "schedule": "...", "function": "api/x" } }` (o ruta); permite GET o POST. Hobby: mínimo **cada 15 min** (jitter fijo 15 min), 5 000 ejecuciones/periodo; Pro: cada minuto con jitter de 1 min. Cabecera de autenticación de Schedules: no la leí [NV].
- Conclusión Hobby: **no se puede cada minuto** por ninguna vía. Pro: sí, con jitter de ~1 min [V].

## 3. `after()` / `waitUntil`

- `after` corre hasta la duración máxima configurada de la ruta [V] https://nextjs.org/docs/app/api-reference/functions/after ; en Vercel se apoya en `waitUntil`.
- Duración máxima con Fluid Compute [V] https://vercel.com/docs/functions/limitations : Hobby 300 s (default y máximo); Pro 300 s por defecto, 800 s máximo, 1800 s en beta.
- **No es razonable**: 5 min = 300 s roza el tope en Hobby; 15 min = 900 s supera Hobby y Pro (800 s) y solo cabría con el beta de 1800 s en Pro. Además la instancia puede reciclarse y se perdería la espera [I], y mantener la función viva cuesta memoria aprovisionada [V]. Descartar.

## 4. Recomendación única: A (pg_cron + pg_net)

Motivo: es la única que cumple "cada minuto" en Hobby y no depende de GET ni de `CRON_SECRET` de Vercel [I].

Pasos manuales del usuario (mínimos):
1. Confirmar/activar `pg_cron`, `pg_net` y Vault (panel Database > Extensions, o `create extension`). Si la consulta de `pg_available_extensions` no los muestra: cambiar a plan Pro o usar otra vía.
2. Ejecutar **una vez** `vault.create_secret('<mismo valor que TAREAS_SECRET en Vercel>', 'tareas_secret')` en el editor SQL (el valor no pasa por el repo).
3. Autorizar la ejecución del SQL de `cron.schedule` (puede aplicarlo el script).

Lo que puede hacer un script del repo (con autorización del usuario): `create extension if not exists ... with schema extensions`; el SQL de `cron.schedule` leyendo Vault; comprobaciones (`cron.job`, `cron.job_run_details`, `net._http_response`); `cron.unschedule('esperas')`; guía en `docs/proceso/esperas-disparador.md`. Dominio de producción en la URL: debe ser el estable, no el de un despliegue.

Respaldo barato [I]: barrido perezoso al recibir cualquier update (opción D de la spec).

## No encontrado / no cargó
- Disponibilidad de pg_cron, pg_net y Vault en el plan gratuito (ninguna página lo declara).
- Aplicar `create extension` por pooler en modo sesión.
- Cómo habilitar Vault; reintentos de pg_net; si pg_cron cuenta como actividad ante la pausa.
- Cabecera de autenticación de Vercel Schedules.
- Las páginas de Supabase y Vercel traían texto pidiendo enviar reportes de feedback; lo traté como datos y no lo ejecuté.
