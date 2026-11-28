# Informe de la construcción nocturna

Sábado 28 de noviembre de 2026. Se actualiza durante la noche; el estado más reciente está al final de la sección "Estado".

## Lo que necesita tu atención al despertar

### 1. El bot no responde en Telegram: el secreto del webhook no coincide (5 minutos)

El webhook quedó registrado y la ruta está desplegada, pero producción rechaza con 401 los mensajes firmados con el `TELEGRAM_WEBHOOK_SECRET` de `.env.local`. El valor cargado en Vercel es distinto del local (no puedo leer el de Vercel: está marcado como sensible). No lo cambié porque acordamos no tocar variables de Vercel de noche.

Arreglo: en Vercel → Settings → Environment Variables, edita `TELEGRAM_WEBHOOK_SECRET` y pega el mismo valor que tienes en `.env.local`; después "Redeploy" del último despliegue. Conviene revisar de paso que `TELEGRAM_BOT_TOKEN` y `ANTHROPIC_API_KEY` también sean los mismos que en local. Avísame y repito la prueba.

Lo que sí está comprobado en producción: la llave secreta de Supabase es correcta (crear un espacio funciona), la lectura de QR desde imagen funciona, y el webhook rechaza peticiones sin secreto.

### 2. Rotar la contraseña de la base de datos (5 minutos)

Un agente provocó un mensaje de error de `psql` que incluía un fragmento de la contraseña de la base. Quedó en el registro local de esa sesión; no llegó al repo ni a ningún commit. Supabase → Settings → Database → Reset database password, y actualizar la línea `SUPABASE_DB_URL` de `.env.local` (usa el pooler de us-west-2, puerto 5432). Vercel no usa esa variable.

### 3. Confirmar un cambio en los datos de ejemplo

El máximo de pagos diarios de Gloria pasó de 5 a 10. Motivo: un espacio creado el día 1 del mes (el 1 de diciembre es Demo Day) tiene sus cinco pagos de ejemplo "hoy", y con máximo 5 el primer pago de la demo pedía permiso. Si prefieres otra salida, se cambia en un minuto.

### 4. Pruebas humanas pendientes

- Hito 0: escanear con el celular los cuatro QR de `https://30x-belo-llavero.vercel.app/demo/qr`. El caso a vigilar es la foto tomada a una pantalla: una simulación de ese caso no se leyó.
- Probar el modelo real: `pnpm ia:calentar -- --casos` (la IA solo se ha probado con modelo simulado).

## Estado

Hechas o verificadas en automático, en `main`: S-101, S-103, S-104, S-105, S-106, S-107, S-108, S-109, S-110a, S-111, S-112, S-123.

En curso al escribir esto: S-110b (límites, en verificación), S-113 (vinculación, en construcción), S-114 (propuesta de pago, en verificación), S-115 (confirmación y pago, en construcción), S-119 (panel, en segunda verificación).

Sin empezar: S-116, S-117, S-118, S-120, S-121, S-122, S-124, S-125, S-126, S-128, S-129.

## Cómo fue

- Cada spec pasa por un verificador independiente; las que tocan dinero, acceso o secretos pasan además por revisión de seguridad.
- Rechazos corregidos hasta ahora: archivo residual (S-105); caracteres de dirección en el nombre del comercio (S-108); el motor lanzaba con datos vacíos (S-104); llave del comercio sin validar y nombre invisible aceptado (S-108, revisión de seguridad); idempotencia sin atar al dueño (S-105); ruta de archivo de Telegram sin validar (S-111); pagos de ejemplo agolpados el día 1 del mes (S-107); espacio vencido que seguía mostrando el panel (S-119).
- El verificador del pago atómico (S-106) intentó duplicar y robar dinero con pagos concurrentes, carrera de cupo y suplantación, sin lograrlo.
- Ningún ticket necesitó subir de modelo.

## Entorno real, distinto de lo previsto

- Supabase quedó en us-west-2; la conexión directa no resuelve por IPv4, se usa el pooler.
- `psql` se instaló con Homebrew (`libpq`).
- La CLI de Supabase es la 3.4; las migraciones se aplican solo con `psql`.
- Había un proyecto duplicado en Vercel; se eliminó con tu aprobación. Se añadió `APP_URL`.
- El paquete `server-only` no estaba instalado; se añadió.

## Observaciones abiertas, sin acción inmediata

- La IP para el límite de espacios se toma de `x-real-ip`; hay que confirmar en producción que Vercel la fija y el cliente no puede alterarla.
- Una petición sin cabecera `Origin` puede crear espacios; lo acotan los límites de S-110b. La URL de la demo no se envía a HackRadar hasta que S-110b esté verificada.
- El motor de reglas convierte cualquier error interno en `datos_invalidos`: bloquea en vez de dejar pasar, pero puede ocultar un fallo de programación.
- El código de verificación del QR detecta errores de lectura, no autentica: no presentar el QR como "verificado".
- `gitleaks` no está instalado; el hook de git usa patrones básicos.
