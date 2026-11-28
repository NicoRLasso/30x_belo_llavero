---
id: S-014
titulo: Explicación redactada por Claude con guardia de números y respaldo
estado: descartada
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 1
  riesgo: 2
  verificabilidad: 2
  razonamiento: 1
  total: 8
modelo: opus
estimado_min: 60
depende_de: [S-010, I-3]
paso_demo: 3
---

## Objetivo

Que la explicación del paso 3 la redacte Claude a partir de la recomendación ya calculada, en lenguaje simple, sin poder inventar cifras ni saltarse las reglas de texto. Si algo falla (sin llave, error, tiempo agotado, texto que no pasa la guardia o límite de uso), se usa la plantilla de S-010 y la demo sigue.

## Fuera de alcance

Preguntas libres del usuario. Que la IA calcule, cambie la recomendación o ejecute algo. Cambios en la interfaz (el panel de S-011 ya muestra `origen`).

## Bloqueo

Requiere **I-3** (nombre y versión del SDK `@anthropic-ai/sdk`, opciones de tiempo de espera y reintentos, id de modelo recomendado para baja latencia, duración máxima por defecto de una función en Vercel) y que el usuario cargue `ANTHROPIC_API_KEY` y `ANTHROPIC_MODEL` en `.env.local` y en Vercel. Sin llave, el ticket se puede construir y verificar con el SDK simulado; la prueba real queda pendiente y se anota.

## Criterios de aceptación

- [ ] `src/explicacion/llm.ts` solo se importa desde `src/explicacion/index.ts`, que solo importa la ruta del servidor (ningún archivo con `'use client'` lo importa, directa o indirectamente). La variable no lleva prefijo `NEXT_PUBLIC_`. `redactarConIA(r: Recomendacion, frasesBase: string[]): Promise<string[] | null>`:
  - sin `ANTHROPIC_API_KEY` o sin `ANTHROPIC_MODEL` → `null` sin llamar al SDK;
  - cliente con tiempo de espera de 8 s y 0 reintentos; `max_tokens` 500;
  - mensaje de usuario = JSON con `r` y `frasesBase`; pide responder solo `{"frases": string[]}` con 3 a 5 frases;
  - respuesta que no es ese JSON → `null`.
- [ ] `src/explicacion/prompt.ts` con el prompt de sistema. Reglas obligatorias que debe contener: español neutro y simple, tuteo, frases cortas; usar solo los números del JSON, escritos como en `frasesBase`; no hacer cálculos nuevos; no cambiar la ruta ni el monto sugerido; no hablar de rendimiento ni intereses; no mencionar reguladores ni autorizaciones; no sugerir tasas paralelas ni formas de esquivar controles; no decir que la IA hace operaciones; si `usaValoresIlustrativos`, decir que parte del cálculo usa valores ilustrativos porque Belo no los publica.
- [ ] `src/explicacion/guardia.ts`: `validarFrases(frases, r): { ok: true } | { ok: false; motivo: string }`. Rechaza si: hay menos de 3 o más de 5 frases; alguna supera 300 caracteres; `contienePalabraProhibida` encuentra algo; o algún número del texto no está permitido. Números: se extraen con `/\d[\d.,]*/g` y se leen en formato es-CO (punto de miles, coma decimal). Permitidos: los campos numéricos de `r` (montos, diferencias, costos, `costoPct × 100`, `referencia.valor`) con tolerancia `max(1, 0,5%)`, y los enteros de 0 a 60.
- [ ] `src/explicacion/index.ts` → `explicar(r, { ip })`: si el límite lo permite, intenta `redactarConIA`; si devuelve frases y `validarFrases` da `ok`, responde esas frases más la frase fija "Tú decides: nada se mueve sin tu aprobación." con `origen: 'ia'`. En cualquier otro caso, la plantilla con `origen: 'plantilla'` y un `console.warn` con el motivo (nunca con la llave ni el cuerpo completo).
- [ ] `src/explicacion/limite.ts`: límite en memoria de 20 llamadas al LLM por IP por hora (IP de `x-forwarded-for`, primer valor). Pasado el límite, plantilla (no 429). Se documenta en el código que es de mejor esfuerzo en serverless.
- [ ] `src/app/api/explicar/route.ts` solo cambia para pasar la IP a `explicar`. La validación del cuerpo de S-010 queda igual.
- [ ] La llave no aparece en ningún archivo bajo `src/` que importe un componente cliente, ni en el bundle del navegador.
- [ ] Tests con el SDK simulado (`vi.mock`): respuesta válida → `ia`; número inventado (p. ej. "3.700.000") → `plantilla`; palabra prohibida → `plantilla`; JSON mal formado → `plantilla`; error o tiempo agotado → `plantilla`; sin llave → `plantilla` y el SDK no se llama; llamada 21 de la misma IP → `plantilla`.
- [ ] Script `pnpm eval:explicacion` (`scripts/eval-explicacion.ts`, ejecutado con `node` e imports relativos, ya que Node 26 corre TypeScript sin compilar; si eso no alcanza, `tsx` como dependencia de desarrollo, anotado en "Historial") que corre los 4 casos de S-010 contra la API real y muestra, por caso, `origen`, las frases y el motivo de rechazo si lo hubo.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/explicacion       # esperado: los 7 casos simulados pasan
pnpm eval:explicacion              # con llave: al menos 3 de 4 casos con origen "ia"; leer las frases
pnpm build && grep -rl "ANTHROPIC_API_KEY\|sk-ant" .next/static ; echo "exit=$?"   # esperado: sin archivos, exit=1
pnpm check; echo "exit=$?"
```

En la URL desplegada (con las variables cargadas en Vercel): paso 3 del recorrido, pulsar "Explicarme": aparece "Redactado por IA a partir de tus números" y cada cifra del texto coincide con la pantalla. Leer las frases contra `00-recorrido-demo.md` §5.

Después del `verificador`: **`revisor-seguridad` obligatorio** (regla 2) sobre `src/explicacion/*`, `src/app/api/explicar/route.ts`, `.env.example` y la configuración de variables.

## Archivos y contratos

Crear: `src/explicacion/llm.ts`, `src/explicacion/prompt.ts`, `src/explicacion/guardia.ts`, `src/explicacion/limite.ts`, `src/explicacion/llm.test.ts`, `src/explicacion/guardia.test.ts`, `scripts/eval-explicacion.ts`.
Tocar: `src/explicacion/index.ts`, `src/app/api/explicar/route.ts` (solo la IP), `package.json` (dependencia `@anthropic-ai/sdk`; script `eval:explicacion`).
Sin cambios en el contrato de `POST /api/explicar`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo (`explicacion`) y un cambio mínimo en la ruta |
| Ambigüedad | 1 | Redacción del prompt con margen local; reglas fijadas |
| Novedad | 1 | SDK de Anthropic conocido, primer uso aquí |
| Riesgo | 2 | Secreto (llave de API) y endpoint público con costo por uso |
| Verificabilidad | 2 | Calidad del texto es juicio cualitativo; integración externa |
| Razonamiento | 1 | Respaldo en cascada; depende de S-010 e I-3 |
| **Total** | **8** | Tabla: 8 a 12 → `opus`. Regla 2 (riesgo 2) → `revisor-seguridad` obligatorio. Regla 3 no aplica (novedad 1). Regla 4 no aplica (total menor que 10 y 60 min) |

## Shadow

Pendiente.

## Historial

—
