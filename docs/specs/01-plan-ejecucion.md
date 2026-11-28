# Plan de ejecución — Belo Llavero

Estado: **borrador**. Aprobado por el `shadow` en segunda ronda, con correcciones menores aplicadas; pendiente de la aprobación del usuario.
Fecha: viernes 27 de noviembre de 2026. **Entrega confirmada: domingo 29 de noviembre, 12:00 p. m. hora de Colombia.** Obligatorios: repositorio público, URL del pitch y URL de la demo; se puede reenviar hasta el cierre. Congelamiento: domingo 06:00.
Recorrido: `00-recorrido-demo.md`. Datos técnicos: `tecnico-llavero.md` ("técnico §N") y `tecnico-llavero-adenda-i1-i6.md` ("adenda §N").
Descartadas: S-001 a S-015 (idea "Llega"), S-102 (fusionada en S-111), S-110 (partida en S-110a y S-110b), S-127 (eliminada).

**Modalidad principal: construcción nocturna** (decisión del usuario, §6). El usuario prepara todo antes de dormir (§8a); el orquestador construye y verifica lo automático de noche; las pruebas humanas se hacen en lote al despertar (§8c).

## 1. Specs

| id | Título | Agente | Total | Modelo | Min | Depende de | Revisor |
|----|--------|--------|-------|--------|-----|------------|---------|
| S-101 | Base del proyecto con check y dependencias | backend | 3 | sonnet (regla 1) | 45 | — | — |
| S-103 | Esquema por espacio, RLS y tiempo real | backend | 8 | opus | 60 | S-101 | sí |
| S-104 | Dominio, MCC, motor de reglas, palabras prohibidas | backend | 6 | sonnet | 60 | S-101 | sí |
| S-105 | Belo simulado: contrato y memoria | backend | 7 | sonnet | 50 | S-101 | sí |
| S-106 | Belo sobre Supabase con pago atómico | backend | 9 | opus | 50 | S-103, S-104, S-105 | sí |
| S-107 | Siembra atómica, reinicio propio y estado por HTTP | backend | 6 | sonnet | 50 | S-106, S-110a | sí |
| S-108 | QR Bre-B: lector TLV, CRC y muestras | backend | 7 | opus (regla 3) | 45 | S-101 | sí |
| S-109 | Decodificar la foto, probado en Vercel | backend | 7 | sonnet | 40 | S-108, S-111 | — |
| S-110a | Espacio por visitante con sesión anónima y `proxy.ts` | backend | 8 | opus | 50 | S-103, adenda I-7 | sí |
| S-110b | Límites, caducidad a 72 h y limpieza | backend | 7 | sonnet | 35 | S-110a, S-107 | sí |
| S-111 | Despliegue en Vercel, cliente de Telegram y webhook registrado | backend | 7 | sonnet | 45 | S-101 | sí |
| S-112 | Webhook, `update_id`, enrutador y simulador | backend | 8 | opus | 55 | S-103, S-106, S-111 | sí |
| S-113 | Vinculación por invitación dentro del espacio | backend | 7 | sonnet | 45 | S-103, S-106, S-110a, S-112 | sí |
| S-114 | Propuesta de pago desde el QR | backend | 7 | sonnet | 60 | S-104, S-106, S-108, S-109, S-112 | sí |
| S-115 | Confirmación, recotización y comprobante | backend | 7 | sonnet | 60 | S-114 | sí |
| S-116 | Menú con botones sin IA | backend | 5 | sonnet | 30 | S-106, S-112, S-113 | — |
| S-117 | Solicitud de excepción desde Telegram | backend | 6 | sonnet | 45 | S-114 | — |
| S-118 | Resolución de la excepción por el dueño | backend | 7 | sonnet | 45 | S-110a, S-115, S-117 | sí |
| S-119 | Panel: estructura, saldo, llaves, reinicio | web | 5 | sonnet | 45 | S-106, S-107, S-110a | — |
| S-120 | Panel: reglas, congelar, invitar y "Pruébalo tú" | web | 6 | sonnet | 50 | S-104, S-113, S-119 | sí |
| S-121 | Panel: movimientos, bandeja, tiempo real aislado | web | 6 | sonnet | 60 | S-118, S-119, S-120 | — |
| S-122 | Tarjeta remesa frente a Llavero | web | 3 | haiku | 30 | S-119 | — |
| S-123 | IA: intérprete y comparador con respaldo | backend | 7 | sonnet | 50 | S-101, S-104 | sí |
| S-124 | IA en el bot, aviso de no coincidencia y tope diario | backend | 7 | sonnet | 55 | S-114, S-115, S-116, S-117, S-123 | sí |
| S-125 | IA: borrador de excepción con guardia de cifras | backend | 7 | sonnet | 45 | S-117, S-123, S-124 | sí |
| S-126 | La IA no puede pagar + batería (modelo simulado) | backend | 5 | sonnet | 55 | S-115, S-118, S-120, S-124 | sí |
| S-128 | Página de entrada | web | 5 | sonnet | 40 | S-108, S-110a, S-110b, S-120 | — |
| S-129 | Batería con el modelo real (cifra del pitch) | backend | 4 | sonnet | 30 | S-126 | — |

28 specs: 1 `haiku`, 22 `sonnet`, 5 `opus` (S-103 y S-110a por total 8, S-112 por total 8, S-106 por total 9, S-108 por la regla 3). Ninguna en `fable`, ninguna llega a 10 ni pasa de 60 min. `revisor-seguridad` obligatorio en 19 (riesgo 2).
Coherencia del razonamiento revisada: toda spec con dependencia tiene razonamiento ≥ 1 (S-103, S-108, S-111 corregidas); sumas corregidas en S-109 (7) y S-121 (6).

## 2. Reglas de ejecución

1. **Verificador y revisor**: un ticket queda listo para que arranquen sus dependientes cuando el `verificador` lo APRUEBA con los criterios **automáticos**. El `revisor-seguridad` corre **en lote al cerrar cada grupo**, en paralelo y fuera del camino crítico; un hallazgo crítico o alto se arregla antes del hito siguiente. Los criterios **humanos** no bloquean dependientes: se hacen en lote en cada hito (§8c).
2. **Una sola base y un solo webhook.** Solo el orquestador aplica migraciones, y de noche **solo** con `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f <archivo>`, archivo por archivo en orden de nombre de `supabase/migrations/`, cada uno una sola vez; **sin `supabase db push`**. El respaldo del editor SQL del panel solo con el usuario presente. También solo el orquestador corre `pnpm demo:reiniciar`, `pnpm telegram:webhook` y `pnpm eval:bateria` (una vez). Antes de cualquier `psql` o `curl`, el orquestador carga las variables con `set -a; . ./.env.local; set +a`.
3. **Espacios de verificación.** El verificador crea un espacio por grupo con `pnpm espacio:crear` y lo reutiliza (cookie en `COOKIE_JAR`). Desde que existe S-110b, el orquestador limpia los espacios de prueba antes de cada grupo con este comando fijo:
   `psql "$SUPABASE_DB_URL" -c "delete from auth.users where id in (select dueno_id from espacios)"`
   **Solo es válido antes del primer envío** (borra todos los espacios, también los de visitantes); después del primer envío se borra solo el espacio de prueba por su id (`… where id = '<DUENO_ID>'`). La prueba del 429 de S-110b corre **la última de G4** y se limpia después.4. **Archivos compartidos** (nunca dos tickets del mismo grupo): `src/telegram/contexto.ts` y `depsReales()` de `src/telegram/procesar.ts` (S-112; después solo S-124 añade `ia`); `plantillas/pago.ts` (S-114 → S-115 → S-124); `manejadores/foto.ts` (S-114 → S-124); `manejadores/texto.ts` (S-116 → S-124); `manejadores/start.ts` (S-113 → S-116); `src/ia/prompts.ts` y `esquemas.ts` (S-123 → S-125); `src/excepciones/crear.ts` (S-117 → S-125); `src/app/panel/page.tsx` (S-110a → S-119); `src/app/panel/layout.tsx` (S-119 → S-121); `src/espacios/crear.ts` (S-110a → S-110b); `src/demo/espacio.ts` (S-110a → S-107); `src/app/demo/qr/page.tsx` (S-108 → S-128). `package.json` y `.env.example` los cierra S-101 (excepción posible: `jimp` en el plan B de S-109).
5. **Volver atrás**: al cumplir el Hito 1, `git tag hito-1` y anotar en `docs/demo/despliegues.md` el id del despliegue de Vercel; lo mismo con `envio-1` antes del primer envío. Volver = "Promote" de ese despliegue en Vercel o `git revert` hasta el tag.
6. **Despliegue al día.** Antes de cualquier criterio "contra la URL", el verificador espera a que `GET $APP_URL/api/salud/version` (S-111) devuelva `commit` igual a `git rev-parse HEAD` (máximo 5 minutos; si no, el criterio falla con "despliegue no actualizado").

## 3. Grupos en paralelo (máximo cuatro carriles)

| Grupo | Specs | Necesita |
|-------|-------|----------|
| G0 | S-101 | nada |
| G1 | S-103 ∥ S-104 ∥ S-105 ∥ S-108 | Supabase (S-103) |
| G2 | S-111 ∥ S-106 ∥ S-110a ∥ S-123 | Vercel y Telegram (S-111), Supabase, inicio anónimo activado (S-110a), llave de Claude (comprobación real de S-123) |
| G3 | S-112 ∥ S-109 ∥ S-107 | despliegue |
| **Hito 0** | Bot desplegado, webhook idempotente, `/api/salud/qr` en Vercel, espacio por HTTP | — |
| G4 | S-113 ∥ S-114 ∥ S-119 ∥ S-110b | la prueba del 429 de S-110b va la última del grupo, seguida de la limpieza de §2.3 |
| G5 | S-115 ∥ S-117 ∥ S-116 ∥ S-120 | (S-117 va en paralelo con S-115: solo depende de S-114) |
| G6 | S-118 ∥ S-121 (contra el contrato de S-118) ∥ S-124 ∥ S-122 | — |
| **Hito 1** | Recorrido pasos 1 a 6 de punta a punta, desplegado, Telegram real, datos simulados; S-110b verificada | — |
| G7 | S-125 ∥ S-126 ∥ S-128 | — |
| **Primer envío** | S-128 y S-110b verificadas y revisadas | — |
| G8 | S-129 | llave de Claude |
| **Hito 2** | IA en vivo, batería con modelo real, dos pasadas del recorrido | — |

## 4. Hitos con hora (modalidad nocturna)

Inicio de construcción: **hacia las 01:30 del sábado 28** (tras la aprobación del usuario y la preparación de §8a).

| Hito | Parte automática (orquestador) | Parte humana (usuario) | Objetivo | Límite |
|------|-------------------------------|------------------------|----------|--------|
| Hito 0 | ~sáb 05:30 a 06:15 | al despertar, ~09:30 (20 min) | sáb 09:30 | **sáb 11:30** |
| Hito 1 | ~sáb 10:00 | sáb 10:00–12:30 | **sáb 13:00** | sáb 18:00 (si se pasa: recortes 1 y 2) |
| Primer envío a HackRadar | S-110b y S-128 verificadas y revisadas; `git tag envio-1` | enviar repo, URL de la demo y URL provisional del pitch | **sáb 14:00** | sáb 16:00 |
| Hito 2 | ~sáb 12:00 | sáb 15:00–16:00 | **sáb 16:00** | sáb 20:00 |
| Video y pitch | — | `pitch` con el usuario (borrador de láminas desde el sábado por la mañana, en paralelo) | sáb 21:00 | dom 06:00 |
| Congelamiento | solo arreglos del recorrido | — | — | **dom 06:00** |
| Envío final | lista previa, ensayo, skill `publicar` | reenviar | dom 10:00 | **dom 12:00** |

No se publica la URL de la demo antes de que S-110b (límites de abuso) esté verificada y revisada. Para el primer envío hace falta una URL de pitch provisional: el agente `pitch` prepara un borrador de láminas el sábado por la mañana, en paralelo a las pruebas humanas.

## 5. Horas

- **Construcción**: 1.330 min = **22,2 h** de trabajo de agentes.
- **Proceso**: `verificador` 28 × 12 = 336 min; `revisor-seguridad` 19 × 12 = 228 min (en lote, fuera del camino crítico); dos rondas del `shadow` 60; pruebas humanas de los hitos 110 (Hito 0: 20, Hito 1: 60, Hito 2: 30); despliegues 20; reserva 120. Total **874 min = 14,6 h**.
- **Suma de trabajo de agentes: 36,8 h.** No cabe en 16 a 18 h en serie; cabe en reloj con cuatro carriles y la noche.
- **Camino crítico automático** (construcción + verificación + fusión, revisor fuera): S-101 → S-103 → S-106 → S-112 → S-114 → S-115 → S-118 → S-121 ≈ **8,5 h** hasta lo automático del Hito 1; todo lo automático (con S-126 y S-129) ≈ **10,4 h** desde las 01:30, es decir, ~11:55 del sábado.
- **Horas de la persona** en la fase de construcción: preparación y aprobación (vie 22:00 – sáb 01:30, ~3,5 h) + mañana y tarde del sábado (09:30–16:00, ~6,5 h) ≈ **10 h**. El resto del presupuesto (16 a 18 h) queda para pitch, video, ensayo y margen.
- Si la noche no rinde (por ejemplo, un carril detenido por un rechazo con `opus`), lo automático sigue por la mañana con el usuario presente: el Hito 1 se va a ~15:00 y siguen valiendo los límites de §4.

## 6. Construcción nocturna: condiciones (aceptadas por el usuario)

1. Solo specs aprobadas por el usuario; sin cambios de alcance ni specs nuevas.
2. Nada se fusiona a `main` sin `pnpm check` en verde; si `main` queda en rojo, se revierte.
3. No se tocan variables de Vercel ni configuración de Supabase.
4. Ninguna migración fuera de las nombradas en las specs; solo el orquestador las aplica.
5. Máximo un escalamiento de modelo por ticket; tras un rechazo con `opus`, ese carril se detiene.
6. El `revisor-seguridad` corre igual, en lote por grupo.
7. El límite de gasto de Claude queda activo; `pnpm eval:bateria` se corre una sola vez.
8. Al terminar lo automático, el orquestador se detiene y deja un informe de la mañana: hecho, rechazado, pendiente humano.
(Además: si el `shadow` objeta algo de noche, esa rama se detiene hasta que el usuario decida; nunca decide el orquestador.)

## 7. Recortes, en orden

1. **S-122** tarjeta → las mismas cifras en una lámina. (−30 min)
2. **S-125** borrador con IA → queda la plantilla de S-117. (−45 min)
3. Dentro de **S-114**: QR sin monto → "Este QR no trae monto; pídele uno con monto al comercio". (−10 min)
4. Dentro de **S-121**: tiempo real → refresco cada 5 s (la prueba de aislamiento se mantiene sobre la lectura por RLS). (−15 min)
5. Dentro de **S-124**: aviso de no coincidencia → queda el bloqueo por MCC. (−15 min)

Si el Hito 1 pasa de las 18:00 del sábado, se aplican 1 y 2 sin más discusión. **No se recortan**: bot de Telegram, pago con QR, conversión por pago, excepción aprobada por el dueño, prueba de que la IA no paga (S-123, S-126), espacio por visitante con sus límites (S-110a, S-110b), página de entrada (S-128) y la cifra con modelo real (S-129).

## 8. Lo que hace el usuario

### 8a. Antes de dormir, en este orden (para que la noche rinda)

1. **Aprobar las specs.**
2. **Supabase, proyecto**: crear el proyecto (plan gratuito, región `us-east-1`, cerca de `iad1` de Vercel) con una **contraseña de la base sin el carácter `$`** (rompe la carga de `.env.local` en la terminal).
3. **Supabase, Authentication** (adenda I-7):
   - "Allow anonymous sign-ins": **activado**.
   - "Allow new users to sign up": **ACTIVADO** (desactivado probablemente bloquea también a los anónimos).
   - Proveedor **Email** y cualquier otro proveedor: **desactivados**.
   - **Auth > Rate Limits**: subir el límite de inicios anónimos a **300 por hora o más** (Supabase ve la IP de salida de Vercel, compartida por todos los visitantes).
4. **Supabase, copiar**:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - llave publicable `sb_publishable_…` → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - llave secreta `sb_secret_…` → `SUPABASE_SECRET_KEY`
   - cadena de conexión con contraseña (la del pooler si la red no tiene IPv6) → `SUPABASE_DB_URL`
5. `openssl rand -hex 32` → `IP_HASH_SALT`.
6. **BotFather**: `/newbot` con nombre **"Llavero (demo)"**; usuario → `TELEGRAM_BOT_USERNAME`; token → `TELEGRAM_BOT_TOKEN`; `/setdescription` "Prototipo de hackathon. No es un producto oficial de Belo. Datos simulados." `openssl rand -hex 32` → `TELEGRAM_WEBHOOK_SECRET`.
7. **Claude**: llave → `ANTHROPIC_API_KEY`, con **límite de gasto** en la consola (sugerido US$20). `ANTHROPIC_MODELO_RAPIDO=claude-haiku-5-5`, `ANTHROPIC_MODELO_REDACCION=claude-sonnet-5-5`.
8. `BELO_SPREAD_ILUSTRATIVO=0.01`.
9. **Vercel**: importar `github.com/NicoRLasso/30x_belo_llavero` eligiendo **a mano el Framework Preset "Next.js"**, Node 24 o 26, rama `main`. `APP_URL` = la URL de producción que asigna Vercel, sin barra final. Cargar en Production las **12** variables (todas salvo `SUPABASE_DB_URL`).
10. **`.env.local`** en la raíz del repo con las **13** variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_DB_URL`, `IP_HASH_SALT`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `APP_URL`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODELO_RAPIDO`, `ANTHROPIC_MODELO_REDACCION`, `BELO_SPREAD_ILUSTRATIVO`.
11. **Pruebas antes de dormir** (en la raíz del repo):
    - `set -a; . ./.env.local; set +a` sin errores.
    - `psql "$SUPABASE_DB_URL" -c 'select 1'` → `1`. Si no conecta, la noche se detiene en G1.
    - `curl -X POST "$NEXT_PUBLIC_SUPABASE_URL/auth/v1/signup" -H "apikey: $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" -H 'Content-Type: application/json' -d '{}'` → JSON con `access_token`. **La forma del endpoint es una hipótesis** (adenda I-7 §5). Si no devuelve `access_token`, revisar el paso 3; si sigue fallando, S-110a queda bloqueada y la noche avanza solo en lo que no necesita espacios.
12. Confirmar que el orquestador puede hacer push a `main` bajo las condiciones de §6.

### 8b. Qué se puede construir de noche y con qué

| Necesita | Specs |
|----------|-------|
| Nada (solo el repo) | S-101, S-104, S-105, S-108; las partes con tests simulados de todas las demás |
| Supabase (`SUPABASE_DB_URL` y llaves) | S-103, S-106, S-107 (SQL), S-113 (SQL), S-110b (tests) |
| Supabase con inicio anónimo activado | S-110a, y por ella todo lo que opera un espacio por HTTP |
| Despliegue en Vercel con variables | S-111 y los criterios "contra la URL" de S-107, S-109, S-110a, S-110b, S-112 a S-122, S-124, S-128 |
| Token y secreto de Telegram | S-111 (registro del webhook) y S-112 (simulador); de ahí S-113 a S-118 y S-124 |
| Llave de Claude | comprobaciones reales de S-123, S-124, S-125 y S-129 (sin llave se construyen con el SDK simulado y la comprobación real queda para el Hito 2) |

Con todo lo de §8a listo, **todos** los criterios automáticos se pueden cumplir de noche.

### 8c. Pruebas humanas, agrupadas por hito

**Hito 0** (al despertar, ~20 min):
- Vercel: el último commit está "Ready"; anotar la versión de Node (S-111).
- Recibir en Telegram el mensaje de prueba con dos botones (S-111).
- Escribir "hola" al bot → "Este chat no tiene una llave…" en menos de 3 s (S-112).
- Escanear los 4 QR de `/demo/qr` con la cámara del celular (S-108) y mandar una foto real de uno al bot cuando exista S-114 (S-109).

**Hito 1** (~10:00–12:30):
- "Probar" en dos navegadores → dos espacios distintos (S-110a).
- "Reiniciar demo" vuelve al inicio (S-107, S-119); el panel se lee a 640 px (S-119).
- "Abrir el bot como Gloria" → saludo con $428.000; reabrir el enlace → "ya usado" (S-113, S-120).
- Foto del QR de Tienda Don José → propuesta con botones; pegar el código de la droguería → aviso de tope (S-114).
- Paso 2 completo, con doble toque en Pagar y una espera de 45 s para ver la recotización (S-115).
- Botones del menú (S-116).
- Paso 4: pedir permiso, aprobar desde el panel, pagar (S-117, S-118).
- Cambiar el tope, congelar y descongelar con Telegram al lado (S-120).
- Tiempo real: pago, solicitud y congelado aparecen solos (S-121).
- Tarjeta con $593.000 tras los pasos 2 y 4 (S-122).
- Una pasada completa del recorrido, cronometrada.

**Antes del primer envío**: abrir la página de entrada en el celular y en el portátil; tocar Probar (S-128).

**Hito 2** (~15:00–16:00):
- `pnpm ia:calentar -- --casos`: respuestas razonables (S-123).
- Pasos 3 y 5 con IA en Telegram real, en menos de 4 s (S-124).
- Leer el borrador de IA del paso 4 en la bandeja (S-125).
- Leer `docs/demo/bateria-ultima.txt` y decidir qué se dice (S-129).
- Dos pasadas completas del recorrido, cronometradas.

**Lista previa a cada demo y al video**: despertar Supabase (pausa tras una semana sin uso, técnico §6), `pnpm ia:calentar`, crear un espacio nuevo con Probar, revisar `getWebhookInfo` sin errores y `GET /api/salud/qr`.

## 9. Tareas para `investigador`

| id | Pregunta | Bloquea |
|----|----------|---------|
| — | Ninguna pendiente. I-1 a I-6 están en `tecnico-llavero-adenda-i1-i6.md` e I-7 en `tecnico-llavero-adenda-i7.md`; lo no verificado de I-7 (registro desactivado y anónimos, forma del endpoint REST, cascada) se prueba en el paso 11 de §8a y en S-110a | — |

## 10. Decisiones a registrar en `docs/decisiones.md` cuando el usuario apruebe

- Espacio por visitante con sesión anónima de Supabase; límites **20 por IP por hora** (recomendado por el shadow; lo confirma el usuario) y 300 por día; caducidad a 72 h; limpieza perezosa. En Supabase: registro activado, Email y demás proveedores desactivados, límite de inicios anónimos ≥ 300 por hora.
- Construcción nocturna con las condiciones de §6 (ya aceptada por el usuario).
- Marca: bot "Llavero (demo)", panel sin logo oficial, etiqueta "Prototipo · datos simulados · no oficial de Belo"; proyecto "Belo Llavero" en el pitch.
- Historia: Camilo (Houston), Gloria (Pereira), $800.000 al mes, tope $150.000, costo de conversión ilustrativo 1%.
- Categoría por MCC con tabla propia; IA solo para entender, comparar y redactar; Haiku con `effort: low` y sin pensamiento; tope de 30 llamadas por llave al día.
- TRM fija del 26-nov etiquetada (S-127 eliminada).
