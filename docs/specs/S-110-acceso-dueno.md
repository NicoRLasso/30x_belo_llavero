---
id: S-110
titulo: Acceso mínimo del dueño con Supabase Auth (una cuenta, sin registro)
estado: descartada   # reemplazada por S-110a y S-110b (cambio de alcance del usuario: espacio por visitante, sin contraseña)
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 1
  riesgo: 2
  verificabilidad: 1
  razonamiento: 1
  total: 7
modelo: sonnet
estimado_min: 45
depende_de: [S-103, I-5, tecnico-llavero §5, §6]
paso_demo: 1 a 6 (el panel no queda abierto a cualquiera)
---

## Objetivo

Que el panel y sus acciones solo los use el dueño de la demo, con lo más simple que sea honesto: Supabase Auth con correo y contraseña, **registro desactivado** y una sola cuenta creada a mano. La sesión del dueño hace que RLS (S-103) y el tiempo real (S-121) funcionen sin trucos.

## Fuera de alcance

Registro, recuperación de contraseña, varios dueños, "iniciar sesión con Belo" (se menciona como producción).

## Requiere del usuario (bloqueante)

En Supabase: registro desactivado, usuario del dueño creado (correo y contraseña), su UUID en `DEMO_DUENO_ID`.

## Criterios de aceptación

- [ ] `src/auth/servidor.ts` (`server-only`): `crearClienteSesion()` con `@supabase/ssr` y la llave publicable (técnico §6); `exigirDueno(): Promise<{ id: string; email: string }>` que valida el usuario con `auth.getUser()` (no solo la cookie) y lanza `NoAutorizado` si no hay sesión.
- [ ] `src/auth/navegador.ts`: `crearClienteNavegador()` con la llave publicable (lo usa S-121 para tiempo real).
- [ ] Protección de rutas con el archivo de Next 16 que reemplaza al middleware ("Proxy", técnico §5; nombre de archivo, firma y runtime según I-5): `/panel/**` sin sesión → redirige a `/login`; `/api/panel/**` y `/api/demo/**` sin sesión → 401. `/api/telegram/**`, `/api/salud/**`, `/demo/qr` y `/login` quedan fuera.
- [ ] La protección de rutas **no es la única barrera**: cada Server Action y Route Handler del panel llama a `exigirDueno()` (se documenta en `src/auth/LEEME.md` en tres líneas, para los tickets siguientes).
- [ ] `/login` (`src/app/login/page.tsx` + Server Action): correo y contraseña; error genérico "Correo o contraseña incorrectos"; al entrar, redirige a `/panel`. Botón "Salir" disponible como componente `src/auth/BotonSalir.tsx`.
- [ ] `/panel` provisional (`src/app/panel/page.tsx`) que muestra "Hola, <correo>" (S-119 lo reemplaza).
- [ ] Ninguna variable secreta en el navegador: el bundle del cliente no contiene `sb_secret_`.
- [ ] `pnpm check` en verde.

## Verificación

```bash
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" "$APP_URL/panel"         # esperado: 307 (o 302/303) hacia /login
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$APP_URL/api/panel/prueba"        # esperado: 401
curl -s -o /dev/null -w "%{http_code}\n" "$APP_URL/api/salud/qr"                     # esperado: 200 (no protegido)
pnpm build && grep -rl "sb_secret_" .next/static ; echo "exit=$?"                     # esperado: exit=1
pnpm check; echo "exit=$?"
```

Manual: entrar con la cuenta del dueño → "Hola, <correo>"; contraseña mala → error genérico; "Salir" → vuelve a `/login`; intentar registrarse desde la API de Supabase con la llave publicable → rechazado.
Después del `verificador`: **`revisor-seguridad` obligatorio** (regla 2).

## Archivos y contratos

Crear: `src/auth/servidor.ts`, `src/auth/navegador.ts`, `src/auth/BotonSalir.tsx`, `src/auth/LEEME.md`, el archivo de protección de rutas de Next 16 en `src/` (según I-5), `src/app/login/page.tsx`, `src/app/login/acciones.ts`, `src/app/panel/page.tsx` (provisional).
Contrato nuevo: `exigirDueno()`, `crearClienteSesion()`, `crearClienteNavegador()`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo de autenticación y una página |
| Ambigüedad | 1 | Detalles del archivo Proxy pendientes de I-5 |
| Novedad | 1 | `@supabase/ssr` y Proxy de Next 16, librerías conocidas en primer uso |
| Riesgo | 2 | Autenticación y permisos |
| Verificabilidad | 1 | curl y prueba manual simple |
| Razonamiento | 1 | Depende de S-103 y de la cuenta creada |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica (novedad 1) |

## Shadow

Pendiente.

## Historial

—
