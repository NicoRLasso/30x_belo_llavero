# Informe de la construcción nocturna

Sábado 28 de noviembre de 2026. Estado al detenerse: **todo lo que podía construirse sin credenciales está hecho, verificado e integrado en `main`**. `pnpm check` en verde con 260 pruebas.

## Hecho

| Spec | Qué es | Estado | Rondas |
|------|--------|--------|--------|
| S-101 | Base del proyecto con `check` | Hecha | Aprobada a la primera, también en un clon limpio |
| S-104 | Dominio, categorías por MCC y motor de reglas | Hecha | Aprobada a la primera; corrección de seguridad aprobada a la tercera |
| S-105 | Belo simulado | Hecha | Rechazada una vez (archivo residual); corrección de seguridad aprobada |
| S-108 | Lector de QR Bre-B y cuatro muestras | Hecha | Rechazada una vez (caracteres de dirección); corrección de seguridad aprobada |
| S-123 | Intérprete de IA | Verificada en automático | Aprobada a la primera con el modelo simulado |

Revisión de seguridad del lote (S-104, S-105, S-108): **apto, sin hallazgos críticos**. Dos hallazgos altos y cuatro medios, todos corregidos y verificados. Las condiciones para las specs siguientes están en `docs/specs/02-requisitos-seguridad-lote-g1.md`.

## Rechazado

Nada queda rechazado. Hubo cinco rechazos durante la noche, todos corregidos:

1. S-105: un archivo residual en el commit.
2. S-108: los separadores de línea Unicode y los controles de dirección sobrevivían en el nombre del comercio.
3. S-104 (corrección): el motor lanzaba una excepción si el objeto completo de reglas o de estado llegaba vacío.
4. S-104 (corrección): caracteres invisibles literales en un archivo de pruebas.
5. Revisión de seguridad: la llave del comercio salía del QR sin validar; un nombre invisible se aceptaba; la idempotencia no estaba ligada al dueño; el motor dejaba pasar con límites corruptos.

Ningún ticket necesitó subir de modelo.

## Detenido por falta de credenciales

No existe `.env.local` (o no se ha avisado que existe; la configuración del repo impide leerlo). Sin él no puede avanzar nada más:

| Necesita | Specs bloqueadas |
|----------|------------------|
| Supabase | S-103 (esquema), y por ella S-106, S-107, S-110a, S-110b, S-113 y casi todo lo demás |
| Vercel y bot de Telegram | S-111, y por ella S-109, S-112 a S-118 |
| Llave de Claude | Pruebas reales de S-123, S-124, S-125 y S-129 |

El camino crítico empieza en S-103, así que **Supabase es lo primero**.

## Pendiente humano

- Preparar las credenciales según `docs/specs/01-plan-ejecucion.md` §8a (13 variables en `.env.local`; 12 en Vercel).
- En Supabase: sesiones anónimas activadas, registro de usuarios activado, proveedor de correo desactivado, límite de inicios anónimos a 300 por hora.
- Hito 0, cuando haya despliegue: escanear los cuatro QR de `/demo/qr` con la cámara del celular.
- Hito 2: leer las respuestas del modelo real en los tres casos de referencia de S-123.

## Observaciones abiertas, sin acción inmediata

- S-123: la spec pedía el paquete `server-only` y no está instalado; hoy la llave no llega al navegador (comprobado tras compilar). Decidir en el siguiente lote si se añade.
- S-104: `evaluar` convierte cualquier error interno en `datos_invalidos`. Bloquea en vez de dejar pasar, pero puede ocultar un fallo de programación: S-106 debe registrar el error real en el servidor.
- S-108: sobreviven un punto de código sin asignar y un selector de variación mongol cuando van junto a una letra, y los homoglifos de otros alfabetos. Ninguno permite un nombre invisible.
- Los emojis compuestos del nombre de un comercio se separan en sus partes al limpiar el texto.
- El código de verificación del QR detecta errores de lectura, no autentica: no presentar el QR como "verificado".

## Efecto en el calendario

El plan preveía el recorrido completo para el sábado a las 13:00 con toda la noche disponible. La noche se detuvo al agotar lo que no necesitaba credenciales. Desde que haya credenciales, el camino crítico restante (S-103 → S-106 → S-112 → S-114 → S-115 → S-118 → S-121) son unas 7 a 8 horas de reloj con agentes en paralelo.
