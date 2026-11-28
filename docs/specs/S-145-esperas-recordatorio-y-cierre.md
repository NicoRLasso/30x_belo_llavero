---
id: S-145
titulo: Esperas - recordatorio "Sigo aquí" y cierre automático cuando la persona no responde (barrido idempotente)
estado: verificado-auto   # migración aplicada el 28-nov; segunda verificación aprobada; integración contra la base real en verde; el barrido no corre hasta S-147; falta revisor de seguridad del lote
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 1
  razonamiento: 2
  total: 8
modelo: opus
estimado_min: 60
depende_de: [S-132, S-133]   # textos y flujo de propuesta y de valor ya cambiados; toca conversacion.ts (S-112). El disparador es S-147
paso_demo: ninguno del guion; protege la prueba del jurado (pagos que quedan abiertos)
---

## Objetivo

Cuando el bot espera algo de la persona (tocar Pagar, escribir el valor o escribir el motivo), mandar un recordatorio y, si sigue sin responder, cerrar: "No recibí respuesta, cancelé este pago. No se movió plata…". Este ticket construye el **barrido**: una ruta protegida que, cada vez que se llama, encuentra las esperas vencidas y actúa una sola vez por cada una. Quién la llama cada minuto lo decide S-147.

## Fuera de alcance

- El disparador programado (S-147). Sin él, el barrido se puede llamar a mano para probarlo.
- Esperas del dueño (S-146).
- Cierre automático de un intento `aprobado_excepcion`: solo recibe recordatorio (la aprobación de Camilo no se tira por tiempo).

## Comportamiento

Obligatorio para la entrega (decisión del usuario, 28-nov, `docs/decisiones.md`). Tiempos fijos: `RECORDATORIO_S = 300` (5 minutos) y `CIERRE_S = 900` (15 minutos), contados desde que se envió la propuesta o se abrió la conversación.

**Garantías del cierre** (cancela pagos sin que nadie toque nada):
- Nunca toca un intento con una **solicitud de excepción pendiente** del dueño: la selección excluye todo intento con una fila en `solicitudes_excepcion` en estado `pendiente` (`not exists`), y la conversación `esperando_motivo` de ese intento tampoco se cierra si la solicitud ya existe.
- Nunca toca un intento **ya pagado** ni en otro estado que `propuesto`: el cierre pasa por `actualizarIntento(..., ['propuesto'])`; si no actualiza, no se envía nada ni se edita nada.
- Es **idempotente**: llamarlo N veces (o N a la vez) produce como mucho un recordatorio y un cierre por espera.
- Solo corre solo cuando existe el **interruptor** de S-147 (`cron.unschedule('esperas')`) probado; mientras tanto, el barrido solo se llama a mano.

- **Migración** `supabase/migrations/20261128000700_esperas.sql` (idempotente; la aplica el orquestador): columnas `recordado_en timestamptz null` y `cerrado_por_espera_en timestamptz null` en `intentos_pago`; `recordado_en timestamptz null` y `creado_en timestamptz not null default now()` en `conversaciones` (si ya hay una columna equivalente, se usa esa); y, para S-146, `aviso_espera_en timestamptz null` en `solicitudes_excepcion`. `conversacion.ts#fijar` reinicia `recordado_en` a `null` y `creado_en` a `now()` en cada `upsert`.
- **Ruta** `POST /api/tareas/esperas`: cabecera `Authorization: Bearer <TAREAS_SECRET>` comparada en tiempo constante (variable nueva, mínimo 32 caracteres; sin ella → 503 y nada se hace); otro valor → 401. Responde `{ recordatorios, cierres }` (solo conteos). Procesa como mucho 50 esperas por llamada. `runtime = 'nodejs'`.
- **Esperas que mira** (solo de espacios no vencidos y solo si la llave sigue vinculada a ese mismo chat: `llaves.telegram_chat_id` igual al chat de la espera; si no, se cierra sin escribir a nadie):
  1. Intento `propuesto` con mensaje enviado (`telegram_message_id` no nulo).
  2. Intento `aprobado_excepcion` (solo recordatorio).
  3. Conversación `esperando_monto` o `esperando_motivo` vigente.
- **Idempotencia**: cada acción se reclama con una actualización condicional que devuelve filas (`update … set recordado_en = now() where id = … and recordado_en is null and <edad> >= RECORDATORIO_S returning`); solo quien recibe la fila envía el mensaje. Dos barridos simultáneos → un solo mensaje. El cierre de un intento usa `actualizarIntento(db, id, { estado: 'cancelado' }, ['propuesto'])` (el mismo paso que el botón Cancelar, que ya resiste la carrera con Pagar); si no actualiza (se pagó o se canceló), no se envía nada. El cierre de una conversación es `delete … returning`.
- **Textos** (`src/telegram/plantillas/esperas.ts`; montos y nombres salen de la base):
  - Recordatorio, propuesta: `Sigo aquí. Si quieres pagar $35.000 en Tienda Don Jose, toca Pagar. Si no, toca Cancelar.`
  - Recordatorio, aprobado: `Sigo aquí. Camilo ya aprobó tu pago de $186.000 en Drogueria San Rafael. Toca Pagar cuando quieras.`
  - Recordatorio, valor: `Sigo aquí. Escribe el valor que vas a pagar, por ejemplo 18500 o 18 mil.`
  - Recordatorio, motivo: `Sigo aquí. Cuéntale a Camilo para qué es el pago, o toca Enviar sin motivo.`
  - Cierre, propuesta o valor: `No recibí respuesta, cancelé este pago. No se movió plata. Cuando quieras, mándame otra vez la foto del QR.` Además se edita el mensaje original de la propuesta a `Pago cancelado por falta de respuesta. No se movió plata.` para que su botón Pagar desaparezca.
  - Cierre, motivo: `No recibí respuesta, así que no le envié la solicitud a Camilo. No se movió plata. Si la necesitas, manda otra vez la foto del QR.`
- Auditoría: `espera_recordatorio` y `espera_cierre` con `{ tipo }`, sin textos.
- Script `pnpm tareas:esperas` que llama a la ruta local o desplegada con el secreto de `.env.local` e imprime los conteos (para probar sin disparador).

## Criterios de aceptación

- [ ] Tests con reloj simulado: a los 299 s nada; a los 301 s un recordatorio; a los 899 s solo ese recordatorio; a los 901 s cierre; llamar el barrido dos veces seguidas no repite ningún mensaje.
- [ ] Test: intento con solicitud de excepción `pendiente` a los 901 s → no se cancela, no se envía nada y su conversación sigue.
- [ ] Test: intento `pagado` a los 901 s → no se toca (estado, mensaje y auditoría sin cambios).
- [ ] Test de idempotencia: 10 llamadas seguidas al barrido a los 901 s → exactamente un mensaje de cierre y una auditoría `espera_cierre`.
- [ ] Test de concurrencia (integración, se omite sin base): 5 barridos simultáneos sobre la misma espera → un recordatorio y un cierre en total.
- [ ] Test: si la persona toca Pagar entre el recordatorio y el cierre, el cierre no hace nada y no se envía mensaje.
- [ ] Test: chat desvinculado (la llave ya tiene otro chat o ninguno) → se cierra sin enviar.
- [ ] Test: `aprobado_excepcion` recibe recordatorio y nunca se cancela.
- [ ] Ruta: sin cabecera → 401; secreto incorrecto → 401; sin `TAREAS_SECRET` → 503; correcto → 200 con conteos.
- [ ] `TAREAS_SECRET` aparece en `.env.example` sin valor; ningún registro lo contiene.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/esperas src/app/api/tareas src/telegram/conversacion   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

Humano (con la migración aplicada y el secreto en Vercel): mandar el QR de Don José, no tocar nada, correr `pnpm tareas:esperas` a los 5 min 10 s (recordatorio) y a los 15 min 10 s (cierre). Para ensayar más rápido, el test con reloj simulado es la prueba; los tiempos de producción no se acortan.

## Archivos y contratos

Crear: `supabase/migrations/20261128000700_esperas.sql`, `src/esperas/barrido.ts` (+test), `src/app/api/tareas/esperas/route.ts` (+test), `src/telegram/plantillas/esperas.ts`, `scripts/tareas-esperas.ts`. Tocar: `src/telegram/conversacion.ts`, `src/datos/tipos-db.ts`, `package.json` (script), `.env.example` (nombre).
Contrato: `POST /api/tareas/esperas` con `Authorization: Bearer`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Migración, ruta nueva, bot y conversaciones |
| Ambigüedad | 1 | Tiempos ya fijados (5 y 15 min); quedan decisiones locales: columnas equivalentes existentes, cómo excluir la solicitud pendiente en la consulta, edición del mensaje original |
| Novedad | 0 | Patrones existentes (actualización condicional, ruta con secreto) |
| Riesgo | 2 | Cancela pagos, migración y un secreto nuevo |
| Verificabilidad | 1 | Tests con reloj y prueba manual |
| Razonamiento | 2 | Idempotencia, concurrencia con Pagar, varios estados |
| **Total** | **8** | Tabla 8-12 → `opus`. Riesgo 2 → `revisor-seguridad` obligatorio. Menor que 10 y estimado de 60: no se parte (regla 4) |

## Integración

S-136 entra a `main` antes que S-130 y S-132 (cambia los dobles de `src/seguridad`), y los tres antes que este ticket.

## Shadow

Revisada el 28-nov. Corregido: tiempos 5 y 15 min (decisión del usuario); el cierre nunca toca intentos con excepción pendiente ni pagados, es idempotente y solo corre solo con el interruptor de S-147.

## Historial

- 28-nov, construcción: la vigencia por defecto de `conversacion.fijar` pasa de 10 a 20 minutos (`VIGENCIA_MINUTOS`); con 10 la conversación vencía antes del cierre de los 15 y el cierre de valor y motivo nunca ocurría. Aceptado por el orquestador.
- 28-nov, construcción: la espera de un intento cuenta desde `resuelta_en` de su solicitud si es posterior a `creado_en` (subir límite y aprobado); la revinculación de la llave a otro chat se detecta con la auditoría `llave_vinculada`; en un chat desvinculado el recordatorio se marca sin enviar; la auditoría lleva `{ tipo, enviado }`.
- 28-nov, correcciones del verificador: llave `congelada` → sin recordatorio de propuesta ni de aprobado (sin reclamar la marca), el cierre a los 900 s se mantiene; espera de más de `MAX_EDAD_AVISO_S = 3600` → cierre en silencio (`enviado: false`) y nunca recordatorio, para no mandar avisos a destiempo al encender el disparador; tras borrar una conversación de motivo se relee la solicitud y, si apareció, no se avisa; presupuesto de tiempo `PRESUPUESTO_MS = 45_000` por barrido y `maxDuration = 60` en la ruta. Migración aplicada por el orquestador; integración contra la base real en verde (3 corridas).
