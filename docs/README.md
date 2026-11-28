# Documentación de Belo Llavero

Lo vigente: `specs/00-recorrido-demo.md`.

Prototipo de hackathon, datos simulados, no oficial de Belo. Para qué es y cómo probarlo, ver el [README](../README.md).

## Por dónde empezar

1. [`specs/00-recorrido-demo.md`](specs/00-recorrido-demo.md): la demo paso a paso, qué se dice y qué no.
2. [`arquitectura.md`](arquitectura.md): cómo está armado, qué es real y qué es simulado.
3. [`como-se-construyo.md`](como-se-construyo.md): specs, verificación y revisiones de seguridad.
4. [`decisiones.md`](decisiones.md): las decisiones que cambiaron el rumbo, con fecha y motivo.

## Carpetas

- `specs/`: una spec por pieza.
  - Vigentes: `00-recorrido-demo.md`, `concepto-belo-llavero.md` y las S-101 en adelante.
  - Planes por lote: `01-plan-ejecucion.md` (lote 1), `01-plan-lote-2.md` y `01-plan-lote-3.md`. `02-requisitos-seguridad-lote-g1.md` reúne requisitos de seguridad de ese lote.
  - Descartadas: las que traen `estado: descartada` en su encabezado (por ejemplo S-139, S-158, S-159, S-161, S-163b, S-164 y S-165). Se conservan como registro.
  - Históricas: S-001 a S-015 e `ideas-plata-sin-fronteras.md`, de la idea anterior ("Llega"), que ya no describe el producto.
- `research/`: investigación y fuentes de las cifras.
  - Vigentes: `belo-key-findings.md` (el sponsor), `belo-marca-y-pitch.md`, `tecnico-llavero.md` y sus dos adendas, `costos-corredores.md`, `mercado-latam-demanda.md`, `disparador-programado.md`.
  - De otros retos o ideas: `mycelium-key-findings.md` (reto no elegido), `retos.md` (los retos del evento), `mercado-latam-jugadores.md` y `pago-de-cuentas-rieles.md` (investigación inicial, anterior a la idea final).
- `proceso/`: cómo se trabaja: selección de modelo, criterios del shadow, el disparador de los avisos de espera (`esperas-disparador.md`) y el registro histórico de la noche del 28-nov (`informe-noche-28nov.md`).
- `demo/`: resultado de la batería de mensajes tramposos con el modelo real (`bateria-ultima.txt`).
- `entrega/`: textos para el formulario de HackRadar (`hackradar.md`) y opciones de pitch (`pitch-opciones.md`).
- `pitch/`: guion para grabar el pitch (`guion-pitch-para-grabar.md`) y guion de videos (`guion-video.md`).

Los documentos marcados como históricos se dejan donde están porque otros archivos los citan.
