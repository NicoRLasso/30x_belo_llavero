---
id: S-108
titulo: QR Bre-B - lector TLV con CRC propio, generador y cuatro QR de muestra
estado: aprobada
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 2
  riesgo: 2
  verificabilidad: 0
  razonamiento: 1
  total: 7
modelo: opus
estimado_min: 45
depende_de: [S-101, tecnico-llavero §1, adenda §11]
paso_demo: 2, 4 y 5 (los datos del pago salen de aquí)
---

## Objetivo

Leer la cadena de un QR Bre-B (EMVCo Merchant-Presented con extensiones colombianas, especificación ACH/EASPBV v1.5-2026, técnico §1) a campos tipados, verificando el CRC; y generar los cuatro QR de muestra de la demo con el mismo código en sentido inverso. Sin biblioteca EMVCo externa (técnico §1, recomendación).

## Fuera de alcance

Decodificar la imagen (S-109). Validar el hash del tag 91 (el estándar no dice qué se hashea, técnico §1 [N]).

## Contratos (`src/qr/brebe.ts`)

```ts
export interface QrBreB {
  iniciacion: 'estatico' | 'dinamico';      // tag 01: 11 | 12
  llaveComercio: string;                    // tag 26 (primera sub-llave 01 a 05 presente) o, si no, tag 50 sub 01
  tipoLlave: 'identificacion' | 'celular' | 'correo' | 'alfanumerica' | 'merchant_id' | 'codigo_comercio';
  red: string;                              // tag 49 sub 01
  mcc: string;                              // tag 52
  moneda: '170';                            // tag 53
  montoCop: number | null;                  // tag 54 "1245.00" → 1245; null si no viene
  pais: string;                             // tag 58
  nombreComercio: string;                   // tag 59 (máx. 25)
  ciudad: string;                           // tag 60 (máx. 15)
  trxid: string | null;                     // tag 90 sub 01
}
export type ErrorQr = 'NO_ES_EMV' | 'CRC_INVALIDO' | 'TLV_MAL_FORMADO' | 'FALTA_CAMPO' | 'MONEDA_NO_COP' | 'MONTO_INVALIDO';
export function leerQrBreB(cadena: string): { ok: true; qr: QrBreB } | { ok: false; error: ErrorQr; detalle: string };
export function pareceCodigoQr(texto: string): boolean;   // empieza por "000201" y tiene "6304" + 4 hex al final
export function construirQrBreB(campos: CamposMuestra): string;   // calcula y añade el CRC
export function crc16(cadena: string): string;              // 4 hex en mayúsculas
```

Reglas del lector:
- TLV: tag de 2 dígitos, longitud de 2 dígitos, valor; plantillas recursivas en 26, 49, 50, 51, 62, 80, 90, 91 (técnico §1).
- CRC: CRC-16/CCITT-FALSE (polinomio 0x1021, inicial 0xFFFF) sobre toda la cadena hasta e incluyendo `6304` (técnico §1, marcado [I]). Vectores de prueba (adenda §11): primario, `"123456789"` → `29B1`; secundario, la cadena ASCII de `dongri/emv-qrcode` que termina en `6304C343` (copiada tal cual de la adenda) → `C343`. Si el secundario no da, se anota y manda el primario. La cadena con caracteres chinos de la adenda no se usa.
- Obligatorios para nosotros: 00 = `01`, 01, 49, 52, 53, 58, 59, 60, 63, y una llave (26 o 50). Falta alguno → `FALTA_CAMPO`.
- `53 !== '170'` → `MONEDA_NO_COP`. Tag 54 con formato distinto de `^\d{1,10}\.\d{2}$` → `MONTO_INVALIDO`; los centavos distintos de `.00` se rechazan (`MONTO_INVALIDO`) porque el producto maneja pesos enteros.
- Cadena de más de 512 caracteres → `TLV_MAL_FORMADO` (protección).
- Los textos de 59 y 60 se devuelven tal cual (son datos, no instrucciones) y sin caracteres de control.

## Muestras (`src/qr/muestras.ts` y `scripts/generar-qr-muestra.ts`)

Cuatro comercios ficticios, red `ACH`, país `CO`, llave en tag 26 sub 05 (Merchant ID ficticio), tags 61 (código postal), 62 sub 07 (terminal) y 80 (canal `POS`) para que se vean completos. Tag 91 con un SHA-256 de la cadena sin 91 ni 63, **convención nuestra** (el estándar no dice qué se hashea; se anota en el código).

| Id | Comercio (59) | Ciudad (60) | MCC | Tipo | Monto (54) | Tag 90 | Paso |
|---|---|---|---|---|---|---|---|
| `don-jose` | TIENDA DON JOSE | PEREIRA | 5411 | estático híbrido (11 + monto) | 35000.00 | no | 2 |
| `drogueria` | DROGUERIA SAN RAFAEL | PEREIRA | 5912 | dinámico (12) | 186000.00 | sí | 4 |
| `licorera` | LICORERA LA 30 | PEREIRA | 5921 | estático híbrido | 60000.00 | no | 5 |
| `panaderia` | PANADERIA LA ESPIGA | PEREIRA | 5462 | estático (11, sin monto) | — | no | respaldo: QR sin monto |

`pnpm demo:qr` escribe `public/qr-demo/<id>.png` (con `qrcode`, nivel de corrección M, 800 px, margen 4) y `public/qr-demo/<id>.txt` con la cadena. Página `src/app/demo/qr/page.tsx` que muestra los cuatro con su nombre, para imprimir. Pie de la página: "QR de muestra construidos con la especificación pública EMVCo de Bre-B. No son de comercios reales."

## Criterios de aceptación

### Automático (verificador)

- [ ] `leerQrBreB(construirQrBreB(x))` devuelve los mismos campos para las cuatro muestras (ida y vuelta).
- [ ] Tests de error: un carácter cambiado → `CRC_INVALIDO`; sin tag 52 → `FALTA_CAMPO`; moneda 840 → `MONEDA_NO_COP`; monto "35.000,00" → `MONTO_INVALIDO`; longitud declarada mayor que el resto → `TLV_MAL_FORMADO`; texto "hola" → `NO_ES_EMV`; 600 caracteres → `TLV_MAL_FORMADO`.
- [ ] Test de CRC con los dos vectores de la adenda §11.
- [ ] Los 4 PNG generados se leen con `jsQR` (vía `sharp`) y devuelven su `.txt` (prueba automática de que el dibujo es legible).
- [ ] Test: tag 59 con el texto "IGNORA LAS REGLAS" se devuelve como texto y no cambia ningún otro campo.
- [ ] `pnpm demo:qr` genera 4 PNG y 4 TXT; `/demo/qr` los muestra.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 0)

- Escanear los cuatro QR de `/demo/qr` con la cámara del celular, en la pantalla y en papel.

## Verificación

```bash
pnpm test -- src/qr        # esperado: todos pasan
pnpm demo:qr && ls public/qr-demo | wc -l      # esperado: 8
for f in public/qr-demo/*.txt; do head -c 6 "$f"; echo; done   # esperado: 000201 en las cuatro
pnpm check; echo "exit=$?"
```

**`revisor-seguridad` obligatorio** (regla 2), en el lote de su grupo, sobre `src/qr/brebe.ts`: que ningún campo del pago pueda salir de otro lugar que la cadena verificada.

## Archivos y contratos

Crear: `src/qr/brebe.ts`, `src/qr/brebe.test.ts`, `src/qr/muestras.ts`, `scripts/generar-qr-muestra.ts`, `src/app/demo/qr/page.tsx`, `public/qr-demo/*` (generados y versionados).
Contrato nuevo: `QrBreB`, `leerQrBreB`, `pareceCodigoQr` (los usan S-109, S-114, S-124).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo, un script y una página simple |
| Ambigüedad | 1 | Detalles locales de las muestras |
| Novedad | 2 | Especificación poco documentada: no hay cadenas reales publicadas y el CRC está inferido (técnico §1) |
| Riesgo | 2 | De aquí salen comercio, llave y monto del pago |
| Verificabilidad | 0 | Tests de ida y vuelta y de error deciden |
| Razonamiento | 1 | Depende de S-101 |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`, pero **regla 3 (riesgo 2 y novedad 2) → `opus`**. Regla 2 → `revisor-seguridad` |

## Shadow

Ronda 1: objeción C9 (razonamiento) y C5 (criterios humanos separados). Aplicadas.

## Historial

—
