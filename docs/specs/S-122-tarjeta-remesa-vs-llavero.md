---
id: S-122
titulo: Tarjeta "remesa mensual frente a Llavero" con fuentes
estado: verificado-auto   # falta: revisión visual (Hito 1); el guion 00-recorrido-demo aún usa la redacción anterior
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 0
  riesgo: 1
  verificabilidad: 0
  razonamiento: 1
  total: 3
modelo: haiku
estimado_min: 30
depende_de: [S-119, adenda §14]
paso_demo: 6 (cifra de cierre)
---

## Objetivo

Una tarjeta en el panel que compara lo que pagó Gloria este mes con lo que habría costado mandarlo como remesa, con cada cifra y su fuente a la vista.

## Fuera de alcance

Otros corredores u otros países (van en una lámina). Comparar con proveedores por nombre.

## Cálculo (`src/comparativa/calculo.ts`, puro)

Entrada: movimientos del mes de una llave (`montoCop`, `costoConversionCop`), saldo USDC del dueño y la constante de remesa.
- `pagadoCop` = suma de `montoCop`.
- `costoLlaveroCop` = suma de `costoConversionCop` (el costo realmente registrado; ilustrativo porque el spread lo es).
- `costoRemesaCop` = `round(pagadoCop × 0,0496)`.
- `siguenEnDolaresMicro` = saldo USDC actual.

## Fuentes (`src/comparativa/fuentes.ts`, texto fijo con enlace)

| Dato | Texto en la tarjeta | Fuente |
|---|---|---|
| 4,96% | "Costo promedio de enviar US$200 de EE. UU. a Colombia" | Portafolio, 19-nov-2026, citando al Banco Mundial (`costos-corredores.md` §2); el texto dice literalmente "fecha del dato no indicada" (adenda §14) |
| Costo de Llavero | "Costo de conversión registrado en tus pagos. Ilustrativo: Belo no publica su spread; usamos X%" (X = `BELO_SPREAD_ILUSTRATIVO`) | `costos-corredores.md` §4 |
| 42,9% | "de los adultos en Colombia no tiene cuenta" | Banco Mundial, Global Findex 2025, indicador FX.OWN.TOTL.ZS (57,1% con cuenta; 100 − 57,1) (`mercado-latam-demanda.md` §4) |

## Tarjeta (`src/componentes/panel/TarjetaRemesa.tsx`)

Título "Remesa mensual frente a Llavero". Tres filas grandes: "Gloria pagó este mes: $593.000"; "Como remesa habría costado: cerca de $29.400"; "Con Llavero costó: cerca de $6.000 (ilustrativo)" (cifras del recorrido; la tarjeta muestra las calculadas, redondeadas a la centena con "cerca de"). Una línea: "El resto, 1.0xx USDC, sigue en dólares de <dueño>." Pie con las fuentes en letra pequeña, cada una con enlace. Se calcula con los datos reales del mes (se actualiza con el tiempo real de S-121 porque es un Server Component dentro del panel).

No se escribe "ahorro garantizado" ni "más barato que X proveedor": solo las cifras y sus fuentes.

Las palabras prohibidas salen de `src/dominio/palabras-prohibidas.ts` (S-104), que también usan S-125 y S-128.

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests de `calculo.ts`: con movimientos de 372.000 → remesa 18.451; con 593.000 → 29.413; sin movimientos → todo en 0 y la tarjeta dice "Todavía no hay pagos este mes".
- [ ] `curl -b "$COOKIE_JAR" $APP_URL/panel` contiene "Remesa mensual frente a Llavero", "fecha del dato no indicada", "ilustrativo" y las tres fuentes con enlace.
- [ ] Ningún texto de `fuentes.ts` ni del componente contiene palabras prohibidas (test con `buscarPalabrasProhibidas`).
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Tras los pasos 2 y 4, la tarjeta muestra $593.000 pagados y las dos cifras de cierre.

## Verificación

```bash
pnpm test -- src/comparativa     # esperado: todos pasan
pnpm check; echo "exit=$?"
```

(La lectura de la tarjeta tras los pasos 2 y 4 está en "Humano, Hito 1".)

## Archivos y contratos

Crear: `src/comparativa/calculo.ts`, `src/comparativa/calculo.test.ts`, `src/comparativa/fuentes.ts`. Tocar: `src/componentes/panel/TarjetaRemesa.tsx` (reemplaza el vacío de S-119).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo pequeño y un componente |
| Ambigüedad | 0 | Fórmulas, textos y fuentes fijados |
| Novedad | 0 | Patrones existentes |
| Riesgo | 1 | Afirmaciones públicas con cifras; acotadas a fuentes |
| Verificabilidad | 0 | Tests del cálculo deciden |
| Razonamiento | 1 | Depende de S-119 |
| **Total** | **3** | Tabla: 0 a 3 → `haiku`. Ningún criterio en 2 |

## Shadow

Pendiente.

## Historial

—
