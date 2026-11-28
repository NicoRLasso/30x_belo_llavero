---
id: S-011
titulo: Panel "Qué te conviene" con la explicación y la sugerencia
estado: descartada
agente: constructor-web
complejidad:
  alcance: 0
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 1
  razonamiento: 1
  total: 4
modelo: sonnet
estimado_min: 30
depende_de: [S-006, S-010]
paso_demo: 3
---

## Objetivo

Laura escribe cuánto necesita en pesos este mes, pide la explicación y ve en lenguaje simple qué ruta le conviene, qué costo puede evitar y cuánto convertir. "Usar esta sugerencia" solo llena el formulario.

## Fuera de alcance

LLM (S-014; este panel no cambia cuando llegue). Preguntas libres.

## Criterios de aceptación

- [ ] Implementa `src/componentes/PanelExplicacion.tsx` con las props fijadas en S-006, sin tocar otros archivos.
- [ ] Campo "¿Cuánto necesitas en {moneda} este mes?" con el valor por defecto `necesidadPorDefectoLocal` del corredor; botón "Explicarme".
- [ ] Al pulsar, `POST /api/explicar` con `{ corredor, montoUSD, necesidadLocal }`. Estado de carga "Pensando…" con el botón desactivado.
- [ ] Muestra las `frases` como párrafos cortos o lista, y una línea pequeña: "Redactado por IA a partir de tus números" si `origen === 'ia'`, o "Explicación automática" si `origen === 'plantilla'`.
- [ ] Botón "Usar esta sugerencia: convertir {convertirUSD} USD" que llama `alAplicar(convertirUSD)`. No navega ni ejecuta: solo cambia el campo "cuánto convertir" en el simulador.
- [ ] Texto fijo bajo el botón: "La sugerencia no mueve tu plata. Tú apruebas cada operación."
- [ ] Error de red o respuesta distinta de 200 → "No pudimos generar la explicación" y "Reintentar".
- [ ] `pnpm check` en verde.

## Verificación

1. `pnpm dev`, abrir http://localhost:3000 (US-CO, 1.000 USD).
2. Dejar 2.200.000 en el campo y pulsar "Explicarme": aparecen entre 4 y 6 frases y la línea "Explicación automática".
3. Pulsar "Usar esta sugerencia: convertir 610 USD": el campo "cuánto convertir" del simulador pasa a 610 y el número final se recalcula; la URL no cambia y no se crea ninguna operación (en `/historial` siguen las mismas).
4. Con DevTools sin red, pulsar "Explicarme": aparece "No pudimos generar la explicación".

## Archivos y contratos

Tocar solo: `src/componentes/PanelExplicacion.tsx`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Un componente |
| Ambigüedad | 1 | Presentación a decidir |
| Novedad | 0 | Patrón de S-006 |
| Riesgo | 1 | Muestra una recomendación; debe quedar claro que no ejecuta |
| Verificabilidad | 1 | Manual simple |
| Razonamiento | 1 | Depende de S-006 y S-010 |
| **Total** | **4** | Tabla: 4 a 7 → `sonnet` |

## Shadow

Pendiente.

## Historial

—
