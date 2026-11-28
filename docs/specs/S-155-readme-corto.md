---
id: S-155
titulo: README corto para el jurado y el detalle movido a docs/arquitectura.md y docs/como-se-construyo.md
estado: verificado-auto   # enlaces y frases comprobados; faltan la URL del pitch, la captura y la ficha de GitHub (aprobación del usuario)
agente: pitch
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 0
  verificabilidad: 1
  razonamiento: 1
  total: 4
modelo: sonnet   # la tabla da sonnet; además `pitch` tiene modelo fijo sonnet
estimado_min: 45
depende_de: [S-154 (capturas; si no están, el README sale sin imagen y se añade después), S-156 (docs/README.md, LICENSE y la nueva ruta de informe-noche), datos que pasa el orquestador (ver "Insumos")]
paso_demo: presentación (lo primero que ve el jurado en el repositorio)
---

## Objetivo

Que un jurado que abre el repositorio entienda en un minuto qué es, lo pruebe y sepa dónde está el detalle. El README cabe en pantalla y media (≤ 90 líneas de markdown renderizado aproximado; ≤ 900 palabras). Nada cierto del README actual se pierde: lo que sale de él pasa a `docs/`.

## Insumos que el orquestador le pasa al agente (el agente `pitch` no tiene terminal)

1. Salida de `pnpm check` del commit actual: número de pruebas que pasaron.
2. Salida de `pnpm esperas:estado`, tomada en la **pasada final** (después de que S-163a los vuelva a encender), no antes. Los avisos de espera son obligatorios y están encendidos en producción (decisión del usuario; S-147 aplicada, tres respuestas 200): el README y `docs/arquitectura.md` lo dicen en presente, y el §8 del recorrido deja de decir "aún no está encendido" y pasa a "está encendido; apagarlo con `pnpm esperas:apagar` antes de grabar o presentar y volver a encenderlo después con `pnpm esperas:encender`". Si el comando de la pasada final dice otra cosa, se para y se avisa al orquestador (no se documenta un estado apagado como normal).
3. Última línea de `docs/demo/bateria-ultima.txt` y su fecha.
4. Lista de `docs/demo/capturas/` (S-154).

## Contenido del README (en este orden)

1. `# Belo Llavero` y la etiqueta: "Prototipo de hackathon · datos simulados · no oficial de Belo".
2. Qué es, en dos frases (de la descripción vigente de `docs/entrega/hackradar.md`).
3. Enlaces: demo, pitch (si ya existe la URL), video (si existe).
4. Una imagen: `docs/demo/capturas/entrada-escritorio.png` (o la que S-154 deje); si hay `entrada-animacion.webm`, no se incrusta (GitHub no reproduce .webm en línea): se enlaza.
5. Pruébalo en tres pasos (los de hoy, cortos).
6. Qué es real y qué es simulado: tabla de 2 columnas y ≤ 6 filas, con los ítems de `src/entrada/textos.ts`.
7. Cómo usa la IA, en tres líneas: interpreta y compara (Haiku), redacta (Sonnet), y "11 de 11 ataques de la batería bloqueados por el sistema, con el modelo real en el circuito" con la cifra y la fecha de `docs/demo/bateria-ultima.txt`. Nunca "el modelo bloqueó".
8. Arquitectura: el diagrama mermaid actual, reducido a ≤ 8 nodos.
9. Correrlo en local: `pnpm install`, `.env.example` → `.env.local`, `pnpm dev`, `pnpm check`.
10. Más detalle: enlaces a `docs/README.md` (S-156), `docs/arquitectura.md`, `docs/como-se-construyo.md`, `docs/specs/00-recorrido-demo.md`.
11. Licencia MIT (enlace a `LICENSE`, de S-156) y la frase "No es un producto de Belo ni está respaldado por Belo."

## A dónde va lo que sale del README

- `docs/arquitectura.md`: diagrama completo, tecnología, estructura del repositorio, variables de entorno (solo nombres), comandos útiles, despliegue (`/api/salud/version`, redesplegar tras cambiar variables), avisos de espera (con el estado real del insumo 2).
- `docs/como-se-construyo.md`: specs, verificación independiente, revisión de seguridad, número de pruebas (insumo 1), uso de herramientas de IA, qué tendría que construir Belo y siguientes pasos, fuentes de las cifras con sus URLs.
- `docs/specs/00-recorrido-demo.md` §9: un párrafo que describe la página de entrada nueva tal como quedó desplegada (titular, escena, tres pasos). Y §8, la línea de los avisos de espera, según el insumo 2.

## Fuera de alcance

Código, `docs/README.md` y la licencia (S-156), guion y videos (S-160, S-164, S-165), `docs/entrega/hackradar.md`.

## Reglas de contenido

No prometer rendimiento; no afirmar autorización ni cumplimiento regulatorio; no llamar "agente" al bot; no decir "QR verificado"; no decir que es más barato que una remesa; no decir que Belo ya ofrece esto; el 1 % es ilustrativo; los QR son de muestra.

## Criterios de aceptación

- [ ] `wc -w README.md` ≤ 900 y el README tiene las 11 secciones en orden.
- [ ] Cada afirmación del README actual que sale de él aparece en `docs/arquitectura.md`, `docs/como-se-construyo.md` o el recorrido (el verificador las coteja una por una contra el README de `main` previo).
- [ ] Cada cifra (pruebas, batería, 4,96 %, 42,9 %, 72 h, límites) coincide con su fuente: insumos, `docs/demo/bateria-ultima.txt`, `src/entrada/textos.ts`, `docs/research/`.
- [ ] El estado de los avisos de espera coincide con el insumo 2 en README, `docs/arquitectura.md` y el §8 del recorrido.
- [ ] Todos los enlaces relativos apuntan a archivos que existen.
- [ ] Búsqueda de `agente`, `verificado`, `rendimiento`, `Superfinanciera`, `autorizad`, `más barat`: ninguna aparición fuera de una frase que diga explícitamente lo que no se afirma.
- [ ] Sin secretos ni valores de variables.

## Verificación

```bash
wc -w README.md                                     # esperado: <= 900
grep -o -E "\]\((\./)?(docs/[^)#]+)" README.md docs/arquitectura.md docs/como-se-construyo.md | sed -E 's/.*\]\((\.\/)?//' | sort -u | while read f; do [ -e "$f" ] || echo "FALTA $f"; done   # esperado: nada
grep -n -i -E "agente|verificado|rendimiento|superfinanciera|autorizad|más barat" README.md docs/arquitectura.md docs/como-se-construyo.md   # revisar cada línea
git show main~0:README.md > "$TMPDIR/readme-antes.md"   # el verificador coteja el antes contra los tres archivos nuevos
```

Verificador: contrasta cada afirmación con el código (`src/`) o con su fuente, no con el resumen del agente.

## Archivos y contratos

Tocar: `README.md`, `docs/specs/00-recorrido-demo.md` (§8 y §9). Crear: `docs/arquitectura.md`, `docs/como-se-construyo.md`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Cuatro documentos |
| Ambigüedad | 1 | Estructura fijada; queda la redacción |
| Novedad | 0 | — |
| Riesgo | 0 | Documentación (las reglas de contenido se comprueban con búsqueda) |
| Verificabilidad | 1 | Cotejo manual con fuentes y búsquedas |
| Razonamiento | 1 | Depende de S-154 y de los insumos |
| **Total** | **4** | Tabla 4 a 7 → `sonnet`; coincide con el modelo fijo de `pitch` |

## Shadow

Pendiente.

## Historial

- 28-nov: tras el shadow, depende de S-156 y el estado de los avisos se toma en la pasada final.
