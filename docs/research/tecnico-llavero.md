# Verificación técnica: Llavero (bot Telegram + QR Bre-B)

Fecha de verificación: 27 de noviembre de 2026. Leyenda: **[V]** leí la fuente; **[S]** solo resultado de búsqueda; **[I]** inferencia mía; **[N]** no encontrado.
Versiones de npm leídas del registro (`registry.npmjs.org/<paquete>/latest`) [V]. No se instaló ni ejecutó nada.

---

## 1. QR de Bre-B (Colombia)

**Respuesta: sí, es EMVCo Merchant-Presented (TLV) con extensiones colombianas, y la especificación es pública.** Documento: "CAMPOS QR CODE EMVCo, Estándar de industria EASPBV colombianas", versión 1.5-2026, vigente desde 06/02/2026, firmado por ACH Colombia, Banco de la República, Credibanco, Mastercard, Redeban, Servibanca, Visa, Visionamos y GOU Payments [V].
URL: https://www.achcolombia.com.co/documents/d/guest/easpbv-campos-qrcode-emvco-industria-v1-5-2026 (PDF de 12 páginas; lo leí completo).

Base: "EMV QR Code Specification for Payment Systems, Merchant-Presented Mode o Consumer-Presented Mode"; la Circular Externa 005 de 2023 de la SFC obliga a migrar a ese estándar [V].

### Campos (tabla del PDF) [V]

| Tag | Campo | Long. | Oblig. | Notas del documento |
|---|---|---|---|---|
| 00 | Payload Format Indicator | 2 | Sí | Siempre `01` |
| 01 | Point of Initiation | 2 | Sí | `11` = estático; `12` = dinámico; `11` + tag 54 > 0 = "estático híbrido" (valor no editable) |
| 26 | Multillave para pagos inmediatos (llave "alias") | - | No | Plantilla. Sub 00 GUI `CO.COM.RBM.LLA` o `CO.COM.CRB.LLA`; 01 = identificación (c.c., c.e., pasaporte, NUIP); 02 = celular; 03 = correo; 04 = alfanumérico; 05 = Merchant ID. "Para P2P de Bre-B este valor debe ser diligenciado de forma obligatoria". Se lee primero este tag; si trae llave, esa es; si no, se usa el tag 50 |
| 49 | Identificador de la red del adquirente | - | Sí | Sub 00 GUI `CO.COM.<RED>.RED`; sub 01 = 4 caracteres. Tabla 1.4: ACH `CO.COM.ACH.RED`/`ACH`; Banco de la República `CO.COM.BRC.RED`/`BRC`; Credibanco `CRB`; Mastercard `MCCA`; Redeban `RBM`; Servibanca `SVB`; Visa `VCSS`; Visionamos `VISI`; GOU `GOU` |
| 50 | Código del comercio | - | No | Sub 00 `CO.COM.RBM.CU` o `CO.COM.CRB.CU`; sub 01 = código del comercio. Coexiste con Merchant ID como llave |
| 51 | Código comercio agregador | - | No | Sub 00 `CO.COM.RBM.CA`; sub 01 = id del agrupador |
| 52 | MCC | 4 | Sí | ISO 18245, "asignado por el adquirente" |
| 53 | Moneda | 3 | Sí | ISO 4217; COP = `170` |
| 54 | Monto | hasta 13 | Sí* | Formato `1245.00` (punto decimal, dos decimales). *Si el QR es estático (11) no debe informarse y se debe permitir editar el valor |
| 55-57 | Propina / cargo | | No | 55 indicador (01/02/03); 56 valor fijo; 57 porcentaje |
| 58 | País | 2 | Sí | ISO 3166-1 alfa-2, por defecto `CO` |
| 59 | Nombre del comercio | 25 | Sí | |
| 60 | Ciudad | 15 | Sí | |
| 61 | Código postal | 10 | Sí | |
| 62 | Datos adicionales | - | No | Sub 01 factura (25), 02 celular, 03 etiqueta de tienda, 05 referencia, 07 terminal (obligatorio dentro de 62 según tabla), 08 propósito (00 compras, 02 anulaciones, 03 transferencias, 04 retiro, 05 recaudo, 06 recargas, 07 depósito), 10 NIT del comercio (20), 11 canal de origen (3 dígitos) |
| 64 | Info del comercio en otro idioma | - | No | |
| 80 | Canal | - | Sí | Sub 00 `CO.COM.RBM.CANAL`; sub 01 = IM, POS, APP, ECOMM, MPOS, ATM, CB, OFC |
| 81-85 | IVA / INC (condición, valor, base) | - | Sí (según tabla) | `CO.COM.RBM.CIVA`, `.IVA`, `.BASE`, `.CINC`, `.INC` |
| 90 | Consecutivo de transacción (QR dinámico) | - | Sí | Sub 00 `CO.COM.RED.TRXID`; sub 01 = id de transacción, 1-35 caracteres; ejemplo `CO.COM.RED.TRXID1234567890123456789`. Lo regula el Banco de la República como identificador único de operaciones iniciadas con QR |
| 91 | Campo de seguridad | - | Sí | Sub 00 `CO.COM.RBM.SEC` / `CO.COM.CRB.SEC`; sub 01 = HASH SHA-256. **No dice qué se hashea** [N] |
| 92-99 | Recaudo, recarga, cuenta origen/destino, descuento | - | No | Campos para otras transacciones |
| 63 | CRC | 4 | Sí | "Se calcula de acuerdo con la ISO/IEC 13239" |

### Implicaciones para el diseño

- Los tags 59 y 60 son los que se muestran al usuario ("Pagar $X a TIENDA, CIUDAD"). Máx. 25 y 15 caracteres, pueden venir truncados [V].
- **El MCC (tag 52) es obligatorio** en el estándar, así que "categoría solo si el QR no la trae" será casi siempre "el QR la trae". El MCC es un código de 4 dígitos, no una categoría de Llavero; hay que mapear MCC a categorías (el mapeo es nuestro) [I].
- QR estático (`01=11`, sin tag 54): el monto lo escribe la persona; hay que pedirlo por el chat. QR dinámico (`12`) o híbrido (`11` con monto): el monto viene fijo y no se debe editar [V].
- La llave del comercio llega en el tag 26 (sub 05 = Merchant ID, u otros) o en el tag 50 [V].
- Una FAQ de Banco de Bogotá dice que la única llave con QR es el MID (código de comercio); Bancolombia dice que ahora pueden ser NIT, cédula, correo o celular [S, resultados de búsqueda; no abrí esas páginas]. Para personas, el Banco de la República prevé QR propios en el segundo semestre de 2026 [S]. Hay que tratar el tag 26 como multillave.
- Límite por transacción Bre-B: 1.000 UVB = COP 12.110.000 en 2026 [S; el resumen decía "COP 12.110", casi seguro en miles, no verificado].

### No verificado

- **No encontré cadenas de QR Bre-B reales publicadas** (ni en el PDF de ACH, ni en la búsqueda). Los QR de muestra para la demo hay que construirlos nosotros con este formato y hacerlos "creíbles"; no se pueden contrastar con un QR real salvo que alguien escanee uno de un comercio real (recomendado hacerlo y guardar la cadena).
- Qué cubre el hash del tag 91 y si el QR de un comercio real lo trae siempre: [N].
- Detalles de CRC: el PDF solo cita ISO/IEC 13239. El EMVCo usa CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) calculado sobre toda la cadena hasta e incluyendo `6304` [I; estándar EMVCo general, no leído aquí].
- La guía de Redeban de marzo 2026 (`redeban.com/.../Guia del Cliente Pagos Inmediatos Marzo 2026.pdf`) aparece en búsquedas como fuente que cita el QR EMVCo, pero la URL devolvió 404 al abrirla.
- El documento técnico del Banco de la República (febrero 2026, `banrep.gov.co/.../documento-tecnico-bre-b-febrero-2026.pdf`) es un PDF comprimido que no pude leer como texto; no sé si define el QR.

### Bibliotecas npm EMVCo QR

Ninguna verificada: las páginas de npm devolvieron 403 y solo tengo resultados de búsqueda [S].
- `emvco-qr-sdk` 1.0.0 (TypeScript, modo TLV, parseo; no confirmado CRC ni generación; muy nuevo).
- `emvqr-parser` (JS, parseo y generación, tipos incluidos; CRC no confirmado).
- `emvqrcode-tools` (TypeScript, crea y parsea, soporta Pix; pocas descargas).
- `emv-qrcps`, `promptparse` (PromptPay, EMVCo) también aparecen.
- Licencia y mantenimiento: [N] para todas.

**Recomendación [I]:** escribir el parser TLV propio (unas 40 líneas: lee tag de 2 dígitos + longitud de 2 dígitos + valor, recursivo en 26, 49, 50, 51, 62, 64, 80, 90, 91) y la verificación de CRC, con pruebas. Así controlas las extensiones colombianas (que ninguna biblioteca genérica conoce) y no dependes de paquetes sin verificar. Para generar los QR de muestra, mismo código en sentido inverso más una biblioteca de imagen QR (ver punto 2 para decodificar; para dibujar el QR sirve cualquiera de `qrcode`; no la verifiqué).

---

## 2. Decodificar un QR desde una foto en Node/serverless

| Paquete | Versión | Licencia | Notas |
|---|---|---|---|
| `jsqr` | 1.4.0 | Apache-2.0 | JS puro; recibe píxeles RGBA crudos [V]. Fecha de última publicación no verificada; yo la recuerdo antigua [I] |
| `zxing-wasm` | 3.1.8 | MIT | ZXing-C++ en WebAssembly, con tipos [V]. Acepta objeto tipo `ImageData` (`data` Uint8ClampedArray RGBA, `width`, `height`) sin DOM. En Node el `.wasm` se carga de forma diferida; el README da opciones `wasmBinary`/`instantiateWasm` con `prepareZXingModule` [V] |
| `@zxing/library` | 0.23.0 | Apache-2.0 | Port TS de ZXing [V]. Estado de mantenimiento no verificado |
| `qr-scanner` | no verificado | - | Orientado a navegador [I]; no lo consulté |
| `sharp` | 0.35.5 | Apache-2.0 | Node >= 20.9; binarios precompilados linux-x64 (glibc >= 2.28) [V, sharp.pixelplumbing.com/install]. La página no menciona Vercel |
| `jimp` | 2.2.1 | MIT | Node >= 22; JS puro [V] |
| `@napi-rs/canvas` | 1.2.1 | MIT | Nativo [V]; no lo necesitas si usas sharp |

Camino JPEG a píxeles [I, patrón estándar de sharp]:
```ts
const { data, info } = await sharp(jpegBuffer)
  .rotate()                 // respeta EXIF
  .resize({ width: 1200, withoutEnlargement: true })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const code = jsQR(new Uint8ClampedArray(data), info.width, info.height);
// code?.data es la cadena EMV
```

Vercel (punto 4): memoria 2 GB por defecto en Hobby, paquete de función hasta 250 MB sin comprimir, Node 22/24/26 [V]. Compatibilidad específica de sharp en Vercel: [N] en la documentación que leí; es muy usado con Next.js en Vercel [I], pero no lo verifiqué. Prueba temprano en un despliegue de vista previa.

**Recomendación [I]:** `sharp` + `jsQR` como primera opción (cero WebAssembly, cero riesgo de empaquetado), con `zxing-wasm` como segunda pasada solo si los QR de prueba fallan (ZXing-C++ es más tolerante a fotos torcidas o borrosas). Si usas `zxing-wasm` en Next.js hay que asegurarse de que el `.wasm` quede en el empaquetado de la función (`outputFileTracingIncludes` en `next.config`; opción documentada en la página de límites de Vercel [V] para incluir archivos) y cargarlo con `wasmBinary`. Reduce la imagen a ~1200 px de ancho antes de decodificar.

---

## 3. Telegram Bot API

Fuente: https://core.telegram.org/bots/api, https://core.telegram.org/bots/faq, https://core.telegram.org/bots/features

- **Versión actual: Bot API 10.5, 22 de noviembre de 2026** [V].
- **Crear el bot:** con @BotFather (`/newbot`) se obtiene el token [I; estándar de Telegram, no lo abrí en esta sesión].
- **`setWebhook`:** `url` (HTTPS; "cadena vacía quita el webhook"); `secret_token` 1-256 caracteres, `A-Z a-z 0-9 _ -`; Telegram lo envía en la cabecera **`X-Telegram-Bot-Api-Secret-Token`**; `max_connections` por defecto 40 (1-100) [V]. Puertos 443, 80, 88, 8443; no se admiten redirecciones; el certificado debe ser válido; no se puede usar `getUpdates` mientras hay webhook [V, FAQ].
- **Reintentos:** para cualquier respuesta que no sea 2xx, Telegram "repetirá la petición y se rendirá tras un número razonable de intentos" [V]. El número exacto y el **tiempo máximo que espera tu respuesta no están documentados** [N]. Diseño: responde 200 en pocos segundos y procesa después.
- **Idempotencia:** cada update trae `update_id` entero único [I; conocimiento general, no citado en lo que leí]; guarda `update_id` (y `callback_query.id` para botones) con clave única en Supabase y descarta repetidos. Atención: el spec dice "identificador de mensaje"; `message_id` solo es único dentro de un chat, usa `update_id`.
- **Fotos:** `Message.photo` es un arreglo de `PhotoSize` (`file_id`, `file_unique_id`, `width`, `height`, `file_size` opcional) [V]. Para decodificar QR usa el último (mayor) [I]. Si el usuario manda la imagen como archivo (`document`) llega sin recompresión [I].
- **`getFile`:** "por ahora los bots pueden descargar archivos de hasta 20 MB"; se descarga en `https://api.telegram.org/file/bot<token>/<file_path>`; "el enlace es válido al menos 1 hora" [V].
- **Botones en línea:** `reply_markup: { inline_keyboard: [[{ text, callback_data }]] }`; al pulsar llega un update `callback_query` y "el bot debe responder con `answerCallbackQuery`" [V para la obligación de responder; la descripción: "enviar respuestas a callback queries"]. Límite de `callback_data` 1-64 bytes: **no pude verificar en el texto leído** [I, lo recuerdo así]; usa un id corto de la intención de pago, nunca datos del pago.
- **Enlace profundo:** `https://t.me/<bot>?start=<parametro>`; el bot recibe `/start <parametro>`; el parámetro admite `A-Z a-z 0-9 _ -`, máximo 64 caracteres [V]. Usa un token aleatorio de un solo uso (por ejemplo 32 caracteres base64url) guardado en la base de datos y asocia el `chat.id` al aceptarlo.
- **Límites de envío:** un mensaje por segundo por chat; unos 30 por segundo en envíos masivos; 20 por minuto en grupos; exceso = error 429 [V, FAQ].
- **Responder dentro de la propia respuesta del webhook** (JSON con el método) es posible pero no puedes confirmar el resultado [V, FAQ].

### Biblioteca

- `grammy` 1.48.0, MIT [V]; `telegraf` 4.16.3, MIT [V] (la versión 4.x es antigua frente a la API actual; mantenimiento no verificado [I]).
- grammY tiene adaptadores de webhook: `next-js` con firma `(request, response)` (estilo Pages Router) y `std/http` con firma `(req)` [V en el código fuente `frameworks.ts`]. Para Route Handlers del App Router, la firma web `Request`/`Response` corresponde a `std/http` [I; no lo probé]. La documentación de grammY para Vercel usa `webhookCallback(bot, "https")` en `api/` y `"std/http"` en Edge [V].
- `webhookCallback` valida el secreto con comparación en tiempo constante (401 si falta o no coincide) y tiene `timeoutMilliseconds` por defecto 10 000 ms y `onTimeout` por defecto `"throw"` [V, `webhook.ts`]. Es decir, si tu handler tarda más de 10 s, grammY lanza error, Telegram recibe no-2xx y reintenta: duplicados.
- **Recomendación [I]:** Route Handler propio en Node runtime: valida la cabecera tú mismo, inserta `update_id` en una tabla con clave única, responde 200 y haz el trabajo en `after()`. Para llamar a Telegram usa `fetch` directo o `new Api(token)` de grammY solo como cliente tipado (son ~5 métodos: `sendMessage`, `getFile`, `answerCallbackQuery`, `editMessageText`, `setWebhook`). Evita `bot.on(...)` con el middleware de grammY si quieres controlar idempotencia y tiempos.

```ts
// app/api/telegram/route.ts
import { after } from "next/server";
export const maxDuration = 60;
export async function POST(req: Request) {
  if (req.headers.get("x-telegram-bot-api-secret-token") !== process.env.TELEGRAM_WEBHOOK_SECRET)
    return new Response("unauthorized", { status: 401 });
  const update = await req.json();            // { update_id, message? , callback_query? }
  // insert update_id (unique); si ya existe -> return 200 sin procesar
  after(async () => { /* getFile, decodificar, Claude, sendMessage */ });
  return new Response("ok");
}
```

---

## 4. Vercel

Fuente: https://vercel.com/docs/functions/limitations, .../configuring-functions/duration, .../runtimes/node-js/node-js-versions, https://vercel.com/docs/environment-variables [V, páginas actualizadas ago-sep 2026].

- **Node:** 26.x (por defecto), 24.x, 22.x. Se fija en Settings o en `package.json` `engines.node` [V].
- **Duración (Fluid compute, activado por defecto):** Hobby 300 s por defecto y máximo; Pro 300 s por defecto, hasta 800 s [V]. Se configura con `export const maxDuration = N` en el route handler [V].
- **Cuerpo de la petición:** 4,5 MB por defecto (20 MiB en beta solo con plan Pro y 4 GB) [V]. El webhook de Telegram envía JSON pequeño; la foto la descargas tú desde Telegram, así que no te afecta. Respuesta: 4,5 MB.
- **Memoria:** Hobby 2 GB / 1 vCPU. Paquete de función: 250 MB sin comprimir [V].
- **Variables de entorno:** panel (Settings), `vercel env add`, `vercel env pull` para `.env.local`; 64 KB en total por despliegue; los cambios solo aplican a despliegues nuevos (hay que redesplegar); `NEXT_PUBLIC_` se incrusta en el cliente en el build [V].
- **Seguir procesando tras responder:** sí. `after()` de `next/server` está estable desde Next 15.1, funciona en Route Handlers, corre hasta el `maxDuration` de la ruta, y Vercel recomienda `after()` en lugar de `waitUntil()` si usas Next >= 15.1 [V]. Bajo el capó usa `waitUntil`. `after` se ejecuta aunque la respuesta falle [V]. Cuidado: si la función expira, las promesas se cancelan [V].
- Región por defecto `iad1` [V]. Las llamadas a Telegram, Claude y Supabase pasan por ahí.

---

## 5. Next.js

- **Estable actual: 16.4.6** (npm `next@latest`, licencia MIT, Node >= 20.9.0) [V]. Versión 16.4 publicada el 6 de octubre de 2026 [V, nextjs.org/blog]. Hay lanzamientos de seguridad mensuales (el más reciente, 3 de noviembre de 2026; también uno del 14 de octubre): usa el último parche [V].
- **Crear proyecto:** `npx create-next-app@latest my-app --yes` aplica los valores por defecto: TypeScript, Tailwind CSS, ESLint, App Router, Turbopack, alias `@/*`, `AGENTS.md` [V, https://nextjs.org/docs/app/getting-started/installation]. Los flags individuales (`--ts --tailwind --app`) **no los verifiqué** en esa página [N]. Alternativa verificada: ejecutar sin `--yes` y elegir "customize settings".
- **Sorpresa:** el menú de valores recomendados de 2026 incluye **Cache Components** ("TypeScript, ESLint, No React Compiler, Tailwind CSS, No src/ directory, App Router, Cache Components, AGENTS.md") [V]. Cache Components cambia el modelo de caché y exige `<Suspense>` para datos dinámicos [V, docs de `after`]. Para un hackathon: elige "customize settings" y responde **No** a Cache Components, salvo que quieras aprenderlo [I].
- **Route Handlers:** `params` es una `Promise` (desde 15 RC); los `GET` ya no se cachean por defecto (desde 15 RC); helper global `RouteContext<'/ruta/[id]'>`; `export const maxDuration`, `runtime = 'nodejs'` [V, nextjs.org/docs/app/api-reference/file-conventions/route].
- **Middleware:** la documentación nombra ahora "Proxy" (`file-conventions/proxy`) [V, mención en las páginas leídas]; no leí los detalles del cambio de nombre.
- `next build` ya no ejecuta el linter (desde 16) [V]. Turbopack es el empaquetador por defecto [V].
- Server Actions: no encontré cambios relevantes en lo leído [N]; no profundicé.

---

## 6. Supabase

- `@supabase/supabase-js` **2.119.2**, MIT, **engines Node >= 22.0.0** [V]. Implica fijar Node 22+ en Vercel (disponible: 22/24/26) [I].
- `@supabase/ssr` **0.12.7**, MIT, peer `@supabase/supabase-js ^2.114.0` [V].
- **Llaves (https://supabase.com/docs/guides/api/api-keys):** publicable `sb_publishable_...` (reemplaza `anon`; navegador) y secreta `sb_secret_...` (reemplaza `service_role`; solo servidor, salta RLS). No son JWT. Las antiguas `anon`/`service_role` siguen funcionando hasta que las desactives; Supabase las deprecará "a principios de 2027" [V]. Variables sugeridas: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` [V].
- **Tiempo real en el panel** (https://supabase.com/docs/guides/realtime/postgres-changes) [V]:
```ts
supabase.channel("movimientos")
  .on("postgres_changes", { event: "*", schema: "public", table: "movimientos" }, (p) => refresh())
  .subscribe();
```
  Hay que añadir la tabla a la publicación: `alter publication supabase_realtime add table movimientos;`. El rol que se suscribe necesita `SELECT` y una política RLS que lo permita, o no recibe eventos. RLS no se aplica a `DELETE`. Solo filtros con AND. Para más de ~3.000 suscriptores recomiendan Broadcast (irrelevante aquí).
- **Plan gratuito** (https://supabase.com/pricing) [V]: base de datos 500 MB; 2 proyectos activos; 50.000 MAU; 1 GB de almacenamiento; 5 GB de egreso; Realtime 200 conexiones simultáneas, 2 millones de mensajes al mes, mensaje máximo 256 KB; **"los proyectos gratuitos se pausan tras 1 semana de inactividad"**. La página de límites de Realtime dice 200 conexiones, 100 mensajes/s, 100 canales por conexión y payload de cambios de 1.024 KB [V]; hay discrepancia 256 KB frente a 1.024 KB, irrelevante para nuestros payloads.
- **Sorpresa práctica:** si el proyecto lleva una semana sin usarse se pausa; despiértalo antes de la demo y antes de grabar el video.

---

## 7. Claude API

- `@anthropic-ai/sdk` **1.14.0**, Apache-2.0; peer dependency `zod ^3.25.0 || ^4.0.0` (opcional) [V]. La versión 1.0.0 fue la primera en usar la versión de API `2026-10-21` [V]. Requiere Node 20+ [V].
- **Modelos vigentes** (https://platform.claude.com/docs/en/models/overview) [V]:

| Modelo | ID de API | Entrada / salida por MTok | Latencia relativa | Retiro no antes de |
|---|---|---|---|---|
| Claude Haiku 5.5 | `claude-haiku-5-5` | desde $0,10 / desde $0,50 | La más rápida | 7 oct 2027 |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | $2 / $10 | Rápida | 28 sep 2027 |
| Claude Opus 5.5 | `claude-opus-5-5` | $4 / $20 | Moderada | 22 sep 2027 |
| Claude Fable 5.2 | `claude-fable-5-2` | $8 / $40 | Moderada | 9 nov 2027 |

  La propia tabla describe Haiku 5.5 como "para tareas de alto volumen y sensibles a la latencia como clasificación, extracción y enrutamiento". Todos con contexto de 1M tokens.
- **Recomendación [I, a partir de las descripciones del proveedor]:** `claude-haiku-5-5` para convertir el mensaje en acción propuesta y avisar de discrepancias (clasificar/extraer); `claude-sonnet-5-5` para redactar el borrador de la solicitud de excepción con tres opciones.
- **Pensamiento:** todos usan razonamiento adaptativo; el `effort` por defecto es `high` en Sonnet 5.5 y `medium` en Haiku 5.5. Para Sonnet 5.5 la Models API informa que **no acepta `thinking: {type: "disabled"}`** (sí `between_tools`) [V]. Para latencia baja fija `effort` bajo explícitamente; no verifiqué los valores permitidos ni el caso de Haiku 5.5 [N].
- **Salida estructurada** (https://platform.claude.com/docs/en/build-with-claude/structured-outputs) [V]: estable. Parámetro `output_config: { format: { type: "json_schema", schema } }`. Ayuda nativa para Zod:
```ts
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
const Accion = z.object({ intencion: z.enum(["pagar","pedir_excepcion","otro"]), monto_cop: z.number().nullable() });
const r = await client.messages.parse({
  model: "claude-haiku-5-5", max_tokens: 300,
  messages: [{ role: "user", content: texto }],
  output_config: { format: zodOutputFormat(Accion) },
}, { timeout: 4000, maxRetries: 0 });
r.parsed_output; // tipado y validado
```
  Alternativa sin Zod: `jsonSchemaOutputFormat()` de `@anthropic-ai/sdk/helpers/json-schema`. También existe `strict: true` en herramientas.
  Limitaciones del esquema: sin `oneOf` (usa `anyOf`), sin recursión, sin `minimum`/`maximum` ni longitudes de cadena, `additionalProperties` solo `false`; los no admitidos dan 400 [V]. **La primera vez que se usa un esquema nuevo hay latencia extra por compilar la gramática (se cachea 24 h)** [V]: calienta el esquema antes de la demo.
- **Tiempos de espera:** por defecto 10 minutos y 2 reintentos; se configuran con `new Anthropic({ timeout: 20_000, maxRetries: 0 })` o por petición `{ timeout: 5000 }`; al vencer lanza `APIConnectionTimeoutError`, y como los timeouts se reintentan por defecto hay que poner `maxRetries: 0` o 1 [V, https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript]. Esto cubre el "tiempo de espera corto con plantilla de respaldo".
- Verificar que la clave nunca llega al navegador (el SDK bloquea navegadores por defecto) [V].

---

## 8. TRM USD/COP en vivo

Endpoint: `https://www.datos.gov.co/resource/32sa-8pi3.json` (API SODA de datos.gov.co).
Consulta probada hoy [V]: `...json?$limit=2&$order=vigenciadesde DESC` devolvió:
```json
[
  {"valor":"3630.89","unidad":"COP","vigenciadesde":"2026-11-26T00:00:00.000","vigenciahasta":"2026-11-27T00:00:00.000"},
  {"valor":"3592.03","unidad":"COP","vigenciadesde":"2026-11-25T00:00:00.000","vigenciahasta":"2026-11-25T00:00:00.000"}
]
```
- Campos exactos: `valor` (**cadena** con punto decimal), `unidad` (`"COP"`), `vigenciadesde`, `vigenciahasta` (texto ISO sin zona horaria) [V].
- Más reciente: `?$order=vigenciadesde DESC&$limit=1` [V]. En URL real codifica el espacio (`%20`) y `$`.
- Nota [V/I]: `vigenciahasta` puede ser igual a `vigenciadesde` (fila del 25 de noviembre) o cubrir varios días (fines de semana); no filtres por "hoy entre desde y hasta"; ordena por `vigenciadesde` descendente y toma la primera. Convierte con `Number(valor)`.
- Nombres de campo en SODA son los de arriba; no verifiqué límites de uso sin token de aplicación [N]. Guarda en caché (por ejemplo 1 hora) y ten una tasa de respaldo.

---

## Lo no encontrado (resumen)

1. Cadenas de QR Bre-B reales; contenido y alcance del hash del tag 91; documento técnico del Banco de la República (PDF ilegible) y guía de Redeban (404).
2. Licencia, mantenimiento y CRC de las bibliotecas npm de EMVCo (npm devolvió 403).
3. Fecha de última publicación de jsQR y `@zxing/library`; compatibilidad documentada de sharp con Vercel; `qr-scanner`.
4. Tiempo máximo que Telegram espera la respuesta del webhook y número de reintentos (no documentados); `callback_data` 1-64 bytes no confirmado en el texto leído; BotFather no abierto.
5. Flags individuales de `create-next-app`; cambios de Server Actions.
6. Valores permitidos de `effort` y soporte de `thinking: disabled` en Haiku 5.5.
