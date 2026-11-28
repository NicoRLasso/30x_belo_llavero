---
id: S-131
titulo: Funciones de presentación - valor en palabras y nombre de comercio legible
estado: hecho   # el salto de línea dentro de un nombre se elimina sin dejar espacio; el lector del QR ya los quita antes
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 0
  riesgo: 1
  verificabilidad: 0
  razonamiento: 0
  total: 2
modelo: haiku
estimado_min: 30
depende_de: []
paso_demo: 2 (y respaldo con QR sin monto)
---

## Objetivo

Dos funciones puras que usan S-132 (mensaje de pago) y S-134 (Mis pagos): escribir un valor en pesos con palabras ("dieciocho mil quinientos pesos") y mostrar el nombre del comercio del QR de forma legible ("Tienda Don Jose" en lugar de `"TIENDA DON JOSE"`).

## Fuera de alcance

Usarlas en mensajes (S-132, S-134). Añadir tildes que el QR no trae.

## Comportamiento

- `src/dominio/numero-a-palabras.ts`: `pesosEnPalabras(n: number): string`. Entero seguro de 1 a 12.110.000 (`MAX_MONTO_TRANSACCION_COP`); fuera de rango o no entero → lanza `RangeError`. Español de Colombia:
  - 1 → "un peso"; 100 → "cien pesos"; 101 → "ciento un pesos"; 1.000 → "mil pesos"; 18.500 → "dieciocho mil quinientos pesos"; 21.000 → "veintiún mil pesos"; 31.000 → "treinta y un mil pesos"; 35.000 → "treinta y cinco mil pesos"; 186.000 → "ciento ochenta y seis mil pesos"; 200.000 → "doscientos mil pesos"; 1.000.000 → "un millón de pesos"; 2.000.000 → "dos millones de pesos"; 2.500.000 → "dos millones quinientos mil pesos"; 12.110.000 → "doce millones ciento diez mil pesos"; 21.500 → "veintiún mil quinientos pesos"; 101.000 → "ciento un mil pesos"; 115.000 → "ciento quince mil pesos"; 999.999 → "novecientos noventa y nueve mil novecientos noventa y nueve pesos"; 1.001.000 → "un millón mil pesos"; 1.100.000 → "un millón cien mil pesos".
- `src/telegram/plantillas/comercio.ts`: `nombreComercioVisible(nombre: string): string`. Quita caracteres de control y de formato (`\p{Cc}\p{Cf}`) y comillas dobles, colapsa espacios, pasa a "tipo título" (primera letra de cada palabra en mayúscula, resto en minúscula, sin excepciones, para que coincida con el guion: "Licorera La 30"), conserva números ("LA 30" → "La 30") y recorta a 40 caracteres con "…". No añade tildes.

## Criterios de aceptación

- [ ] Tabla de casos de `pesosEnPalabras` de arriba, más 0, -1, 1,5 y 12.110.001 → `RangeError`.
- [ ] La tabla incluye los casos de frontera 21.500, 101.000, 115.000, 999.999, 1.001.000 y 1.100.000 con el texto exacto de arriba.
- [ ] Ida y vuelta real: el test trae un lector mínimo de palabras a número (solo en el archivo de test, no en `src`) y, para 2.000 valores al azar del rango más todos los de la tabla, `leer(pesosEnPalabras(n)) === n`. Además el texto no contiene dígitos ni espacios dobles y no repite "y y".
- [ ] `nombreComercioVisible("TIENDA DON JOSE")` → "Tienda Don Jose"; `"DROGUERIA SAN RAFAEL"` → "Drogueria San Rafael"; `"LICORERA LA 30"` → "Licorera La 30"; `"PANADERIA LA ESPIGA"` → "Panaderia La Espiga"; nombre con `"`, salto de línea o marca bidi → sin ellos.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/dominio/numero-a-palabras src/telegram/plantillas/comercio   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/dominio/numero-a-palabras.ts` (+test), `src/telegram/plantillas/comercio.ts` (+test). Contratos nuevos: `pesosEnPalabras(n)`, `nombreComercioVisible(nombre)`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Dos archivos nuevos |
| Ambigüedad | 0 | Casos fijados |
| Novedad | 0 | Funciones puras |
| Riesgo | 1 | El valor en palabras es lo que la persona confirma |
| Verificabilidad | 0 | Tests deciden |
| Razonamiento | 0 | Independiente |
| **Total** | **2** | Tabla 0-3 → `haiku` |

## Shadow

Revisada el 28-nov. Corregido: tabla ampliada con casos de frontera y prueba de ida y vuelta real (palabras → número), no solo de forma.

## Historial

—
