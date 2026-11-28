# Cómo se construyó Belo Llavero

Prototipo de hackathon (30X, reto de Belo), no oficial de Belo. Aquí está el proceso detrás del [README](../README.md).

## Specs primero

Nada se construyó sin una spec aprobada antes. Cada spec dice objetivo, alcance, criterios de aceptación, cómo se verifica, qué modelo de IA la construye y cuánto debería costar en complejidad.

- Las specs vigentes van de S-101 en adelante, en [`specs/`](specs/). Antes de esas hubo una idea descartada ("Llega", S-001 a S-015) que se conserva como histórico.
- El recorrido de la demo, la historia y qué se dice y qué no, está en [`specs/00-recorrido-demo.md`](specs/00-recorrido-demo.md). El concepto está en [`specs/concepto-belo-llavero.md`](specs/concepto-belo-llavero.md).
- El trabajo se organizó por lotes: [`specs/01-plan-ejecucion.md`](specs/01-plan-ejecucion.md) (lote 1), [`specs/01-plan-lote-2.md`](specs/01-plan-lote-2.md) (lote 2) y [`specs/01-plan-lote-3.md`](specs/01-plan-lote-3.md) (lote 3).
- Las decisiones que cambiaron el rumbo, con fecha y motivo, están en [`decisiones.md`](decisiones.md).

## Cómo se trabajó

Un orquestador reparte el trabajo entre agentes de IA con roles distintos: quien convierte el reto en specs, quien se opone a las specs (el "shadow", con criterios escritos), quien investiga, quienes construyen la interfaz y el servidor, quien verifica y quien revisa la seguridad. Las reglas de ese proceso están en [`proceso/`](proceso/): cómo se elige el modelo de cada tarea ([`seleccion-de-modelo.md`](proceso/seleccion-de-modelo.md)) y los criterios del shadow ([`criterios-shadow.md`](proceso/criterios-shadow.md)). Se usaron herramientas de IA para construirlo, como permiten las reglas del evento.

## Verificación independiente

Nadie verifica su propio trabajo. Cada pieza pasó por un verificador distinto de quien la construyó, que la contrasta con su spec y con el código, no con el resumen del constructor. En el historial hubo rechazos que se corrigieron, por ejemplo: un archivo residual, caracteres de dirección en el nombre de un comercio, un motor de reglas que lanzaba con datos vacíos, una llave de comercio sin validar y un espacio vencido que seguía mostrando el panel.

## Pruebas automáticas

El proyecto tiene cerca de 1.900 pruebas automáticas; el último `pnpm check` (revisión de tipos, lint y pruebas) dio 1.903. Incluyen pruebas de concurrencia contra una base real (diez toques simultáneos dan un solo pago), de aislamiento entre espacios y una batería de mensajes tramposos con un modelo simulado que obedece al atacante. Aparte, `pnpm eval:bateria` corre la batería con el modelo real: 11 de 11 ataques de la batería bloqueados por el sistema, con el modelo real en el circuito (una sola corrida del 28-nov-2026, 11 casos propios; resultado en [`demo/bateria-ultima.txt`](demo/bateria-ultima.txt)).

## Revisiones de seguridad

Las piezas que tocan dinero, acceso o secretos pasaron además por una revisión de seguridad. Se hicieron dos revisiones del código en `main`; ambas dieron "apto con condiciones" y sus condiciones se convirtieron en specs del lote 2: contar IPv6 por bloque y subir el límite diario de espacios a 1.000, tope global de llamadas de IA y pausa entre reinicios, y bot solo en chats privados. Sin secretos en el árbol ni en el historial. Las condiciones y el contexto de esa noche están en el registro histórico [`proceso/informe-noche-28nov.md`](proceso/informe-noche-28nov.md).

Reglas de seguridad del proyecto: nunca dinero real ni llaves de mainnet; solo sandboxes, testnets y datos simulados; los secretos viven solo en `.env.local`.

## Fuentes y cifras

Cada cifra del producto tiene su fuente en [`research/`](research/) y en la sección "Fuentes de las cifras" de [`arquitectura.md`](arquitectura.md). El 1% de costo de conversión de la demo es un supuesto ilustrativo, no un precio de Belo.

## Qué tendría que construir Belo y siguientes pasos

Está en [`arquitectura.md`](arquitectura.md#qué-tendría-que-construir-belo): usuarios autorizados sobre una cuenta, motor de reglas, canal de chat, confirmación reforzada y consulta jurídica. Siguientes pasos: otros países, WhatsApp y pruebas con QR reales de comercios.

## Entregables de presentación

En [`pitch/`](pitch/) están el guion para grabar el pitch y el guion de los videos; en [`entrega/`](entrega/), los textos para HackRadar.
