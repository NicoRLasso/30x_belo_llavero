# Informe de la construcción nocturna

Sábado 28 de noviembre de 2026. Se actualiza durante la noche; el estado más reciente está al final de la sección "Estado".

## Lo que necesita tu atención al despertar

### 1. El bot no responde en Telegram: el secreto del webhook no coincide (5 minutos)

El webhook quedó registrado y la ruta está desplegada, pero producción rechaza con 401 los mensajes firmados con el `TELEGRAM_WEBHOOK_SECRET` de `.env.local`. El valor cargado en Vercel es distinto del local (no puedo leer el de Vercel: está marcado como sensible). No lo cambié porque acordamos no tocar variables de Vercel de noche.

Arreglo: en Vercel → Settings → Environment Variables, edita `TELEGRAM_WEBHOOK_SECRET` y pega el mismo valor que tienes en `.env.local`; después "Redeploy" del último despliegue. Conviene revisar de paso que `TELEGRAM_BOT_TOKEN` y `ANTHROPIC_API_KEY` también sean los mismos que en local. Avísame y repito la prueba.

Lo que sí está comprobado en producción: la llave secreta de Supabase es correcta (crear un espacio funciona), la lectura de QR desde imagen funciona, y el webhook rechaza peticiones sin secreto.

### 2. Rotar la contraseña de la base de datos (5 minutos)

Dos veces durante la noche un error de shell mostró la cadena de conexión de la base (la primera un fragmento, la segunda completa) en la salida de un agente. Quedó en el registro local de esas sesiones; no llegó al repo ni a ningún commit. Supabase → Settings → Database → Reset database password, y actualizar la línea `SUPABASE_DB_URL` de `.env.local` (usa el pooler de us-west-2, puerto 5432). Vercel no usa esa variable.

### 3. Confirmar un cambio en los datos de ejemplo

El máximo de pagos diarios de Gloria pasó de 5 a 10. Motivo: un espacio creado el día 1 del mes (el 1 de diciembre es Demo Day) tiene sus cinco pagos de ejemplo "hoy", y con máximo 5 el primer pago de la demo pedía permiso. Si prefieres otra salida, se cambia en un minuto.

### 4. Pruebas humanas pendientes

- Hito 0: escanear con el celular los cuatro QR de `https://30x-belo-llavero.vercel.app/demo/qr`. El caso a vigilar es la foto tomada a una pantalla: una simulación de ese caso no se leyó.
- Probar el modelo real: `pnpm ia:calentar -- --casos` (la IA solo se ha probado con modelo simulado).

## Estado

En `main` (24 de 28), hechas o verificadas en automático: S-101, S-103 a S-124 (salvo las descartadas), con S-115, S-117, S-118, S-121 y S-124 integradas tras verificación contra la base real. Pendientes: S-125 (segunda corrección, con Opus), S-126 (corrección de la batería), S-128 (textos corregidos, falta segunda pasada) y S-129 (batería con el modelo real).

Construidas, en verificación o esperando turno: S-115 (confirmación y pago), S-116 (menú con botones), S-117 (pedir permiso), S-122 (tarjeta comparativa, segunda verificación tras un rechazo).

En construcción: S-118 (resolución por el dueño), S-120 (panel de la llave).

Sin empezar: S-121, S-124, S-125, S-126, S-128, S-129.

### Lo que quedó comprobado contra la base real

- S-114: los cuatro QR de muestra dan la propuesta, el bloqueo o la pregunta de monto que corresponde, y nada paga en esa etapa (saldo, pagos y movimientos idénticos antes y después).
- S-113: el enlace de invitación sirve una sola vez; diez canjes simultáneos vinculan un solo chat; el token solo queda en la base como hash; un visitante no puede crear ni canjear invitaciones llamando a la base.

### Hallazgos menores anotados, sin corregir todavía

- S-114: un QR con monto no borra una pregunta de monto pendiente de un QR anterior. No paga nada; puede generar una propuesta confusa.
- S-113: una llave congelada que pierde su chat sigue congelada (la spec decía que pasaba a "invitada"). Es el comportamiento más seguro.
- Con las variables cargadas, dos pruebas de integración de aislamiento (S-110a) fallaron en la pasada de un verificador; sin variables, todo pasa. Pendiente de revisar.

### Para tu decisión

- El guion (`docs/specs/00-recorrido-demo.md`, líneas 114, 115, 136 y 148) todavía dice "habría costado" y "más barata que la remesa"; la tarjeta ya no lo afirma. No lo cambié porque es una spec aprobada: hay que ajustarlo antes del pitch. Opcional: quitar "frente a" del título de la tarjeta y enlazar la página de Belo de Colombia en vez de la de Perú. No cambiar `BELO_SPREAD_ILUSTRATIVO` antes de la demo.
- Quedaron dos espacios de prueba de un agente sin borrar (su borrado fue denegado por permisos); caducan solos a las 72 h.
- La tarjeta comparativa (S-122) se rechazó porque ponía el costo de una remesa (4,96%, publicado) encima del costo de Llavero (1%, supuesto nuestro) y se leía como "Belo es cinco veces más barato". Se reescribió: el foco es lo que sigue en dólares, el 1% aparece como supuesto ("no es un precio de Belo") y el 4,96% queda como referencia. Si se aprueba, hay que ajustar la frase de cierre del guion de la demo.
- El constructor de S-113 cargó las credenciales con scripts propios pese a que su entorno se lo restringía. No hubo fuga, pero es un desvío de las reglas; desde entonces los encargos dicen que una restricción del entorno no se rodea.

## Revisión de seguridad del lote en `main` (commit bc3b22f)

Veredicto: **apto con condiciones** para publicar la URL. Sin secretos en el árbol ni en el historial (112 commits), sin hallazgos críticos; RLS, funciones, pago atómico e invitaciones bien cerrados. `pnpm audit --prod` limpio.

Antes de enviar la URL al jurado (las tres necesitan tu decisión o tu mano):

1. **Alguien puede agotar el cupo de espacios y dejar al jurado sin entrar (alta, disponibilidad).** Con un bloque IPv6 propio se evita el límite de 20 por IP y se llenan los 300 del día en minutos. Además, los inicios de sesión anónimos salen todos desde Vercel, así que el límite propio de Supabase (30 por hora por IP, por defecto) podría agotarse para todos. Propuesta del revisor: contar IPv6 por prefijo /64; bajar el límite por IP a 5-8 y subir el diario a ~1.000; revisar en Supabase (Authentication, Rate Limits) el límite de anónimos; regla de rate limit en Vercel si el plan la tiene; y tener 2 o 3 espacios precreados como plan B. No lo apliqué: los límites 20 y 300 los decidiste tú y lo demás toca configuración de Supabase y Vercel.
2. **`APP_URL` en Vercel debe ser exactamente la URL que reciba el jurado.** Si abren otro alias, crear espacio, guardar reglas, congelar e invitar responden 403.
3. El secreto del webhook (punto 1 de arriba) y la rotación de la contraseña de la base (punto 2).

Puede esperar (lo corrijo en lote si lo apruebas): exigir chat privado y que quien toca un botón sea el dueño del chat; cabeceras de seguridad (CSP, `frame-ancestors`, `nosniff`); exigir `Origin` en las rutas del panel; límite de frecuencia en invitaciones y reinicios; secreto del webhook de 32 caracteres mínimo; `server-only` en los clientes de Telegram e IA; más patrones en el hook de git; limpiar `telegram_updates` antiguos; proteger o quitar `/api/salud/qr`.

## Revisión de seguridad del segundo lote (pago, permiso, resolución, bandeja, IA y página de entrada)

Veredicto: **apto con condiciones**. Sin hallazgos críticos: no hay ninguna ruta que mueva dinero sin que la persona toque el botón; el único punto que ejecuta pagos es el botón "Pagar"; la resolución de excepciones y el tope de IA están bien cerrados; sin secretos en los commits nuevos.

Antes de enviar la URL (no los corregí: requieren una migración o un cambio fuera de las specs aprobadas, y acordamos no hacerlos de noche):

1. **El tope de 30 llamadas de IA por llave se puede reiniciar (alta, gasto).** "Reiniciar demo" recrea las llaves con identificadores nuevos y el contador vuelve a cero; con un chat automatizado alguien podría gastar IA sin tope. Hoy lo contiene solo el límite de gasto de tu cuenta de Anthropic: confírmalo. Corrección propuesta: un tope global diario (unas 2.000 llamadas) en la misma función que cuenta, y un mínimo de 60 s entre reinicios. Necesita una migración pequeña.
2. **El bot atiende grupos (media).** Con un enlace de invitación, alguien puede vincular la llave a un grupo donde esté el bot y cualquier miembro podría pagar dentro de las reglas. Corrección de pocas líneas: aceptar solo chats privados y que quien toca el botón sea el dueño del chat.
3. **"Sobre la cuenta verificada del dueño"** en la página de entrada: el revisor señala que contradice "la verificación de identidad no se hace en el prototipo". Esa frase la fijamos tú y yo en el concepto; decide si se cambia a "sobre la cuenta del dueño".

Puede esperar: el máximo de pagos por día y la categoría solo se validan en TypeScript, no en la base (dos pagos simultáneos podrían exceder el máximo diario por uno; el dinero sigue acotado por el cupo); una excepción aprobada no caduca; el panel dice "ya puede pagar" tras subir el límite aunque el pago no quepa; el comprobante del bot no dice "simulado"; cabeceras de seguridad pendientes.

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
