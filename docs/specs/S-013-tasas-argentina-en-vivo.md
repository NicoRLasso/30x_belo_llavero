---
id: S-013
titulo: Tasas de Argentina en vivo (cotización pública de Belo en CriptoYa y DolarApi) con respaldo
estado: descartada
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 2
  riesgo: 1
  verificabilidad: 2
  razonamiento: 1
  total: 7
modelo: sonnet
estimado_min: 45
depende_de: [S-004, S-010, I-1]
paso_demo: 2 (cambio de país en vivo)
---

## Objetivo

Que la ruta de EE. UU. → Argentina use la cotización pública de Belo para vender USDT, compare contra la mediana del mercado de USDT/ARS y muestre el dólar mayorista solo como dato informativo, con respaldo automático.

## Fuera de alcance

Colombia (S-012). Mostrar exchanges por nombre o un ranking. Tasa oficial como referencia del cálculo. Cambiar contratos o interfaz.

## Bloqueo

Requiere la tarea **I-1** del `investigador`: `docs/research/fixtures/criptoya-usdt-ars.json` y `docs/research/fixtures/dolarapi-dolares.json` con la estructura confirmada (claves por exchange, nombres de los campos de compra y venta, clave de Belo, campo de hora), y la lectura de los términos de uso de CriptoYa. **Si los términos prohíben este uso, la spec se descarta y Argentina queda con respaldo** (lo decide el usuario).

## Definiciones

- Venta de USDT en Belo = el precio al que Belo **compra** USDT (el campo que I-1 identifique como "bid" o equivalente en la entrada `belo`).
- Exchanges válidos: los que tienen compra y venta numéricas y mayores que 0.
- `referencia` = mediana de los puntos medios `(compra + venta) / 2` de los exchanges válidos.
- `conversiones.mercado` = mediana de los precios de compra de los exchanges válidos.
- Sanidad: cualquier valor fuera de 100–100.000 ARS invalida la lectura.

## Criterios de aceptación

- [ ] Solo cambia `src/tasas/argentina.ts` (y crea sus tests y fixtures).
- [ ] Funciones puras `leerCriptoYa(json): { belo: number; referencia: number; mercado: number; exchanges: number; hora: string } | null` y `leerMayorista(json): number | null` (punto medio de compra y venta del registro "mayorista").
- [ ] `obtenerTasasArgentina()` pide en paralelo `https://criptoya.com/api/usdt/ars/100` (`revalidate: 300`) y `https://dolarapi.com/v1/dolares` (`revalidate: 300`), cada una con `AbortSignal.timeout(3000)`.
- [ ] CriptoYa válido y con entrada `belo`: `estado: 'en-vivo'`; `referencia` con fuente "Mediana del mercado USDT/ARS en CriptoYa ({n} exchanges)", `tipo: 'en-vivo'`; `conversiones.belo` con fuente "Cotización pública de Belo para USDT, vía CriptoYa", `tipo: 'en-vivo'`; `conversiones.mercado` con fuente "Mediana de compra de USDT en el mercado, vía CriptoYa".
- [ ] DolarApi válido: `informativas[0]` nombre "Dólar mayorista (oficial, solo informativo)", en vivo. Si falla: la del respaldo.
- [ ] CriptoYa falla, no trae `belo` o no pasa la sanidad → respaldo completo de S-004 con `estado: 'respaldo'` y un `console.warn`, sin lanzar.
- [ ] Ninguna fuente, nota o texto nuevo menciona "blue", "paralelo" ni sugiere usar otra tasa para esquivar controles (test con `contienePalabraProhibida` de S-010 sobre todos los textos que devuelve la función).
- [ ] Tests: fixtures de I-1 (lectura y medianas correctas, calculadas a mano en el test), sin entrada `belo`, valores fuera de rango, `fetch` que falla o tarda más de 3 s.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/tasas/argentina
pnpm dev &
curl -s "localhost:3000/api/tasas?corredor=US-AR" | jq '.estado, .conversiones.belo.valor, .referencia.fuente, .informativas[0].nombre'
# esperado: "en-vivo", un número entre 100 y 100000, "Mediana del mercado USDT/ARS en CriptoYa (N exchanges)", "Dólar mayorista (oficial, solo informativo)"
pnpm check; echo "exit=$?"
```

Contrastar a mano: abrir https://criptoya.com/api/usdt/ars/100 en el navegador y comprobar que el valor de Belo coincide con `.conversiones.belo.valor` (salvo los 5 min de caché).

## Archivos y contratos

Tocar: `src/tasas/argentina.ts`. Crear: `src/tasas/argentina.test.ts`, `src/tasas/__fixtures__/criptoya-usdt-ars.json`, `src/tasas/__fixtures__/dolarapi-dolares.json`. Sin cambios de contrato.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un archivo de proveedor más tests y fixtures |
| Ambigüedad | 0 | Medianas, sanidad y respaldo definidos; estructura la da I-1 |
| Novedad | 2 | CriptoYa no tiene documentación leída ni términos verificados |
| Riesgo | 1 | Dato público sin llave; cuidado de cumplimiento probado por test |
| Verificabilidad | 2 | Integración externa |
| Razonamiento | 1 | Respaldo y caché; depende de S-004, S-010 (palabras prohibidas) e I-1 |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 (dos criterios en 2) exige mínimo `sonnet`: se cumple. Regla 3 no aplica (riesgo 1) |

## Shadow

Pendiente.

## Historial

—
