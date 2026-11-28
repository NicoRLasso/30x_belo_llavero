---
id: S-143
titulo: Bandeja - subir el límite con el valor correcto precargado y aviso visible cuando la persona lleva rato esperando
estado: verificado-auto   # falta: bandeja en navegador real (valor precargado, rango, espera a los 5 min)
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
depende_de: [S-142]   # usa el contrato NO_ALCANZA / LIMITE_INVALIDO con minimoCop; puede construirse en paralelo con S-142 porque el contrato está fijado. Cambia S-121 (bandeja)
paso_demo: 4 (bandeja)
---

## Objetivo

Que en la bandeja "Subir el límite" proponga y acepte solo valores con los que el pago cabe, diga qué regla sube (tope o cupo) y que una solicitud que lleva rato sin respuesta se vea resaltada, para que el dueño sepa que la persona está esperando.

## Fuera de alcance

Avisos por Telegram al dueño o a la persona (S-146). Cambios en el servidor (S-142).

## Comportamiento

- `Bandeja.tsx` añade a `SolicitudVista` `gastadoPeriodoCop` (del estado de la llave, como ya se calcula para el resto del panel).
- `textos-bandeja.ts`:
  - `puedeSubirLimite(motivos)`: solo con un motivo de monto, `supera_tope` **o** `supera_cupo`, no los dos (espejo de S-142).
  - `rangoLimite(motivos, d)` → `{ minimo, maximo }`: tope → `[montoCop, cupoCop]`; cupo → `[gastadoPeriodoCop + montoCop, LIMITE_MAXIMO_COP]`. Reemplaza a `limiteMinimo`.
  - `textoSubirLimite` sin cambios de forma ("El tope por pago pasa de $150.000 a $186.000." / "El cupo mensual pasa de $800.000 a $815.000.").
- `BandejaLista.tsx`:
  - Precarga `rangoLimite(...).minimo` (no `montoCop` a secas): en una solicitud por cupo precarga gastado + pago.
  - El botón Confirmar solo se habilita dentro del rango; la ayuda dice `Escribe un valor entre <mínimo> y <máximo>.`
  - Respuesta 400 `NO_ALCANZA`: `Con ese valor el pago todavía no cabe. Necesita al menos <minimoCop>.` `LIMITE_INVALIDO`: `Ese valor no sirve: tiene que estar entre <minimoCop> y <maximoCop>.`
  - **Espera visible**: una solicitud pendiente con más de `ESPERA_VISIBLE_MIN = 5` minutos (decisión del usuario, 28-nov; el mismo momento en que S-146 avisa a la persona) (reloj del navegador, se recalcula cada 30 s) cambia la etiqueta a `<persona> espera tu respuesta hace <n> min` con un borde más marcado. Respeta `prefers-reduced-motion` (sin animación).

## Criterios de aceptación

- [ ] Tests de `textos-bandeja`: `puedeSubirLimite` con uno, otro y ambos motivos; `rangoLimite` con los casos de S-142 (tope 186.000 a 800.000; cupo 815.000 a 5.000.000).
- [ ] En el navegador, con una solicitud por cupo (Gloria con gastado 780.000 y un pago de 35.000, preparado con el simulador o la semilla): el campo viene con 815.000 y el texto dice "El cupo mensual pasa de…".
- [ ] Con la droguería del paso 4 (tope): el campo viene con 186.000 y no se puede confirmar 160.000.
- [ ] Una solicitud de hace 4 minutos no está resaltada; una de hace 6 minutos muestra "Gloria espera tu respuesta hace 6 min".
- [ ] El texto "ya puede pagar" solo aparece cuando la respuesta fue `ok`.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/componentes/panel   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

Navegador (verificador): `pnpm dev`, caso de tope y caso de cupo como arriba, a 360 px y en escritorio.

## Archivos y contratos

Tocar: `src/componentes/panel/Bandeja.tsx`, `src/componentes/panel/BandejaLista.tsx`, `src/componentes/panel/textos-bandeja.ts` (+test).
Contrato: `rangoLimite` reemplaza a `limiteMinimo`; `SolicitudVista.gastadoPeriodoCop`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Tres archivos de la bandeja |
| Ambigüedad | 1 | Textos fijados; detalle visual del resalte local |
| Novedad | 0 | Patrones existentes |
| Riesgo | 1 | Muestra y envía reglas; el servidor vuelve a validar |
| Verificabilidad | 1 | Tests más navegador |
| Razonamiento | 1 | Depende del contrato de S-142 |
| **Total** | **5** | Tabla 4-7 → `sonnet` |

## Shadow

Pendiente.

## Historial

—
