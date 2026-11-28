---
id: S-139
titulo: Reserva de espacios para el jurado con un enlace con código, aunque el cupo público se agote
estado: descartada   # decisión del usuario (28-nov): no se hace; basta S-138
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 1
  razonamiento: 1
  total: 7
modelo: sonnet
estimado_min: 40
depende_de: [S-138]   # comparte src/espacios/limites.ts. Cambia S-110a/S-110b (creación de espacios) y S-128 (página de entrada)
paso_demo: §9, prueba del jurado
---

## Objetivo

Que el jurado siempre pueda entrar aunque alguien haya llenado el cupo público del día. El informe pedía "2 o 3 espacios ya creados"; con sesiones anónimas un espacio creado de antemano no se le puede entregar a otra persona sin un inicio de sesión aparte, así que se propone lo equivalente: un **enlace con código** (`/?jurado=<código>`) que crea un espacio nuevo con un cupo reservado, fuera del límite público.

## Fuera de alcance

Cuentas, contraseñas o inicio de sesión del jurado. Migraciones (no hacen falta).

## Comportamiento

- Variable nueva `CODIGO_JURADO` (en `.env.example` solo el nombre; mínimo 24 caracteres `[A-Za-z0-9_-]`; si falta o es corta, la reserva está apagada y todo sigue como hoy). La carga el usuario en Vercel.
- `src/app/page.tsx` lee `searchParams.jurado` y se lo pasa a `BotonProbar` como campo oculto del formulario; la Server Action `probar` lo recibe. El código nunca se escribe en registros ni en la URL de destino (`/panel`).
- `src/espacios/crear.ts`: si el código coincide (`timingSafeEqual` sobre los SHA-256 de ambos), crea el espacio con la misma función atómica `espacios_crear_limitado` pero con:
  - `p_ip_hash` = hash de la cadena fija `jurado` (un solo cubo para todo el jurado);
  - `p_limite_ip` = `RESERVA_JURADO_HORA = 30`;
  - `p_limite_dia` = `LIMITE_POR_DIA + RESERVA_JURADO_DIA` (`RESERVA_JURADO_DIA = 40`): el jurado tiene 40 espacios por encima del tope público, y el público sigue topado en `LIMITE_POR_DIA`.
  Código incorrecto → mismo flujo que sin código (no revela que existe la reserva).
- Si el código se filtra, el daño queda acotado a 30 por hora y 40 extra por día.

## Criterios de aceptación

- [ ] Test: con el cupo público lleno (`LIMITE_DIA`), con código correcto se crea el espacio; con código incorrecto o sin código → `/?lleno=1`.
- [ ] Test: la creación 31 de la misma hora con código → límite; el público no puede pasar de `LIMITE_POR_DIA` aunque el jurado haya creado espacios.
- [ ] Test: sin `CODIGO_JURADO` o con uno de menos de 24 caracteres, el parámetro se ignora.
- [ ] Ningún registro ni respuesta contiene el código (búsqueda en los registros del test).
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/espacios src/app   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

Humano: con la variable cargada en Vercel, abrir `/?jurado=<código>` en una ventana privada y tocar Probar → entra al panel.

## Archivos y contratos

Tocar: `src/espacios/crear.ts`, `src/espacios/limites.ts`, `src/app/acciones-entrada.ts`, `src/app/page.tsx`, `src/componentes/entrada/BotonProbar.tsx` (solo el campo oculto), `.env.example` (nombre), tests.
Contrato: `probar(formData)` acepta el campo `jurado`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Entrada, acción de servidor y módulo de espacios |
| Ambigüedad | 1 | Diseño propuesto; valores y publicación del enlace los decide el usuario |
| Novedad | 0 | Reusa la función atómica |
| Riesgo | 2 | Control de acceso y un secreto nuevo |
| Verificabilidad | 1 | Tests más prueba en Vercel |
| Razonamiento | 1 | Depende de S-138 |
| **Total** | **7** | Tabla 4-7 → `sonnet`. Riesgo 2 → `revisor-seguridad` obligatorio |

## Preguntas abiertas (usuario)

- ¿Se hace? Si sí: ¿el enlace con código va en la descripción privada de HackRadar o se le entrega al jurado de otra forma? El repositorio es público: el código nunca va en el repo ni en el README.

## Shadow

Pendiente.

## Historial

—
