---
id: S-110a
titulo: Espacio propio por visitante con sesión anónima de Supabase y proxy.ts
estado: verificado-auto   # falta: repetir contra la URL de producción y la prueba humana de dos navegadores (Hito 1)
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 1
  riesgo: 2
  verificabilidad: 1
  razonamiento: 1
  total: 8
modelo: opus
estimado_min: 50
depende_de: [S-103, adenda §10, adenda I-7]
paso_demo: entrada ("Probar") y pasos 1 a 6 (cada visitante opera su propio espacio)
---

## Objetivo

Que cualquier persona que toque **Probar** reciba, sin registro ni contraseña, una sesión anónima de Supabase cuyo `auth.uid()` es su espacio, con sus datos de ejemplo frescos; y que el panel, sus rutas y sus acciones solo funcionen con esa sesión y solo sobre ese espacio. Reemplaza el inicio de sesión con contraseña (decisión del usuario, `docs/decisiones.md`).

## Fuera de alcance

Límites de creación, caducidad y limpieza (S-110b). Datos de ejemplo (S-107; aquí se llama a su stub). Página de entrada (S-128).

## Requiere del usuario (bloqueante)

En Supabase, Authentication (adenda I-7 §1):
- **"Allow anonymous sign-ins": activado.**
- **"Allow new users to sign up": ACTIVADO** (desactivado probablemente bloquea también a los anónimos con "Signups not allowed for this instance").
- **Proveedor Email y cualquier otro proveedor: DESACTIVADOS**, para que la única forma de crear usuarios sea la anónima.
- **Auth > Rate Limits**: subir el límite de inicios anónimos a 300 por hora o más (Supabase ve la IP de salida de Vercel, que comparten todos los visitantes; el límite por visitante lo pone S-110b).
- Antes de dormir, el usuario prueba `curl -X POST "$NEXT_PUBLIC_SUPABASE_URL/auth/v1/signup" -H "apikey: $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" -H 'Content-Type: application/json' -d '{}'` y debe recibir un JSON con `access_token`. **La forma de este endpoint es una hipótesis** (adenda I-7 §5, no documentada); si no responde así, la noche no puede pasar de G2 en este carril.

## Comportamiento

- `src/espacios/crear.ts` (`server-only`): `crearEspacio(req)`:
  1. (S-110b añade aquí los límites y la limpieza; deja el punto de enganche `antesDeCrear(req)` que por ahora no hace nada.)
  2. `supabase.auth.signInAnonymously()` con el cliente de servidor de `@supabase/ssr`, que escribe las cookies de sesión (adenda §10).
  3. Con el cliente admin: `insert into espacios (dueno_id, expira_en, ip_hash)` (`expira_en` = ahora + 72 h; `ip_hash` lo calcula S-110b, por ahora `null`) y `sembrarEspacio(uid)` (`src/demo/espacio.ts`, stub que S-107 completa; el stub solo inserta `duenos`).
  4. Si falla la siembra, borra el usuario anónimo (cascada) y devuelve error.
- Dos entradas a la misma función:
  - Server Action `probar()` en `src/app/acciones-entrada.ts`, para el botón de la página de entrada; redirige a `/panel`.
  - `POST /api/espacios` (`src/app/api/espacios/route.ts`), que responde `{ ok: true, duenoId }` con las cookies de sesión en la respuesta. Sirve para operar por HTTP sin navegador (verificador y `scripts/crear-espacio.ts`). Tiene los mismos límites de S-110b, así que no abre una puerta distinta. Si la petición trae cabecera `Origin` y no coincide con `APP_URL` → **403** (sin `Origin`, como curl, se acepta).
- RLS: toda lectura del espacio se apoya en políticas que filtran por `auth.uid()` (S-103); nunca en el rol `authenticated` solo (adenda I-7 §3).
- `src/auth/servidor.ts` (`server-only`): `crearClienteSesion()` (un cliente por petición, `cookies()` asíncrono, `setAll` en try/catch, adenda §10) y `exigirDueno(): Promise<{ duenoId }>` con **`auth.getClaims()`** (no `getSession()`); sin sesión o sin fila en `espacios` → lanza `NoAutorizado`.
- `src/auth/navegador.ts`: `crearClienteNavegador()` con `createBrowserClient(url, publishableKey)` (adenda §10).
- `src/proxy.ts` (Next 16, adenda §10): exporta `proxy(request)` y `config.matcher` (el de la adenda, que excluye estáticos). **Sin opción `runtime`** (lanza error). Refresca la sesión (`updateSession`, devolviendo la respuesta de Supabase con sus cookies). `/panel/**` sin sesión → redirige a `/`; `/api/panel/**` y `/api/demo/**` sin sesión → 401. Fuera: `/`, `/demo/qr`, `/api/espacios`, `/api/telegram/**`, `/api/salud/**`.
- **Cada Route Handler y Server Action del panel llama a `exigirDueno()`** y filtra por ese `duenoId`; el proxy no es la única barrera (adenda §10: las Server Actions son POST a la ruta donde se usan y el matcher puede no cubrirlas). `src/auth/LEEME.md` lo deja escrito en tres líneas para los tickets siguientes.
- `src/app/panel/page.tsx` provisional: "Tu espacio: <8 primeros caracteres del id>" (S-119 lo reemplaza).
- `scripts/crear-espacio.ts` (`pnpm espacio:crear`): `POST $APP_URL/api/espacios`, guarda las cookies en un archivo temporal en formato de cookie jar de curl e imprime `COOKIE_JAR=<ruta>` y `DUENO_ID=<uuid>`.

## Criterios de aceptación

### Automático (verificador)

- [ ] `pnpm espacio:crear` contra la URL desplegada imprime `COOKIE_JAR` y `DUENO_ID`; existe la fila en `espacios` y en `duenos`. (Si falla porque el inicio anónimo está desactivado o choca con el registro desactivado, el ticket devuelve `BLOQUEADO` con el error exacto.)
- [ ] Dos `pnpm espacio:crear` seguidos → dos `DUENO_ID` distintos.
- [ ] `curl -X POST $APP_URL/api/espacios -H "Origin: https://otro.example"` → 403.
- [ ] `curl -b "$COOKIE_JAR" $APP_URL/panel` → 200; sin cookie → redirección a `/`; `POST /api/panel/cualquiera` sin cookie → 401.
- [ ] Con la cookie del espacio A, una lectura por RLS (`crearClienteSesion`) de `llaves` no devuelve filas del espacio B (test de integración en `src/auth/aislamiento.test.ts` que corre solo si hay `APP_URL`, o comprobación con curl a `GET /api/panel/estado` cuando exista S-107).
- [ ] `grep` confirma que cada `route.ts` bajo `src/app/api/panel` y `src/app/api/demo`, y cada archivo con `'use server'` bajo `src/app/panel`, llama a `exigirDueno` (test `src/auth/cobertura.test.ts` que recorre los archivos).
- [ ] `src/proxy.ts` no tiene `runtime`. El bundle del cliente no contiene `sb_secret_`.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Tocar "Probar" en dos navegadores distintos y ver dos espacios distintos.

## Verificación

```bash
pnpm espacio:crear > /tmp/espacio.env && source /tmp/espacio.env && echo "$DUENO_ID"
curl -s -o /dev/null -w "%{http_code}\n" -b "$COOKIE_JAR" "$APP_URL/panel"                 # esperado: 200
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" "$APP_URL/panel"                   # esperado: 307 (o 302/303) hacia /
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$APP_URL/api/panel/prueba"                # esperado: 401
psql "$SUPABASE_DB_URL" -c "select count(*) from espacios where dueno_id='$DUENO_ID';"      # esperado: 1
grep -n "runtime" src/proxy.ts ; echo "exit=$?"                                              # esperado: exit=1
pnpm build && grep -rl "sb_secret_" .next/static ; echo "exit=$?"                            # esperado: exit=1
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo.

## Archivos y contratos

Crear: `src/espacios/crear.ts`, `src/app/acciones-entrada.ts`, `src/app/api/espacios/route.ts`, `src/auth/servidor.ts`, `src/auth/navegador.ts`, `src/auth/LEEME.md`, `src/auth/cobertura.test.ts`, `src/proxy.ts`, `src/app/panel/page.tsx` (provisional), `src/demo/espacio.ts` (stub), `scripts/crear-espacio.ts`.
Contratos nuevos: `exigirDueno()`, `crearClienteSesion()`, `crearClienteNavegador()`, `crearEspacio()`, `POST /api/espacios`, gancho `antesDeCrear` (S-110b).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Cambia el contrato de identidad que usan panel, rutas y tiempo real |
| Ambigüedad | 1 | Detalles del inicio anónimo pendientes de I-7 |
| Novedad | 1 | `@supabase/ssr`, `proxy.ts` y sesión anónima: documentados (adenda §10), primer uso |
| Riesgo | 2 | Autenticación y aislamiento entre visitantes |
| Verificabilidad | 1 | curl y SQL con salida comprobable |
| Razonamiento | 1 | Depende de S-103 |
| **Total** | **8** | Tabla: 8 a 12 → `opus`. Regla 2 → `revisor-seguridad`. Regla 3 no aplica (novedad 1) |

## Shadow

Adenda: sesión anónima de Supabase (se descarta la cookie firmada propia), `proxy.ts` sin `runtime`, `getClaims()`, comprobación en cada acción. Aplicado. La adenda pedía una Server Action; se añade además `POST /api/espacios` con la misma función y los mismos límites, porque una Server Action no se puede llamar con curl y el verificador solo tiene Bash (rebate aceptado por el shadow).
Aprobada en segunda ronda; corrección menor aplicada (configuración de Auth según adenda I-7, prueba previa del endpoint, límite de tasa de Supabase, 403 por `Origin`).

## Historial

Reemplaza a S-110 (descartada).
