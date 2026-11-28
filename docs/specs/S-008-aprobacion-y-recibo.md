---
id: S-008
titulo: Aprobación con cotización bloqueada y recibo con desglose
estado: descartada
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 1
  razonamiento: 2
  total: 6
modelo: sonnet
estimado_min: 60
depende_de: [S-005, S-006]
paso_demo: 4
---

## Objetivo

Laura revisa la operación, la aprueba dentro de los 40 s de la cotización bloqueada y recibe un recibo con el desglose real por tramo. Sin su clic no se ejecuta nada.

## Fuera de alcance

Cambios en `BeloGateway` (si hacen falta, se devuelven al `project-manager`). Historial (S-009).

## Criterios de aceptación

**`/aprobar?corredor=&ruta=&monto=`**
- [ ] Parámetros inválidos o ausentes → mensaje "Faltan datos de la operación" y enlace a `/`.
- [ ] Al entrar, pide `/api/tasas` y llama `obtenerBelo().cotizar(...)`. Muestra: "Conviertes {monto} USDC y recibes {montoFinal} {moneda} en tu banco", la ruta, la tasa aplicada y la de referencia con `EtiquetaDato`, el costo total y el saldo que quedará en USDC.
- [ ] Cuenta regresiva visible en segundos hasta `venceEn`. Al llegar a 0, el botón de aprobar se desactiva y aparece "La cotización venció" con el botón "Recotizar", que crea una cotización nueva.
- [ ] Botón principal "Apruebo esta operación". Al pulsarlo llama `ejecutar(id, { aprobadoPorUsuario: true, aprobadoEn })`; se desactiva mientras espera para evitar doble envío; al terminar navega a `/recibo/{operacion.id}`.
- [ ] Botón secundario "Cancelar" que vuelve a `/` sin ejecutar.
- [ ] Cualquier `ErrorBelo` se muestra con un mensaje en español por código (por ejemplo, `SALDO_INSUFICIENTE` → "No te alcanza el saldo en dólares digitales").
- [ ] Texto visible: "Nada se mueve sin tu aprobación. Operación simulada: no se mueve dinero."

**`/recibo/[id]`**
- [ ] Carga `operacion(id)`; si no existe, "No encontramos esta operación" y enlace a `/historial`.
- [ ] Muestra: id, fecha y hora de aprobación, corredor y ruta, monto enviado, monto recibido, costo total y porcentaje frente a la referencia (con fuente y hora), desglose por tramo reutilizando `RutaTramos` (importado, sin modificarlo), saldo restante en USDC y la nota "Operación simulada sobre productos de Belo simulados: no se movió dinero".
- [ ] Enlaces "Ver historial" y "Volver al inicio".
- [ ] `pnpm check` en verde.

## Verificación

1. `pnpm dev`. Abrir DevTools → Application → borrar `localStorage` del sitio.
2. En `/`, poner convertir 610 y pulsar "Revisar y aprobar". En `/aprobar` se ve "Conviertes 610 USDC y recibes 2.201.554 COP" (con el respaldo) y la cuenta regresiva bajando.
3. Esperar más de 40 s: el botón se desactiva y aparece "La cotización venció". Pulsar "Recotizar": vuelve a contar.
4. Pulsar "Apruebo esta operación": navega a `/recibo/{id}` con el desglose de 4 tramos y "Te quedan 390 USDC" (o el saldo restante equivalente).
5. Pulsar "Atrás" del navegador hasta `/aprobar` y volver a aprobar la misma cotización: aparece el error de cotización ya usada y el saldo no cambia.
6. Abrir `/recibo/no-existe`: aparece "No encontramos esta operación".
7. Abrir `/aprobar` sin parámetros: aparece "Faltan datos de la operación".

## Archivos y contratos

Crear: `src/app/aprobar/page.tsx`, `src/app/recibo/[id]/page.tsx`, `src/componentes/CuentaRegresiva.tsx`, `src/componentes/mensajesError.ts`.
Usa sin modificar: `src/belo/*`, `src/componentes/RutaTramos.tsx`, `src/componentes/EtiquetaDato.tsx`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Dos páginas y dos archivos de apoyo en el módulo de interfaz |
| Ambigüedad | 1 | Presentación a decidir; flujo especificado |
| Novedad | 0 | Patrón de S-006 |
| Riesgo | 1 | Flujo de aprobación de una operación simulada; sin dinero ni secretos |
| Verificabilidad | 1 | Manual con pasos fijos (la lógica ya está probada en S-005) |
| Razonamiento | 2 | Aprobación humana, vencimiento y doble envío: flujo de varios pasos |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Regla 1 (razonamiento 2) exige mínimo `sonnet`: se cumple |

## Shadow

Pendiente.

## Historial

—
