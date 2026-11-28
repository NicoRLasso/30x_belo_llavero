---
id: S-167
titulo: Verificación simulada (2 de 3) - canjear el enlace en el servidor y pagar UNA vez por src/pagos/confirmar.ts
estado: verificado-auto   # verificada (punta a punta local e integración real) y revisada por seguridad; falta Telegram real
agente: constructor-backend
complejidad:
  alcance: 2          # cambia el tipo del primer parámetro de confirmarPago (contrato compartido), rutas nuevas y la prueba de estructura
  ambiguedad: 1       # diseño fijado aquí; decisiones locales en el mapeo de resultados
  novedad: 0          # patrones del repo: token con hash (S-113), rutas con Zod, comparar-y-cambiar (S-145)
  riesgo: 2           # dinero y autenticación
  verificabilidad: 1  # tests de integración contra la base real deciden; el mensaje en el chat real se mira a mano
  razonamiento: 2     # concurrencia (dos aperturas a la vez), idempotencia, recotización y estados del intento
  total: 8
modelo: opus          # total 8 -> tabla 8 a 12 = opus. Regla 1 -> mínimo sonnet: cumple. Regla 2 -> revisor-seguridad obligatorio. Regla 3 no aplica (novedad 0). Regla 4: total < 10 y estimado <= 60 -> no se parte más
estimado_min: 55     # tras el shadow: sin script ni estado `procesando`; se suma la deducción antes/después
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

El diff de `confirmar.ts` se limita a **dos cosas**:

1. `confirmarPago` y sus funciones internas aceptan un origen más estrecho:
   `export type OrigenConfirmacion = Pick<ContextoBot, 'chatId' | 'llave'> & { mensaje: { message_id: number } | null }`.
   `ContextoBot` lo cumple tal cual: el manejador del botón y los tests existentes no cambian.
2. La cabecera del archivo: "solo lo importan `telegram/manejadores/callback-pago.ts` y `verificacion/canjear.ts`".

**No se cambia** el valor de retorno de `confirmarPago` (sigue `Promise<void>`) ni ninguno de sus `return`.

### Canje: `src/verificacion/canjear.ts`

`consultarEnlace(token, deps)` (solo lectura) y `confirmarEnlace(token, deps)`. Ambas validan primero el formato (`^[A-Za-z0-9_-]{43}$`), calculan `hashDeToken` y buscan la fila por hash. Nunca lanzan; nunca registran el token ni el hash.

`confirmarEnlace`:

1. Interruptor apagado → `desactivado` (no paga; volver atrás sin revertir código también apaga los enlaces ya emitidos).
2. Fila inexistente → `invalido`. `usado_en` no nulo → se mira el intento: `pagado` → `ya_pagado`; si no → `invalido`. `expira_en <= ahora` → `vencido`.
3. **Reserva atómica** (comparar y cambiar): `update verificaciones_pago set en_uso_hasta = ahora + 20 s where id = … and usado_en is null and expira_en > ahora and (en_uso_hasta is null or en_uso_hasta < ahora) returning id`. Sin fila → `error` (otra apertura está pagando; el estado `procesando` está recortado). Solo quien reserva sigue.
4. Comprobaciones de pertenencia, todas obligatorias (si alguna falla → `invalido`, sin datos, se libera la reserva):
   - el espacio de `fila.dueno_id` sigue vigente (`espacios.expira_en > ahora`);
   - la llave fresca por `fila.llave_id` es de `fila.dueno_id` y tiene `telegram_chat_id === fila.chat_id` (si el chat se movió a otro espacio o se revinculó, el enlace muere);
   - el intento (`intentoPorId(db, fila.intento_id, llave.id)`) cumple `intento.llave_id === fila.llave_id` y `intento.dueno_id === fila.dueno_id`.
5. **Foto de antes:** se guardan `estado` y `swap_id` del intento.
6. Llama a `confirmarPago({ chatId: fila.chat_id, llave, mensaje: fila.telegram_message_id ? { message_id } : null }, fila.intento_id, deps, fila.sufijo)`. Así el comprobante "Listo. Pagaste…" **reemplaza el mensaje del enlace** (el último del chat, donde la persona mira al volver) y después llega "Te quedan…", igual que hoy. Si la edición falla, `confirmar.ts` ya envía un mensaje nuevo.
7. **Foto de después:** se vuelve a leer el intento y el resultado se deduce comparando, sin tocar `confirmar.ts`:

   | Antes → después | Resultado | Fila |
   |---|---|---|
   | ya estaba `pagado` | `ya_pagado` | `usado_en`, `resultado = 'pagado'` |
   | pasó a `pagado` | `pagado` (con comercio y monto del intento) | `usado_en`, `resultado = 'pagado'` |
   | cambió `swap_id` (sigue pagable) | `recotizado` | guarda `sufijo = sufijoDeSwap(swap_id nuevo)`, libera la reserva |
   | ya estaba `cancelado` | `cancelado` | `usado_en`, `resultado = 'cancelado'` |
   | pasó a `cancelado` (reglas, llave congelada, saldo, QR ya pagado; el motivo ya llegó al chat) | `no_permitido` | `usado_en`, `resultado = 'no_permitido'` |
   | sigue igual | `error` | libera la reserva (se puede reintentar con el mismo enlace) |

   Un intento que ya estaba `cancelado` (botón Cancelar o cierre de las esperas a los 15 min) se detecta antes de llamar, con la foto de antes, y se responde `cancelado` sin llamar a `confirmarPago`.
8. Auditoría `verificacion_confirmada` con `{ intentoId, resultado }` (sin token).

**Qué ve la persona tras `recotizado`.** `confirmar.ts` recotiza y, como el origen trae el `message_id` del enlace, **el mensaje del enlace pasa a ser la recotización**: `Comercio: … / Valor: $35.000 / Actualicé la cotización (hh:mm:ss). Toca Pagar para confirmar.` con los botones Pagar (con el sufijo nuevo) y Cancelar; el botón "Confirmar que soy yo" desaparece de ese mensaje. La página, que sigue abierta, dice: `Actualicé la cotización. El valor sigue siendo $35.000. Confirma aquí otra vez (no hace falta tocar Pagar).` y el segundo toque en la página paga con el sufijo nuevo. Si en cambio la persona toca Pagar en el chat, recibe un enlace nuevo y el de la página queda reemplazado (salvo que esté en canje). Nunca se paga con una cotización nueva sin un toque explícito; el valor en pesos del intento no cambia.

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
  | { estado: 'ya_pagado' | 'vencido' | 'cancelado' | 'no_permitido' | 'invalido' | 'desactivado' | 'error' };
```

El tipo vive en `src/verificacion/contrato.ts` (sin `server-only`, para que lo importe la página).

### Prueba de estructura (`src/seguridad/estructura.test.ts`)

- `pagos/confirmar.ts` lo importan exactamente `telegram/manejadores/callback-pago.ts` y `verificacion/canjear.ts`.
- `confirmarPago(` se invoca solo desde esos dos.
- `verificacion/canjear.ts` lo importa solo `app/api/verificacion/confirmar/route.ts` y `app/api/verificacion/estado/route.ts`.
- Los módulos por donde pasa la salida del modelo siguen sin alcanzar `pagos/confirmar.ts` (ni, por tanto, `canjear.ts`).
- La única llamada a `pagos.ejecutar` sigue en `pagos/confirmar.ts`.

Recorrer el flujo sin Telegram: lo cubre la prueba de integración (que crea el enlace con `crearEnlace` de S-166 y llama a las rutas). El script `verificacion:enlace` está recortado.

## Criterios de aceptación

- [ ] `confirmar.ts`: el diff solo cambia el tipo del primer parámetro (`OrigenConfirmacion`) y la cabecera; el valor de retorno sigue `Promise<void>` y ningún `return` cambia. Los tests actuales de `src/pagos/confirmar.test.ts` pasan sin tocarlos.
- [ ] Unit: cada fila de la tabla "antes → después" tiene su test (con `confirmarPago` simulado que cambia el intento como lo haría el real), incluido "sigue igual → `error`" con la reserva liberada.
- [ ] Unit: espacio vencido, `intento.llave_id` distinto de `fila.llave_id` e `intento.dueno_id` distinto de `fila.dueno_id` → `invalido` y `confirmarPago` 0 veces.
- [ ] Unit: dos `confirmarEnlace` con la reserva tomada → el segundo responde `error` sin llamar a `confirmarPago`.
- [ ] Recotización (unit y doble de Telegram): tras `recotizado`, el mensaje del enlace se edita al texto de `recotizada(...)` con los botones Pagar (sufijo nuevo) y Cancelar; la respuesta a la página es `recotizado`; el segundo `confirmarEnlace` paga una vez.
- [ ] Unit (base falsa): token mal formado, inexistente, vencido, reemplazado y de un intento de otra llave → `invalido` / `vencido` sin datos del intento, y `confirmarPago` 0 veces.
- [ ] Unit: interruptor apagado → `desactivado` en las dos rutas y `confirmarPago` 0 veces.
- [ ] Unit: llave revinculada a otro chat después de emitir → `invalido` y 0 pagos.
- [ ] Unit: `consultarEnlace` no hace ninguna escritura (espía de `update`/`insert`/`rpc` en 0).
- [ ] **Integración contra la base real** (`S167_INTEGRACION=1`, patrón de `src/excepciones/resolver.integracion.test.ts`, Telegram simulado): 10 `confirmarEnlace` simultáneos con el mismo token → exactamente 1 fila en `belo_pagos` y 1 en `movimientos` para ese intento, 1 `pagado`, el resto `error` o `ya_pagado`; abrir otra vez después → `ya_pagado`, sin movimiento nuevo.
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
git diff main -- src/pagos/confirmar.ts               # el verificador lo lee: solo cambian el tipo `OrigenConfirmacion` y la cabecera; ningún `return`, consulta, condición ni mensaje
```

En local con `pnpm dev` y la migración aplicada:

1. `curl -s -X POST localhost:3000/api/verificacion/estado -H 'content-type: application/json' -d '{"token":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"}'` → con `VERIFICACION_SIMULADA=1`, `{"estado":"invalido"}`; con la variable vacía y el servidor reiniciado, `{"estado":"desactivado"}`.
2. `curl -s -o /dev/null -w "%{http_code}\n" -X POST localhost:3000/api/verificacion/confirmar -H 'content-type: application/json' -H 'Origin: https://otro.example' -d '{"token":"x"}'` → 403.
3. El camino feliz (listo → pagado → ya_pagado, un solo movimiento) lo decide la prueba de integración de arriba.

Después: `revisor-seguridad` (regla 2), con foco en: única entrada al pago, reserva atómica, que un token ajeno no filtre datos, cabeceras y que nada registre el token.

## Archivos y contratos

- Crear: `src/verificacion/canjear.ts`, `src/verificacion/contrato.ts`, `src/verificacion/canjear.test.ts`, `src/verificacion/canjear.integracion.test.ts`, `src/app/api/verificacion/estado/route.ts`, `src/app/api/verificacion/confirmar/route.ts` y sus tests.
- Tocar: `src/pagos/confirmar.ts` (solo el tipo de origen y la cabecera), `src/seguridad/estructura.test.ts`, `src/seguridad/bateria.test.ts` (los dos modos).
- No tocar: la lógica de `confirmar.ts`, `src/belo/**`, `src/excepciones/**`, `src/esperas/**`, migraciones existentes.
- Contrato para S-168: `src/verificacion/contrato.ts` y las dos rutas.

## Shadow

28-nov: aprobada con correcciones, aplicadas tal cual: `confirmarPago` no cambia su retorno ni sus `return` (el resultado se deduce leyendo el intento antes y después); pertenencia completa (llave, dueño, espacio vigente); qué muestra el chat tras `recotizado` y el texto de la página. Recortados: el script `verificacion:enlace` y el estado `procesando`.

## Historial

- 28-nov (decisión del usuario): con `VERIFICACION_SIMULADA=1` la cotización del gateway simulado dura 180 s (`vigenciaCotizacionMs()` en `src/belo/simulado.ts`, leída en cada cotización; apagado sigue en 40 s), y la reserva del canje pasa de 20 a 60 s (`RESERVA_S` en `canjear.ts`, igual a `maxDuration = 60` de la ruta de confirmar; reemplaza el "ahora + 20 s" del paso 3). Toca `src/belo/simulado.ts` por excepción a "No tocar `src/belo/**`".
- 28-nov (fix tras la prueba real en Telegram; solo con el interruptor encendido): un pago que vino de excepción (aprobado "esta vez" o con el límite subido) no tiene cotización (`proponer.ts` solo cotiza si está permitido y `resolver.ts` no cotiza), así que `confirmarPago` recotizaba siempre en el primer Confirmar (`swap_id === null`). Ahora, si el intento vino de excepción y nunca tuvo cotización, y tras esa primera llamada queda una cotización nueva con el MISMO estado pagable, el MISMO valor en pesos y el mismo comercio, el canje llama a `confirmarPago` una segunda vez (máximo una, misma clave de idempotencia, mismo canje reservado) con el sufijo de la cotización nueva, y el aviso "Actualicé la cotización… Toca Pagar" del chat se retiene y se descarta (solo se muestra si no hay reintento). Los pagos normales con la cotización vencida siguen pidiendo un segundo Confirmar. Sin tocar `confirmar.ts`.
