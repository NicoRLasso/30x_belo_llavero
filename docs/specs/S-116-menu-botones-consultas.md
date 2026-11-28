---
id: S-116
titulo: Menú con botones - cuánto me queda, mis pagos y ayuda (sin IA)
estado: verificado-auto   # falta: probar el menú en Telegram real (Hito 1)
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 1
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 30
depende_de: [S-106, S-112, S-113]
paso_demo: 1 y 3 (y respaldo de toda la demo si la IA falla)
---

## Objetivo

Que todo lo que no es pagar se pueda hacer con botones, sin IA (barandas del concepto, punto 7): ver cuánto queda, ver los últimos pagos y la ayuda. El texto libre, mientras no exista S-124, entiende unas pocas palabras clave y si no, muestra el menú.

## Fuera de alcance

IA (S-124), excepciones (S-117).

## Comportamiento

- `src/telegram/menu.ts`: `enviarMenu(ctx, textoPrevio?)` con botones `[¿Cuánto me queda?](menu:cupo)` `[Mis pagos](menu:pagos)` `[Ayuda](menu:ayuda)`.
- Cada respuesta registra en auditoría `menu_<opcion>` (actor `sistema`), para poder verificarla sin Telegram.
- `manejadores/callback-menu.ts`:
  - `menu:cupo` → `plantillas/menu.ts#cupo`: "Te quedan $393.000 de $800.000 este mes. Tope por pago: $150.000. Puedes pagar en: Mercado, Salud, Servicios y Transporte." (semanal: "esta semana"). Llave congelada: "Tu llave está congelada. Habla con <dueño>."
  - `menu:pagos` → últimos 5 movimientos de **esa llave** (`ultimosMovimientos`, S-106): "27 nov · TIENDA DON JOSE · $35.000". Sin movimientos: "Todavía no tienes pagos."
  - `menu:ayuda` → texto fijo: cómo pagar (foto del QR o pegar el código), que cada pago se confirma con un botón, que si algo supera las reglas se le puede pedir permiso al dueño, y que las reglas solo las cambia el dueño.
- `manejadores/texto.ts` (versión sin IA, `src/telegram/intencion-basica.ts`): normaliza (minúsculas, sin tildes) y busca palabras: "cuanto", "queda", "cupo", "saldo" → cupo; "pagos", "movimientos" → pagos; "ayuda", "hola" → menú; cualquier otro → "No te entendí bien. Elige una opción:" + menú. Esta función queda como **respaldo** de S-124.
- `manejadores/start.ts`: tras el saludo de S-113 (y en `/start` sin token con llave activa) se añade `enviarMenu`.
- La persona solo ve datos de su propia llave: nunca el saldo del dueño ni otras llaves.

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests con la semilla simulada: `menu:cupo` de Gloria → $428.000 de $800.000 (antes del paso 2); semanal de Tía Marta → "esta semana"; congelada → mensaje de congelada.
- [ ] Test: `menu:pagos` solo devuelve movimientos de la llave del chat.
- [ ] Tests de `intencion-basica`: "Cuánto me queda?" → cupo; "mis pagos" → pagos; "asdf" → menú.
- [ ] Ningún mensaje contiene el saldo en USDC del dueño (test sobre las plantillas).
- [ ] Desplegado, con el simulador y el chat sintético vinculado: `--callback "menu:cupo"` y `--texto "cuánto me queda"` → 200 y una fila de auditoría por cada respuesta (el envío falla en Telegram, es esperado).
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Tras vincular desde Telegram real, aparece el menú y los tres botones responden en menos de 3 s.

## Verificación

```bash
pnpm test -- src/telegram/menu src/telegram/intencion-basica src/telegram/manejadores/callback-menu   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/telegram/menu.ts`, `src/telegram/intencion-basica.ts`, `src/telegram/plantillas/menu.ts`, tests. Tocar: `manejadores/callback-menu.ts` y `manejadores/texto.ts` (reemplazan stubs), `manejadores/start.ts` (añade el menú).
Contrato nuevo: `enviarMenu`, `responderCupo(ctx)`, `responderPagos(ctx)`, `intencionBasica(texto)` (los usa S-124).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Manejadores de un módulo |
| Ambigüedad | 1 | Textos con margen local |
| Novedad | 0 | Patrones existentes |
| Riesgo | 1 | Muestra datos de la llave; no mueve plata |
| Verificabilidad | 1 | Tests y prueba manual |
| Razonamiento | 1 | Depende de S-106, S-112 y S-113 |
| **Total** | **5** | Tabla: 4 a 7 → `sonnet`. Ningún criterio en 2 |

## Shadow

Pendiente.

## Historial

—
