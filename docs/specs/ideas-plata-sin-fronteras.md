# Ideas candidatas — Belo · Plata sin fronteras

Estado: **antecedente**. La idea aprobada es otra (ver `decisiones.md`, 27-nov, y `00-recorrido-demo.md`). No son specs.
Fecha: 2026-11-27 (kickoff). Autor: `project-manager`.

## Supuestos comunes a las tres ideas

- Una persona con agentes de código, unas 20 a 24 horas efectivas, entrega conservadora el domingo 29 al mediodía.
- Stack por defecto (Next.js + Supabase + Vercel, TypeScript). Ninguna idea añade otro lenguaje.
- Belo se simula detrás de una interfaz única (`BeloGateway`: saldos, actividad, depósitos, cotización con tasa bloqueada, swap, envío por belotag o llave). La implementación de la demo es un adaptador simulado; la API real (`belo as a Service`, MCP de Agentic Banking) sería otro adaptador. Base: `belo-key-findings.md` §4.
- La IA nunca mueve plata: propone, clasifica, explica o advierte; cada operación la confirma la persona con un botón. Esto separa el proyecto del reto 1 (`retos.md`, reto 2 "No entra").
- Datos personales: solo personajes ficticios, documentos de muestra (specimen) y movimientos generados.
- Escala de autoevaluación 1 a 5. Total ponderado = 0,30·Impacto + 0,20·Innovación + 0,20·Viab. técnica + 0,20·Viab. implementación + 0,10·Presentación (`retos.md`, "Evaluación").

---

## Idea A — "Bitácora": cobrar del exterior y llegar en orden a la declaración de renta

**Qué es.** Una vista para el freelancer colombiano que cobra en dólares o euros desde el exterior: cada pago que entra queda registrado con su valor en pesos a la tasa oficial del día, su costo real y su clasificación, y al final del año sale un soporte listo para su contador.

### 1. Usuario y problema

- **Usuario:** Laura, diseñadora en Medellín, cobra a dos clientes en EE. UU. por ACH y a uno en España por SEPA. Recibe en Belo, convierte una parte a pesos y guarda el resto en USDC.
- **Problema:** al llegar la declaración de renta no sabe cuánto ganó en pesos, cuánto le costó cada conversión ni cómo justificar el origen de lo que tiene en dólares digitales. Hoy reconstruye todo a mano desde extractos.
- **Respaldo:**
  - La DIAN exige reporte de criptoactivos desde el año fiscal 2026 (resolución 000240) y no se encontró exportación tributaria en Belo — `belo-key-findings.md` §8.2. Marca [I]/[S]: **hay que verificar quién está obligado a qué** (ver riesgos).
  - Belo en Colombia recibe por ACH y SEPA y convierte USDT/USDC — §3.
  - Herramientas para freelancers están entre los temas probables — §9.4; los freelancers están en el "para quién" del reto — `retos.md`, reto 2.
  - Spread no publicado — §3 y §8.4: el costo real de cada conversión no es visible hoy.
- **Ángulo que la distingue:** casi todos los equipos de "pagos entre países" se quedarán en el momento del envío. Esta idea cubre lo que pasa después de que la plata cruza: el registro que la vuelve legal y defendible. No es una idea del brief del reto 2 (sí aparece "freelancers" en el reto 1, pero como agente que opera solo; aquí la IA no opera).

### 2. Recorrido de la demo (lo que ve el jurado)

1. **Entra un pago del exterior.** En la cuenta simulada de Laura aparece "Depósito ACH 1.200 USD — ACME LLC". La Bitácora lo muestra ya convertido a pesos con la tasa oficial de ese día y lo propone como "Ingreso por servicios del exterior — cliente ACME".
2. **La IA pregunta solo cuando duda.** Un segundo movimiento (transferencia de 300 USDC desde otra billetera) queda marcado "¿Es tuyo o es un pago?". Laura responde con una frase ("me lo pasé yo desde Binance") y la IA lo reclasifica como transferencia entre cuentas propias, explicando por qué no cuenta como ingreso.
3. **Convierte con el costo a la vista.** Laura pasa 500 USD a pesos. Antes de confirmar ve la cotización bloqueada (cuenta regresiva de ~40 s) y el **costo total en pesos** frente a la tasa oficial del día. Confirma ella; la Bitácora registra la operación con su costo.
4. **Resumen del año en lenguaje simple.** "En 2026 recibiste 14.300 USD (≈ 58,9 M COP) de 3 clientes; convertiste 9.000 USD con un costo total de ≈ 410.000 COP; tienes 4.100 USDC al 31 de diciembre." Con alertas: "2 ingresos sin factura asociada".
5. **Exporta para el contador.** Descarga un CSV y un PDF con ingresos por cliente, conversiones con su costo, saldo final por activo y el método de cálculo. El texto aclara que es un soporte, no una declaración.

### 3. Dónde está la IA y por qué no es un adorno

- **Clasificación de movimientos** (ingreso del exterior, transferencia propia, conversión, gasto) a partir del concepto, contraparte y monto, con un nivel de confianza. Por debajo del umbral, pregunta en lugar de adivinar. Es el núcleo: sin ella el registro es tan manual como hoy.
- **Extracción del cliente y del concepto** de textos libres (memo del ACH, descripción de la factura).
- **Explicación** del resumen anual y de cada reclasificación en lenguaje simple.
- **Cómo se demuestra que funciona:** un set fijo de 40 a 60 movimientos simulados con etiqueta esperada y un script que mide el acierto. Ese número va en el pitch.

### 4. Real y simulado

| Real | Simulado |
|------|----------|
| Llamadas al LLM (clasificación, extracción, explicaciones) | Cuenta Belo, depósitos ACH/SEPA, swaps y saldos (adaptador `BeloGateway`) |
| Tasa oficial del día (TRM) desde fuente pública — **a confirmar por `investigador`** | Clientes, facturas y movimientos de Laura |
| Cálculos en pesos, resumen y exportación CSV/PDF | Cotización con tasa bloqueada (spread fijo configurable, marcado como ilustrativo) |
| Persistencia en Supabase y despliegue en Vercel | |

### 5. Cómo lo llevaría Belo a producto

- Lee de **Actividad** y **Saldos** (MCP de Agentic Banking) o de **Depósitos, Swaps y conciliación diaria** de `belo as a Service` (§4). No necesita escribir nada en Belo: solo lectura, el riesgo de integración es bajo.
- Encaja como una sección "Mi año" o "Exportar para impuestos" en la app de Colombia, y refuerza la retención de freelancers frente a ARQ y Global66 (§7).
- Belo ya tiene los datos; lo que falta es la capa de clasificación y presentación, que es lo que se entrega.

### 6. Autoevaluación (severa)

| Criterio | Peso | Nota | Justificación |
|----------|------|------|---------------|
| Impacto en el reto | 30% | 4 | Cubre "mover y guardar plata entre países" para un usuario del brief, pero su valor central (orden y soporte tributario) es adyacente al "más barato y rápido". |
| Innovación | 20% | 4 | Ángulo poco transitado en este reto; la IA clasifica y pregunta con criterio medible. No es inédito como producto (existen herramientas cripto-impuestos fuera de Colombia). |
| Viabilidad técnica | 20% | 4 | Lectura de movimientos, LLM, cálculos y exportación: sin integraciones de escritura ni SDK en beta. |
| Viabilidad de implementación | 20% | 3 | Solo lectura sobre datos que Belo ya tiene, pero el contenido tributario necesita validación legal antes de salir a usuarios. |
| Presentación | 10% | 4 | Historia clara con un personaje; el momento "la IA pregunta solo cuando duda" se entiende rápido. Menos visual que un envío. |
| **Total ponderado** | | **3,80** | 1,20 + 0,80 + 0,80 + 0,60 + 0,40 |

### 7. Horas y riesgos

- **Estimado grueso:** 16 a 18 h (base y adaptador simulado 3 h; generador de movimientos y set de evaluación 2 h; clasificación con LLM y pregunta de baja confianza 3 h; conversión con costo 2 h; resumen y exportación 3 h; despliegue, verificación y pitch 4 h).
- **Riesgo 1 — contenido tributario incorrecto.** La resolución 000240 está marcada [S] en la investigación; puede que la obligación de reporte recaiga sobre las plataformas y no sobre la persona. Mitigación: el producto se presenta como "soporte para la declaración de renta", sin afirmar obligaciones concretas hasta que `investigador` las confirme.
- **Riesgo 2 — el jurado la ve como "contabilidad", no como "plata sin fronteras".** Mitigación: el recorrido arranca con un pago que cruza la frontera y muestra el costo de la conversión.

### 8. Qué se recorta primero

1. PDF (queda solo CSV).
2. SEPA (queda solo ACH).
3. Alertas de "ingreso sin factura".
- No se recorta: clasificación con pregunta de baja confianza y costo total de la conversión.

### Tareas para `investigador` antes de escribir specs

- Qué exige exactamente la resolución DIAN 000240 y a quién (persona o plataforma), con fuente oficial.
- Fuente pública de la TRM consultable por HTTP (datos abiertos o Banco de la República): URL, formato y límites.

---

## Idea B — "Primer Dólar": de la descarga a la primera operación, sin rechazos ni sorpresas

**Qué es.** Un flujo de primera vez para el usuario colombiano que acaba de descargar Belo: revisa su documento antes de enviarlo a verificación para evitar el rechazo, le muestra el costo total de su primera compra de dólares digitales antes de confirmar, y le deja hecha su primera operación real (comprar y enviar a un belotag).

### 1. Usuario y problema

- **Usuario:** Andrés, 24 años, Bogotá, cobra por Nequi y nunca tuvo dólares. Quiere guardar 200.000 COP en USDT y mandarle una parte a su hermana, que también está en Belo.
- **Problema:** abandona en dos puntos: cuando la verificación de identidad le rechaza la foto sin explicar por qué, y cuando no sabe cuánto le está costando la compra (la app dice "sin comisión", pero hay un spread que no se publica).
- **Respaldo:**
  - Prioridad declarada de Belo en Colombia: "la activación de usuarios más que las descargas"; meta de 1 millón de usuarios en el año — `belo-key-findings.md` §2.
  - Problemas de activación y confianza: verificación de identidad, bloqueos, soporte lento — §8.1 (indicio débil según §11; no se pudieron leer tiendas de apps).
  - Spread no publicado; transparencia de comisiones como problema — §3 y §8.4.
  - KYC con Sumsub — §5 (una sola fuente).
  - "Primera operación con dólares digitales en minutos" es idea sugerida del brief — `retos.md`, reto 2.
- **Ángulo que la distingue:** la idea del brief la harán muchos como un onboarding bonito. Aquí se ataca la métrica que Belo dijo que le importa (activación) en los dos puntos concretos de abandono, y se mide: cada paso emite un evento y la demo termina con un pequeño embudo para Belo.

### 2. Recorrido de la demo

1. **Foto rechazada antes de enviarla.** Andrés sube la foto de su cédula (documento de muestra). La IA detecta reflejo y borde cortado y le dice en una frase qué arreglar. La segunda foto pasa la revisión previa y la verificación simulada la aprueba.
2. **Fondea con Bre-B.** Ve su llave de depósito y simula un ingreso de 200.000 COP desde "su banco".
3. **Ve cuánto cuesta de verdad.** Pide comprar USDT. Antes de confirmar ve: tasa ofrecida, tasa de referencia del día, diferencia en pesos y "recibes 48,7 USDT". La cotización queda bloqueada con cuenta regresiva. Puede preguntar "¿por qué no recibo 50?" y la IA lo explica con sus números.
4. **Confirma y envía.** Compra, y manda 10 USDT a `$hermana` por belotag. Recibo en lenguaje simple.
5. **Lo que ve Belo.** Panel de embudo con los eventos de la sesión: descarga → verificación (con el rechazo evitado) → primer depósito → primera operación, con tiempo total.

### 3. Dónde está la IA y por qué no es un adorno

- **Revisión previa del documento con visión** (nitidez, reflejos, recorte, documento correcto) antes de llegar al proveedor de KYC. Ataca el abandono más caro y no reemplaza al KYC: lo alimenta mejor.
- **Explicación de rechazos** en lenguaje simple a partir de códigos de rechazo simulados al estilo de un proveedor de KYC.
- **Respuesta a preguntas sobre el costo** usando los números exactos de la cotización, no textos genéricos.
- **Cómo se demuestra:** un set de 10 a 20 imágenes de documentos de muestra (buenas y defectuosas) con resultado esperado.

### 4. Real y simulado

| Real | Simulado |
|------|----------|
| Análisis de la foto con un modelo de visión | Proveedor de KYC (aprobación y códigos de rechazo) |
| Explicaciones del LLM | Cuenta Belo, llave Bre-B, depósito, cotización, swap y envío por belotag |
| Tasa de referencia del día desde fuente pública (a confirmar) | Spread (valor configurable, marcado como ilustrativo, no el real de Belo) |
| Eventos de embudo en Supabase, despliegue | Documentos de identidad (solo specimen) |

### 5. Cómo lo llevaría Belo a producto

- La revisión previa del documento va delante del SDK de KYC que ya usa la app; el desglose de costo usa el módulo de **Swaps** con tasa bloqueada (§4); el envío usa belotag.
- El embudo se conecta a su analítica (BigQuery según §5).
- Fricción política: publicar el spread es una decisión comercial de Belo. Se presenta como opción ("mostrar costo total") y no como comparación contra competidores.

### 6. Autoevaluación (severa)

| Criterio | Peso | Nota | Justificación |
|----------|------|------|---------------|
| Impacto en el reto | 30% | 4 | Ataca directo la prioridad declarada del sponsor y una idea del brief; el problema de KYC tiene respaldo débil (§11). |
| Innovación | 20% | 3 | Es la idea más obvia del brief; la revisión previa con visión y el embudo la separan, pero muchos equipos harán onboarding con IA. |
| Viabilidad técnica | 20% | 4 | Visión con un modelo comercial y flujo lineal; nada en beta. La calidad de la detección con fotos de muestra es la incógnita. |
| Viabilidad de implementación | 20% | 3 | Encaja en la app actual, pero toca KYC (proveedor externo, cumplimiento) y la publicación del spread, que Belo puede no querer. |
| Presentación | 10% | 4 | Recorrido muy visual y en orden cronológico; el embudo final habla el idioma del sponsor. |
| **Total ponderado** | | **3,60** | 1,20 + 0,60 + 0,80 + 0,60 + 0,40 |

### 7. Horas y riesgos

- **Estimado grueso:** 17 a 19 h (base y adaptador 3 h; revisión de documento con visión y set de prueba 4 h; fondeo y cotización con costo 3 h; swap y envío 2 h; embudo 2 h; despliegue, verificación y pitch 4 h).
- **Riesgo 1 — se confunde con decenas de onboardings.** Con 29 o más equipos, es la idea con más competencia directa.
- **Riesgo 2 — la visión falla en vivo** o parece que "salta controles de KYC". Mitigación: imágenes de muestra fijas en la demo y un texto que deja claro que la revisión previa no reemplaza la verificación.

### 8. Qué se recorta primero

1. Panel de embudo (queda un contador simple).
2. Envío por belotag (la primera operación es solo la compra).
3. Preguntas libres sobre el costo (queda el desglose fijo).
- No se recorta: revisión previa del documento y costo total antes de confirmar.

### Tareas para `investigador`

- Si hay documentos de identidad colombianos de muestra con licencia de uso, o si hay que fabricar uno ficticio.
- Qué códigos de rechazo publica Sumsub en su documentación, para simularlos sin inventarlos.

---

## Idea C — "Caja Abierta": cobrar con Bre-B y Pix siendo vendedor informal

**Qué es.** Una caja para el vendedor informal colombiano que no tiene cuenta de banco: cobra a clientes locales por llave Bre-B y a turistas brasileños por Pix desde la misma pantalla, ve cada cobro confirmado (no capturas de pantalla) y cierra el día con una nota de voz.

### 1. Usuario y problema

- **Usuario:** Yolanda, vende jugos y arepas en Cartagena, sin cuenta bancaria. Cobra en efectivo; los turistas brasileños no traen pesos y los clientes locales le muestran capturas de transferencias que a veces no llegan.
- **Problema:** pierde ventas por no poder cobrar digital, no sabe al final del día cuánto vendió por cada medio y no puede guardar parte en una moneda estable.
- **Respaldo:**
  - Aceptación en comercios con Bre-B, más de 100 millones de llaves registradas — `belo-key-findings.md` §8.3 y §9.5.
  - Belo en Colombia permite recibir por Pix y pagar con llaves Bre-B — §3. **Sin confirmar si una cuenta Belo puede recibir por llave Bre-B.**
  - Ventaja regional de Belo (Pix, QR en varios países) frente a competidores locales — §7 (inferencia).
  - "Finanzas para quien no tiene banco" es idea sugerida del brief — `retos.md`, reto 2.
- **Ángulo que la distingue:** une los dos rieles que Belo tiene y que sus competidores colombianos no tienen juntos (Pix para el turista, Bre-B para el local) en un uso de comercio, que es justamente uno de los huecos detectados (Belo Business no tiene evidencia de operar en Colombia, §4).

### 2. Recorrido de la demo

1. **Cobro a un turista.** Yolanda escribe "2 jugos". La caja muestra el total en pesos y en reales, y un QR Pix (simulado). El turista "paga" desde un segundo teléfono simulado; la caja suena y muestra "Recibido R$ 18 ≈ 13.200 COP".
2. **Cobro a un local.** Un cliente paga por llave Bre-B y le muestra una captura. Yolanda la sube; la IA la compara con los cobros recibidos y dice "Este comprobante no coincide con ningún pago recibido: el monto y la hora no aparecen".
3. **Cierre por voz.** Al final del día graba: "hoy vendí como 40 arepas y 25 jugos, lo demás fue en efectivo". La IA cruza con los cobros digitales y muestra el cierre por medio de pago y la diferencia que debería estar en efectivo.
4. **Guarda una parte.** La caja sugiere separar un monto en USDT (recomendación explicada, sin promesa de rendimiento). Yolanda confirma; queda el recibo.
5. **Su historial.** Pantalla con los últimos 7 días de ventas, que en el futuro le sirve como historial para un crédito (mencionado en la hoja de ruta de Belo, §2), sin prometer nada.

### 3. Dónde está la IA y por qué no es un adorno

- **Verificación de comprobantes:** lee la captura (visión) y la contrasta con los cobros realmente recibidos. Ataca un problema concreto de cobro a extraños. **Atención:** la frecuencia de comprobantes falsos no está en la investigación; es una hipótesis que `investigador` debe respaldar o se quita del pitch.
- **Cierre de caja por voz** en lenguaje coloquial para una usuaria que no va a llenar formularios.
- **Explicación** de la sugerencia de ahorro en dólares con sus números.

### 4. Real y simulado

| Real | Simulado |
|------|----------|
| Transcripción de voz y LLM para el cierre | Cuenta Belo, recepción por Pix y por Bre-B, swap a USDT |
| Visión sobre la captura del comprobante | QR Pix (no es un BR Code válido de un PSP real) |
| Tasa BRL/COP desde fuente pública (a confirmar) | Pagador turista y cliente local (segunda pantalla) |
| Persistencia y despliegue | Historial de ventas |

### 5. Cómo lo llevaría Belo a producto

- Usa cuentas multimoneda, cobros locales con Pix y transferencias en Colombia y swaps de `belo as a Service` (§4), y sería un modo "comercio" de la app o la entrada de Belo Business en Colombia.
- Depende de que Belo pueda dar una llave Bre-B de recepción y recibir Pix en cuentas de residentes colombianos: si no, la idea queda lejos de producto.

### 6. Autoevaluación (severa)

| Criterio | Peso | Nota | Justificación |
|----------|------|------|---------------|
| Impacto en el reto | 30% | 4 | Persona sin banco y cobro de un extranjero: encaja de lleno con el brief; el cruce de fronteras es real pero de montos pequeños. |
| Innovación | 20% | 4 | La combinación Pix + Bre-B en comercio y el contraste de comprobantes no son obvios. |
| Viabilidad técnica | 20% | 3 | Voz, visión, dos pantallas sincronizadas y QR: más piezas que pueden fallar en vivo. |
| Viabilidad de implementación | 20% | 2 | Depende de capacidades de Belo no confirmadas (recibir por Bre-B, Pix para residentes) y de un segmento (comercio) que Belo no atiende hoy en Colombia. |
| Presentación | 10% | 4 | La más visual y emotiva, pero con dos pantallas y voz es la demo más frágil. |
| **Total ponderado** | | **3,40** | 1,20 + 0,80 + 0,60 + 0,40 + 0,40 |

### 7. Horas y riesgos

- **Estimado grueso:** 20 a 22 h (base y adaptador 3 h; caja con QR y segunda pantalla en tiempo real 4 h; comprobantes con visión 3 h; cierre por voz 3 h; swap y historial 3 h; despliegue, verificación y pitch 4 h). Deja muy poco margen.
- **Riesgo 1 — capacidades de Belo no confirmadas** (Bre-B de recepción, Pix para residentes en Colombia): si no existen, la viabilidad de implementación cae a 1.
- **Riesgo 2 — demo frágil:** tiempo real entre dos pantallas, micrófono y visión en vivo.

### 8. Qué se recorta primero

1. Historial de 7 días.
2. Cierre por voz (pasa a texto).
3. Sugerencia de ahorro en USDT.
- No se recorta: cobro Pix al turista y contraste del comprobante.

### Tareas para `investigador`

- Si una cuenta Belo en Colombia recibe pagos por llave Bre-B y por Pix, y con qué condiciones.
- Evidencia pública sobre comprobantes de pago falsos en comercios colombianos.

---

## Comparación

| | A — Bitácora | B — Primer Dólar | C — Caja Abierta |
|---|---|---|---|
| Usuario | Freelancer que cobra del exterior | Usuario nuevo sin dólares | Vendedora informal sin banco |
| Problema | Registro y costo real de lo que cruza la frontera | Abandono en KYC y costo opaco en la primera operación | Cobrar digital a locales y turistas |
| Hallazgo central | DIAN 000240 y sin exportación en Belo (§8.2) | Prioridad de activación (§2) | Bre-B con más de 100 M llaves (§8.3) |
| Impacto (30%) | 4 | 4 | 4 |
| Innovación (20%) | 4 | 3 | 4 |
| Viab. técnica (20%) | 4 | 4 | 3 |
| Viab. implementación (20%) | 3 | 3 | 2 |
| Presentación (10%) | 4 | 4 | 4 |
| **Total ponderado** | **3,80** | **3,60** | **3,40** |
| Horas estimadas | 16-18 | 17-19 | 20-22 |
| Dependencia externa crítica | Confirmar alcance de la DIAN 000240 | Imágenes de muestra y códigos KYC | Capacidades Bre-B/Pix de Belo |
| Riesgo principal | Contenido tributario inexacto | Indistinguible de otros onboardings | Capacidades no confirmadas y demo frágil |

## Recomendación

**Idea A — Bitácora.** Es la única de las tres que combina un ángulo poco transitado en este reto con la menor superficie técnica: solo lee datos que Belo ya tiene, no toca KYC ni capacidades sin confirmar, y deja el margen más amplio (4 a 6 h) dentro del presupuesto para verificar, desplegar y ensayar. La IA tiene un rol medible (porcentaje de acierto en la clasificación) que se puede mostrar en el pitch, lo que responde de forma directa al criterio de innovación "IA con intención".

Condición: antes de escribir specs, `investigador` confirma qué exige la resolución 000240 y la fuente de la TRM. Si la investigación muestra que el ángulo tributario no se sostiene, la segunda opción es **B**, que tiene el encaje más directo con la prioridad declarada del sponsor aunque compita con más equipos.

## Preguntas abiertas para el usuario

1. ¿Cuál de las tres ideas se elige (recomendada: A)?
2. ¿Se confirma la hora límite de entrega del domingo 29?
3. ¿Se acepta mostrar un spread ilustrativo (no el real de Belo) en la cotización, marcado como tal?
4. ¿Hay cuenta Belo del equipo para registrar el belotag en HackRadar (`retos.md`, "Otros datos")?

## Shadow

Pendiente.
