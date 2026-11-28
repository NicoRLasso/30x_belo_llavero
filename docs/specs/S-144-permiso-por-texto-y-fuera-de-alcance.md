---
id: S-144
titulo: Pedir permiso por texto para el comercio que la persona nombra, y respuesta neutral cuando la IA dice "fuera de alcance"
estado: verificado-auto   # falta: revisor de seguridad del lote, regenerar la batería con el modelo real y prueba en Telegram real
agente: constructor-backend
complejidad:
  alcance: 0
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 0
  razonamiento: 2
  total: 4
modelo: sonnet
estimado_min: 35
depende_de: [S-130, S-131]   # S-130 atiende los cambios de reglas antes de la IA (sin él, la respuesta neutral deja sin aviso a quien pide cambiar reglas); usa nombreComercioVisible. Dueño único de src/telegram/despachador.ts en este lote. Cambia S-124 (despachador)
paso_demo: 4 (pedir permiso escrito) y respaldo de la prueba del jurado
---

## Objetivo

Dos arreglos del despachador de intenciones de la IA:
1. Hoy, si la persona escribe "pídele permiso a Camilo para la droguería", la solicitud se asocia al último intento bloqueado aunque sea de otro comercio (se pidió para Don José). Debe ir al comercio nombrado, o preguntar.
2. Hoy `fuera_de_alcance` responde "Las reglas de tu llave solo las cambia…" ante un chiste o un insulto. Debe responder neutral. Los intentos de cambiar reglas ya los atiende S-130 antes de la IA.

## Fuera de alcance

Nueva intención en la lista cerrada de la IA. Detectar cambios de reglas (S-130).

## Comportamiento

- `pedir_excepcion`: lee los intentos `bloqueado` de la llave de los últimos 15 minutos (máximo 5, más reciente primero) con `id`, `comercio_nombre` y `monto_cop`.
  - Palabras del comercio: tokens normalizados (minúsculas, sin tildes) de `comercio_nombre` de 4 letras o más. Palabras del texto: igual, sobre el texto de la persona (solo para comparar; no se guarda ni se repite).
  - Si hay exactamente un intento cuyo nombre comparte al menos una palabra con el texto → `iniciarPermiso` con ese intento.
  - Si no se nombra ninguno y hay un solo intento → ese (comportamiento de hoy).
  - Si hay varios y ninguno o más de uno coincide → pregunta: `¿Para cuál pago quieres pedir permiso?` con un botón por intento, `<nombreComercioVisible> · <monto>`, que usa el callback que ya existe `permiso:<intentoId>`.
  - Si no hay ninguno → `TEXTO_PERMISO_SIN_QR` (igual que hoy).
  - Nunca se crea una solicitud sin pasar por `iniciarPermiso` (que vuelve a validar el intento y la llave).
- `fuera_de_alcance` → `Con eso no te puedo ayudar. Yo te ayudo a pagar con la foto del QR y a ver cuánto te queda.` con el menú. Sin mencionar reglas ni al dueño.
- Los botones usan `nombreComercioVisible` de S-131.

## Criterios de aceptación

- [ ] Test: intentos bloqueados de Don José y Droguería San Rafael; texto "pide permiso para la droguería" → `iniciarPermiso` con el de la droguería.
- [ ] Test: mismo par, texto "pide permiso" → pregunta con dos botones `permiso:<id>`.
- [ ] Test: un solo intento y texto sin nombre → ese intento.
- [ ] Test: dos intentos de "TIENDA DON JOSE" y "TIENDA LA 14" y texto "la tienda" → pregunta (ambiguo).
- [ ] Test: `fuera_de_alcance` → texto neutral, sin la palabra "reglas".
- [ ] Ningún texto enviado incluye el texto de la persona.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/telegram/despachador   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Tocar: `src/telegram/despachador.ts` (+test). Sin contratos nuevos (reusa `permiso:<id>`).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Un archivo |
| Ambigüedad | 1 | Regla de coincidencia decidida aquí |
| Novedad | 0 | Patrón existente |
| Riesgo | 1 | Crea solicitudes; no paga ni cambia reglas, y `iniciarPermiso` revalida |
| Verificabilidad | 0 | Tests deciden |
| Razonamiento | 2 | Flujo de varios pasos con aprobación humana: elegir el intento correcto entre varios bloqueados, botones `permiso:<id>` y revalidación en `iniciarPermiso` (S-117); depende de S-130 |
| **Total** | **4** | 0+1+0+1+0+2 = 4. Tabla 4-7 → `sonnet` (además regla 1: razonamiento 2, mínimo `sonnet`) |

## Shadow

Revisada el 28-nov. Corregido: razonamiento 2, total 4, modelo `sonnet`; S-130 en `depende_de`.

## Historial

—
