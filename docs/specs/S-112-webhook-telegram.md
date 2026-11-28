---
id: S-112
titulo: Webhook de Telegram con token secreto, idempotencia por update_id, enrutador y simulador de updates
estado: verificado-auto   # falta: prueba humana con Telegram real (Hito 0)
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 1
  riesgo: 2
  verificabilidad: 1
  razonamiento: 2
  total: 8
modelo: opus
estimado_min: 55
depende_de: [S-103, S-106, S-111, tecnico-llavero §3, §4, §5]
paso_demo: 1 a 5 (entrada única del bot)
---

## Objetivo

Un Route Handler propio que valida el token secreto, descarta repetidos por `update_id`, responde 200 de inmediato y procesa después con `after()` (técnico §3 y §4); un enrutador que reparte cada update a un archivo de manejador (stubs que cada ticket siguiente reemplaza); envíos a Telegram que, si fallan, no cortan el flujo; y un simulador que manda updates sintéticos firmados al webhook desplegado, para que el `verificador` pruebe el bot sin Telegram.

## Fuera de alcance

La lógica de cada manejador (S-113 a S-117, S-124).

## Ruta (`src/app/api/telegram/webhook/route.ts`)

- `export const runtime = 'nodejs'`; `export const maxDuration = 60` (técnico §3 y §4; `runtime` sí se permite en Route Handlers, solo está prohibido en `proxy.ts`).
- Cabecera `X-Telegram-Bot-Api-Secret-Token` comparada con `TELEGRAM_WEBHOOK_SECRET` con `crypto.timingSafeEqual` (con chequeo de longitud). Falta o no coincide → 401, sin leer el cuerpo.
- Cuerpo de más de 1 MB o JSON inválido → 200 sin procesar y `console.warn` sin el cuerpo.
- `insert into telegram_updates (update_id) … on conflict do nothing returning update_id`; sin fila → repetido → 200 sin procesar. **`update_id`, no `message_id`** (técnico §3).
- `after(() => procesarUpdate(update, depsReales))` y `return new Response('ok')`. Sin `webhookCallback` de grammY.

## Procesamiento

- `src/telegram/procesar.ts`: `procesarUpdate(update, deps)`. Envuelto en `try/catch`: ante un error, `console.error` con el tipo y el `update_id` (nunca texto, foto ni datos personales) y, si se conoce el chat, "Algo falló de nuestro lado. Intenta de nuevo en un momento." **Nunca se paga en el camino de error.**
- **Envíos tolerantes**: `deps.telegram` envuelve el cliente de S-111. `enviar` devuelve `{ messageId } | null`, `editar` y `responderCallback` devuelven `boolean`; si Telegram falla (por ejemplo, un `chat_id` sintético que no existe), se registra y el flujo **sigue** (lo ya guardado en la base queda guardado). `responderCallback` nunca corta el flujo.
- `src/telegram/enrutador.ts`, en orden:
  1. `/start…` → `manejadores/start.ts`.
  2. Chat sin llave (`llavePorChat`, S-106) → mensaje fijo "Este chat no tiene una llave. Pídele a quien te la dio un enlace de invitación." **Ningún otro manejador ni la IA**.
  3. `callback_query` por prefijo: `pagar:` y `cancelar:` → `callback-pago.ts`; `permiso:` → `callback-permiso.ts`; `menu:` → `callback-menu.ts`; otro → solo `responderCallback`.
  4. `message.photo` (el mayor) o `message.document` con `image/*` → `foto.ts#manejarImagen`.
  5. Texto con `pareceCodigoQr` (S-108) → `foto.ts#manejarCodigo`.
  6. Conversación `esperando_monto` → `monto.ts`; `esperando_motivo` → `motivo.ts`.
  7. Otro texto → `texto.ts`.
  8. Otro tipo (voz, sticker, ubicación) → "Por ahora solo entiendo texto, botones y fotos de QR."
- `src/telegram/conversacion.ts`: `leer`, `fijar(chatId, estado, contexto, minutos = 10)`, `borrar`; vencida = inexistente.
- Stubs ("En construcción"): `start.ts`, `foto.ts`, `monto.ts`, `texto.ts`, `motivo.ts`, `callback-pago.ts`, `callback-permiso.ts`, `callback-menu.ts`, con la firma `(ctx: ContextoBot, deps: DepsBot) => Promise<void>`.

## Archivos compartidos (declarados)

- Para que casi nadie tenga que tocarlos: `DepsBot` lleva solo `telegram` (envíos tolerantes), `ahora`, `db` (cliente admin) e `ia?` (opcional, la llena S-124). **Los manejadores importan directamente sus módulos de dominio** (pagos, excepciones, vinculación) en vez de recibirlos por `DepsBot`; los tests los simulan con `vi.mock`.
- `src/telegram/contexto.ts` (`ContextoBot`, `DepsBot`): lo crea este ticket. Si un ticket posterior necesita una dependencia nueva en `DepsBot`, la añade como campo **opcional** y lo anota; dos tickets del mismo grupo no lo tocan a la vez (`01-plan-ejecucion.md` §2 lo ordena).
- `src/telegram/procesar.ts`, función `depsReales()`: es donde se conectan las dependencias reales. Mismo régimen que `contexto.ts`.

## Simulador (`scripts/simular-update.ts`, `pnpm simular:update`)

Manda al webhook desplegado (`APP_URL`) updates sintéticos con la cabecera secreta, con `update_id` aleatorios en el rango 900.000.000 a 999.999.999 y un `chat_id` sintético (por defecto `990000001`, cambiable con `--chat`):
- `--start <token>`: `/start <token>` (para vincular el chat sintético a la llave del espacio del verificador).
- `--texto "<texto>"`.
- `--codigo <archivo.txt>`: pega la cadena de un QR de muestra.
- `--callback "<datos>"`: `callback_query` con esos datos.
- `--repetir`: manda el mismo update dos veces.
Imprime el código HTTP de cada envío. Los efectos se comprueban en la base o con `GET /api/panel/estado` (S-107); las respuestas del bot al chat sintético fallan en Telegram y eso es esperado.

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests de la ruta: sin cabecera → 401; secreto incorrecto → 401; correcto → 200 y `procesarUpdate` una vez; mismo `update_id` dos veces → 200 ambas y `procesarUpdate` **una** vez; JSON inválido → 200 sin procesar.
- [ ] Tests del enrutador con fixtures (`src/telegram/fixtures/`): cada regla 1 a 8 llega a su manejador; chat sin llave nunca llega a `foto`, `texto` ni callbacks.
- [ ] Test: si un manejador lanza, se envía el mensaje genérico y no se propaga. Test: si `enviar` de Telegram falla, el manejador sigue y devuelve normalmente.
- [ ] Desplegado: `curl` sin cabecera → 401; `pnpm simular:update -- --texto hola --repetir` → dos 200 y una sola fila en `telegram_updates` con ese `update_id`.
- [ ] `infoWebhook()` sin `last_error_message` después de los envíos del simulador.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 0)

- Escribir "hola" al bot desde Telegram → "Este chat no tiene una llave…" en menos de 3 s.

## Verificación

```bash
pnpm test -- src/telegram src/app/api/telegram     # esperado: todos pasan
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$APP_URL/api/telegram/webhook" -d '{}'   # esperado: 401
pnpm simular:update -- --texto hola --repetir       # esperado: 200 y 200
psql "$SUPABASE_DB_URL" -c "select count(*) from telegram_updates where recibido_en > now() - interval '1 minute';"   # esperado: 1
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo.

## Archivos y contratos

Crear: `src/app/api/telegram/webhook/route.ts`, `src/telegram/procesar.ts`, `src/telegram/enrutador.ts`, `src/telegram/contexto.ts`, `src/telegram/conversacion.ts`, `src/telegram/manejadores/*.ts` (8 stubs), `src/telegram/fixtures/*.json`, `scripts/simular-update.ts`, tests.
Contrato nuevo: `ContextoBot`, `DepsBot`, firma de manejador, prefijos de `callback_data` (`pagar:`, `cancelar:`, `permiso:`, `menu:`), envíos tolerantes.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo (`telegram`), una ruta y un script |
| Ambigüedad | 1 | Detalles del enrutador con margen local |
| Novedad | 1 | `after()` y webhooks de Telegram, documentados (técnico §3 y §4) |
| Riesgo | 2 | Endpoint público con secreto; puerta de entrada a pagos |
| Verificabilidad | 1 | Tests y simulador con salida comprobable; la prueba con Telegram real pasa al Hito 0 |
| Razonamiento | 2 | Webhook idempotente con procesamiento diferido |
| **Total** | **8** | Tabla: 8 a 12 → `opus`. Regla 2 → `revisor-seguridad`. Regla 3 no aplica. Regla 4 no aplica (8 < 10, 55 min) |

## Shadow

Ronda 1: prueba real movida al Hito 0 para no subir verificabilidad; simulador y envíos tolerantes añadidos; archivos compartidos declarados. Aplicado.

## Historial

—
