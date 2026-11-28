---
id: S-138
titulo: Límite de espacios por red - IPv6 contado por bloque /64 y valores configurables
estado: verificado-auto   # falta: revisor de seguridad del lote; pasos manuales del usuario (límite de anónimos en Supabase)
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 0
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 35
depende_de: []   # condición de la primera revisión de seguridad (informe-noche, punto 1). Cambia S-110b
paso_demo: condición para enviar la URL al jurado (página de entrada, §9)
---

## Objetivo

Que nadie agote el cupo diario de espacios con un bloque IPv6 propio: hoy cada dirección IPv6 cuenta aparte, así que un solo equipo con un /64 pasa el límite de 20 por hora sin esfuerzo y llena los 300 del día en minutos.

## Fuera de alcance

- Reserva de espacios para el jurado (S-139).
- Configuración de Supabase (límite de inicios de sesión anónimos) y reglas de Vercel: pasos manuales del usuario, abajo.

## Comportamiento

- `src/espacios/limites.ts`: función nueva `claveDeRed(ip: string): string`:
  - IPv4 → la misma IP.
  - IPv6 mapeada a IPv4 (`::ffff:1.2.3.4`) → la IPv4.
  - IPv6 → los primeros 64 bits, expandidos y en minúscula, con sufijo `/64` (`2001:db8:1:2::/64`).
  - `sin-ip` → `sin-ip`.
  El hash que se guarda (`hashIp`) pasa a ser el de `claveDeRed(ip)`.
- Los límites salen de constantes `LIMITE_POR_IP_HORA` y `LIMITE_POR_DIA`. **Los valores los decide el usuario** (hoy 20 y 300, decisión del 28-nov). Propuesta del revisor: 8 por red por hora y 1.000 por día. Este ticket no cambia los valores salvo que el usuario lo apruebe; si lo aprueba antes de construir, se cambian aquí.

## Criterios de aceptación

- [ ] Tests de `claveDeRed`: `2001:db8:1:2:aaaa::1` y `2001:db8:1:2:bbbb::9` → misma clave; `2001:db8:1:3::1` → otra; `::ffff:203.0.113.7` → `203.0.113.7`; `203.0.113.7` → igual; forma comprimida y expandida de la misma IP → misma clave.
- [ ] Test: 21 creaciones desde 21 IPv6 distintas del mismo /64 → la 21 da `LIMITE_IP` (con el límite de 20).
- [ ] Ningún registro escribe la IP ni la clave en claro.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/espacios   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

### Pasos manuales del usuario (no los hace el constructor)

1. Supabase → Authentication → Rate limits: revisar el límite de inicios de sesión anónimos. Los espacios se crean desde el servidor de Vercel, así que ese límite podría aplicarse a todos los visitantes juntos; subirlo por encima del límite diario elegido.
2. Vercel: si el plan tiene reglas de límite de frecuencia, una regla para `POST /` (acción de crear espacio). Opcional.

## Archivos y contratos

Tocar: `src/espacios/limites.ts` (+test). Contrato: `claveDeRed(ip)`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un archivo |
| Ambigüedad | 1 | Valores de límite pendientes del usuario |
| Novedad | 0 | `node:net` ya se usa |
| Riesgo | 2 | Control de acceso a la demo pública (disponibilidad) |
| Verificabilidad | 0 | Tests deciden |
| Razonamiento | 1 | Interactúa con la función atómica de S-110b |
| **Total** | **5** | Tabla 4-7 → `sonnet`. Riesgo 2 → `revisor-seguridad` obligatorio |

## Shadow

Pendiente.

## Historial

—
