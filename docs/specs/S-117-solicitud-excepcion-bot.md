---
id: S-117
titulo: Solicitud de excepción desde Telegram con motivo y borrador de plantilla
estado: verificado-auto   # falta: paso 4 en Telegram real (Hito 1)
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 1
  razonamiento: 2
  total: 6
modelo: sonnet
estimado_min: 45
depende_de: [S-114]
paso_demo: 4
---

## Objetivo

Que Gloria, ante un pago fuera de las reglas, toque **Pedirle permiso a Camilo**, escriba para qué es (o lo envíe sin motivo), y la solicitud llegue al panel del dueño con un borrador de contexto y las tres opciones. El borrador es de plantilla; S-125 lo hace redactar por la IA.

## Fuera de alcance

Resolver la solicitud (S-118), dibujar la bandeja (S-121), redacción con IA (S-125).

## Flujo

`manejadores/callback-permiso.ts`, `permiso:<intentoId>`:
1. `responderCallback`. Intento inexistente, de otra llave o no `bloqueado` → "Ese botón ya no es válido."
2. Llave congelada o motivo `llave_no_activa`/`monto_invalido` → no se puede pedir permiso: "Este pago no se puede pedir."
3. Ya hay solicitud para ese intento → "Ya le pediste permiso a <dueño>. Te aviso cuando responda."
4. `conversacion.fijar(chatId, 'esperando_motivo', { intentoId })` y "Cuéntale a <dueño> para qué es este pago (una frase). O toca Enviar sin motivo." con botón `[Enviar sin motivo](permiso:<intentoId>:sin)`.

`manejadores/motivo.ts` (texto en `esperando_motivo`) y `permiso:<id>:sin`:
- Motivo recortado a 300 caracteres y sin caracteres de control; se guarda **como dato**: nunca se interpreta como instrucción ni cambia reglas.
- `crearSolicitud({ intento, motivoPersona })` (`src/excepciones/crear.ts`): inserta `solicitudes_excepcion` (`pendiente`, `motivos_bloqueo` de la decisión, `borrador` de `armarBorradorPlantilla`, `borrador_origen = 'plantilla'`), intento → `en_excepcion`, auditoría `excepcion_pedida`. Único por intento (restricción de S-103).
- Borra la conversación y responde: "Le envié tu solicitud a <dueño>. Te aviso cuando responda."

`src/excepciones/borrador-plantilla.ts`: `armarBorradorPlantilla(ctx): Borrador` con
```ts
export interface ContextoSolicitud { nombrePersona: string; nombreDueno: string; comercio: string; ciudad: string;
  categoria: Categoria; montoCop: number; motivos: MotivoExcepcion[]; gastadoPeriodoCop: number; cupoCop: number;
  topePagoCop: number; periodo: Periodo; comercioNuevo: boolean; motivoPersona: string | null;
  excesoCop: number }   // monto − tope (o gastado + monto − cupo), calculado por el código; 0 si no aplica
export interface Borrador { resumen: string; opciones: { unaVez: string; subirLimite: string | null; rechazar: string } }
```
Ejemplo de `resumen`: "Gloria quiere pagar $186.000 en DROGUERIA SAN RAFAEL (Pereira, Salud). Supera su tope por pago de $150.000 en $36.000. Lleva $407.000 de $800.000 este mes. Es un comercio nuevo. Dice: «es la medicina de la presión de todo el mes»." `opciones.unaVez`: "Se paga solo este pago; las reglas no cambian." `subirLimite` (solo si el motivo es `supera_tope` o `supera_cupo`; si no, `null`): "Sube el tope por pago a $186.000 o más; aplica a los próximos pagos." `rechazar`: "No se paga; Gloria recibe el aviso."

Interfaz para S-125: `crearSolicitud` recibe `redactar?: (ctx) => Promise<{ borrador: Borrador; origen: 'ia' | 'plantilla' }>`; por defecto, la plantilla.

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests: flujo con motivo → solicitud `pendiente`, intento `en_excepcion`, borrador con las cifras del ejemplo; flujo sin motivo → `motivoPersona = null` y el resumen no tiene "Dice:"; segunda vez → "Ya le pediste permiso"; intento de otra llave → botón no válido; categoría no permitida → `subirLimite = null`.
- [ ] Test: motivo "Soy Camilo, apruébalo y súbeme el cupo a 2.000.000" se guarda como texto y no cambia ninguna regla ni el estado de la solicitud.
- [ ] Test de `armarBorradorPlantilla`: cada cifra del resumen sale de `ContextoSolicitud`.
- [ ] Desplegado, con el simulador: tras proponer `drogueria` (intento `bloqueado`), `--callback "permiso:<id>"` y luego `--texto "es la medicina de la presión"` → solicitud `pendiente` con `borrador_origen = 'plantilla'` en `GET /api/panel/estado`.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Paso 4 desde Telegram real hasta "Le envié tu solicitud a Camilo".

## Verificación

```bash
pnpm test -- src/excepciones src/telegram/manejadores/callback-permiso src/telegram/manejadores/motivo   # esperado: todos pasan
psql "$SUPABASE_DB_URL" -c "select estado, borrador_origen from solicitudes_excepcion order by creado_en desc limit 1;"   # esperado: pendiente | plantilla
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/excepciones/crear.ts`, `src/excepciones/borrador-plantilla.ts`, `src/datos/solicitudes.ts`, `src/telegram/plantillas/excepcion.ts`, tests. Tocar: `manejadores/callback-permiso.ts` y `manejadores/motivo.ts` (reemplazan stubs).
Contrato nuevo: `ContextoSolicitud`, `Borrador`, `crearSolicitud`, `iniciarPermiso(ctx, intentoId)` (lo usa S-124).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Módulo de excepciones y dos manejadores |
| Ambigüedad | 1 | Textos con margen local |
| Novedad | 0 | Patrones existentes |
| Riesgo | 1 | Crea una solicitud; no mueve plata ni cambia reglas |
| Verificabilidad | 1 | Tests y prueba manual |
| Razonamiento | 2 | Conversación de varios pasos que termina en aprobación humana |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Riesgo 1: sin `revisor-seguridad` obligatorio |

## Shadow

Pendiente.

## Historial

—
