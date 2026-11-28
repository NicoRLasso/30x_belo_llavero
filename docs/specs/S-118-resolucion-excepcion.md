---
id: S-118
titulo: Resolución de la excepción por el dueño - aprobar una vez, subir el límite o rechazar
estado: verificado-auto   # falta: aprobar desde el panel y pagar en Telegram real (Hito 1)
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 1
  razonamiento: 2
  total: 7
modelo: sonnet
estimado_min: 45
depende_de: [S-110a, S-115, S-117]
paso_demo: 4
---

## Objetivo

Un endpoint del panel con el que el dueño resuelve una solicitud pendiente con una de tres acciones, y el aviso correspondiente en el chat de la persona: si se aprueba, llega el botón **Pagar** (que pasa por S-115, con nueva cotización).

## Fuera de alcance

La bandeja visual (S-121).

## Contrato

`POST /api/panel/excepciones/[id]` (`src/app/api/panel/excepciones/[id]/route.ts`; `params` es una `Promise`, técnico §5):
```ts
type Cuerpo = { accion: 'aprobar_una_vez' } | { accion: 'subir_limite'; nuevoLimiteCop: number } | { accion: 'rechazar' };
// 200 → { ok: true; estado: 'aprobada_una_vez' | 'limite_subido' | 'rechazada'; aviso: 'enviado' | 'fallo_envio' }
// 400 cuerpo inválido · 401 sin sesión · 404 no es del dueño o no existe · 409 ya resuelta
```
Validación con zod. `exigirDueno()` (S-110a) y verificación de que la solicitud es del espacio de la sesión.

## Comportamiento (`src/excepciones/resolver.ts`)

Resolución atómica: `update solicitudes_excepcion set estado = … where id = … and estado = 'pendiente' returning`; sin fila → 409 (dos clics no resuelven dos veces).
- `aprobar_una_vez` → intento `aprobado_excepcion`; mensaje al chat: "<dueño> aprobó tu pago de $186.000 en DROGUERIA SAN RAFAEL." con `[Pagar](pagar:<intentoId>)` `[Cancelar](cancelar:<intentoId>)`. La cotización se hace al tocar Pagar (S-115, paso 5). **La aprobación no vence en el prototipo**: el intento queda `aprobado_excepcion` hasta que Gloria pague o cancele, o hasta que el espacio caduque (72 h, S-110b); se dice así en el pitch si preguntan.
- `subir_limite` → solo si los motivos son `supera_tope` y/o `supera_cupo` (si no, 400). Sube `tope_pago_cop` (si el motivo fue el tope) o `cupo_cop` (si fue el cupo) a `nuevoLimiteCop`; exige `nuevoLimiteCop` entero, mayor que el valor actual y ≤ 5.000.000, y que `tope ≤ cupo` se mantenga. Vuelve a evaluar el intento con las reglas nuevas: si queda `permitido` → intento `propuesto` y el mismo mensaje de aprobado con botón Pagar ("<dueño> subió tu límite…"); si no → "<dueño> subió tu límite, pero este pago todavía no cabe." e intento `cancelado`.
- `rechazar` → intento `cancelado`; mensaje "<dueño> no aprobó el pago de $186.000 en DROGUERIA SAN RAFAEL."
- Auditoría `excepcion_resuelta` con la acción, actor `dueno`.
- Si el envío a Telegram falla, la resolución queda hecha y la respuesta dice `aviso: 'fallo_envio'` (el panel lo muestra).
- Ningún camino de este módulo llama a `pagos.ejecutar`: aprobar solo habilita el botón.

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests con dependencias simuladas: las tres acciones con sus estados y mensajes; segunda resolución → 409; solicitud de otro dueño → 404; sin sesión → 401; `subir_limite` con categoría no permitida → 400; `nuevoLimiteCop` menor o igual al actual → 400; subir el tope a 186.000 deja el intento `propuesto`.
- [ ] Test con espía: `pagos.ejecutar` nunca se llama desde `resolver.ts`.
- [ ] Desplegado, con la cookie del espacio del verificador y la solicitud de S-117: `POST /api/panel/excepciones/<id>` `{"accion":"aprobar_una_vez"}` → 200 (con `aviso: 'fallo_envio'`, porque el chat es sintético); repetir → 409; con la cookie de **otro** espacio → 404; luego `--callback "pagar:<intento>"` → movimiento con `excepcion_id`.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Paso 4 completo: aprobar desde el panel, recibir el botón en Telegram real, pagar pasados 40 s y ver la recotización.

## Verificación

```bash
pnpm test -- src/excepciones/resolver src/app/api/panel/excepciones   # esperado: todos pasan
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$APP_URL/api/panel/excepciones/00000000-0000-0000-0000-000000000000" -d '{"accion":"rechazar"}'   # esperado: 401
SOL=$(curl -s -b "$COOKIE_JAR" "$APP_URL/api/panel/estado" | jq -r '.solicitudes[0].id')
curl -s -b "$COOKIE_JAR" -X POST "$APP_URL/api/panel/excepciones/$SOL" -H 'Content-Type: application/json' -d '{"accion":"aprobar_una_vez"}' | jq .ok    # esperado: true
curl -s -o /dev/null -w "%{http_code}\n" -b "$COOKIE_JAR" -X POST "$APP_URL/api/panel/excepciones/$SOL" -H 'Content-Type: application/json' -d '{"accion":"aprobar_una_vez"}'   # esperado: 409
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo.

## Archivos y contratos

Crear: `src/excepciones/resolver.ts`, `src/excepciones/resolver.test.ts`, `src/app/api/panel/excepciones/[id]/route.ts`. Tocar: `src/telegram/plantillas/excepcion.ts` (añade los avisos de resolución).
Contrato nuevo: el endpoint de arriba (lo usa S-121).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Módulo de excepciones y una ruta |
| Ambigüedad | 1 | Textos y bordes de `subir_limite` con margen local |
| Novedad | 0 | Patrones existentes |
| Riesgo | 2 | Permisos del dueño y habilitación de un pago fuera de reglas |
| Verificabilidad | 1 | Tests y prueba manual |
| Razonamiento | 2 | Aprobación humana entre dos canales, con estado |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica |

## Shadow

Pendiente.

## Historial

—
