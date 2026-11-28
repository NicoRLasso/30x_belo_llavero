---
id: S-147
titulo: Disparador programado del barrido de esperas (cada minuto) con Supabase pg_cron + pg_net, e interruptor de emergencia
estado: verificado-auto   # migración aplicada el 28-nov; tres respuestas 200 seguidas; el secreto no aparece en el trabajo ni en las respuestas; falta ver un recordatorio real en Telegram
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 2
  riesgo: 2
  verificabilidad: 2
  razonamiento: 1
  total: 8
modelo: opus
estimado_min: 45
depende_de: [S-145]   # la ruta POST /api/tareas/esperas y TAREAS_SECRET existen y están desplegadas en producción
paso_demo: ninguno del guion; hace que S-145 y S-146 funcionen solos (obligatorio para la entrega, decisión del usuario 28-nov)
---

## Objetivo

Llamar `POST /api/tareas/esperas` (S-145) cada minuto, con el secreto, sin depender de que llegue un mensaje, y tener un interruptor de un comando para apagarlo en plena demo. Este ticket deja escrito y probado el disparador; **activarlo es un paso manual** del orquestador con autorización del usuario.

## Investigación (cerrada)

Fuente: `docs/research/disparador-programado.md` (investigador, 28-nov-2026, documentación oficial de Supabase, Vercel y Next.js). Conclusiones que usa esta spec:

- Opción elegida: **Supabase `pg_cron` + `pg_net`** (opción A). `'* * * * *'` es válido; el proyecto es Postgres 17.
- Vercel Hobby **no** permite cada minuto (Cron Jobs: una vez al día; Schedules beta: mínimo 15 min). `after()`/`waitUntil` **no sirve** para 5 y 15 minutos. Ambas descartadas.
- Comprobado en la base del proyecto (orquestador, 28-nov): `pg_cron` 1.6.4 y `pg_net` 0.20.4 **disponibles sin instalar**; `supabase_vault` 0.3.2 **instalado**.
- `net.http_post(url, body, params, headers, timeout_milliseconds)` tiene tiempo de espera por defecto de **2000 ms**: se sube a 10000.
- `pg_net` es asíncrono: `cron.job_run_details` marca `succeeded` **aunque la ruta responda 401 o 500**. La respuesta real queda en `net._http_response` (`status_code`, `timed_out`, `error_msg`), 6 h.
- `pg_net` no reintenta: si falla un minuto, el siguiente barrido recoge lo pendiente (la ruta de S-145 es idempotente).
- Riesgo conocido: mientras espera, `pg_net` deja la cabecera ya descifrada en `net.http_request_queue`, legible un instante por roles con login. Se acepta para la demo (solo datos simulados) y se anota en la guía.

## Fuera de alcance

Vercel Cron o Schedules. Barrido perezoso al llegar un mensaje (opción D; respaldo posible en otro ticket). Cambios en la ruta salvo lo que pida la verificación.

## Comportamiento

1. **Migración** `supabase/migrations/20261128000800_cron_esperas.sql` (la aplica el orquestador con `psql`, como las demás, **solo después** de los pasos manuales del usuario; no corre en `check` ni en el despliegue). Idempotente:
   - `create extension if not exists pg_cron with schema extensions;` y `create extension if not exists pg_net with schema extensions;`, la forma que da la documentación de Supabase (si `psql` por el pooler no tiene permiso, el orquestador se detiene y el usuario las activa en el panel, Database > Extensions; luego se reaplica).
   - Guardia: si no existe `vault.decrypted_secrets` con `name = 'tareas_secret'`, la migración lanza un error claro (`'falta el secreto tareas_secret en Vault'`) y **no programa nada**.
   - Si ya hay un trabajo `esperas` en `cron.job`, lo quita con `cron.unschedule('esperas')`; luego `cron.schedule('esperas', '* * * * *', $$ … $$)` con un comando que, **en cada ejecución**, lee el secreto de Vault **por nombre** y llama:
     ```sql
     select net.http_post(
       url := 'https://30x-belo-llavero.vercel.app/api/tareas/esperas',
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'tareas_secret')),
       body := '{}'::jsonb,
       timeout_milliseconds := 10000
     );
     ```
     El dominio es el estable de producción (README), no el de un despliegue. El **valor** del secreto nunca aparece en la migración ni en ningún archivo del repo (es público).
2. **La ruta valida el secreto** (lo construye S-145; aquí se comprueba): sin cabecera o con otro valor → 401; sin `TAREAS_SECRET` en Vercel → 503; correcto → 200 con conteos.
3. **Interruptor de emergencia**: `scripts/esperas-interruptor.ts` con dos scripts en `package.json`, que leen `SUPABASE_DB_URL` de `.env.local` como los demás scripts y nunca imprimen la URL ni el secreto:
   - `pnpm esperas:apagar` → `select cron.unschedule('esperas')` (si no existe, dice "ya estaba apagado" y sale con 0). Imprime "apagado".
   - `pnpm esperas:estado` → imprime si el trabajo está activo y las 3 últimas respuestas de `net._http_response` (`status_code`, `timed_out`, `created`; sin `content` ni cabeceras).
   - Volver a encender = reaplicar la migración.
   Respaldo sin script (editor SQL del panel): `select cron.unschedule('esperas');`.
4. **Guía** `docs/proceso/esperas-disparador.md`: pasos manuales del usuario (abajo), cómo aplicar, cómo comprobar con `net._http_response` (no con `job_run_details`), cómo apagar en vivo, y el riesgo de `net.http_request_queue`. Se añade el apagado a la lista previa de la demo vía S-148 ("si algo raro pasa con las esperas: `pnpm esperas:apagar`").

## Pasos manuales del usuario (en este orden)

1. Crear `TAREAS_SECRET` en Vercel (producción), mínimo 32 caracteres, y redesplegar. Mismo valor en `.env.local` para `pnpm tareas:esperas`.
2. En el editor SQL de Supabase, guardar **el mismo valor** en Vault, una sola vez: `select vault.create_secret('<valor>', 'tareas_secret', 'Secreto del barrido de esperas');`. El valor no pasa por el repo ni por el chat con los agentes.
3. Autorizar al orquestador a aplicar la migración `20261128000800_cron_esperas.sql` en producción.

## Criterios de aceptación

- [ ] La migración no contiene ningún valor de secreto: `grep -n "create_secret" supabase/migrations/20261128000800_cron_esperas.sql` no devuelve nada, y lo único concatenado a `'Bearer '` es la subconsulta a `vault.decrypted_secrets` por nombre (revisión del verificador y del revisor de seguridad).
- [ ] Sin el secreto en Vault, aplicar la migración falla con el mensaje de la guardia y `cron.job` no tiene `esperas` (se prueba en local o antes del paso 2, sin tocar producción si ya está activo).
- [ ] La migración aplicada dos veces seguidas no falla y deja **un solo** trabajo `esperas`.
- [ ] Con el trabajo activo, en 3 minutos hay 3 filas nuevas en `net._http_response` con `status_code = 200`, `timed_out = false` y `error_msg` nulo. **`cron.job_run_details` en `succeeded` no cuenta como prueba.**
- [ ] `curl -s -o /dev/null -w "%{http_code}" -X POST https://30x-belo-llavero.vercel.app/api/tareas/esperas` → `401` (sin secreto, la ruta rechaza).
- [ ] Con el trabajo activo, el recorrido de S-145 (recordatorio a los 5 min, cierre a los 15) y el aviso de S-146 ocurren sin llamar nada a mano.
- [ ] `pnpm esperas:apagar` lo apaga: `cron.job` sin `esperas` y, pasados 2 minutos, ninguna fila nueva en `net._http_response`. Correrlo otra vez sale con 0.
- [ ] El secreto no aparece en el repositorio ni en la salida de los comandos (búsqueda del valor en `git grep` y en la salida de los scripts, hecha por el orquestador sin escribir el valor en ningún archivo).
- [ ] `pnpm check` en verde (el script nuevo tipa y pasa lint).

## Verificación

Tras activar (orquestador con autorización del usuario):

```sql
select jobname, schedule, active from cron.job where jobname = 'esperas';
-- esperado: una fila, '* * * * *', true
select status_code, timed_out, error_msg, created from net._http_response order by created desc limit 3;
-- esperado: 3 filas, 200, false, null, con un minuto de separación aproximada
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://30x-belo-llavero.vercel.app/api/tareas/esperas   # esperado: 401
pnpm esperas:estado     # esperado: activo y tres 200
pnpm esperas:apagar     # esperado: "apagado"
pnpm esperas:estado     # esperado: inactivo
pnpm check; echo "exit=$?"   # esperado: exit=0
```

## Archivos y contratos

Crear: `supabase/migrations/20261128000800_cron_esperas.sql`, `scripts/esperas-interruptor.ts`, `docs/proceso/esperas-disparador.md`. Tocar: `package.json` (scripts `esperas:apagar`, `esperas:estado`).
Contrato: trabajo de `pg_cron` llamado `esperas`; secreto de Vault llamado `tareas_secret`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Una migración, un script y una guía |
| Ambigüedad | 0 | Opción, sintaxis y pasos fijados con la investigación |
| Novedad | 2 | `pg_cron`/`pg_net` sin uso previo; `pg_net` está en beta (firma puede cambiar) |
| Riesgo | 2 | Secreto en la base y tarea que cancela pagos sola |
| Verificabilidad | 2 | Integración externa (Supabase llama a Vercel) |
| Razonamiento | 1 | Depende de S-145 |
| **Total** | **8** | 1+0+2+2+2+1 = 8. Tabla 8-12 → `opus`; además regla 3 (riesgo 2 y novedad 2) → `opus`. Riesgo 2 → `revisor-seguridad` obligatorio. Menor que 10 y estimado de 45: no se parte |

## Shadow

Revisada el 28-nov. Actualizada con la investigación cerrada: se quita el bloqueo, la migración instala las extensiones y lee el secreto de Vault por nombre, tiempo de espera a 10 s, prueba sobre `net._http_response`, interruptor `pnpm esperas:apagar`.

## Historial

—
