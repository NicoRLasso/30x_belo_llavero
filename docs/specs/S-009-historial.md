---
id: S-009
titulo: Historial de lo movido y lo que costó
estado: descartada
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 1
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 45
depende_de: [S-004, S-005, S-006]
paso_demo: 5
---

## Objetivo

Laura ve cuánto ha movido, cuánto recibió y cuánto le costó en total, y cuánto le habría costado con el promedio del corredor. Puede reiniciar la demo.

## Fuera de alcance

Gráficos con librerías nuevas, filtros, exportación.

## Contrato (`src/dominio/historial.ts`)

```ts
export interface ResumenMoneda {
  moneda: 'COP' | 'ARS';
  operaciones: number;
  totalUSD: number;
  totalRecibido: number;
  costoTotal: number;
  costoPct: number;                    // costoTotal / Σ montoIdeal
  costoConPromedioCorredor: number | null; // Σ montoIdeal × costoPctMin de la alternativa 'promedio-corredor'; null si el corredor no la tiene
  fuentePromedio: Dato | null;
}
export function resumirHistorial(ops: Operacion[], corredores: Record<CorredorId, CorredorDef>): ResumenMoneda[];
```

## Criterios de aceptación

- [ ] `resumirHistorial` agrupa por moneda destino y calcula los campos de arriba. Tests: lista vacía → `[]`; 3 operaciones US-CO de prueba → sumas y porcentaje exactos; una US-AR → `costoConPromedioCorredor: null`.
- [ ] `/historial` lista las operaciones de `obtenerBelo().operaciones()` (más reciente primero): fecha, corredor, ruta, enviado (USD), recibido, costo y porcentaje, y enlace a `/recibo/{id}`.
- [ ] Encima, una tarjeta por moneda: "Moviste {totalUSD} USD en {n} operaciones. Recibiste {totalRecibido} {moneda}. Te costó {costoTotal} ({costoPct})." Si hay promedio: "Con el promedio del corredor habrías pagado unos {costoConPromedioCorredor}" con `EtiquetaDato` de la fuente.
- [ ] Botón "Reiniciar demo" que pide confirmación, llama `reiniciar()` y recarga la lista (vuelven las 3 operaciones semilla y el saldo de 1.000 USDC).
- [ ] Las operaciones semilla muestran la insignia "simulada".
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/dominio/historial   # esperado: pasan los 3 casos
```

1. `pnpm dev`, borrar `localStorage`, abrir http://localhost:3000/historial: se ven 3 operaciones (oct, sep, ago) y la tarjeta COP con "Con el promedio del corredor habrías pagado unos …" y su fuente.
2. Hacer una operación de 610 USD por `/aprobar` (S-008). Volver a `/historial`: hay 4 operaciones y los totales subieron.
3. Pulsar "Reiniciar demo" y confirmar: vuelven a ser 3 operaciones.

## Archivos y contratos

Crear: `src/dominio/historial.ts`, `src/dominio/historial.test.ts`, `src/app/historial/page.tsx`.
Usa sin modificar: `src/belo/*`, `src/datos/corredores.ts`, `src/componentes/EtiquetaDato.tsx`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Una función pura y una página |
| Ambigüedad | 1 | Presentación a decidir |
| Novedad | 0 | Patrones ya usados |
| Riesgo | 1 | Cifras de costo acumulado con fuente |
| Verificabilidad | 1 | La agregación la decide un test; la página, una comprobación manual simple |
| Razonamiento | 1 | Depende de S-004, S-005 y S-006 |
| **Total** | **5** | Tabla: 4 a 7 → `sonnet` |

## Shadow

Pendiente.

## Historial

—
