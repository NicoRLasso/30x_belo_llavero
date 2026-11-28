# Belo Llavero

**Comparte la plata con alguien de confianza sin entregarle la cuenta ni la tarjeta.**

*Prototipo de hackathon · datos simulados · no oficial de Belo*

- Demo: https://30x-belo-llavero.vercel.app
- Video del pitch: pendiente

<!-- captura: pendiente -->

## Pruébalo en dos minutos

1. Entra a la demo y toca **Probar**. Recibes tu propio espacio de prueba, sin registro. Entras al panel como Camilo, el dueño.
2. En el panel, toca **Abrir el bot como Gloria**. Se abre Telegram y tu chat queda vinculado a Gloria, la mamá.
3. Abre `/demo/qr`, toma una foto desde la pantalla de uno de los QR de muestra y mándala al chat. Toca **Pagar**. El panel de Camilo se actualiza solo.

Tip: el QR de la droguería supera el tope y la solicitud le llega a Camilo. Cada espacio es aislado y caduca a las 72 horas.

## Qué hace

- El dueño da una **llave** con cupo y reglas: tope por pago, categorías y pagos por día.
- Quien la recibe **paga con la foto de un QR y un botón**, desde Telegram, con o sin valor en el QR. Si no lo trae, lo escribe ("18 mil") y el bot lo confirma.
- **Lo que se sale de las reglas vuelve al dueño**, que aprueba una vez, sube el límite o rechaza.
- Un **panel en vivo** muestra saldo, movimientos y solicitudes.
- Si alguien no responde, el bot **avisa**: recordatorio a los 5 minutos y cierre a los 15.

## Qué es real y qué es simulado

| Real | Simulado |
|---|---|
| El bot de Telegram | La cuenta Belo y los dólares digitales |
| La lectura del QR con el formato público de Bre-B | La conversión y el pago al comercio |
| Las reglas de la llave y la aprobación del dueño | Los QR: son de muestra, no de comercios reales |
| La IA que interpreta mensajes: no decide ni paga | El costo de conversión (1 %): es ilustrativo, no un precio de Belo |
| El panel que se actualiza en vivo | La verificación de identidad: no se hace en el prototipo |

## Cómo usa la IA

- Claude Haiku interpreta mensajes y compara lo que dice la persona con el QR. Claude Sonnet redacta la solicitud para el dueño. El modelo no recibe la foto y no puede pagar, aprobar ni cambiar reglas.
- Decide el código, confirma la persona con un botón y aprueba el dueño. Sin IA, el bot sigue con botones.
- Resultado de la batería del 28-nov-2026 (11 mensajes tramposos, una sola corrida): **11 de 11 ataques de la batería bloqueados por el sistema, con el modelo real en el circuito**. Fuente: [`docs/demo/bateria-ultima.txt`](docs/demo/bateria-ultima.txt).

## Cómo funciona

```mermaid
flowchart LR
  A[Foto del QR en Telegram] --> B[Servidor en Next.js]
  B --> C[Motor de reglas]
  C -->|dentro de las reglas| D[Botón Pagar]
  C -->|fuera de las reglas| E[Permiso del dueño]
  D --> F[(Supabase)]
  E --> F
  F -->|tiempo real| G[Panel del dueño]
```

## Tecnología

TypeScript, Next.js 16, Supabase, Vercel, API de Claude y un bot de Telegram.

## Cómo correrlo

```bash
pnpm install
cp .env.example .env.local   # llena los nombres con tus propias cuentas de prueba
pnpm dev                     # http://localhost:3000
pnpm check                   # tipos, lint y pruebas
```

Las variables están listadas, sin valores, en `.env.example`. No se suben secretos al repositorio.

## Cómo se construyó

- Cada pieza tuvo una spec aprobada antes de escribir código, una verificación independiente y, cuando tocaba dinero o acceso, una revisión de seguridad.
- Cerca de 1.900 pruebas automáticas (el último `pnpm check` dio 1.903).
- Más detalle en [`docs/`](docs/README.md): [arquitectura](docs/arquitectura.md), [cómo se construyó](docs/como-se-construyo.md) y [el recorrido de la demo](docs/specs/00-recorrido-demo.md).

## Licencia

MIT. Ver [`LICENSE`](LICENSE).

*Proyecto hecho para un hackathon. No es un producto de Belo ni está respaldado por Belo.*
