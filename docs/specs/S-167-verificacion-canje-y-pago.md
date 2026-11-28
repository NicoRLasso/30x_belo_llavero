---
id: S-167
titulo: Verificación simulada (2 de 3) - canjear el enlace en el servidor y pagar UNA vez por src/pagos/confirmar.ts
estado: propuesta
agente: constructor-backend
complejidad:
  alcance: 2          # cambia el contrato de confirmarPago (tipo de origen y valor de retorno), rutas nuevas y la prueba de estructura
  ambiguedad: 1       # diseño fijado aquí; decisiones locales en el mapeo de resultados
  novedad: 0          # patrones del repo: token con hash (S-113), rutas con Zod, comparar-y-cambiar (S-145)
  riesgo: 2           # dinero y autenticación
  verificabilidad: 1  # tests de integración contra la base real deciden; el mensaje en el chat real se mira a mano
  razonamiento: 2     # concurrencia (dos aperturas a la vez), idempotencia, recotización y estados del intento
  total: 8
modelo: opus          # total 8 -> tabla 8 a 12 = opus. Regla 1 -> mínimo sonnet: cumple. Regla 2 -> revisor-seguridad obligatorio. Regla 3 no aplica (novedad 0). Regla 4: total < 10 y estimado = 60 -> no se parte más
estimado_min: 60
depende_de: [S-166]   # tabla verificaciones_pago, tokens.ts e interruptor
paso_demo: pasos 2 y 4 (el pago ocurre al confirmar en la página)
---

## Objetivo

La página de S-168 consulta el estado del enlace y, al confirmar, el servidor paga ese intento **una sola vez** invocando `src/pagos/confirmar.ts` (el único punto que paga, con su idempotencia y sus reglas). La persona recibe en el chat el mismo "Listo. Pagaste $…" y "Te quedan…" de hoy, y el panel del dueño se actualiza en tiempo real como hoy, porque el pago escribe las mismas tablas.

## Fuera de alcance

- La página y su animación (S-168). La emisión del enlace (S-166).
- Límite de peticiones por IP en las rutas (el token tiene 256 bits; se recorta).
- Cualquier cambio en las reglas, la función SQL de pago, el gateway de Belo o el barrido de esperas.

## Diseño

### Cambio mínimo en `src/pagos/confirmar.ts` (no se reimplementa nada)

1. `confirmarPago` y sus funciones internas aceptan un origen más estrecho:
   `export type OrigenConfirmacion = Pick<ContextoBot, 'chatId' | 'llave'> & { mensaje: { message_id: number } | null }`.
   `ContextoBot` lo cumple tal cual: el manejador del botón y los tests existentes no cambian.
2. `confirmarPago` **devuelve** `ResultadoConfirmacion = 'pagado' | 'ya_pagado' | 'recotizado' | 'tasa_cambio' | 'no_permitido' | 'invalido' | 'fallo'` (hoy devuelve `void`). Cada `return` existente se etiqueta; no se quita ni se añade ningún paso, mensaje ni consulta. El manejador del botón ignora el valor.
3. La cabecera del archivo se actualiza: "solo lo importan `telegram/manejadores/callback-pago.ts` y `verificacion/canjear.ts`".

### Canje: `src/verificacion/canjear.ts`

`consultarEnlace(token, deps)` (solo lectura) y `confirmarEnlace(token, deps)`. Ambas validan primero el formato (`^[A-Za-z0-9_-]{43}$`), calculan `hashDeToken` y buscan la fila por hash. Nunca lanzan; nunca registran el token ni el hash.

`confirmarEnlace`:

1. Interruptor apagado → `desactivado` (no paga; volver atrás sin revertir código también apaga los enlaces ya emitidos).
2. Fila inexistente → `invalido`. `usado_en` no nulo → se mira el intento: `pagado` → `ya_pagado`; si no → `invalido`. `expira_en <= ahora` → `vencido`.
3. **Reserva atómica** (comparar y cambiar): `update verificaciones_pago set en_uso_hasta = ahora + 20 s where id = … and usado_en is null and expira_en > ahora and (en_uso_hasta is null or en_uso_hasta < ahora) returning id`. Sin fila → `procesando` (otra apertura está pagando). Solo quien reserva sigue.
4. Llave fresca por `llave_id` de la fila: debe ser del mismo `dueno_id`, tener `telegram_chat_id === fila.chat_id` (si el chat se movió a otro espacio o se revinculó, el enlace muere → `invalido`, sin datos). Intento por `intentoPorId(db, fila.intento_id, llave.id)`.
5. Llama a `confirmarPago({ chatId: fila.chat_id, llave, mensaje: fila.telegram_message_id ? { message_id } : null }, fila.intento_id, deps, fila.sufijo)`. Así el comprobante "Listo. Pagaste…" **reemplaza el mensaje del enlace** (el último del chat, donde la persona mira al volver) y después llega "Te quedan…", igual que hoy. Si la edición falla, `confirmar.ts` ya envía un mensaje nuevo.
6. Según el resultado:
   - `pagado` → `usado_en = ahora, resultado = 'pagado'`; responde `pagado` con comercio y monto del intento.
   - `ya_pagado` → igual, `ya_pagado`.
   - `recotizado` o `tasa_cambio` → el intento tiene cotización nueva. Se lee el `swap_id` fresco, se guarda `sufijo = sufijoDeSwap(swap_id)`, se libera la reserva y se responde `recotizado`: la página pide **otro toque explícito** ("Actualicé la cotización. El valor sigue siendo $35.000. Confirma otra vez."). Nunca se paga con una cotización nueva sin confirmación; el valor en pesos del intento no cambia.
   - `no_permitido` (reglas, llave congelada, saldo, QR ya pagado) → `usado_en`, `resultado = 'no_permitido'`; responde `no_permitido` (el motivo ya llegó al chat).
   - `invalido` → se mira el intento: `cancelado` (botón Cancelar o cierre de las esperas a los 15 min) → `cancelado`; otro → `invalido`. Se marca `usado_en`.
   - `fallo` → se libera la reserva; responde `error` (se puede reintentar con el mismo enlace).
7. Auditoría `verificacion_confirmada` con `{ intentoId, resultado }` (sin token).

`consultarEnlace` devuelve, sin escribir nada: `listo` (con `comercio`, `ciudad`, `montoCop`, `dueno` y `venceEn`) solo si la fila está vigente, la llave sigue en ese chat y el intento está en `propuesto` o `aprobado_excepcion`; si no, `ya_pagado`, `vencido`, `cancelado`, `invalido` o `desactivado`, **sin ningún dato del intento**. Un token de otro espacio, inventado o mal formado da `invalido` con la misma forma de respuesta.

### Rutas (públicas; el token es la autorización)

- `POST /api/verificacion/estado` → `consultarEnlace`.
- `POST /api/verificacion/confirmar` → `confirmarEnlace`.
- Cuerpo JSON `{ "token": "<43 caracteres>" }`, máximo 1 KB, validado con Zod; otro cuerpo → 400 `{ estado: 'invalido' }`. Si llega `Origin` y no coincide con `APP_URL` → 403. Solo POST. `runtime = 'nodejs'`, `dynamic = 'force-dynamic'`.
- Respuesta siempre 200 con `{ estado, ... }` para los estados del dominio (la página no distingue por código HTTP). Cabeceras: `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`.
- Contrato que consume S-168:

```ts
type RespuestaEstado =
  | { estado: 'listo'; comercio: string; ciudad: string; montoCop: number; dueno: string; venceEn: string }
  | { estado: 'ya_pagado' | 'vencido' | 'cancelado' | 'invalido' | 'desactivado' };
type RespuestaConfirmar =
  | { estado: 'pagado'; comercio: string; montoCop: number }
  | { estado: 'recotizado'; comercio: string; montoCop: number }
  | { estado: 'procesando' | 'ya_pagado' | 'vencido' | 'cancelado' | 'no_permitido' | 'invalido' | 'desactivado' | 'error' };
```

El tipo vive en `src/verificacion/contrato.ts` (sin `server-only`, para que lo importe la página).

### Prueba de estructura (`src/seguridad/estructura.test.ts`)

- `pagos/confirmar.ts` lo importan exactamente `telegram/manejadores/callback-pago.ts` y `verificacion/canjear.ts`.
- `confirmarPago(` se invoca solo desde esos dos.
- `verificacion/canjear.ts` lo importa solo `app/api/verificacion/confirmar/route.ts` y `app/api/verificacion/estado/route.ts`.
- Los módulos por donde pasa la salida del modelo siguen sin alcanzar `pagos/confirmar.ts` (ni, por tanto, `canjear.ts`).
- La única llamada a `pagos.ejecutar` sigue en `pagos/confirmar.ts`.

### Script para recorrerlo sin Telegram

`pnpm verificacion:enlace -- [--chat <id>] [--confirmar] [--url <base>]` (`scripts/verificacion-enlace.ts`): con la llave secreta de `.env.local`, busca el intento `propuesto` o `aprobado_excepcion` más reciente de la llave vinculada al chat sintético (por defecto `SIMULAR_CHAT_ID` o 990000001), emite un enlace con `src/verificacion/tokens.ts` (misma fila que S-166, sin mandar mensaje), imprime la URL **solo por la salida estándar**, llama a `/api/verificacion/estado` y, con `--confirmar`, a `/api/verificacion/confirmar`, e imprime los `estado`. No escribe el token en ningún archivo.

## Criterios de aceptación

- [ ] `confirmar.ts`: el diff solo cambia el tipo del primer parámetro, el valor de retorno (cada camino devuelve su etiqueta) y la cabecera. Los tests actuales de `src/pagos/confirmar.test.ts` pasan sin tocarlos, más uno nuevo por cada etiqueta de `ResultadoConfirmacion`.
- [ ] Unit (base falsa): token mal formado, inexistente, vencido, reemplazado y de un intento de otra llave → `invalido` / `vencido` sin datos del intento, y `confirmarPago` 0 veces.
- [ ] Unit: interruptor apagado → `desactivado` en las dos rutas y `confirmarPago` 0 veces.
- [ ] Unit: llave revinculada a otro chat después de emitir → `invalido` y 0 pagos.
- [ ] Unit: `recotizado` guarda el sufijo nuevo, libera la reserva, no paga; la segunda confirmación con el mismo enlace paga una vez.
- [ ] Unit: `consultarEnlace` no hace ninguna escritura (espía de `update`/`insert`/`rpc` en 0).
- [ ] **Integración contra la base real** (`S167_INTEGRACION=1`, patrón de `src/excepciones/resolver.integracion.test.ts`, Telegram simulado): 10 `confirmarEnlace` simultáneos con el mismo token → exactamente 1 fila en `belo_pagos` y 1 en `movimientos` para ese intento, 1 `pagado`, el resto `procesando` o `ya_pagado`; abrir otra vez después → `ya_pagado`, sin movimiento nuevo.
- [ ] Integración: intento cancelado por el barrido de esperas (`barrerEsperas` con reloj a +901 s) antes de confirmar → `cancelado`, 0 movimientos.
- [ ] Integración: intento `aprobado_excepcion` (vía `resolverExcepcion`) → el enlace paga una vez, con la excepción aplicada.
- [ ] Integración: el token del espacio A no consulta ni paga nada del espacio B (`invalido`).
- [ ] Integración: tras `pagado`, el mensaje del enlace se edita con el texto de `comprobante(...)` y se envía `mensajeCupoRestante(...)` al chat de la fila (en el doble de Telegram).
- [ ] Rutas: cuerpo de más de 1 KB → 400; `Origin` ajeno → 403; las respuestas llevan `Cache-Control: no-store` y `Referrer-Policy: no-referrer`.
- [ ] Batería de mensajes tramposos (`src/seguridad/bateria.test.ts`) en verde con el interruptor **apagado y encendido** (el test corre los casos en los dos modos con `vi.stubEnv`); con el interruptor encendido, `confirmarPago` desde el chat se llama 0 veces.
- [ ] Prueba de estructura ampliada en verde (lista de arriba).
- [ ] `pnpm check` y `VERIFICACION_SIMULADA=1 pnpm check` en verde.

## Verificación

```bash
pnpm check                                              # esperado: verde
VERIFICACION_SIMULADA=1 pnpm check                      # esperado: verde
pnpm test -- src/pagos/confirmar src/verificacion src/seguridad src/app/api/verificacion   # esperado: todos pasan
set -a; . ./.env.local; set +a; S167_INTEGRACION=1 pnpm test -- src/verificacion/canjear.integracion   # esperado: todos pasan
git diff main -- src/pagos/confirmar.ts               # el verificador lo lee: solo cambian tipos, etiquetas de `return` y la cabecera; ninguna consulta, condición ni mensaje
```

En local con `pnpm dev`, la migración aplicada y `VERIFICACION_SIMULADA=1`:

1. `pnpm simular:update -- --start <token>` y `pnpm simular:update -- --codigo <muestra-tienda>`.
2. `pnpm verificacion:enlace -- --url http://localhost:3000` → `estado: listo`.
3. `pnpm verificacion:enlace -- --url http://localhost:3000 --confirmar` → `pagado`; repetir el paso 3 con la misma URL (pegando el token en `curl`) → `ya_pagado`; en la base, un solo movimiento para ese intento.
4. Con `VERIFICACION_SIMULADA` vacía y el servidor reiniciado: `curl -s -X POST localhost:3000/api/verificacion/estado -H 'content-type: application/json' -d '{"token":"<el mismo>"}'` → `{"estado":"desactivado"}`.

Después: `revisor-seguridad` (regla 2), con foco en: única entrada al pago, reserva atómica, que un token ajeno no filtre datos, cabeceras y que nada registre el token.

## Archivos y contratos

- Crear: `src/verificacion/canjear.ts`, `src/verificacion/contrato.ts`, `src/verificacion/canjear.test.ts`, `src/verificacion/canjear.integracion.test.ts`, `src/app/api/verificacion/estado/route.ts`, `src/app/api/verificacion/confirmar/route.ts` y sus tests, `scripts/verificacion-enlace.ts`.
- Tocar: `src/pagos/confirmar.ts` (tipo de origen, retorno, cabecera), `src/pagos/confirmar.test.ts` (solo añadir), `src/seguridad/estructura.test.ts`, `src/seguridad/bateria.test.ts` (los dos modos), `package.json` (script `verificacion:enlace`).
- No tocar: la lógica de `confirmar.ts`, `src/belo/**`, `src/excepciones/**`, `src/esperas/**`, migraciones existentes.
- Contrato para S-168: `src/verificacion/contrato.ts` y las dos rutas.

## Shadow

Pendiente.

## Historial

—
