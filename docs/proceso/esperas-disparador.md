# Disparador de esperas (S-147): operación

Cada minuto, `pg_cron` (en Supabase) encola con `pg_net` un `POST https://30x-belo-llavero.vercel.app/api/tareas/esperas` con `Authorization: Bearer <secreto>`. El secreto se lee de Vault por nombre (`tareas_secret`) en cada ejecución; su valor no está en el repo. La ruta (S-145) manda los recordatorios a los 5 min y cierra a los 15.

Migración: `supabase/migrations/20261128000800_cron_esperas.sql`. Trabajo: `esperas`. Secreto en Vault: `tareas_secret`.

## Pasos manuales del usuario (en este orden)

1. **Vercel.** Crear `TAREAS_SECRET` en el entorno de producción con un valor de **32 caracteres o más** (por ejemplo, salida de `openssl rand -hex 32`) y **redesplegar** (la variable no se aplica al despliegue actual). Mismo valor en `.env.local` si se quiere usar `pnpm tareas:esperas`.
2. **Supabase, editor SQL del panel.** Guardar **el mismo valor** en Vault, una sola vez:
   ```sql
   select vault.create_secret('<valor>', 'tareas_secret', 'Secreto del barrido de esperas');
   ```
   El valor no pasa por el repo ni por el chat con los agentes. Si ya existía y hay que cambiarlo: `select vault.update_secret((select id from vault.secrets where name = 'tareas_secret'), '<valor nuevo>');` (y cambiar también Vercel y redesplegar).
   **Obligatorio después:** borrar esa consulta del historial del editor SQL de Supabase (y cualquier pestaña o consulta guardada que la contenga). El editor guarda las consultas ejecutadas, con el valor en claro.
3. **Avisar al orquestador** para que aplique la migración en producción (paso siguiente).

**Orden que funcionó en producción (28-nov):** `TAREAS_SECRET` en Vercel + redespliegue → comprobar que `curl -X POST …/api/tareas/esperas` sin cabecera da `401` (ya no `503`) → secreto en Vault → borrar la consulta del historial → migración → tres respuestas `200` seguidas en `pnpm esperas:estado`.

## Aplicar (orquestador, con autorización)

```bash
psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 -f supabase/migrations/20261128000800_cron_esperas.sql
# o, lo mismo: pnpm esperas:encender
```

- Sin el secreto en Vault falla con `falta el secreto tareas_secret en Vault` y no deja nada (todo va en una transacción; la guardia corre antes de instalar extensiones).
- Con un secreto de menos de 32 caracteres falla igual, con otro mensaje.
- Si `create extension` falla por permisos a través del pooler: el usuario activa `pg_cron` y `pg_net` en el panel (Database > Extensions) y se reaplica.
- Aplicarla otra vez deja **un solo** trabajo `esperas`. Es también la forma de volver a encender.
- Las extensiones se instalan **solo si faltan** (bloque `do` que mira `pg_extension`). No se usa `create extension if not exists` suelto: aunque la extensión ya exista, dispara el disparador de eventos de Supabase que reconfigura los permisos de `cron`, y en la segunda pasada chocaba con los `grant` de la primera (`ERROR: dependent privileges exist`; la transacción se revertía sin daño). Con las dos instaladas, reaplicar solo corre la guardia del secreto, `unschedule` y `schedule`.

## Comprobar que funciona

**No** sirve `cron.job_run_details`: marca `succeeded` aunque la ruta responda 401 o 500 (pg_net es asíncrono). La prueba es la respuesta real:

```bash
pnpm esperas:estado
```

Muestra si el trabajo está activo, las 3 últimas respuestas de `net._http_response` (código, si expiró, error, fecha; nunca cabeceras ni cuerpo) y las 3 últimas ejecuciones de pg_cron. Esperado tras 3 minutos: `ACTIVO (* * * * *)` y tres `200 ok`. Lecturas:

| Código | Qué significa |
|--------|---------------|
| 200 | Bien |
| 401 | El valor de Vault y el de Vercel no coinciden |
| 503 | `TAREAS_SECRET` no está en Vercel, o tiene menos de 32 caracteres, o no se redesplegó |
| 500 | Error de la ruta; mirar registros de Vercel |
| expiró | La ruta tardó más de 10 s |

En SQL (editor del panel), lo mismo:

```sql
select jobname, schedule, active from cron.job where jobname = 'esperas';
select status_code, timed_out, error_msg, created from net._http_response order by created desc limit 3;
```

Y que la ruta rechaza sin secreto: `curl -s -o /dev/null -w "%{http_code}\n" -X POST https://30x-belo-llavero.vercel.app/api/tareas/esperas` → `401`.

## Apagar en vivo (antes o durante la demo)

```bash
pnpm esperas:apagar     # "apagado"; si no estaba, "ya estaba apagado" (sale con 0)
pnpm esperas:estado     # INACTIVO; pasados 2 min, ninguna respuesta nueva
```

Respaldo sin script (editor SQL de Supabase):

```sql
select cron.unschedule('esperas');
```

Volver a encender: `pnpm esperas:encender` (reaplica la migración).

## Cómo se conecta el interruptor

`scripts/esperas-interruptor.ts` usa `psql` (ya instalado y usado para las migraciones) con `SUPABASE_DB_URL`. Los scripts de `package.json` cargan `.env.local` con el shell (`set -a; . ./.env.local; set +a`), igual que al aplicar migraciones, y no con `--env-file` de Node: el lector de Node no interpreta todos los valores igual que el shell y puede cortar la cadena de conexión. La cadena va tal cual a `psql -d` (como en `psql "$SUPABASE_DB_URL"`), nunca se imprime, y toda salida o error pasa por un filtro que oculta la cadena, su contraseña y `TAREAS_SECRET`. No se usa el cliente de servicio: exigiría exponer funciones de `cron` por la API de datos.

## Riesgos conocidos (aceptados para la demo, solo datos simulados)

- **Cola de pg_net.** Mientras una petición espera, `net.http_request_queue` guarda la cabecera ya descifrada (con el secreto). Un rol con acceso a esa tabla puede leerla un instante.
- **Permisos de `net` para `anon` y `authenticated`.** Tras aplicar, `anon` y `authenticated` conservan `USAGE` sobre el esquema `net` y `SELECT`/`EXECUTE` por los permisos por defecto de la extensión. Los esquemas `net` y `cron` **no** están expuestos por la API de datos (comprobado: la API responde `406`), así que hoy no son alcanzables desde fuera; el riesgo queda para quien tenga una conexión SQL con esos roles. Endurecimiento opcional, **probar antes** (fuera de la demo, y comprobar después que el trabajo sigue dando `200`):
  ```sql
  revoke usage on schema net from anon, authenticated;
  ```
- **Vault.** `vault.decrypted_secrets` la puede leer el rol `postgres` (y quien tenga `SUPABASE_DB_URL` o acceso al panel). El trabajo corre como `postgres`.
- **Sin reintentos.** Si una llamada falla, la del minuto siguiente recoge lo pendiente (la ruta es idempotente).
- **Pausa del proyecto.** Supabase gratuito pausa proyectos tras 7 días de poca actividad; con el proyecto pausado no hay barrido. No está documentado si pg_cron cuenta como actividad.
- **Limpieza.** `net._http_response` se borra sola a las 6 h. `cron.job_run_details` crece una fila por minuto (~1440 al día) y pg_cron no la limpia solo; tras la demo: `delete from cron.job_run_details where end_time < now() - interval '1 day';`.
- **Si el secreto desaparece de Vault**, la subconsulta da nulo: la llamada falla o sale sin secreto y la ruta responde 401 (se ve en `pnpm esperas:estado` o en `cron.job_run_details`). No se ha probado cuál de los dos ocurre.
- **Formato del secreto.** Usar solo caracteres válidos en una cabecera HTTP (la salida hexadecimal de `openssl rand -hex 32` sirve).
