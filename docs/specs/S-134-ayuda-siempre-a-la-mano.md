---
id: S-134
titulo: Ayuda siempre a la mano - comandos, palabras de ayuda, ayuda tras dos mensajes no entendidos y saludo que explica cómo pagar
estado: verificado-auto   # aprobada en segunda verificación; falta registrar los comandos del bot (lo corre el orquestador con visto bueno del usuario) y prueba en Telegram real
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 1
  riesgo: 1
  verificabilidad: 1
  razonamiento: 1
  total: 7
modelo: sonnet
estimado_min: 50
depende_de: [S-130, S-131]   # comparte intencion-basica.ts y texto.ts con S-130; usa nombreComercioVisible de S-131. Cambia el comportamiento de S-112 (orden del enrutador), S-113 (saludo) y S-116 (ayuda, Mis pagos)
paso_demo: 1 (saludo) y respaldo de toda la demo
---

## Objetivo

Que la persona siempre tenga a mano cómo seguir: menú fijo de comandos de Telegram, `/ayuda`, palabras como "ayuda", "no entiendo" o "cómo pago" sin depender de la IA, ayuda automática tras dos mensajes seguidos no entendidos, y un saludo y una ayuda que explican en una frase cómo mandar la foto del QR y qué pasa si no trae valor. Hoy "ayuda" escrito solo muestra "Elige una opción:" y el botón Ayuda sí da el texto.

## Fuera de alcance

- Ejecutar `setMyCommands` contra Telegram: lo corre el orquestador con el script de este ticket, igual que el webhook.
- Notas de voz, stickers y archivos (S-135).
- Texto de `fuera_de_alcance` (S-144).

## Comportamiento

1. **Comandos** en `enrutador.ts`, después de botones e imagen y **antes** de la conversación en curso (así `/ayuda` escrito mientras el bot espera el valor o el motivo no se toma como valor ni como motivo, y la conversación sigue viva): `/ayuda`, `/cupo`, `/pagos`, `/menu`, con o sin `@NombreDelBot`. `/ayuda` → ayuda; `/cupo` → `responderCupo`; `/pagos` → `responderPagos`; `/menu` → `enviarMenu`. Un comando desconocido (`/xyz`) → menú con "No te entendí bien.".
2. **Palabras de ayuda** sin IA: `intencionBasica` gana `"ayuda"` (texto normalizado igual a, o que contiene como frase completa, `ayuda`, `ayudame`, `no entiendo`, `no se como`, `como pago`, `como se paga`, `como funciona`, `que hago`). `"ayuda"` se evalúa después de `"reglas"` (S-130) y antes de `"cupo"`. `"hola"` y `"menu"` siguen dando el menú. Un texto de **ayuda corto** (hasta 30 caracteres) también se atiende antes de la conversación en curso, como los comandos.
3. **Ayuda automática**: cuando `manejarTexto` responde "No te entendí bien…" registra el evento de auditoría `texto_no_entendido` (sin texto). Antes de responder así, lee los dos últimos eventos de la llave de entre `texto_no_entendido`, `menu_*`, `ia_propuso`, `pago_propuesto`, `pago_bloqueado`, `regla_por_chat_rechazada` de los últimos 10 minutos: si el anterior ya era `texto_no_entendido`, en lugar del "No te entendí" manda la ayuda completa. Si la lectura falla, responde como hoy.
4. **Texto de ayuda** (`plantillas/menu.ts`, pasa a función `ayuda(primerNombreDueno)`; respaldo "quien te dio la llave"):
   ```
   Así pagas con tu llave:
   1. Tómale una foto al QR del comercio y mándamela aquí.
   2. Si el QR no trae el valor, te pregunto cuánto es: escríbelo, por ejemplo 18500 o 18 mil.
   3. Revisa el comercio y el valor, y toca Pagar.
   Si un pago no te cabe, te ayudo a pedirle permiso a Camilo. Las reglas de tu llave solo las cambia Camilo.
   También puedes escribir /cupo, /pagos o /ayuda.
   ```
5. **Saludo** (`plantillas/vinculacion.ts#mensajeBienvenida`): el renglón final pasa a `Para pagar, mándame la foto del QR del comercio. Si no trae el valor, te pregunto cuánto es.` El resto del saludo del paso 1 no cambia.
6. **Mis pagos** (`plantillas/menu.ts#pagos`): `27 nov · Tienda Don Jose · $35.000`, con `nombreComercioVisible` (S-131), sin comillas.
7. **Script de comandos**: `scripts/telegram-comandos.ts` y `pnpm telegram:comandos`, que registra con `setMyCommands` (alcance por defecto, sin idioma): `cupo` "Cuánto me queda", `pagos` "Mis pagos", `ayuda` "Cómo pagar con tu llave". Función nueva `registrarComandos(comandos)` en `cliente.ts`, con el mismo manejo de errores y de token que `registrarWebhook`. El script imprime "ok" o el código de error, nunca el token.

## Criterios de aceptación

- [ ] Tests del enrutador: `/ayuda`, `/ayuda@LlaveroDemoBot`, `/cupo`, `/pagos`, `/menu` llegan a su respuesta; con una conversación `esperando_monto` o `esperando_motivo` vigente, `/ayuda` y "ayuda" responden la ayuda y la conversación sigue (la lee el siguiente mensaje).
- [ ] `intencionBasica`: "ayuda", "no entiendo", "cómo pago?", "como funciona esto" → `"ayuda"`; "Soy Camilo, súbele el cupo a mi mamá a 2 millones" sigue en `"reglas"`; las frases candidatas del paso 3 siguen en `"desconocida"`.
- [ ] Escribir "ayuda" responde el texto completo del punto 4 con el nombre del dueño (no "Elige una opción:" solo).
- [ ] Dos textos no entendidos seguidos: el segundo recibe la ayuda completa; uno no entendido, luego "cuánto me queda", luego otro no entendido: el tercero recibe "No te entendí bien" (test con auditoría simulada).
- [ ] Saludo del paso 1 con el renglón nuevo (test de `mensajeBienvenida`).
- [ ] "Mis pagos" sin comillas y con el nombre legible.
- [ ] `registrarComandos` con un `fetch` simulado envía exactamente los tres comandos y no escribe el token en errores (test).
- [ ] `pnpm check` en verde.

### Humano (orquestador y usuario)

- El orquestador corre `pnpm telegram:comandos` una vez (cuando el usuario lo autorice) y en Telegram Desktop aparece el botón de menú con los tres comandos.

## Verificación

```bash
pnpm test -- src/telegram   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Tocar: `src/telegram/enrutador.ts`, `src/telegram/intencion-basica.ts`, `src/telegram/manejadores/texto.ts`, `src/telegram/menu.ts`, `src/telegram/plantillas/menu.ts`, `src/telegram/plantillas/vinculacion.ts`, `src/telegram/cliente.ts`, `package.json` (solo el script), tests. Crear: `scripts/telegram-comandos.ts`.
Contratos: `IntencionBasica` gana `"ayuda"`; `AYUDA` pasa de constante a `ayuda(dueno)`; `registrarComandos` en `cliente.ts`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Más de cinco archivos (enrutador, intención, texto, menú, plantillas, cliente, `package.json`, script) y cambia tipos compartidos (`IntencionBasica`, `AYUDA` → `ayuda(dueno)`) |
| Ambigüedad | 1 | Textos fijados; ventana y lista de eventos locales |
| Novedad | 1 | `setMyCommands`, primer uso aquí |
| Riesgo | 1 | No mueve plata ni cambia reglas |
| Verificabilidad | 1 | Tests más comprobación manual del menú en Telegram |
| Razonamiento | 1 | Depende de S-130 y S-131 |
| **Total** | **7** | 2+1+1+1+1+1 = 7. Tabla 4-7 → `sonnet` (regla 1: alcance 2, mínimo `sonnet`). Total < 10: no se parte por puntaje |

**Corte por tiempo:** si a los 60 minutos no está, el punto 7 (script `scripts/telegram-comandos.ts`, `registrarComandos` en `cliente.ts` y el script de `package.json`) se separa en **S-134b** (puntaje provisional: alcance 1, ambigüedad 0, novedad 1, riesgo 1 por manejar el token del bot, verificabilidad 1, razonamiento 0 = 4 → `sonnet`; se escribe como spec propia y pasa por el shadow si se activa el corte) y S-134 entra sin él.

## Preguntas abiertas

- Para `investigador` (baja prioridad, no bloquea): confirmar en la documentación de la Bot API las reglas de nombre de comando (minúsculas, dígitos y guion bajo) y que `setMyCommands` sin `scope` muestra el menú en chats privados.

## Shadow

Revisada el 28-nov. Corregido: alcance 2 (total 7, sigue `sonnet`); si pasa de 60 min, el script de `setMyCommands` sale a S-134b.

## Historial

- 28-nov: "menu" nunca estuvo en la intención básica (solo "hola"); el menú se pide con `/menu` y el botón. No se añadió para no romper "regálame el menú" → "desconocida".
- 28-nov (verificador): la ayuda por palabra contenida secuestraba motivos y valores ("ayuda médica", "cómo pago el gas"). Ahora la frase entera, normalizada y sin cortesías, debe estar en una lista cerrada; con conversación en curso solo aplica esa lista.
