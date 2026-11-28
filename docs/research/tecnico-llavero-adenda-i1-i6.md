# Adenda a tecnico-llavero.md: I-1 a I-6 (27-nov-2026)

Leyenda: [V] leí la página; [S] solo búsqueda; [I] inferencia; [N] no encontrado. No se instaló ni ejecutó nada. (Va en archivo aparte para no reescribir el original; pegar al final de `tecnico-llavero.md` si se prefiere.)

## 9. I-6 Migraciones a Supabase remoto (S-103)

**SORPRESA: la CLI vigente es la v3 (3.0.0 del 2-nov-2026; 3.1.0 citada en la referencia), no la 2.118.** En v3 los comandos van contra la base LOCAL salvo que pases `--remote`. `--linked`, `--db-url` y `--project-id` siguen funcionando pero están deprecados (avisan por stderr) y se eliminan en v4. [V] https://supabase.com/docs/guides/local-development/cli/migrating-to-v3 y https://supabase.com/docs/reference/cli/supabase-db-push

- Si tienes la 2.118, los flags de tu pregunta (`--linked`, `--db-url`, `--project-id`) son los correctos para ti. Fijar v2: `npm install supabase@v2.stable --save-dev` [V, guía de migración]. Si tienes la 3.x, usa `--remote`. Compruébalo con `supabase --version`.
- Flujo oficial [V, https://supabase.com/docs/guides/local-development/overview]:
  1. `supabase login` (guarda un token de acceso personal; en CI `SUPABASE_ACCESS_TOKEN`).
  2. `supabase link --project-ref <ref>` (el ref está en la URL del panel).
  3. `supabase db push --remote` (v3) o `supabase db push` / `--linked` (v2 [I]).
- Credenciales: contraseña de la base con `-p/--password` o variable `SUPABASE_DB_PASSWORD`; o, en v3, un token de acceso con el que la CLI crea un rol temporal. `--password` no se usa con una URL: la contraseña va en la URL [V]. `supabase link --password` está deprecado e ignorado en v3 [V].
- En v3 `db push` sobre un proyecto alojado pide confirmación (por defecto No); `--yes` o `SUPABASE_YES` la omite [V].
- `--db-url` (v2) equivale en v3 a `supabase db push --yes --remote="$DB_URL"` [V]. Usa la cadena del "Connect" del panel (directa: IPv6; pooler: IPv4) [I, no verificado en esta sesión].
- `--dry-run` en `db push` imprime las migraciones sin aplicarlas [V].
- **Docker:** la referencia solo dice que `db pull`, `db diff`, `db dump` y `supabase pull` (paso de base) lo necesitan [V]. Para `link`, `db push` y `gen types --remote` **no lo dice** [N]; por exclusión parece que no [I]. Pruébalo en el primer intento; plan B: pegar el SQL en el editor SQL del panel o `psql "<cadena>" -f migracion.sql` [I].
- **Tipos TS:** v3: `supabase gen types typescript --remote="$REF" > lib/database.types.ts` [V]. v2: `--project-id "$REF"` o `--linked` [V como forma deprecada]. Sin destino usa la base local. `--schema` limita esquemas [V].
- **Tiempo real:** `alter publication supabase_realtime add table movimientos;` Hace falta `SELECT` para el rol y política RLS que lo permita; `alter table t replica identity full;` solo para valores antiguos/DELETE [V, https://supabase.com/docs/guides/realtime/postgres-changes]. RLS no se aplica a DELETE [V].
- **Política mínima** [I, patrón estándar; el ejemplo oficial solo muestra `to anon using (true)`]:
```sql
alter table movimientos enable row level security;
create policy "dueno lee" on movimientos for select to authenticated
  using ((select auth.uid()) = dueno_id);
```
- **Lo más simple para un fin de semana [I]:** un archivo `supabase/migrations/<timestamp>_init.sql`, `supabase login`, `supabase link`, `supabase db push` (con la versión de CLI que ya tengas); si Docker o la conexión dan problemas, pegar el SQL en el editor del panel. Genera tipos una vez tras la migración.

## 10. I-5 Next 16 + @supabase/ssr (S-110)

- **El archivo se llama `proxy.ts`** (antes `middleware.ts`), en la raíz o en `src/` junto a `app/`. Exporta `proxy(request)` con nombre o por defecto y opcionalmente `config.matcher`. Desde v16.0.0; **runtime Node.js por defecto y la opción `runtime` NO está disponible** (lanza error). Codemod: `npx @next/codemod@canary middleware-to-proxy .` [V, https://nextjs.org/docs/app/api-reference/file-conventions/proxy, actualizada 18-nov-2026].
- Matcher recomendado (excluye estáticos): `'/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'` [I, derivado del ejemplo de la doc de Next].
- **Server Actions no son rutas separadas:** son POST a la ruta donde se usan; si el matcher excluye esa ruta, el proxy no corre. Verifica auth dentro de cada acción, no solo en el proxy [V, misma página de Next].
- Supabase [V, https://supabase.com/docs/guides/auth/server-side/nextjs]: Next 16 = `proxy.ts`; en 15 o anterior `middleware.ts`; en 15 un `proxy.ts` nunca se llama. Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
  - Navegador: `createBrowserClient(url, publishableKey)` (singleton). Código verbatim de `lib/supabase/client.ts` en el ejemplo oficial de Next [V, raw.githubusercontent.com/vercel/next.js/canary/examples/with-supabase/lib/supabase/client.ts]:
    `createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)`.
  - Servidor: `createServerClient(url, key, { cookies: { getAll, setAll } })`, un cliente nuevo por petición, con `cookies()` de `next/headers` (asíncrono); `setAll` dentro de try/catch porque los Server Components no pueden escribir cookies [V].
  - Proxy: `updateSession` (en `lib/supabase/proxy.ts` del ejemplo) crea el cliente con cookies de `request`, llama `supabase.auth.getClaims()` (verifica el JWT y refresca cerca del vencimiento), escribe cookies en request y response, **devuelve el `supabaseResponse`** (si devuelves otra, copia cookies y cabeceras cache-control/expires/pragma), y redirige a `/auth/login` si no hay usuario [V resumen; no pude obtener el código verbatim, la herramienta lo resumió].
  - **Proteger:** usa `getClaims()` (no `getSession()`) en servidor; `getUser()` si necesitas el registro actual [V].
- **Login con correo y contraseña en Server Action:** `const supabase = await createClient(); const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) ...; redirect('/panel')` [I, patrón estándar de supabase-js; no abrí la referencia en esta sesión].
- **Desactivar registro público:** Panel > Authentication > configuración general, desactivar "Allow new users to sign up": "only existing users can sign in" [V, https://supabase.com/docs/guides/auth/general-configuration]. Crear al dueño a mano en Authentication > Users [I]. `config.toml` `enable_signup`: no confirmado [N]. Nota: esto afecta al registro por correo/OAuth; no verifiqué el inicio de sesión anónimo [N].
- **Tiempo real y sesión:** la doc de postgres-changes solo documenta pasar un JWT propio con `supabase.realtime.setAuth(jwt)` antes de crear el canal; Realtime usa el rol y el JWT para aplicar RLS [V, https://supabase.com/docs/guides/realtime/postgres-changes y .../authorization]. **No encontré en esas páginas que `createBrowserClient` lo haga solo** [N]; supabase-js suele propagar el token al canal al iniciar sesión [I, no verificado]. Para seguridad: tras crear el cliente de navegador, llama `supabase.auth.getSession()` y `supabase.realtime.setAuth(session.access_token)` antes de `.subscribe()`, y verifica en la demo que un usuario sin sesión no recibe eventos.

## 11. I-2 Vector de prueba EMVCo con CRC conocido

No encontré (en lo accesible) una cadena en el manual de Pix del BCB ni en la especificación de EMVCo: los PDF llegaron comprimidos/ilegibles [N]. Candidatos de repositorios de pruebas [V, leídos vía resumen de herramienta; no calculé el CRC yo mismo: no hay ejecución disponible, **ejecútalo tú en la prueba**]:

1. Todo ASCII, CRC `C343` (salida del codificador de la propia biblioteca; autogenerado, no oficial). Fuente: https://github.com/dongri/emv-qrcode (README):
`0002010102121313JCB12345678900416MASTER12345678905204531153033925407999.1235802JP5906DONGRI6005TOKYO62240104hoge0504fuga0704piyo6304C343`
2. CRC `A13A` (cadena de prueba de validación `testSuccessCrc16Sample1`, también en dongri/emv-qrcode y mvallim/emv-qrcode). **Contiene caracteres chinos: el CRC se calcula sobre bytes UTF-8 y las longitudes en tags 64 cuentan caracteres o bytes según la implementación; úsala solo para el CRC, no para el parser:**
`00020101021229300012D156000000000510A93FO3230Q31280012D15600000001030812345678520441115802CN5914BEST TRANSPORT6007BEIJING64200002ZH0104最佳运输0202北京540523.7253031565502016233030412340603***0708A60086670902ME91320016A0112233449988770708123456786304A13A`
Fuente: https://raw.githubusercontent.com/mvallim/emv-qrcode/master/README.md y https://raw.githubusercontent.com/dongri/emv-qrcode/master/README.md (segmentos reunidos por mí; verifica que no falte ningún carácter).
- Vector estándar de CRC-16/CCITT-FALSE: entrada ASCII `123456789` da `0x29B1` [I, conocido; no verificado aquí]. Úsalo como prueba primaria; las cadenas son secundarias.
- La especificación Thai (SCB) afirma "polinomio 1021 hex, valor inicial FFFF" [S]; una cadena de Nepal con CRC `007B` aparece en connectips [S, no abierta].

## 12. I-1 MCC (ISO 18245)

Fuente única [V]: https://www.checkout.com/docs/developer-resources/codes/merchant-category-codes.md (afirma usar los MCC ISO 18245 de cuatro dígitos). No leí el estándar (de pago). Nombres en inglés tal cual.

| MCC | Nombre |
|---|---|
| 5411 | Grocery stores and supermarkets |
| 5499 | Miscellaneous food stores - convenience stores and specialty markets |
| 5462 | Bakeries |
| 5912 | Drug stores and pharmacies |
| 5812 | Eating places & restaurants |
| 5814 | Fast food restaurants |
| 4111 | Local passenger transportation |
| 4121 | Taxicabs and limousines |
| 4900 | Utilities - electric, gas, heating oil, sanitary, water |
| 4814 | Telecommunication services |
| 8011 | Doctors and physicians (not elsewhere classified) |
| 8062 | Hospitals |
| 8220 | Colleges, universities, professional schools, and junior colleges |
| 8211 | Elementary and secondary schools |
| 5921 | Package stores - beer, wine, and liquor |
| 7995 | Betting, including lottery tickets, casino gaming chips, off-track betting, and wagers at race tracks |
| 4131 / 4789 | Bus lines / Transportation services (not elsewhere classified) |

Nota: 5462 es panaderías, no abarrotes ("abarrotes/tiendas de barrio" cae en 5411 o 5499) [V].

## 13. I-4 Esfuerzo y razonamiento (S-123)

Fuente [V]: https://platform.claude.com/docs/en/build-with-claude/effort
- Parámetro: `output_config.effort` en la API de mensajes (cabecera `anthropic-version: 2026-10-21` en el ejemplo). Valores: `low`, `medium`, `high`, `xhigh`, `max`. **Ambos modelos soportan los cinco.**
- Por defecto: Haiku 5.5 `medium`; Sonnet 5.5 `high`. No pases `adaptive` como effort.
- **Haiku 5.5:** "Start with medium"; `low` es el más barato y rápido para chat y peticiones simples de alto volumen (a `low` puede saltarse comprobaciones en prompts largos). **Sí acepta `thinking: {"type":"disabled"}` a `high` o menos**; a `xhigh`/`max` da 400. Cambiar effort con thinking desactivado a mitad de conversación da 400. (Esto corrige el [N] del §7.)
- **Sonnet 5.5:** para latencia, empezar en `medium` o `low`. No acepta `disabled`; para responder sin pensar antes usa `thinking: {"type":"between_tools"}` (válido con low/medium/high; 400 en xhigh/max).
- **Recomendación [I]:** clasificación de baja latencia: `claude-haiku-5-5` con `output_config: { effort: "low" }` y `thinking: { type: "disabled" }`, medir con tus ejemplos; subir a `medium` si baja la precisión. Combinable con `output_config.format` de salida estructurada (ver §7). Poner `max_tokens` con margen si dejas pensamiento activo, porque cuenta.
- Aviso: el cambio de effort entre peticiones puede invalidar la caché de prompt [V].

## 14. I-3 Fecha del 4,96%

[V] Portafolio, publicado el 19-nov-2026 13:02: "Según el Banco Mundial, el costo promedio en ese corredor fue 4,96%." **El artículo no da trimestre ni año del dato** (https://www.portafolio.co/tecnologia/colombia-recibe-mas-de-us-1-000-millones-al-mes-en-remesas-pero-enviarlas-todavia-cuesta-casi-506694). La base del Banco Mundial (indicador SI.RMT.COST.IB.ZS, Remittance Prices Worldwide) existe pero no pude ver el valor para Colombia [S, https://datos.bancomundial.org/indicador/SI.RMT.COST.IB.ZS]. Texto sugerido en la UI: "fecha del dato no indicada" (como ya prevé S-122).

## No encontrado en esta adenda
- Código verbatim de `lib/supabase/proxy.ts` y `server.ts` (la herramienta de lectura los resumió).
- Si `db push`/`gen types --remote` necesitan Docker (la doc no lo dice); si la v3 pide contraseña en `link`.
- Que `createBrowserClient` propague la sesión a Realtime sin `setAuth`.
- `signInWithPassword` no verificado en la referencia; `enable_signup` en `config.toml`.
- Cadena de Pix/BCB o EMVCo oficial con CRC; el CRC de las cadenas candidatas no se calculó.
- Año del 4,96%.
- Páginas con instrucciones incrustadas: varias páginas de Supabase pedían enviar un "feedback report"; las ignoré.
