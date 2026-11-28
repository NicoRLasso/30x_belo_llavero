---
name: verificar
description: Compuerta de verificación independiente. Usar antes de dar cualquier ticket por terminado, antes de desplegar y antes de la demo, o cuando se pida comprobar que algo realmente funciona.
---

# Verificar

## Un ticket

Lanza `verificador` con el id de la spec. No incluyas el resumen ni el razonamiento de quien lo construyó. Un ticket solo pasa a `hecho` con veredicto `APROBADO`.

## El recorrido completo de la demo

Antes de cada despliegue importante y antes de la demo:

1. Lanza `verificador` con `docs/specs/00-recorrido-demo.md` como spec: debe ejecutar cada paso del recorrido contra la URL desplegada, no solo en local.
2. Pídele que repita el recorrido desde cero una segunda vez (sesión limpia, sin datos previos) para detectar dependencias de estado.
3. Lanza `revisor-seguridad` si desde la última revisión se tocó dinero, autenticación, secretos o permisos.

## Reporte al usuario

Qué pasó y qué no, con la evidencia del verificador. Un paso que no se pudo ejecutar se reporta como no verificado, nunca como correcto.
