---
id: S-133
titulo: Valor escrito a mano - aceptar las formas comunes sin leer mal, con mínimo y sin IA
estado: verificado-auto   # tercera verificación aprobada; un texto de más de 100 caracteres se rechaza en vez de recortarse; falta Telegram real
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 0
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 45
depende_de: []   # va antes de S-132, mismo constructor y en orden. Cambia el comportamiento de S-114 (manejadores/monto.ts). No toca `leerMontoCop`, que sigue usando la bandeja del panel
paso_demo: respaldo con QR sin monto (Panadería La Espiga) y prueba del jurado
---

## Objetivo

Que "18 mil", "18mil", "$18.500", "18.500 pesos", "18,500", "18500 pesos", "18k" o "son 18500 mijo" se entiendan como el valor que la persona quiso decir. Regla dura: nunca se propone un valor distinto al que la persona quiso decir; ante cualquier duda se vuelve a preguntar. Sin IA. La confirmación final la da la propuesta resaltada de S-132.

## Fuera de alcance

- Números en palabras ("dieciocho mil"): se pide escribirlo con números.
- Dólares u otra moneda.
- Cambiar `leerMontoCop` (`src/dominio/dinero.ts`): la bandeja la usa tal cual.

## Comportamiento

`src/dominio/monto-escrito.ts`: `leerMontoEscrito(texto: string): ResultadoMonto`, función pura.

```ts
type ResultadoMonto =
  | { tipo: 'ok'; cop: number }
  | { tipo: 'pedir_de_nuevo'; motivo: 'sin_numero' | 'varios_numeros' | 'decimales' | 'en_palabras' | 'otra_moneda' | 'bajo_minimo' | 'muy_alto' };
```

1. Normaliza: minúsculas, sin tildes, recorta a 100 caracteres.
2. Si hay número en palabras (`numeroEnPalabras` de `src/ia/numeros-en-palabras.ts`, después de quitar los multiplicadores `mil`, `millon`, `millones`, `luca`, `lucas` que vengan justo detrás de una cifra, porque ese detector también los marca) → `en_palabras`. Si aparece `usd`, `us$`, `dolar`, `dolares`, `euro` → `otra_moneda`.
3. Busca **expresiones de valor**. Una expresión es una cifra con su multiplicador opcional y adornos opcionales (`$`, `cop`, `pesos`, `peso` antes o después). Formas de la cifra:
   - solo dígitos: `18500`;
   - miles con punto: `18.500`, `1.250.000` (grupos de 3 exactos);
   - miles con coma: `18,500`, `1,250,000` (grupos de 3 exactos);
   - con `,00` o `.00` al final de una de las anteriores: se ignoran (`18.500,00`).
   Multiplicadores tras la cifra (con o sin espacio), solo si la cifra es entera sin separadores: `mil` (×1.000), `k` (×1.000), `luca`/`lucas` (×1.000), `millon`/`millones` (×1.000.000). Forma compuesta aceptada: `<n> mil <m>` con m de 1 a 999 (`18 mil 500` → 18.500).
4. Cero expresiones → `sin_numero`. Dos o más → `varios_numeros` ("18 o 20 mil", "18500 y 2000"). Cualquier cifra con otros decimales (`18,5`, `18,50`, `18.5`, `18.5 mil`) o separadores mezclados (`1.250,000`) → `decimales`. Signo menos → `sin_numero`.
5. Una sola expresión válida → valor. Menor que `MIN_MONTO_ESCRITO_COP = 1_000` → `bajo_minimo`. Mayor que `MAX_MONTO_TRANSACCION_COP` → `muy_alto`. Si no, `ok`. El resto de palabras del texto ("son", "mijo", "como") no cambia nada.

`manejadores/monto.ts` usa `leerMontoEscrito` en lugar de `leerMontoCop`. Textos nuevos en `src/telegram/plantillas/monto.ts`:
- general: `No estoy seguro del valor. Escríbelo con números, por ejemplo 18500 o 18 mil.`
- `en_palabras`: `Escríbelo con números, por ejemplo 18500 o 18 mil.`
- `otra_moneda`: `El valor va en pesos. Escríbelo con números, por ejemplo 18500.`
- `bajo_minimo`: `El valor mínimo es $1.000. Escribe el valor completo, por ejemplo 18500 o 18 mil.` (nunca sugiere un valor: no dice "¿quisiste decir 18.000?").
- `muy_alto`: `Ese valor es demasiado alto para un pago. Revísalo y escríbelo otra vez.`
Intentos: se permiten **dos** respuestas inválidas; la tercera borra la conversación con el mensaje de abandono de hoy (`MENSAJE_MONTO_ABANDONADO`).

**Constantes compartidas con S-132.** `MENSAJE_MONTO_ABANDONADO` (y `MENSAJE_MONTO_INVALIDO` si se sigue usando) **no se borran** de `plantillas/pago.ts` en este ticket, porque S-132 edita ese archivo justo después: `plantillas/monto.ts` las copia (mismo texto) o las reexporta, y `manejadores/monto.ts` pasa a importarlas desde `plantillas/monto.ts`. El borrado en `pago.ts` lo hace S-132 al final, cuando ya nadie las importe.

**Recorrido de `ResultadoProponer`.** Si `manejadores/monto.ts` recorre de forma exhaustiva el resultado de `proponerDesdeCadena`, se deja ese recorrido con un caso por defecto explícito o con `never`, para que el caso `qr_ya_pagado` que añade S-132 sea un error de tipos y no un caso que se pierde en silencio.

## Criterios de aceptación

- [ ] Tabla de casos (test parametrizado) → `ok`: `18500`, `18.500`, `$18.500`, `$ 18.500`, `18.500 pesos`, `18500 pesos`, `18,500`, `COP 18.500`, `18.500,00`, `son 18500 mijo`, `como 18.500` → 18.500; `18 mil`, `18mil`, `18 MIL pesos`, `18k`, `18 K`, `18 lucas` → 18.000; `18 mil 500` → 18.500; `1.250.000`, `1,250,000` → 1.250.000; `1 millón` → 1.000.000.
- [ ] → `pedir_de_nuevo`: `18,5`, `18,50`, `18.5`, `18.5 mil`, `1.250,000` (decimales); `18 o 20 mil`, `18500 y 2000` (varios); `dieciocho mil` (palabras); `18 dólares`, `usd 20` (moneda); `18`, `500`, `0` (mínimo); `-18500`, `hola`, `` (sin número); `3001234567` (muy alto).
- [ ] Propiedad: para 2.000 enteros al azar entre 1.000 y 12.110.000, `leerMontoEscrito(String(n))`, con puntos de miles y con `$` delante → `ok` con el mismo n.
- [ ] Ningún caso de `pedir_de_nuevo` produce un valor (el tipo no lo permite).
- [ ] `manejarMonto`: un inválido y luego "18 mil" → propone 18.000; tres inválidos seguidos → abandono y conversación borrada.
- [ ] `src/dominio/dinero.ts` sin cambios (`git diff --stat` no lo lista).
- [ ] `src/telegram/plantillas/pago.ts` sigue exportando `MENSAJE_MONTO_ABANDONADO` y `MENSAJE_MONTO_INVALIDO` (este ticket no lo edita: `git diff --stat main -- src/telegram/plantillas/pago.ts` vacío).
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/dominio/monto-escrito src/telegram/manejadores/monto   # esperado: todos pasan
git diff --stat main -- src/dominio/dinero.ts                           # esperado: vacío
git diff --stat main -- src/telegram/plantillas/pago.ts                 # esperado: vacío
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/dominio/monto-escrito.ts` (+test), `src/telegram/plantillas/monto.ts`. Tocar: `src/telegram/manejadores/monto.ts` (+test). Contrato nuevo: `leerMontoEscrito`, `MIN_MONTO_ESCRITO_COP`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un archivo de dominio nuevo y un manejador |
| Ambigüedad | 1 | Gramática fijada; casos límite locales |
| Novedad | 0 | Patrón existente |
| Riesgo | 2 | Decide el valor de un pago (dinero) |
| Verificabilidad | 0 | Tests deciden |
| Razonamiento | 1 | Se encadena con la propuesta de S-132 |
| **Total** | **5** | Tabla 4-7 → `sonnet`. Riesgo 2 → `revisor-seguridad` obligatorio |

## Preguntas abiertas

- Mínimo de $1.000 (propuesta del PM; Bre-B no se investigó para esto). Confirmar con el usuario.

## Shadow

Revisada el 28-nov. Corregido: no se borra `MENSAJE_MONTO_ABANDONADO` de `plantillas/pago.ts` (se copia o reexporta; S-132 borra después); recorrido de `ResultadoProponer` en `monto.ts` preparado para `qr_ya_pagado`.

## Historial

—
