---
id: S-111
titulo: Despliegue en Vercel, cliente de Telegram y webhook registrado
estado: verificado-auto   # falta: comprobar el despliegue, registrar el webhook y las pruebas humanas del Hito 0
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 1
  riesgo: 2
  verificabilidad: 2
  razonamiento: 1
  total: 7
modelo: sonnet
estimado_min: 45
depende_de: [S-101, tecnico-llavero §3, §4]
paso_demo: todos (la demo corre en la URL desplegada) y 1 a 5 (todo lo que dice el bot pasa por aquí)
---

## Objetivo

Tres cosas que juntas dan el primer "el bot vive en internet": (1) cada push a `main` despliega en Vercel con las variables cargadas; (2) un cliente mínimo y tipado de la Bot API con `fetch` directo (técnico §3, sin el middleware de grammY); (3) el webhook registrado con su token secreto apuntando a la URL de producción.

## Fuera de alcance

La ruta del webhook (S-112; hasta entonces Telegram recibe 404 y no pasa nada), dominio propio, CI en GitHub.

## Requiere del usuario (bloqueante)

Proyecto de Vercel importado con el Framework Preset "Next.js" elegido a mano, Node 24 o 26, rama `main`, las 12 variables de producción cargadas (todas salvo `SUPABASE_DB_URL`) y el token del bot. El constructor no crea cuentas ni toca variables de Vercel; si falta algo, devuelve `BLOQUEADO`.

## Despliegue

- `README.md` con "Correr y desplegar": `pnpm install`, `pnpm dev`, `pnpm check`, la URL de producción y la nota de que cambiar variables exige redesplegar (técnico §4).
- Ningún `.env*` con valores ni `.vercel` en git.
- `GET /api/salud/version` (`src/app/api/salud/version/route.ts`) → `{ commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null }`. Sirve para que el verificador sepa que el despliegue ya tiene el último commit antes de probar "contra la URL" (`01-plan-ejecucion.md` §2.6).

## Cliente (`src/telegram/cliente.ts`, `server-only`)

```ts
export type Boton = { texto: string; datos: string };          // callback_data, máx. 64 bytes
export async function enviarMensaje(chatId: number, texto: string, botones?: Boton[][]): Promise<{ messageId: number }>;
export async function editarMensaje(chatId: number, messageId: number, texto: string, botones?: Boton[][]): Promise<void>;
export async function responderCallback(callbackId: string, texto?: string): Promise<void>;
export async function descargarArchivo(fileId: string, maxBytes = 5_000_000): Promise<Uint8Array>;
export async function registrarWebhook(url: string, secreto: string): Promise<void>;
export async function infoWebhook(): Promise<unknown>;
export class ErrorTelegram extends Error { constructor(public metodo: string, public codigo: number, mensaje: string) { super(mensaje) } }
```
- Base `https://api.telegram.org/bot<TOKEN>/<metodo>`; descarga en `https://api.telegram.org/file/bot<TOKEN>/<file_path>` (técnico §3). Tiempo de espera de 8 s (`AbortSignal.timeout`).
- `botones` → `reply_markup.inline_keyboard`. `datos` de más de 64 bytes → lanza antes de llamar (el diseño usa como máximo `prefijo:uuid:sufijo`, unos 50 bytes).
- Texto plano, sin `parse_mode`.
- `descargarArchivo` rechaza por encima de `maxBytes`.
- **El token nunca aparece en errores ni registros.**
- 429 con `retry_after` → un reintento; nada más.
- La tolerancia a fallos de envío (que un error de Telegram no corte el flujo) la pone S-112 en sus dependencias; aquí los errores se lanzan tipados.

## Registro (`scripts/telegram-webhook.ts`, `pnpm telegram:webhook`)

Lee `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` y `APP_URL`; valida el secreto (`^[A-Za-z0-9_-]{1,256}$`, técnico §3); `setWebhook` con `url = APP_URL + '/api/telegram/webhook'`, `secret_token`, `allowed_updates = ["message","callback_query"]`, `drop_pending_updates = true`; imprime `getWebhookInfo` sin el token. Lo corre el orquestador con `.env.local`.

## Criterios de aceptación

### Automático (verificador)

- [ ] `curl $APP_URL/api/salud/version` → `commit` igual a `git rev-parse HEAD` (esperando hasta 5 minutos).
- [ ] `curl $APP_URL/` → 200 con "Belo Llavero".
- [ ] `git ls-files | grep -E '^\.env|^\.vercel'` → nada.
- [ ] Tests con `fetch` simulado: cuerpo exacto de `sendMessage` con botones; `datos` de 65 bytes → error sin llamar; error 400 → `ErrorTelegram` sin el token en el mensaje; 429 con `retry_after: 1` → un reintento; descarga mayor que `maxBytes` → error.
- [ ] `pnpm telegram:webhook` imprime la `url` correcta y no imprime el token; `infoWebhook()` devuelve esa URL.
- [ ] `grep -rn "TELEGRAM_BOT_TOKEN" src | grep -v "process.env"` → nada.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 0)

- En Vercel: un commit nuevo en `main` queda "Ready" y la versión de Node es 24 o 26 (anotarla).
- Escribirle `/start` al bot y recibir un mensaje de prueba enviado con `enviarMensaje` y dos botones. Lo dispara el orquestador con un script de una línea **por la mañana**, porque necesita el `chat_id` del usuario: el usuario se lo da al orquestador al despertar (por ejemplo, tras vincular su chat en S-113, de la columna `llaves.telegram_chat_id` de su espacio). No se adivina de noche.

## Verificación

```bash
set -a; . ./.env.local; set +a
for i in $(seq 1 30); do [ "$(curl -s "$APP_URL/api/salud/version" | jq -r .commit)" = "$(git rev-parse HEAD)" ] && break; sleep 10; done   # máximo 5 minutos
curl -s -o /dev/null -w "%{http_code}\n" "$APP_URL/"                 # esperado: 200
git ls-files | grep -E '^\.env|^\.vercel' ; echo "exit=$?"           # esperado: exit=1
pnpm test -- src/telegram/cliente                                    # esperado: todos pasan
pnpm telegram:webhook | grep -c "$TELEGRAM_BOT_TOKEN"                # esperado: 0
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo: token, variables y historial de git.

## Archivos y contratos

Crear: `src/telegram/cliente.ts`, `src/telegram/cliente.test.ts`, `src/telegram/tipos.ts`, `scripts/telegram-webhook.ts`, `src/app/api/salud/version/route.ts`. Tocar: `README.md`.
Contrato nuevo: el del cliente (lo usan S-112 a S-118 y S-124).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo, un script y la configuración de despliegue |
| Ambigüedad | 0 | Métodos y opciones fijados |
| Novedad | 1 | Vercel y Bot API, documentados, primer uso |
| Riesgo | 2 | Secretos (token del bot, secreto del webhook, variables) |
| Verificabilidad | 2 | Integración externa (Vercel y Telegram) |
| Razonamiento | 1 | Depende de S-101 |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica (novedad 1) |

## Shadow

Ronda 1: S-102 fusionada aquí (objeción C2), criterios humanos separados (C5). Aplicado.
Aprobada en segunda ronda; corrección menor aplicada (`/api/salud/version` y `chat_id` del usuario por la mañana).

## Historial

Absorbe S-102 (descartada).
