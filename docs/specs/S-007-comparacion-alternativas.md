---
id: S-007
titulo: Comparación con alternativas tradicionales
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
estimado_min: 40
depende_de: [S-006]
paso_demo: 2
---

## Objetivo

Debajo de la ruta, Laura ve cuánto le llegaría con cada alternativa tradicional, con su fuente y su fecha, y la diferencia frente a la ruta elegida.

## Fuera de alcance

Alternativas nuevas o datos en vivo de proveedores. Gráficos con librerías nuevas (se usan barras con CSS).

## Criterios de aceptación

- [ ] Implementa `src/componentes/Comparacion.tsx` con las props fijadas en S-006, sin tocar otros archivos.
- [ ] Usa `calcularAlternativas` de S-003; no repite fórmulas.
- [ ] Una fila por alternativa: nombre, "te llegarían {recibeMin} a {recibeMax} {moneda}" (un solo valor si min = max), "{diferencia} menos que la ruta elegida" (o "más" si la alternativa deja más), fuente con enlace y fecha mediante `EtiquetaDato`.
- [ ] Barra horizontal por fila proporcional a `recibeMax`, con la ruta elegida como primera barra de referencia.
- [ ] Orden: por `recibeMax` de mayor a menor; si empatan, por `recibeMin` de mayor a menor.
- [ ] Texto fijo arriba: "Para comparar, aplicamos el costo publicado de cada opción sobre la misma tasa de referencia. Son valores indicativos, no cotizaciones."
- [ ] Si la alternativa tiene `nota`, se muestra debajo (en US-AR aparece "No encontramos costos publicados y verificables de otros proveedores para este corredor").
- [ ] Ningún texto califica a un proveedor ("caro", "abusivo", etc.); solo cifras y fuentes.
- [ ] `pnpm check` en verde.

## Verificación

1. `pnpm dev`, abrir http://localhost:3000 con los valores por defecto (US-CO, 1.000 USD, respaldo).
2. Se ven 5 alternativas. "Promedio del corredor" muestra un solo valor ≈ 3.450.798 COP. Wise muestra 3.587.319 a 3.594.581.
3. Orden: Wise primero y Remitly segundo (empatan en `recibeMax`; Wise tiene mayor `recibeMin`); transferencia bancaria al final.
4. Cada fila tiene enlace a su fuente.
5. Cambiar destino a Argentina: aparece solo Payoneer y la nota de "No encontramos…".
6. `grep -niE "caro|abusiv|estafa" src/componentes/Comparacion.tsx` → sin resultados.

## Archivos y contratos

Tocar solo: `src/componentes/Comparacion.tsx`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Un componente |
| Ambigüedad | 1 | Presentación visual a decidir |
| Novedad | 0 | Patrón de S-006 |
| Riesgo | 1 | Afirmaciones sobre terceros con fuente obligatoria |
| Verificabilidad | 1 | Manual simple con valores esperados |
| Razonamiento | 1 | Depende de S-006 |
| **Total** | **4** | Tabla: 4 a 7 → `sonnet` |

## Shadow

Pendiente.

## Historial

—
