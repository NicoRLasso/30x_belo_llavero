---
id: S-166
titulo: Verificación simulada (1 de 3) - Pagar manda un enlace de un solo uso en vez de pagar, con interruptor VERIFICACION_SIMULADA
estado: verificado-auto   # verificada y revisada (apta con condición C1, que va con S-167); falta la prueba de humo en celular
agente: constructor-backend
complejidad:
  alcance: 2          # migración nueva + tipo compartido `Boton` (cliente de Telegram) + manejador del botón + módulo nuevo src/verificacion
  ambiguedad: 1       # el diseño queda fijado aquí; quedan decisiones locales (nombres, orden de escrituras)
  novedad: 1          # botón con URL de la Bot API: API conocida, primer uso en este repo
  riesgo: 2           # autenticación de quien paga y compuerta del pago
  verificabilidad: 1  # los tests deciden casi todo; el botón con URL se comprueba a mano en Telegram real
  razonamiento: 2     # flujo de varios pasos (Pagar -> enlace -> página), reemplazo de enlaces e interruptor
  total: 9
modelo: opus          # total 9 -> tabla 8 a 12 = opus. Regla 1 (hay criterios en 2) -> mínimo sonnet: ya cumple. Regla 2 (riesgo 2) -> revisor-seguridad obligatorio. Regla 3 no aplica (novedad 1). Regla 4: total < 10 y estimado <= 60 -> no se parte más
estimado_min: 55     # tras el shadow: +test de referencia de teclado() y de carga sin entorno; -editar enlaces reemplazados
depende_de: []        # primera del lote; S-167 depende de esta; S-168 puede ir en paralelo
paso_demo: pasos 2 y 4 (tocar Pagar; pagar la excepción aprobada)
---

## Objetivo

Con `VERIFICACION_SIMULADA=1`, cuando la persona toca **Pagar** en el chat el bot **no paga**: le manda un mensaje con un botón que abre una página nuestra ("Confirma que eres tú"), con un enlace de un solo uso ligado a ese intento. Con el interruptor apagado (o con cualquier otro valor), el flujo es **exactamente** el de hoy. Este ticket hace la emisión del enlace y el mensaje del chat; el canje (el pago) es S-167 y la página es S-168.

Decisión del usuario (28-nov, `docs/decisiones.md`): verificación simulada en **todos** los pagos, ninguna clave en el chat. Esta serie no la reabre.

## Fuera de alcance

- Canjear el enlace y pagar (S-167). La página (S-168).
- WebAuthn o passkeys reales, inicio de sesión con Google, PIN o cualquier clave.
- Cambiar los textos de los recordatorios y cierres de las esperas (siguen siendo ciertos: el mensaje original conserva Pagar y Cancelar).
- Tocar `src/pagos/confirmar.ts`, `src/pagos/proponer.ts`, `src/excepciones/resolver.ts` o `src/esperas/barrido.ts`.
- Crear la variable en Vercel: la crea el usuario (los agentes no tocan variables de Vercel).

## Diseño

### Interruptor

- `src/verificacion/interruptor.ts`: `verificacionActiva(): boolean` devuelve `true` solo si `process.env.VERIFICACION_SIMULADA === '1'`. Se lee **en cada llamada** (no en una constante del módulo), para que los tests lo fijen con `vi.stubEnv`.
- Ningún archivo de `src/verificacion/*` lee variables de entorno ni lanza **al cargarse el módulo**: `APP_URL` y el interruptor se leen dentro de las funciones. Así, con las variables sin definir, importar `callback-pago` no cambia nada del camino de hoy.
- Apagado: `manejarCallbackPago` llama a `confirmarPago` igual que hoy, con los mismos argumentos. No se crea ningún enlace ni fila.
- `.env.example`: `# solo servidor: 1 activa la verificación simulada de quien paga (S-166 a S-168); vacía o cualquier otro valor = Pagar confirma directo. VERIFICACION_SIMULADA=`.

### Token: aleatorio y guardado con hash (no firmado)

- 32 bytes de `randomBytes` en base64url (43 caracteres). En la base solo queda `sha256(token)` en hex. El token en claro existe solo en el botón que se le manda a ese chat.
- **Por qué hash y no firma:** "un solo uso", "reemplazar el anterior" y "dejar de servir si el intento cambió" exigen estado en el servidor de todas formas; con estado, una firma no añade nada y obliga a un secreto nuevo en Vercel. Es el mismo patrón de las invitaciones (S-113, `src/vinculacion/invitaciones.ts`), ya revisado. Si alguien lee la tabla, no obtiene enlaces que sirvan.
- Vence a los **10 minutos** (`VIGENCIA_ENLACE_S = 600`): menos que el cierre de las esperas (15 min), así que un enlace nunca sobrevive al intento abierto por mucho.

### Migración `supabase/migrations/20261128000900_verificaciones.sql` (idempotente; la aplica el orquestador)

Tabla `public.verificaciones_pago`:

| Columna | Tipo | Nota |
|---|---|---|
| `id` | uuid pk default `gen_random_uuid()` | |
| `dueno_id` | uuid not null → `duenos(id)` on delete cascade | espacio |
| `llave_id` | uuid not null → `llaves(id)` on delete cascade | |
| `intento_id` | uuid not null → `intentos_pago(id)` on delete cascade | reinicio y limpieza de espacios la arrastran |
| `chat_id` | bigint not null | chat al que se mandó; S-167 exige que la llave siga en ese chat |
| `token_hash` | text not null unique, check `~ '^[0-9a-f]{64}$'` | |
| `sufijo` | text null, check `~ '^[0-9a-f]{8}$'` | cotización que mostraba el mensaje del botón tocado (`pagar:<id>:<sufijo>`); `null` si el botón no traía |
| `telegram_message_id` | bigint null | mensaje del enlace (S-167 lo edita con el comprobante) |
| `expira_en` | timestamptz not null | |
| `usado_en` | timestamptz null | uso terminal o reemplazo |
| `en_uso_hasta` | timestamptz null | reserva corta del canje (la usa S-167) |
| `resultado` | text null | `pagado`, `reemplazado`, `cancelado`… (sin datos) |
| `creado_en` | timestamptz not null default now() | |

Índice por `intento_id`. RLS activada **sin políticas** (solo `service_role`). Sin publicación de Realtime. Tipos en `src/datos/tipos-db.ts`.

### Emisión: `src/verificacion/emitir.ts`

`emitirEnlace(ctx: ContextoBot, intentoId: string, deps: DepsBot, sufijo: string | null): Promise<void>`. Nunca lanza (fallo inesperado → `MENSAJE_PAGO_FALLIDO`). **No importa `src/pagos/confirmar.ts` ni `src/belo`** y no paga.

1. Intento por id **y** por la llave del chat (`intentoPorId(db, id, ctx.llave.id)`, con `ctx.llave.telegram_chat_id === ctx.chatId`); si no → `MENSAJE_BOTON_INVALIDO`.
2. `pagado` → `MENSAJE_YA_PAGADO`; estado fuera de `propuesto` / `aprobado_excepcion` → `MENSAJE_BOTON_INVALIDO`; llave `congelada` → `mensajeLlaveCongelada(dueno)`. En esos casos no se crea fila.
3. Las filas sin usar de ese intento se marcan `usado_en = now(), resultado = 'reemplazado'`, **salvo las que tienen `en_uso_hasta > now()`** (un canje en curso): esas no se tocan. Los mensajes de los enlaces reemplazados **no se editan** (recortado; su botón lleva a "Este enlace no sirve").
4. Inserta la fila nueva (hash, sufijo, chat, `expira_en = ahora + 600 s`).
5. Envía un mensaje **nuevo** (el original de la propuesta queda igual, con Pagar y Cancelar, para que los recordatorios "toca Pagar" sigan siendo ciertos y se pueda pedir otro enlace):
   - Texto (`src/telegram/plantillas/verificacion.ts`): `Para pagar $35.000 en Tienda Don Jose, confirma que eres tú. Toca el botón: se abre una página y vuelves aquí. El enlace sirve 10 minutos y una sola vez.` (monto y comercio del intento, con `formatoCop` y `nombreComercioVisible`).
   - Botón con URL: `Confirmar que soy yo` → `${APP_URL}/verificar#${token}`. **El token va en el fragmento** (`#`), que el navegador no manda al servidor: no queda en los registros de acceso de Vercel ni en el `Referer`. En la URL no van montos, nombres, ids ni el chat.
   - Guarda el `message_id` en la fila.
6. Auditoría `verificacion_emitida` con `{ intentoId }` (nunca el token ni el hash).

`APP_URL` sin barra final; si falta o no es `https://` (salvo `http://localhost` en desarrollo) → no se emite y se responde `MENSAJE_PAGO_FALLIDO` (con el interruptor encendido nunca se paga sin la página).

### Botón con URL en el cliente de Telegram

`src/telegram/cliente.ts`: `Boton = { texto: string; datos: string } | { texto: string; url: string }`. `teclado()` serializa `{ text, url }` o `{ text, callback_data }`; la comprobación de 64 bytes se aplica **solo en la rama `datos`**; una `url` que no empieza con `https://` (o `http://localhost` fuera de producción) lanza `ErrorTelegram` sin incluir la URL en el mensaje (la URL lleva el token). Los botones existentes no cambian.

### Manejador

`src/telegram/manejadores/callback-pago.ts`: misma validación de hoy del id y del sufijo; si `verificacionActiva()` → `emitirEnlace(ctx, id, deps, sufijo ?? null)`; si no → `confirmarPago(...)` como hoy. `cancelar:` no cambia. Cubre los dos botones Pagar que existen (propuesta, recotización) y el de la excepción aprobada (`src/excepciones/resolver.ts`), porque todos usan el prefijo `pagar:`.

### Excepción aprobada

También pasa por la verificación: el que paga sigue siendo Gloria, y la aprobación de Camilo autoriza el monto, no a quien toca el botón. Coherente con "todos los pagos". No cambia nada en el resolver: su botón Pagar ya entra por este manejador.

## Criterios de aceptación

- [ ] **Prueba de humo primero (antes de escribir el resto):** un script desechable (o test manual con el bot real y el chat del usuario) manda un mensaje con un botón URL a `https://<APP_URL>/verificar#prueba123`. Se anota en "Historial", en celular (navegador dentro de Telegram) y en Telegram Desktop: (a) que el botón se ve y abre la URL; (b) si el fragmento `#prueba123` llega a la página (`location.hash`); (c) si Telegram pide confirmar la apertura del enlace; (d) en el celular, los segundos desde que llega la propuesta hasta que se tocaría Confirmar en la página (Pagar → abrir → tocar), cronometrados tres veces (dato para decidir la vigencia de la cotización; ver el plan). Si el fragmento se pierde, se cambia a ruta `/verificar/<token>` con `Cache-Control: no-store` y `Referrer-Policy: no-referrer` (cambio ya autorizado por esta spec; se anota y se avisa a S-167 y S-168).
- [ ] Con `VERIFICACION_SIMULADA` sin definir, vacía, `0`, `true` o `yes`: `pagar:<id>` y `pagar:<id>:<sufijo>` llaman a `confirmarPago` con los mismos argumentos que hoy y no tocan `verificaciones_pago` (tests con `vi.stubEnv`).
- [ ] Los casos existentes de `callback-pago.test.ts` **no se modifican**: solo se añaden casos nuevos.
- [ ] Test que importa `callback-pago` con `APP_URL` y `VERIFICACION_SIMULADA` sin definir: la importación no lanza y `confirmarPago` se llama con **exactamente** los mismos argumentos que hoy (`toHaveBeenCalledWith` con los mismos valores y el mismo número de argumentos).
- [ ] Ningún archivo de `src/verificacion/*` lee `process.env` fuera de una función (test que busca `process.env` en el nivel superior de esos archivos, o los importa con las variables sin definir sin que lancen).
- [ ] **Test de referencia de `teclado()`** en `src/telegram/cliente.test.ts`: el JSON de `reply_markup` de los teclados que existen hoy (`botonesDe` de la recotización, el menú y el de pedir permiso) es idéntico byte a byte antes y después del cambio (cadena esperada fijada en el test, tomada de `main` antes de tocar el archivo).
- [ ] Emisión con una fila del mismo intento con `en_uso_hasta > now()`: esa fila no se marca `reemplazado`.
- [ ] Con `VERIFICACION_SIMULADA=1`: `confirmarPago` y `pagos.ejecutar` se llaman 0 veces al tocar Pagar; se crea una fila con `token_hash` de 64 hex, `sufijo` igual al del botón (o `null`), `expira_en` = ahora + 600 s, y se envía un mensaje con un botón `{ text: 'Confirmar que soy yo', url }`.
- [ ] La URL cumple `^https://[^/]+/verificar#[A-Za-z0-9_-]{43}$` y `sha256` de lo que va tras `#` es el `token_hash` guardado. El texto del mensaje no contiene el token.
- [ ] Dos emisiones para el mismo intento: la primera fila queda `usado_en` no nulo y `resultado = 'reemplazado'`; solo la segunda está vigente. Mil tokens generados son distintos.
- [ ] Intento de otra llave o de otro espacio, intento `pagado`, `cancelado`, `bloqueado` o `en_excepcion`, y llave congelada: no se crea fila y se responde el mensaje que corresponde (tabla del paso 2).
- [ ] Intento `aprobado_excepcion`: se emite igual que uno `propuesto`.
- [ ] Ningún `console.*` ni registro de auditoría contiene el token, el hash ni la URL (test que espía `console.error` y `registrar`).
- [ ] `cliente.ts`: un botón con `url` se serializa sin `callback_data`; una `url` `javascript:` o `http://` pública lanza sin incluir la URL en el error.
- [ ] `src/verificacion/emitir.ts` no importa `@/pagos/confirmar` ni `@/belo` (test en `src/seguridad/estructura.test.ts`).
- [ ] `pnpm check` en verde **y** `VERIFICACION_SIMULADA=1 pnpm check` en verde (los tests que dependen del modo lo fijan ellos mismos).
- [ ] `.env.example` tiene `VERIFICACION_SIMULADA=` con su comentario y sin valor.

## Verificación

```bash
pnpm check                                   # esperado: verde
VERIFICACION_SIMULADA=1 pnpm check           # esperado: verde
pnpm test -- src/verificacion src/telegram/manejadores/callback-pago src/telegram/cliente src/seguridad   # esperado: todos pasan
grep -n "VERIFICACION_SIMULADA" .env.example # esperado: una línea, sin valor tras '='
grep -rnE "@/pagos/confirmar|@/belo" src/verificacion/emitir.ts   # esperado: sin resultados
```

Con la migración aplicada y `VERIFICACION_SIMULADA=1` en local (`pnpm dev`): `pnpm simular:update -- --start <token>`, `pnpm simular:update -- --codigo <muestra>`, `pnpm simular:update -- --callback "pagar:<intentoId>"` → en `verificaciones_pago` aparece una fila de ese intento con `usado_en` nulo, y el intento sigue `propuesto` (no se pagó). El envío al chat sintético falla en Telegram: es lo esperado.

Después: `revisor-seguridad` (regla 2), con foco en el token (entropía, hash, fragmento, que no salga en registros) y en que el interruptor apagado no cambia nada.

## Archivos y contratos

- Crear: `supabase/migrations/20261128000900_verificaciones.sql`, `src/verificacion/interruptor.ts`, `src/verificacion/tokens.ts` (`generarToken`, `hashDeToken`, `VIGENCIA_ENLACE_S`), `src/verificacion/emitir.ts`, `src/telegram/plantillas/verificacion.ts`, tests de cada uno.
- Tocar: `src/telegram/cliente.ts` (tipo `Boton`), `src/telegram/manejadores/callback-pago.ts` y su test (casos con el interruptor en los dos modos), `src/datos/tipos-db.ts`, `src/seguridad/estructura.test.ts` (solo la regla nueva de `emitir.ts`), `.env.example`.
- No tocar: `src/pagos/**`, `src/excepciones/**`, `src/esperas/**`, `src/telegram/contexto.ts`.
- Contrato para S-167: tabla `verificaciones_pago` y, en `src/verificacion/tokens.ts`, `hashDeToken` y `crearEnlace(db, { duenoId, llaveId, intentoId, chatId, sufijo, ahora }) -> Promise<{ id: string; token: string }>` (pasos 3 y 4 de la emisión: reemplaza los anteriores que no están en canje e inserta; no envía nada). La usan `emitirEnlace` y la prueba de integración de S-167.

## Tareas de coherencia (para después de las tres specs; no son de este ticket)

Las recoge el orquestador cuando el interruptor esté encendido en producción. Ver la lista en `docs/specs/01-plan-lote-3.md`, sección "Verificación simulada".

## Shadow

28-nov: aprobada con correcciones, aplicadas tal cual: test de referencia de `teclado()` y 64 bytes solo en `datos`; nada lee el entorno al cargar el módulo; los casos existentes de `callback-pago.test.ts` no se tocan; la emisión no reemplaza enlaces en canje; medir los segundos en la prueba de humo. Recortado: editar los mensajes de enlaces reemplazados.

## Historial

- 28-nov (pulido tras la prueba real en Telegram, solo con el interruptor encendido): al emitir, la propuesta pierde su teclado (`editMessageReplyMarkup`, tolerante) y el mensaje del enlace lleva "Confirmar que soy yo" + Cancelar (`cancelar:<id>`); dos toques a Pagar en menos de 5 s emiten un solo enlace (no cuenta el enlace cuyo mensaje se tocó, para la recotización); Cancelar cierra los enlaces vigentes (`cancelado`, salvo los en canje) y les quita el botón (`src/verificacion/cerrar.ts`); el recordatorio de las esperas dice "toca Confirmar que soy yo" si hay enlace vigente (`src/esperas/barrido.ts`). Supersede "el mensaje original queda igual" del paso 5. Pendiente fuera de este cambio: la página "vencido" dice "toca Pagar otra vez" (ya no existe ese botón; salida real: mandar otra vez el QR). Un test existente de `emitir.test.ts` ("dos emisiones") pasó a emitir la segunda 6 s después.
- 28-nov (tras la revisión de seguridad del pulido, solo con el interruptor encendido): el mensaje del enlace lleva dos filas, [Confirmar que soy yo] y [Pedir otro enlace] [Cancelar]; "Pedir otro enlace" es el mismo callback `pagar:<id>[:<cotización con que se emitió>]` (≤ 64 bytes) con sus mismas comprobaciones, emite un enlace nuevo en un mensaje nuevo, deja el anterior `reemplazado` y le quita el teclado (también a los mensajes de enlaces reemplazados y al propio si otro toque simultáneo lo reemplazó mientras se enviaba). `hayEnlaceRecien` solo cuenta enlaces entregados (`telegram_message_id` no nulo): un envío fallido seguido de un reintento inmediato emite de nuevo. El recordatorio de las esperas nombra "Pedir otro enlace" si el enlace entregado venció. Sin cubrir: tras una recotización el mensaje del enlace tiene Pagar y el recordatorio sigue diciendo "Confirmar que soy yo"; la página `/verificar` dice "toca Pagar" en vencido/inválido.
- 28-nov (fix tras la prueba real en Telegram contra producción, solo con el interruptor encendido): (1) doble toque EN PARALELO a Pagar daba dos mensajes de enlace porque `hayEnlaceRecien` no es atómica; ahora, justo después de `crearEnlace`, `cedeAOtroEnlace` (`tokens.ts`) relee los enlaces sin usar del intento: si el propio ya fue reemplazado, o hay otro sin usar y fuera de canje anterior según (`creado_en`, `id`), el propio queda `reemplazado` y no se envía mensaje; el más antiguo nunca cede, así que con toques simultáneos queda exactamente un enlace vigente y un mensaje (sin migración). Límite conocido: si la inserción de un toque empieza antes pero se confirma después de que el otro releyó (ventana de milisegundos dentro de la base), podrían salir dos mensajes como antes; nunca dos pagos. (2) Al reemplazar un enlace, su mensaje, además de perder el teclado como antes, pasa a "Este enlace ya no sirve. Usa el mensaje más reciente." (si editar falla, queda solo sin teclado). La propuesta solo pierde el teclado. Un test existente de `pulido.test.ts` cambió una línea: esperaba `editar` sin llamadas al pedir otro enlace.
