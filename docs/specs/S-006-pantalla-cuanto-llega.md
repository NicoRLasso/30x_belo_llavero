---
id: S-006
titulo: Pantalla "Cuánto llega" con ruta por tramos y número final
estado: descartada
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 1
  riesgo: 1
  verificabilidad: 1
  razonamiento: 1
  total: 6
modelo: sonnet
estimado_min: 60
depende_de: [S-003, S-004]
paso_demo: 1 (y deja los espacios de los pasos 2, 3 y 4)
---

## Objetivo

Que Laura vea, en la pantalla principal, el pago que le llegó, la ruta por tramos con el costo y el tiempo de cada tramo, y el número final "De 1.000 USD te llegan X", con cada valor etiquetado según su origen.

## Fuera de alcance

Comparación con alternativas (S-007, aquí solo un componente vacío), panel de explicación (S-011, idem), aprobación (S-008), historial (S-009), pulido visual (S-015).

## Criterios de aceptación

- [ ] `src/app/layout.tsx`: encabezado con el nombre de la app ("Cuánto llega") y navegación a `/` y `/historial`; pie con los dos textos fijos de `00-recorrido-demo.md` §5 y el enlace "Rates By Exchange Rate API" a https://www.exchangerate-api.com.
- [ ] `/` (componente cliente `Simulador`): tarjeta de Laura ("Laura · diseñadora freelance · Medellín") y aviso "Llegó un pago: 1.000 USD de ACME LLC por ACH (simulado)".
- [ ] Controles: destino (Colombia / Argentina, con `CORREDORES`), monto en USD (por defecto `montoPorDefectoUSD`, entre 10 y 10.000), cuánto convertir ahora (por defecto igual al monto, no mayor que el monto) y selector de ruta (las dos rutas del corredor).
- [ ] Al cambiar el destino, pide `GET /api/tasas?corredor=…` y recalcula con `calcularRuta`. Mientras carga muestra "Cargando tasas…"; si falla, muestra "No pudimos cargar las tasas" y un botón "Reintentar".
- [ ] `RutaTramos`: una fila o tarjeta por tramo con título, comisión, diferencia frente a la referencia, costo de red, tiempo y costo del tramo en moneda destino, formateados con `formato.ts`.
- [ ] `EtiquetaDato`: insignia "en vivo", "publicado", "ilustrativo" o "respaldo" junto a cada valor; `title` (o tooltip accesible) con fuente, fecha y nota; enlace si hay `url`. Un `Dato` con `fuente: 'No aplica'` se muestra como "No aplica" sin insignia.
- [ ] `NumeroFinal`: "De {monto} USD te llegan {montoFinal} {moneda}", "Costo total: {costoTotal} ({costoPct}) frente a {nombre y valor de la referencia}", "Tiempo estimado: hasta {tiempo}" (minutos → "24 h", "10 min", etc.) y, si se convierte menos que el monto, "Te quedan {resto} USDC en dólares digitales".
- [ ] Línea "Tasas: en vivo, {hora}" o "Tasas de respaldo del 27-nov-2026" según `estado`, y las `informativas` listadas como "Dato informativo, no se usa en el cálculo".
- [ ] En US-AR aparece el texto fijo: "Referencia: mediana del mercado de USDT/ARS. No es la tasa oficial; el dólar mayorista se muestra solo como dato informativo."
- [ ] Componentes vacíos con sus props ya tipadas, renderizados en la página: `Comparacion` (props: `{ corredor: CorredorDef; tasas: TasasCorredor; resultado: ResultadoRuta }`) y `PanelExplicacion` (props: `{ corredor: CorredorDef; montoUSD: number; alAplicar: (convertirUSD: number) => void }`). Cada uno muestra solo su título ("Con otras opciones" y "Qué te conviene"). `Simulador` ya les pasa los valores reales; `alAplicar` cambia el campo "cuánto convertir ahora" (así S-011 no toca `Simulador.tsx`).
- [ ] Botón "Revisar y aprobar" que navega a `/aprobar?corredor={id}&ruta={rutaId}&monto={convertirUSD}`.
- [ ] Textos según las reglas de `00-recorrido-demo.md` §5 (sin "comisión oculta", sin rendimiento).
- [ ] Usable en un ancho de 375 px sin desplazamiento horizontal.
- [ ] `pnpm check` en verde.

## Verificación

1. `pnpm dev`, abrir http://localhost:3000.
2. Sin tocar nada: se ve "De 1.000 USD te llegan 3.609.105 COP" (con el respaldo de S-004) y cuatro tramos.
3. Cambiar "cuánto convertir" a 610: el número final se recalcula y aparece "Te quedan 390 USDC".
4. Cambiar a la ruta "Sacar por red y vender en otra plataforma": aparece un tramo de envío con comisión "1 USDC" e insignia "publicado".
5. Cambiar destino a Argentina: aparece el texto de referencia fijo y el monto final en ARS (1.735.000 con 1.000 USD).
6. Pasar el cursor sobre una insignia "ilustrativo": se ve la nota "Belo no publica este valor".
7. Con DevTools, simular modo sin red y recargar el cambio de destino: aparece "No pudimos cargar las tasas" y "Reintentar".
8. Vista móvil de 375 px: sin barra horizontal.
9. `grep -RniE "comisión oculta|rendimiento" src/app src/componentes` → sin resultados.

## Archivos y contratos

Crear: `src/app/layout.tsx` (reemplaza el de S-001), `src/app/page.tsx`, `src/componentes/Simulador.tsx`, `src/componentes/RutaTramos.tsx`, `src/componentes/EtiquetaDato.tsx`, `src/componentes/NumeroFinal.tsx`, `src/componentes/Comparacion.tsx` (vacío), `src/componentes/PanelExplicacion.tsx` (vacío).
Contratos: props de `Comparacion` y `PanelExplicacion` (S-007 y S-011 los implementan sin tocar `Simulador.tsx`).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Varios componentes de un solo módulo (interfaz) |
| Ambigüedad | 1 | Disposición visual a decidir; contenido especificado |
| Novedad | 1 | Primera interfaz con Tailwind en el repo |
| Riesgo | 1 | Muestra montos y etiquetas obligatorias de cumplimiento |
| Verificabilidad | 1 | Comprobación manual simple con pasos fijos |
| Razonamiento | 1 | Depende de S-003 y S-004 |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Ningún criterio en 2 |

## Shadow

Pendiente.

## Historial

—
