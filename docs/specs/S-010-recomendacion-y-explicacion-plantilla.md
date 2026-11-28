---
id: S-010
titulo: Recomendación por reglas, explicación de plantilla y endpoint /api/explicar
estado: descartada
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 0
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 60
depende_de: [S-003, S-004]
paso_demo: 3
---

## Objetivo

Dado un corredor, un monto y cuánto necesita Laura en moneda local, el servidor calcula qué ruta conviene, cuánto convertir, qué costo es evitable y cómo queda frente a la mejor alternativa, y lo explica en 3 a 6 frases simples. Funciona sin LLM; S-014 añade la redacción con IA detrás de la misma función.

## Fuera de alcance

LLM (S-014). Interfaz (S-011). Preguntas libres.

## Contratos

`src/dominio/recomendacion.ts`

```ts
export interface CostoEvitable { motivo: 'no-convertir-ahora' | 'evitar-retiro-por-red'; monto: number }
export interface Recomendacion {
  corredor: CorredorId; montoUSD: number; necesidadLocal: number | null; moneda: 'COP' | 'ARS';
  referencia: Dato;
  rutaRecomendada: { rutaId: string; nombre: string; montoFinal: number; costoTotal: number; costoPct: number };
  otraRuta: { rutaId: string; nombre: string; montoFinal: number; diferencia: number } | null;
  convertirUSD: number; dejarUSD: number; montoFinalSugerido: number;
  costosEvitables: CostoEvitable[];
  mejorAlternativa: { id: string; nombre: string; recibeMax: number; diferencia: number } | null;
  tasasEstado: 'en-vivo' | 'respaldo';
  usaValoresIlustrativos: boolean;
}
export function recomendar(corredor: CorredorDef, tasas: TasasCorredor, montoUSD: number, necesidadLocal: number | null): Recomendacion;
```

Reglas (en este orden):
1. Calcular todas las rutas del corredor con `montoUSD`. `rutaRecomendada` = la de mayor `montoFinal` (empate → `belo-banco`). `otraRuta` = la mejor de las restantes; `diferencia` = recomendada − otra.
2. `tasaEfectiva = rutaRecomendada.montoFinal / montoUSD`. Si `necesidadLocal > 0`: `convertirUSD = min(montoUSD, ceil(necesidadLocal / tasaEfectiva))`; si no, `convertirUSD = montoUSD`. `dejarUSD = montoUSD − convertirUSD`. `montoFinalSugerido` = `montoFinal` de la ruta recomendada con `convertirUSD`.
3. `costosEvitables`: si `dejarUSD > 0`, `no-convertir-ahora` con `monto` = costoTotal(montoUSD) − costoTotal(convertirUSD) de la ruta recomendada. Si la recomendada no tiene tramo `envio-red` y otra ruta sí, `evitar-retiro-por-red` con el `costoEnDestino` de ese tramo.
4. `mejorAlternativa` = la de mayor `recibeMax` (empate → mayor `recibeMin`, igual que S-007); `diferencia` = recomendada.montoFinal − recibeMax.
5. `usaValoresIlustrativos` = true si alguna conversión usada o algún tramo con valor distinto de 0 es `ilustrativo`.

`src/explicacion/reglas.ts`: `PALABRAS_PROHIBIDAS` = rendimiento, rentabilidad, interés, intereses, ganancia, ganarás, garantiza, garantizado, sin riesgo, evadir, esquivar, cepo, blue, paralelo, superfinanciera, autorizado, regulado, comisión oculta. Y `contienePalabraProhibida(texto): string | null` (sin distinguir mayúsculas ni tildes).

`src/explicacion/plantilla.ts`: `explicarConPlantilla(r: Recomendacion): string[]`, frases en este orden (se omiten las que no aplican):
1. "De {montoUSD} USD te llegan {montoFinal} {moneda} por la ruta «{nombre}». El costo total es {costoTotal} {moneda} ({costoPct}) frente a {referencia.fuente}."
2. Si `otraRuta`: "Te deja {diferencia} {moneda} más que «{otra}»." y, si hay `evitar-retiro-por-red`, "porque no pagas el retiro por red".
3. Si `necesidadLocal`: "Para cubrir {necesidad} {moneda} te basta convertir {convertirUSD} USD. Si dejas {dejarUSD} USD en dólares digitales, hoy no pagas {monto} {moneda} de costo de conversión. Si después los conviertes, será con la tasa de ese día, que puede ser mejor o peor."
4. Si `mejorAlternativa`: "Con {nombre} te llegarían hasta {recibeMax} {moneda}: {|diferencia|} {menos o más}."
5. Si `usaValoresIlustrativos`: "Parte de este cálculo usa valores ilustrativos porque Belo no publica esas tarifas."
6. Siempre: "Tú decides: nada se mueve sin tu aprobación."

`src/explicacion/index.ts`: `explicar(r: Recomendacion): Promise<{ frases: string[]; origen: 'plantilla' | 'ia' }>`; en este ticket devuelve la plantilla con `origen: 'plantilla'`. S-014 solo cambia el interior de esta función.

`POST /api/explicar` (`src/app/api/explicar/route.ts`, `runtime = 'nodejs'`): cuerpo `{ corredor: 'US-CO'|'US-AR', montoUSD: number (10 a 10.000), necesidadLocal?: number (0 a 10.000.000.000) }`. El servidor obtiene las tasas con `obtenerTasas`, llama `recomendar` y `explicar`, y responde `200 { frases, origen, recomendacion }`. Cuerpo inválido, de más de 2 KB o con campos extra → 400 `{ error }`. El cliente nunca manda números calculados ni texto libre.

## Criterios de aceptación

- [ ] Test "caso Laura" (US-CO, respaldo, 1.000 USD, necesidad 2.200.000): `rutaRecomendada.rutaId = 'belo-banco'`, `convertirUSD = 610`, `dejarUSD = 390`, hay `no-convertir-ahora` y `evitar-retiro-por-red`, `mejorAlternativa.id = 'wise'`, `usaValoresIlustrativos = true`.
- [ ] Test: sin necesidad → `convertirUSD = montoUSD`, sin `no-convertir-ahora`.
- [ ] Test: necesidad mayor que lo que alcanza → `convertirUSD = montoUSD`.
- [ ] Test US-AR con respaldo: recomienda `belo-banco` y `mejorAlternativa.id = 'payoneer'`.
- [ ] Test: cada frase de la plantilla para los 4 casos anteriores pasa `contienePalabraProhibida === null` y la primera contiene el `montoFinal` formateado.
- [ ] Test de `contienePalabraProhibida`: detecta "Rendimiento", "INTERÉS" y "interes"; no marca "interesante".
- [ ] `curl` del caso Laura devuelve 200, `origen: "plantilla"` y entre 4 y 6 frases; cuerpo con `montoUSD: 0` → 400; cuerpo con un campo `prompt` → 400.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/dominio/recomendacion src/explicacion
pnpm dev &
curl -s -X POST localhost:3000/api/explicar -H 'content-type: application/json' \
  -d '{"corredor":"US-CO","montoUSD":1000,"necesidadLocal":2200000}' | jq '.origen, (.frases|length), .recomendacion.convertirUSD'
# esperado: "plantilla", 4 a 6, 610
curl -s -o /dev/null -w "%{http_code}\n" -X POST localhost:3000/api/explicar -H 'content-type: application/json' -d '{"corredor":"US-CO","montoUSD":0}'          # 400
curl -s -o /dev/null -w "%{http_code}\n" -X POST localhost:3000/api/explicar -H 'content-type: application/json' -d '{"corredor":"US-CO","montoUSD":1000,"prompt":"x"}' # 400
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/dominio/recomendacion.ts`, `src/dominio/recomendacion.test.ts`, `src/explicacion/reglas.ts`, `src/explicacion/plantilla.ts`, `src/explicacion/index.ts`, `src/explicacion/explicacion.test.ts`, `src/app/api/explicar/route.ts`.
Contratos nuevos: `Recomendacion`, `POST /api/explicar`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Crea un contrato de API (`/api/explicar`) y el tipo `Recomendacion` que usa la interfaz |
| Ambigüedad | 1 | Reglas fijadas; redacción con margen local |
| Novedad | 0 | Route Handler ya usado en S-004 |
| Riesgo | 1 | Recomendación con reglas de cumplimiento (sin rendimiento ni evasión), probadas por tests |
| Verificabilidad | 0 | Tests y `curl` deciden |
| Razonamiento | 1 | Depende de S-003 y S-004 |
| **Total** | **5** | Tabla: 4 a 7 → `sonnet`. Regla 1 (alcance 2) exige mínimo `sonnet`: se cumple |

## Shadow

Pendiente.

## Historial

—
