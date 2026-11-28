# Requisitos de seguridad derivados de la revisión del lote G1

Origen: `revisor-seguridad` sobre S-104, S-105 y S-108 (commit `2fdb41e`, 28 de noviembre de 2026). Veredicto: **apto para seguir construyendo, con condiciones**. Sin hallazgos críticos.

Este documento no cambia el alcance: precisa cómo deben cumplirse criterios de seguridad que las specs ya exigen. El constructor de cada spec nombrada abajo debe leerlo; el verificador y el revisor lo usan como lista de comprobación.

## Correcciones sobre specs ya hechas (en curso)

| Id | Severidad | Spec | Corrección |
|----|-----------|------|------------|
| A1 | Alta | S-108 | Validar con lista blanca `llaveComercio` (según tipo de llave), `trxid` (`^[A-Za-z0-9._-]{1,35}$`) y `red` (`^[A-Z0-9]{2,10}$`); rechazar con `TLV_MAL_FORMADO` lo que no cumpla |
| A2 | Alta | S-108 | Nombre y ciudad: política en vez de lista de exclusión (normalizar a NFC, quitar categorías de formato, control, sustitutos, uso privado y separadores de línea, selectores de variación y rellenos invisibles; unificar espacios; limitar marcas combinantes; exigir al menos una letra o dígito; medir longitud por puntos de código) |
| M1 | Media | S-108 | Exigir los identificadores de red esperados en los tags 26, 49 y 50; rechazar más de una sub-llave en el tag 26; tratar el tag 91 como no verificado |
| M2 | Media | S-105 | Idempotencia por `(dueño, clave)` con huella de la petición; clave reutilizada con otra huella → `CLAVE_REUTILIZADA`; comprobar la propiedad antes de devolver un resultado previo |
| M3 (parte) | Media | S-105 | Tope superior de monto en `cotizar` |
| M4 | Media | S-104 | `evaluar` valida que todos los números de reglas y estado sean enteros seguros no negativos (y `maxPagosDia >= 1`); si no, `bloqueado` |
| B2 | Baja | S-105 | Una sola `formatoUsdc` (la de `src/dominio/dinero.ts`, que redondea hacia arriba) |
| B8 | Baja | S-108 | Separar el generador y el hash (`node:crypto`) del lector, para que el lector se pueda importar desde cualquier entorno |

## Condiciones para specs futuras

### S-106 — Belo sobre Supabase con pago atómico
- Unicidad `unique(dueno_id, clave_idempotencia)` y huella de la petición; misma clave con otra huella → error, no el resultado guardado.
- La función de pago compara `p_swap` y `p_clave` contra el intento y contra el dueño de la sesión.
- Revalida en SQL: llave `activa`, intento en estado válido, swap del mismo intento, y toma `monto` y `comercio` del intento, no de parámetros.
- Una sola transacción de Postgres con `for update`; si algo falla, no queda nada a medias.
- Al leer filas de reglas y estado, valida con Zod antes de pasarlas al motor.

### S-111 y S-112 — Cliente y webhook de Telegram
- Los mensajes se envían sin `parse_mode`, o escapando con la función del formato elegido. Si se usa HTML, escapar `&`, `<` y `>`. No usar el Markdown clásico.

### S-114 — Propuesta de pago desde el QR
- Mostrar siempre el nombre y la llave ya saneados antes de que la persona confirme, con el nombre entre comillas o en bloque de código para que no parezca parte del mensaje del bot.
- La categoría sale del MCC con `categoriaDeMcc`, nunca del nombre.
- Recortar espacios de la cadena antes de pasarla al lector (el lector no recorta).
- El CRC no autentica: cualquier persona puede fabricar un QR válido. El control real son las reglas de la llave y la confirmación de la persona; no presentar el QR como "verificado".

### S-115 — Confirmación y pago
- La clave de idempotencia la genera el servidor de forma determinista a partir del intento; nunca llega en el cuerpo del webhook ni en el `callback_data` del botón. Un doble toque produce la misma clave.
- Justo antes de ejecutar, llamar a `evaluar` con el estado fresco. No ejecutar si el resultado no es `permitido`, salvo excepción aprobada y ligada a ese intento y ese monto.

### S-118 — Resolución de la excepción
- La aprobación queda atada a un intento y un monto concretos; no es una bandera genérica reutilizable.

### S-119 a S-121 y S-128 — Panel y página de entrada
- Prohibido `dangerouslySetInnerHTML` con datos externos. El nombre del comercio se muestra dentro de `<bdi>` (o con `unicode-bidi: isolate`).

### S-123, S-124 y S-125 — IA
- Ningún texto del QR llega a un modelo sin haber pasado el saneo de A1 y A2.
- Llega solo como dato, en JSON o en un bloque etiquetado como texto no confiable; nunca concatenado a las instrucciones.
- El modelo sigue sin recibir montos, llaves ni herramientas.

### S-122, S-125 y S-128 — Filtro de palabras prohibidas
- El filtro de `src/dominio/palabras-prohibidas.ts` es un apoyo para no escribir promesas indebidas en textos propios; no es una defensa contra un atacante. Se evade con espacios, guiones, caracteres de ancho cero o sustituciones.
- `src/belo/tasa-fija.ts` nombra a la Superfinanciera como fuente de la TRM. Es un dato de fuente, no una afirmación regulatoria: si un texto que incluye esa etiqueta pasa por el filtro, tratarlo como excepción explícita y documentada.

## Observaciones sin acción inmediata

- La página `/demo/qr` es pública y sus QR solo sirven en el simulador. Los PNG no llevan una marca visible de "DEMO": añadirla si se imprimen.
- El hook de git contra secretos requiere activarse en cada clon con `git config core.hooksPath .githooks`; `gitleaks` no está instalado.
- No se ejecutó auditoría de dependencias.
