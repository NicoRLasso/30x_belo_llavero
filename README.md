<div align="center">

# Belo Llavero

**Comparte la plata con alguien de confianza sin entregarle la cuenta ni la tarjeta.**

<img src="docs/demo/capturas/escena.png" alt="Ilustración: en otro país, de noche, una persona le da una llave desde su celular; la llave viaja hasta una tienda de barrio en Colombia, donde una señora paga el mercado con su celular frente a un código QR." width="820">

<img alt="Prototipo, no oficial de Belo" src="https://img.shields.io/badge/Prototipo-no%20oficial%20de%20Belo-f5a623?labelColor=2b2b3a">
<img alt="Hackathon 30X 2026" src="https://img.shields.io/badge/Hackathon-30X%20%C2%B7%202026-5d18d1">
<img alt="Reto Belo, Plata sin fronteras" src="https://img.shields.io/badge/Reto-Belo%20%C2%B7%20Plata%20sin%20fronteras-5d18d1">
<img alt="Equipo Pentevark" src="https://img.shields.io/badge/Equipo-Pentevark-5d18d1">
<a href="https://30x-belo-llavero.vercel.app"><img alt="Demo en vivo" src="https://img.shields.io/badge/Demo-en%20vivo-00e5a0?labelColor=2b2b3a&logo=vercel&logoColor=white"></a>
<img alt="Más de 1.900 pruebas automáticas" src="https://img.shields.io/badge/Pruebas-1.900%2B-00e5a0?labelColor=2b2b3a">
<a href="LICENSE"><img alt="Licencia MIT" src="https://img.shields.io/badge/Licencia-MIT-5d18d1"></a>

<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white">
<img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white">
<img alt="Supabase" src="https://img.shields.io/badge/Supabase-3ecf8e?logo=supabase&logoColor=white">
<img alt="Vercel" src="https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white">
<img alt="Telegram Bot" src="https://img.shields.io/badge/Telegram_Bot-26a5e4?logo=telegram&logoColor=white">
<img alt="Claude API" src="https://img.shields.io/badge/Claude_API-d97757?logo=anthropic&logoColor=white">

*Prototipo de hackathon · datos simulados · no oficial de Belo*

</div>

- Demo: https://30x-belo-llavero.vercel.app
- Video del pitch: pendiente

## Para quién es y por qué importa

- **El problema:** el reto de Belo habla de mover y usar plata entre países con comisiones altas, giros que tardan y pagos rechazados. Hoy mandar plata a la familia suele terminar en un giro: quien recibe necesita cuenta propia o ir a retirar efectivo, y quien envía pierde el control o presta su tarjeta y su clave.
- **Lo que hace la llave:** resuelve el uso de la plata. Se paga con la foto de un QR y un botón, en un chat que la persona ya sabe usar. No exige instalar ni aprender nada nuevo.
- **A quién sirve:** a quien manda plata desde afuera, a quien la recibe en Colombia sin cuenta propia o sin práctica con apps (sobre todo personas mayores) y al comercio de barrio que cobra con QR.
- **El canal:** la demo usa Telegram. La visión es el chat que la gente ya tiene, como WhatsApp; hoy no existe en el producto.
- **Qué podría ganar Belo (nuestra hipótesis):** creemos que activaría personas que hoy no alcanza, en un país donde Belo se propuso llegar a un millón de usuarios en su primer año y dice priorizar la activación de usuarios sobre las descargas. La plata de quien envía podría quedarse y usarse dentro de Belo, con más pagos con QR Bre-B. Cada beneficiario podría ser un futuro titular.
- **Por qué podría probarse pronto:** se monta sobre piezas que Belo ya tiene (saldos, conversión, pagos). Es una función que Belo tendría que construir.

## Pruébalo en dos minutos

1. Entra a la demo y toca **Probar**. Recibes tu propio espacio de prueba, sin registro. Entras al panel como Camilo, el dueño.
2. En el panel, toca **Abrir el bot como Gloria**. Se abre Telegram y tu chat queda vinculado a Gloria, la mamá.
3. Abre `/demo/qr`, toma una foto desde la pantalla de uno de los QR de muestra y mándala al chat. Toca **Pagar**.
4. Toca **Confirmar que soy yo**. Se abre una página: toca **Confirmar con huella o Face ID** (es simulado: no se lee nada de tu celular) y vuelve al chat. Llega el comprobante y el panel de Camilo se actualiza solo.

Tip: el QR de la droguería supera el tope y la solicitud le llega a Camilo. Cada espacio es aislado y caduca a las 72 horas.

## Qué hace

- El dueño da una **llave** con cupo y reglas: tope por pago, categorías y pagos por día.
- Quien la recibe **paga con la foto de un QR y un botón**, desde Telegram, con o sin valor en el QR. Si no lo trae, lo escribe ("18 mil") y el bot lo confirma.
- Antes de pagar, **confirma que es ella con huella o Face ID simulados**, en una página a la que llega por un enlace de un solo uso. Ninguna clave se escribe en el chat.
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
| El enlace de confirmación de un solo uso (10 minutos) | La huella o Face ID: es simulada, no se lee ningún dato del celular |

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

## Créditos

Hecho por el equipo Pentevark para el Hackathon 30X (noviembre de 2026), reto «Plata sin fronteras» propuesto por Belo.

<p align="center">
  <img src="docs/marca/pentevark-logo.svg#gh-light-mode-only" alt="Pentevark" height="40">
  <img src="docs/marca/pentevark-logo-oscuro.svg#gh-dark-mode-only" alt="Pentevark" height="40">
  &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
  <img src="docs/marca/30x-logo.svg#gh-light-mode-only" alt="30X" height="40">
  <img src="docs/marca/30x-logo-oscuro.svg#gh-dark-mode-only" alt="30X" height="40">
</p>

*Proyecto hecho para un hackathon. No es un producto de Belo ni está respaldado por Belo.*

## Licencia

MIT. Ver [`LICENSE`](LICENSE).
