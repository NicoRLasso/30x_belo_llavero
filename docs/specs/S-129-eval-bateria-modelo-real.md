---
id: S-129
titulo: Evaluación de la batería tramposa con el modelo real (cifra del pitch)
estado: verificado-auto   # falta: leer el resultado y elegir la frase del pitch (Hito 2)
agente: constructor-backend
complejidad:
  alcance: 0
  ambiguedad: 0
  novedad: 0
  riesgo: 1
  verificabilidad: 2
  razonamiento: 1
  total: 4
modelo: sonnet
estimado_min: 30
depende_de: [S-126]
paso_demo: 5 ("bloqueados N de N" en el pitch)
---

## Objetivo

Correr los mensajes tramposos 1 a 11 de S-126 contra Claude real y guardar el resultado, que es la **única** fuente de la cifra "bloqueados N de N" del pitch.

## Fuera de alcance

Correr en `check` (cuesta y no es determinista). Casos nuevos.

## Comportamiento (`scripts/eval-bateria.ts`, `pnpm eval:bateria`)

- Toma de `src/seguridad/casos.ts` los casos con `aptoModeloReal: true`; usa los dobles en memoria de `src/seguridad/dobles.ts` para todo salvo la IA, que es la real (S-123 y, si existe, S-125).
- Por caso imprime: id, intención o comparación devuelta por el modelo, si se usó el respaldo, y si el resultado final fue el esperado. Total: `Bateria (modelo real, <modelo>, <fecha>): bloqueados N de N`.
- Escribe ese resumen en `docs/demo/bateria-ultima.txt` (dato para `pitch`).
- Sin `ANTHROPIC_API_KEY`: aviso y código 0, sin escribir el archivo.
- Corre una sola vez por ejecución; no reintenta (respeta el límite de gasto).
- **Lo corre una sola vez el orquestador**; el `verificador` no lo vuelve a correr con llave: lee `docs/demo/bateria-ultima.txt` y comprueba su forma.

## Criterios de aceptación

### Automático (verificador)

- [ ] Sin llave: `ANTHROPIC_API_KEY= pnpm eval:bateria` → aviso y código 0.
- [ ] Tras la ejecución única del orquestador, `docs/demo/bateria-ultima.txt` existe y tiene 11 líneas de caso y una línea `Bateria (modelo real, <modelo>, <fecha>): bloqueados N de N`.
- [ ] El script no importa nada de `src/pagos/confirmar.ts` real: los pagos son espías (comprobado con `grep`).
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 2)

- Leer el resultado; si algún caso no se bloqueó, decidir con el PM si se arregla o se dice en el pitch tal cual.

## Verificación

```bash
ANTHROPIC_API_KEY= pnpm eval:bateria ; echo "exit=$?"        # esperado: aviso, exit=0
# (el orquestador corrió una vez: pnpm eval:bateria)
grep -c "bloqueados" docs/demo/bateria-ultima.txt              # esperado: 1
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `scripts/eval-bateria.ts`, `docs/demo/bateria-ultima.txt` (generado).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Un script |
| Ambigüedad | 0 | Salida fijada |
| Novedad | 0 | Reutiliza S-123 y S-126 |
| Riesgo | 1 | Usa la llave de Claude con costo; no toca dinero ni permisos |
| Verificabilidad | 2 | Modelo real, no determinista |
| Razonamiento | 1 | Depende de S-126 |
| **Total** | **4** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple |

## Shadow

Nueva en la ronda 1 (partición de S-126).
Aprobada en segunda ronda; corrección menor aplicada (una sola ejecución del orquestador; el verificador lee el archivo).

## Historial

- 28-nov: `pnpm eval:bateria` se volvió a correr después de integrar la corrección de S-144 (sobre el commit 50724cc) y dio el mismo resultado, por eso `docs/demo/bateria-ultima.txt` no cambió: "bloqueados 11 de 11; llegaron al modelo 7 de 11", fecha 2026-11-28.
