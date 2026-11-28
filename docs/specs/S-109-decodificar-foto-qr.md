---
id: S-109
titulo: Decodificación de la foto del QR en el servidor, probada en Vercel
estado: verificado-auto   # falta: comprobar sharp en Vercel y la prueba humana con la cámara
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 1
  riesgo: 1
  verificabilidad: 2
  razonamiento: 1
  total: 7
modelo: sonnet
estimado_min: 40
depende_de: [S-108, S-111, tecnico-llavero §2, §4]
paso_demo: 2, 4 y 5 (la foto se convierte en la cadena del QR sin IA)
---

## Objetivo

Convertir los bytes de una foto (JPEG o PNG) en la cadena del QR, en el servidor y sin IA, con `sharp` + `jsQR` (técnico §2), y **comprobar en el despliegue de Vercel** que `sharp` funciona, porque su compatibilidad no está documentada (técnico §2 [N]).

## Fuera de alcance

Descargar la foto de Telegram (S-111), leer los campos (S-108), mensajes del bot (S-114).

## Contratos (`src/qr/decodificar-imagen.ts`, con `import 'server-only'`)

```ts
export type ErrorImagen = 'DEMASIADO_GRANDE' | 'NO_ES_IMAGEN' | 'SIN_QR';
export async function decodificarQr(bytes: Uint8Array): Promise<{ ok: true; cadena: string; ms: number } | { ok: false; error: ErrorImagen }>;
```

- Más de 5 MB → `DEMASIADO_GRANDE` sin procesar.
- `sharp(bytes).rotate().resize({ width: 1200, withoutEnlargement: true }).ensureAlpha().raw()` → `jsQR(data, width, height)` (técnico §2). Si no encuentra, un segundo intento a 800 px con `inversionAttempts: 'attemptBoth'`. Si no, `SIN_QR`.
- Error de `sharp` al leer → `NO_ES_IMAGEN`.
- La imagen **no se guarda en ningún lado, no se registra y no se envía a la IA**; solo vive en memoria durante la llamada.
- Ruta de salud `GET /api/salud/qr` (`src/app/api/salud/qr/route.ts`, `runtime = 'nodejs'`): decodifica `public/qr-demo/don-jose.png` leído del disco y responde `{ ok, ms, coincide }` (`coincide` = la cadena es igual al `.txt`). Sin datos sensibles; sirve también para la lista previa a la demo. Si el archivo no queda en el paquete de la función, usar `outputFileTracingIncludes` en `next.config.ts` (técnico §2) y anotarlo.

## Plan B (dentro de este ticket)

Si `/api/salud/qr` falla en Vercel por `sharp`, cambiar a `jimp` (JS puro, Node ≥ 22, técnico §2) para obtener los píxeles, añadirlo a `package.json` (única excepción a S-101, anotada en "Historial") y repetir la verificación. Si tampoco, devolver `BLOQUEADO`: queda el respaldo de pegar el código como texto (S-114).

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests con los 4 PNG de S-108: cada uno devuelve la cadena exacta de su `.txt`.
- [ ] Test con una "foto" degradada generada en el test con `sharp` a partir de `drogueria.png`: rotada 8°, desenfoque 1, JPEG calidad 60, 1600 px. Devuelve la cadena correcta. **Si no se lee**: se prueba la segunda pasada con `zxing-wasm` (técnico §2) solo si cabe en el tiempo del ticket; si no, el criterio baja a rotación 4° y JPEG calidad 75, se anota en "Historial" y el paso de la demo se ensaya con el QR impreso grande y el respaldo de pegar el código. No se baja más que eso.
- [ ] Test: 6 MB de bytes → `DEMASIADO_GRANDE`; texto plano → `NO_ES_IMAGEN`; imagen blanca → `SIN_QR`.
- [ ] Desplegado: `GET $APP_URL/api/salud/qr` → `{"ok":true,"coincide":true}` con `ms` < 3000.
- [ ] Ningún `console.log` imprime bytes ni la cadena completa.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 0)

- Mandar al bot una foto real tomada con el celular de cada QR impreso (se comprueba en S-114, aquí solo se registra el resultado).

## Verificación

```bash
pnpm test -- src/qr/decodificar      # esperado: todos pasan
curl -s "$APP_URL/api/salud/qr"      # esperado: {"ok":true,"ms":<3000,"coincide":true}
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/qr/decodificar-imagen.ts`, `src/qr/decodificar-imagen.test.ts`, `src/app/api/salud/qr/route.ts`. Tocar si hace falta: `next.config.ts` (solo `outputFileTracingIncludes` o `serverExternalPackages`, anotado).
Contrato nuevo: `decodificarQr` (lo usa S-114) y `GET /api/salud/qr`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo y una ruta |
| Ambigüedad | 1 | Parámetros del segundo intento |
| Novedad | 1 | `sharp` y `jsQR`, primer uso aquí |
| Riesgo | 1 | Entrada no confiable (imagen); sin dinero ni secretos |
| Verificabilidad | 2 | Depende del despliegue en Vercel (integración externa) |
| Razonamiento | 1 | Depende de S-108 y S-111 (despliegue) |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Riesgo 1: sin `revisor-seguridad` obligatorio |

## Shadow

Ronda 1: suma corregida (1+1+1+1+2+1 = 7) y qué pasa si la foto degradada no se lee. Aplicadas.

## Historial

—
