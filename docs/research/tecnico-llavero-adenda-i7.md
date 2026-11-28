# I-7: inicio de sesión anónimo en Supabase (verificación para S-110a)

Fecha: 2026-11-27. Marcas: [V] leí la página (vía WebFetch, que devuelve un resumen del modelo, no el texto íntegro), [S] solo resultado de búsqueda, [I] inferencia mía.
No leí en profundidad `tecnico-llavero.md` §6 ni la adenda §10; solo comprobé que la adenda no desarrolla el inicio anónimo.

## Respuesta corta

- Anónimos con "Allow new users to sign up" desactivado: NO VERIFICADO. La documentación oficial no lo dice. Hay riesgo real de bloqueo [I]. S-110a debe tratarlo como hipótesis a probar, con plan B (dejar el registro activado y desactivar solo el proveedor email).
- Rol del JWT anónimo: `authenticated`, con reclamo `is_anonymous` [V].
- Límite por IP: 30 por hora, configurable [V].
- Endpoint REST: no está documentado como tal. Ruta `/auth/v1/signup` con cuerpo sin email ni teléfono [V parcial]. Forma de la respuesta [I].

## 1. Activación, registro desactivado, captcha

- Se activa en el panel, Authentication > proveedores, "Anonymous Sign-Ins" [V]. https://supabase.com/docs/guides/auth/auth-anonymous
- Ajuste general "Allow anonymous sign-ins": "Allow anonymous users to be created" [V]. https://supabase.com/docs/guides/auth/general-configuration
- "Allow new users to sign up": "If this config is disabled, only existing users can sign in" [V]. La página no menciona a los anónimos.
- La página de anónimos no dice nada sobre la interacción [V].
- Código de Supabase Auth (`internal/api/signup.go`): la única línea de `func Signup` que coincide con mis términos es `if config.DisableSignup {`. No aparecen `AnonymousUsers` ni `SignupAnonymously` en esa función [V, vía resumen]. El resumen fue incoherente sobre dónde se gestiona el caso anónimo, así que no concluyo con él.
- Búsqueda: un blog de terceros (GuardLayer) afirma que con registro desactivado el inicio anónimo falla con "Signups not allowed for this instance". No lo verifiqué [S]. Otras fuentes de terceros sugieren que son ajustes independientes [S].
- Conclusión: [I] es probable que el registro desactivado bloquee también a los anónimos. Hay que probarlo en el proyecto real.
- Captcha: la página lo recomienda con fuerza (captcha invisible o Cloudflare Turnstile). No lo exige [V]. `signInAnonymously` acepta `options.captchaToken` y `options.data` [V]. https://supabase.com/docs/reference/javascript/auth-signinanonymously
- Guía de seguridad: añadir captcha, revisar RLS, limitar acciones sensibles. "Enabling anonymous sign-ins on your project does not reduce its security" [V]. https://supabase.com/docs/guides/troubleshooting/security-of-anonymous-sign-ins-iOrGCL

## 2. `signInAnonymously()` con `@supabase/ssr` en Next.js 16

- Next.js 16 renombra middleware a `proxy.ts`. En Next 15 o anterior, `proxy.ts` nunca se llama [V]. https://supabase.com/docs/guides/auth/server-side/nextjs
- El proxy refresca la sesión llamando a `supabase.auth.getClaims()`. Pasa las cookies refrescadas con `request.cookies.set` y `response.cookies.set`. Hay que devolver el `supabaseResponse`; si se devuelve otra respuesta, copiar cookies y cabeceras de caché (`cache-control`, `expires`, `pragma`) [V].
- `setAll(cookiesToSet, headers)`: aplicar las cabeceras en el proxy para que una CDN no cachee respuestas con cookies de sesión. En Server Components `setAll` falla, así que va en try/catch [V].
- Cookie por defecto: `sb-<project_ref>-auth-token` [V].
- `getClaims()` verifica en local con claves asimétricas; con simétricas llama al servidor. No fiarse de `getSession()` en servidor [V].
- Refrescar la sesión en dos sitios (proxy y Server Components) puede cerrar la sesión, porque el refresh token es de un solo uso [V].
- La página no trae ejemplo de Server Action ni versiones de paquete (no verifiqué `@supabase/ssr` 0.12) [V: ausente].
- No hay patrón oficial específico de `signInAnonymously` en Server Action o Route Handler. [I] funciona igual que cualquier llamada de auth con el cliente de servidor: `setAll` escribe las cookies de sesión en la respuesta de la acción o del handler.

## 3. JWT del anónimo y RLS

- "Anonymous users use the `authenticated` role" [V]. El JWT lleva el reclamo `is_anonymous` [V]. La página no describe un reclamo `role` [V: ausente].
- Ejemplo oficial de RLS [V]:

```sql
create policy "Only permanent users can post to the news feed"
on news_feed as restrictive for insert
to authenticated
with check ((select (auth.jwt()->>'is_anonymous')::boolean) is false);
```

- Advertencias [V]: revisar las políticas existentes antes de activar anónimos, porque tienen rol `authenticated`. Las políticas permisivas se combinan con OR. Una restrictiva sola falla si ninguna permisiva devuelve true. Usar renderizado dinámico en Next.js: se ha reportado que los metadatos de usuario se cachearon entre anónimos con renderizado estático.
- [I] Para S-110a: toda política que use `to authenticated` sin filtrar por `auth.uid()` queda abierta a cualquier visitante.

## 4. Límites de tasa y MAU

- Inicio anónimo: ruta `/auth/v1/signup` (el documento lista `/signup`), limitado por IP, configurable, 30 por hora por defecto. Aplica solo si el cuerpo no trae email ni teléfono [V]. https://supabase.com/docs/guides/auth/rate-limits
- Los anónimos están excluidos de la fila general "Sign-ups and sign-ins" (30 por 5 minutos por IP) [V].
- Configurable en Authentication > Rate Limits o con `PATCH /v1/projects/{ref}/config/auth` de la Management API [V].
- Plan gratuito: 50.000 MAU [V]. https://supabase.com/docs/guides/platform/manage-your-usage/monthly-active-users
- Cuenta usuarios distintos que inician sesión o refrescan el token en el ciclo [V]. NO VERIFICADO si los anónimos cuentan. [I] lo más probable es que sí, porque inician sesión y refrescan.
- No verifiqué que el plan gratuito permita cambiar el límite de tasa (la página dice "configurable: Yes" sin distinguir planes).

## 5. Endpoint REST

- La documentación de anónimos no documenta un endpoint REST [V: ausente].
- Referencia de Auth (self-hosting-auth) documenta `POST /signup` solo como registro con email o teléfono, sin cabeceras y con un ejemplo de respuesta sin tokens [V]. https://supabase.com/docs/reference/self-hosting-auth/introduction
- La página de límites confirma que el inicio anónimo usa `/signup` cuando el cuerpo no trae email ni teléfono [V].
- [I] Forma probable, SIN VERIFICAR:

```bash
curl -s -X POST "$SUPABASE_URL/auth/v1/signup" \
  -H "apikey: $PUBLISHABLE_KEY" -H "Content-Type: application/json" \
  -d '{}'
```

  Respuesta esperada: JSON de sesión con `access_token`, `refresh_token`, `expires_in`, `token_type` y `user` (con `id` y `is_anonymous: true`). Después, `Authorization: Bearer <access_token>`.
- Que `Authorization` acepte la llave publicable (`sb_publishable_...`) en lugar del JWT: no verificado.

## 6. Borrado

- `supabase.auth.admin.deleteUser(id, shouldSoftDelete)`: `shouldSoftDelete` por defecto `false`. Requiere llave `service_role` y solo en servidor [V]. https://supabase.com/docs/reference/javascript/auth-admin-deleteuser
- Que las filas con clave foránea a `auth.users(id) on delete cascade` se eliminen: no lo vi en la documentación [V: ausente]. [I] es comportamiento estándar de Postgres. Hay que probarlo.
- Limpieza recomendada: no hay limpieza automática. La página sugiere [V]:

```sql
delete from auth.users
where is_anonymous is true and created_at < now() - interval '30 days';
```

- No verifiqué si la llave secreta nueva (`sb_secret_`) sustituye a `service_role` en `auth.admin`; la página solo habla de `service_role`.

## 7. Tiempo real

- `postgres_changes` autoriza cada evento contra cada suscriptor (respeta RLS), salvo DELETE: "RLS policies are not applied to DELETE statements" [V]. https://supabase.com/docs/guides/realtime/postgres-changes
- Para filtrar DELETE hace falta `replica identity full` [V].
- La página no dice qué JWT se usa por defecto ni que un usuario anónimo necesite `setAuth` [V: ausente]. `setAuth` se muestra para tokens propios, antes de suscribirse [V].
- [I] con `createBrowserClient` y sesión anónima, el cliente debería pasar el JWT de la sesión. Probar.
- Con más de unos 3.000 suscriptores sobre los mismos cambios, la página recomienda Broadcast [V].

## Efecto sobre S-110a

1. El criterio 1 debe prever el fallo "Signups not allowed". Plan B: activar el registro y desactivar solo el proveedor email (no verificado).
2. El endpoint `/auth/v1/signup` con `apikey` y cuerpo `{}` es hipótesis hasta probarlo.
3. Las RLS no deben fiarse de `authenticated` solo. Siempre `auth.uid()` contra `espacios`.
4. Los eventos DELETE de tiempo real no pasan por RLS.
5. El límite de 30 por hora por IP puede frenar la demo detrás de una misma IP (wifi de evento). Subirlo en Rate Limits.
6. Captcha recomendado, no exigido.

## No encontrado

Interacción registro desactivado y anónimos. Cómo cuentan los anónimos en MAU. Forma de la respuesta REST. Cascada en borrado. Versión de `@supabase/ssr` 0.12. Ejemplo oficial de Server Action. Si hace falta `setAuth` con anónimos.
