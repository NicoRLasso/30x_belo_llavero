---
id: S-146
titulo: Cuando el dueño no responde - aviso a la persona de que su solicitud sigue en espera
estado: verificado-auto   # el aviso incluye valor y comercio (pedido del orquestador); no corre hasta activar S-147; falta revisor de seguridad del lote
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 0
  riesgo: 1
  verificabilidad: 1
  razonamiento: 2
  total: 5
modelo: sonnet
estimado_min: 30
depende_de: [S-145]   # amplía el barrido; el resalte en el panel ya lo hace S-143
paso_demo: 4 (si Camilo tarda)
---

## Objetivo

Si una solicitud de permiso lleva tiempo pendiente, la persona recibe una sola vez un aviso de que sigue en espera, para que no crea que el bot se colgó. El lado del dueño (solicitud resaltada en el panel) lo hace S-143.

## Fuera de alcance

Cancelar o vencer la solicitud. Avisar al dueño fuera del panel.

## Comportamiento

- Sin migración propia: la columna `solicitudes_excepcion.aviso_espera_en` la crea la migración de S-145.
- `src/esperas/barrido.ts` añade: solicitud `pendiente` con más de `ESPERA_DUENO_S = 300` (5 minutos; decisión del usuario, obligatorio para la entrega) → reclamo condicional de `aviso_espera_en` → mensaje a la persona, solo si la llave sigue vinculada al chat: `Camilo todavía no responde. Tu solicitud sigue en espera; te aviso apenas decida.`
- Auditoría `espera_dueno_aviso`.

## Criterios de aceptación

- [ ] Tests con reloj: a los 299 s nada; a los 301 s un aviso; barrido repetido (también a los 15 min) no repite.
- [ ] El aviso no cancela ni cambia la solicitud ni el intento (el cierre de S-145 los excluye mientras la solicitud esté pendiente).
- [ ] Solicitud ya resuelta → nada. Chat desvinculado → nada.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/esperas   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Tocar: `src/esperas/barrido.ts` (+test), `src/telegram/plantillas/esperas.ts`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Barrido y plantilla |
| Ambigüedad | 0 | Fijado |
| Novedad | 0 | Mismo patrón que S-145 |
| Riesgo | 1 | Solo un aviso; sin migración propia |
| Verificabilidad | 1 | Tests y prueba manual |
| Razonamiento | 2 | Estado e idempotencia en un flujo de aprobación humana |
| **Total** | **5** | Tabla 4-7 → `sonnet` (regla 1: hay un criterio en 2) |

## Shadow

Revisada el 28-nov. Corregido: aviso a los 5 min (decisión del usuario), en línea con el resalte de la bandeja de S-143.

## Historial

—
