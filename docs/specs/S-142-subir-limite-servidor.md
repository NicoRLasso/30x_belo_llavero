---
id: S-142
titulo: Subir el límite - el servidor solo acepta valores con los que el pago sí cabe, y el texto dice qué regla sube
estado: verificado-auto   # segunda verificación aprobada; integración 9 de 9 contra la base real; pendiente menor: la guardia de IA aún admite subir límite con un motivo de monto más otro que no lo es (el servidor lo rechaza)
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 0
  razonamiento: 2
  total: 6
modelo: sonnet
estimado_min: 40
depende_de: []   # cambia S-117 (texto de la opción en la plantilla) y S-118 (validación de subir el límite). S-143 usa su contrato
paso_demo: 4 (bandeja: opción "Subir el límite")
---

## Objetivo

Que "Subir el límite" nunca deje a la persona sin salida. Hoy: en una solicitud bloqueada por cupo el texto dice "Sube el tope por pago a $35.000 o más"; el servidor acepta un tope menor que el pago y un cupo que no alcanza, y en ese caso el bot dice "subió tu límite, pero este pago todavía no cabe" y la persona queda sin botón.

## Fuera de alcance

La interfaz de la bandeja (S-143). El texto que redacta la IA para la opción (si S-140 la activa, la guardia de S-125 sigue mandando; anotar si dice "tope" en un caso de cupo).

## Comportamiento

- `src/excepciones/resolver.ts#limitesNuevos(motivos, actual, nuevo, pago)` con `pago = { montoCop, gastadoPeriodoCop }`:
  - Solo `supera_tope`: válido si `nuevo >= montoCop` y `nuevo <= cupoCop` actual.
  - Solo `supera_cupo`: válido si `nuevo >= gastadoPeriodoCop + montoCop` y `nuevo >= topePagoCop`.
  - Los dos motivos a la vez: `ACCION_NO_PERMITIDA` (un solo valor no puede ser tope y cupo; el dueño usa "Aprobar esta vez" o cambia las reglas en la llave). `puedeSubirLimite` del panel ya debe reflejarlo (S-143).
  - Sigue valiendo `LIMITE_MAXIMO_COP` y "mayor que el actual".
- Después de calcular las reglas nuevas, si `evaluarConRegistro` con el estado de ahora no da `permitido` → `{ tipo: 'invalido', motivo: 'NO_ALCANZA', minimoCop }` y **no se cambia nada** (no se llama a `belo_resolver_excepcion`). `minimoCop` es el valor más bajo válido según la regla de arriba.
- `POST /api/panel/excepciones/[id]`: `NO_ALCANZA` → `400 { ok: false, motivo: 'NO_ALCANZA', minimoCop }`; `LIMITE_INVALIDO` → `400 { ok: false, motivo: 'LIMITE_INVALIDO', minimoCop, maximoCop }`.
- Si aun así la función SQL deja el intento `cancelado` (carrera), el aviso a la persona pasa a: `<dueño> subió tu límite, pero este pago todavía no cabe. Si quieres, manda otra vez la foto del QR.` (`plantillas/excepcion.ts#mensajeLimiteSubidoNoCabe`).
- `src/excepciones/borrador-plantilla.ts`, opción de subir:
  - tope: `Sube el tope por pago a <monto> o más; aplica a los próximos pagos.` (igual que hoy)
  - cupo: `Sube el cupo <mensual|semanal> a <gastado + monto> o más; aplica a lo que queda <del mes|de la semana>.`
  - los dos motivos: `null` (sin opción).

## Criterios de aceptación

- [ ] Tests de `limitesNuevos`: tope 150.000, pago 186.000 → 160.000 inválido, 186.000 válido, 900.000 (mayor que el cupo de 800.000) inválido. Cupo 800.000, gastado 780.000, pago 35.000 → 810.000 inválido, 815.000 válido. Ambos motivos → `ACCION_NO_PERMITIDA`.
- [ ] Test: llave congelada entre la solicitud y la resolución → `NO_ALCANZA`, la llave y la solicitud no cambian.
- [ ] Test de la ruta: respuestas 400 con `motivo` y `minimoCop`.
- [ ] Tests de la plantilla: textos de tope, cupo y ninguno; el texto de cupo nunca dice "tope".
- [ ] Las pruebas de integración de S-118 (`resolver.integracion.test.ts`) siguen en verde; se añade un caso de `NO_ALCANZA` (se omite sin base).
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/excepciones src/app/api/panel/excepciones src/telegram/manejadores/callback-permiso   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Tocar: `src/excepciones/resolver.ts`, `src/excepciones/borrador-plantilla.ts`, `src/telegram/plantillas/excepcion.ts`, `src/app/api/panel/excepciones/[id]/route.ts`, sus tests (incluido el texto esperado en `callback-permiso.test.ts`).
Contrato que usa S-143: motivos `NO_ALCANZA` y `LIMITE_INVALIDO` con `minimoCop` (y `maximoCop` en el segundo).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Módulo de excepciones y su ruta |
| Ambigüedad | 1 | Regla de "ambos motivos" decidida aquí |
| Novedad | 0 | Patrón existente |
| Riesgo | 2 | Cambia reglas de gasto (permisos y dinero) |
| Verificabilidad | 0 | Tests deciden |
| Razonamiento | 2 | Flujo de aprobación humana con estado |
| **Total** | **6** | Tabla 4-7 → `sonnet`. Riesgo 2 → `revisor-seguridad` obligatorio |

## Shadow

Pendiente.

## Historial

—
