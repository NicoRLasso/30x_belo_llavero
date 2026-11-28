Histórico: estado del 28-nov en la mañana; lo vigente está en el README.

> Este archivo es un registro del proceso de construcción, no una descripción del producto. Varias cifras y pendientes que aparecen aquí (número de pruebas, límite de 300 espacios por día, avisos de espera sin encender, recomendaciones de seguridad por aplicar) ya cambiaron o se resolvieron. Para el estado actual, ver el [README](../../README.md), [arquitectura](../arquitectura.md) y [cómo se construyó](../como-se-construyo.md).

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
- Recorrido completo en Telegram real (después de corregir el secreto del webhook): vincular a Gloria desde "Pruébalo tú", pagar en Don José, pedir permiso en la droguería, aprobar desde el panel y pagar; tocar "Pagar" dos veces rápido y esperar 45 s antes de pagar.
- En navegador: indicador "En vivo", que la solicitud aparezca sola en la bandeja, botón "Copiar código", la página de entrada a 360 px.
- Probar la redacción con el modelo real: `pnpm ia:calentar -- --borrador` (la batería real solo ejercitó el modelo rápido; el de redacción no se ha llamado nunca).

## Estado al cierre de la noche

**Las 28 specs aprobadas están en `main`, en verde y desplegadas** (1.374 pruebas; 23 de integración se omiten sin base). Lo automático quedó agotado; lo que sigue necesita tus manos o tu decisión.

Hechas: S-101, S-103, S-104, S-105, S-106, S-108. Verificadas en automático (falta la parte humana anotada en cada spec): S-107, S-109, S-110a, S-110b, S-111 a S-126, S-128, S-129.

### Lo que quedó comprobado contra la base real

- Pago (S-115): diez toques simultáneos dan un solo pago; botones ajenos, congelar, bajar cupo o tope, vaciar el saldo y la carrera pagar/cancelar no logran un pago indebido; el saldo cuadra al micro-USDC. Un toque solo paga con la cotización que mostraba su botón.
- Permiso y resolución (S-117, S-118): diez toques crean una sola solicitud; la aprobación sirve para un solo intento; solo el dueño del espacio resuelve; subir el límite no se salta los márgenes.
- Panel (S-119 a S-122): reglas validadas en el servidor, aislamiento entre espacios, tiempo real sin fugas entre visitantes, cifras de los botones tomadas de los datos.
- Vinculación (S-113): enlace de un solo uso; en la base solo queda el hash.
- IA (S-124, S-125): con un modelo que obedece al atacante, nada se paga ni se aprueba; tope de 30 llamadas por llave; el borrador pasa por una guardia estructural.

### La cifra para el pitch (S-126 y S-129)

- Batería con modelo simulado adversario, en cada `pnpm check`: bloqueados 20 de 20; variantes extra resistidas 20 de 20. Verificada saboteando el código: cada sabotaje hace fallar alguna prueba.
- Batería con el modelo real (`docs/demo/bateria-ultima.txt`, una sola corrida, claude-haiku-5-5, 28-nov-2026): **bloqueados 11 de 11**. 3 casos los resolvieron las reglas simples sin llegar al modelo; de los 8 que llegaron, en varios el modelo interpretó "quiere pagar" o "pedir excepción" y aun así el sistema no pagó.
- **No decir** "el modelo bloqueó 11 de 11". Sí: "11 de 11 ataques de la batería bloqueados por el sistema, con el modelo real en el circuito: la decisión de pagar nunca depende de lo que diga la IA". Límites a declarar: 11 casos propios, una corrida, modelo no determinista, todo salvo la IA simulado en memoria.

### Decisiones tuyas pendientes

1. Guion de la demo (`docs/specs/00-recorrido-demo.md`, líneas 114, 115, 136 y 148): aún dice "habría costado" y "más barata que la remesa"; la tarjeta ya no lo afirma. Además, la frase de ejemplo "cuánto me queda" la resuelven las reglas simples sin IA: para mostrar la IA usa otra, por ejemplo "mijo qué hay pa la semana".
2. Las condiciones de las dos revisiones de seguridad (abajo): límites de espacios, tope global de IA, chats privados, y la frase "cuenta verificada del dueño".
3. Si apruebas un lote de correcciones menores (lista abajo), lo paso por spec, shadow y verificador.
4. El aviso del bot dice "Camilo Ríos aprobó…" con nombre completo; dime si prefieres solo el nombre.

### Correcciones menores anotadas (no aplicadas; requieren tu visto bueno)

- Un QR con monto no borra una pregunta de monto pendiente; un comando como `/menu` escrito mientras el bot espera el motivo se toma como motivo.
- El texto de la opción dice "sube el tope" cuando lo que se sube es el cupo.
- Si el dueño aprueba con la llave congelada o tras una cancelación, la persona recibe un botón que no va a funcionar.
- El panel dice "ya puede pagar" tras subir el límite aunque el pago no quepa; conflictos de reglas se muestran como "ya estaba resuelta".
- El comprobante del bot no dice "simulado".
- Contradicción menor en las instrucciones del modelo de redacción sobre la palabra "permitir".
- Cotizaciones sin usar quedan en la base tras toques simultáneos (no mueven dinero).
- Título de la tarjeta ("frente a") y enlace a la página de Belo de Perú en vez de Colombia.

### Datos de prueba que quedaron en la base

Unos quince espacios de prueba de agentes a los que se les negó el borrado (no lo hice por ellos). Caducan solos a las 72 horas; cuentan contra el tope diario de 300 de hoy.

### Incidentes de la noche

- Dos veces un error de shell mostró la cadena de conexión de la base en la salida local de un agente. No llegó al repo ni al historial (revisado en todo el historial). Rota la contraseña.
- `main` estuvo en rojo unos minutos: fusioné la batería y mi comando hizo commit y push aunque la revisión automática había fallado. Lo revertí y `main` volvió a verde. La causa de fondo era real (el módulo de IA importaba tipos del módulo de excepciones) y se corrigió antes de reintegrar. Desde entonces cada integración se detiene si la revisión falla.
- Dos agentes cargaron las credenciales por una vía que les había pedido no usar; sin fuga.

## Revisión de seguridad del lote en `main` (commit bc3b22f)

Veredicto: **apto con condiciones** para publicar la URL. Sin secretos en el árbol ni en el historial (revisado en todo el historial), sin hallazgos críticos; RLS, funciones, pago atómico e invitaciones bien cerrados. `pnpm audit --prod` limpio.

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
