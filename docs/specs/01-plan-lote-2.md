# Plan del lote 2 (S-130 a S-148)

Actualizado: 28-nov-2026, tras la revisión del shadow. Todas las specs siguen en `borrador` hasta que el usuario las apruebe.

**Corte:** lo que no esté en `main` a las **16:00 del sábado 28-nov** va a la lámina como "siguiente paso", **excepto S-145, S-146 y S-147 (avisos de espera), que el usuario declaró obligatorios sin corte horario** (decisión del 28-nov).

## Oleadas

| Oleada | Specs | Notas de orden |
|--------|-------|----------------|
| 1 | S-130, S-131, S-136, S-137, S-140 | S-137: la **migración se aplica y verifica en producción antes** de que el código llegue a `main` (el tope falla cerrado). S-136 entra a `main` antes que S-130 (y que S-132) por los dobles de `src/seguridad`. |
| 2 | S-132 + S-133, S-134, S-138, S-141 | S-133 y S-132: **mismo constructor, en ese orden**; S-132 en su propio merge, fácil de revertir, seguido del recorrido real de seis pasos en Telegram. S-134 después de S-130 (comparten `intencion-basica.ts` y `texto.ts`). |
| 3 | S-135, S-144, S-145; S-142/S-143 si hay cupo | S-144 después de S-130. S-145 después de S-132 y S-133. |
| 4 | S-146, S-147 | S-147: pasos manuales del usuario (secreto en Vercel, mismo valor en Vault, autorizar la migración) antes de aplicar. Interruptor: `pnpm esperas:apagar`. |
| Final | S-148 | Después de S-130, S-132, S-134, S-140, S-141 y S-144, y de volver a correr `pnpm eval:bateria`. |

Sin oleada: S-139 (decide el usuario si entra o va a la lámina).

## Modelos

| Spec | Total | Modelo |
|------|-------|--------|
| S-130 | 5 | sonnet |
| S-131 | 2 | haiku |
| S-132 | 6 | sonnet |
| S-133 | 5 | sonnet |
| S-134 | 7 | sonnet |
| S-135 | 2 | haiku |
| S-136 | 4 | sonnet |
| S-137 | 7 | sonnet |
| S-138 | 5 | sonnet |
| S-139 | 7 | sonnet |
| S-140 | 7 | sonnet |
| S-141 | 3 | haiku |
| S-142 | 6 | sonnet |
| S-143 | 5 | sonnet |
| S-144 | 4 | sonnet |
| S-145 | 8 | opus |
| S-146 | 5 | sonnet |
| S-147 | 8 | opus |
| S-148 | 3 | sonnet (agente `pitch`, modelo fijo) |

Riesgo 2 (revisor de seguridad obligatorio): S-130, S-132, S-133, S-136, S-137, S-138, S-139, S-142, S-145, S-147.
