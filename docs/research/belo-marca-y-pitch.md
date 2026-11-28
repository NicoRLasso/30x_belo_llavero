# Marca de Belo y formato del pitch (consulta: 28-nov-2026)

## Resumen

- Tema 1: paleta y tipografía VERIFICADAS en el navegador (28-nov-2026) sobre belo.app/en-us/ar (app de consumo, tema oscuro) y belo.app/en-us/business (empresas, tema claro violeta). Sitio hecho en Framer: las variables CSS son tokens sin nombre (`--token-<uuid>`), así que los colores salen de esos tokens y de estilos computados.
- Tema 2: no hay información pública del formato del pitch (video, duración, diapositivas, idioma, en vivo). Solo el brief local.

## Tema 1 - Identidad visual de Belo (verificado)

Método: `getComputedStyle` sobre todos los elementos visibles, recuento de color/fondo/relleno SVG, y lectura de `document.fonts` y de `document.styleSheets`. https://www.belo.app solo muestra un selector de país con fondo #0f0f0f; la página real está en /en-us/ar.

### Colores
| Hex | Dónde se usa | Origen (28-nov-2026) |
|---|---|---|
| #0f0f0f | Fondo de página y selector de país (dark) | bg computado de divs de sección, /en-us/ar (x5); captura del selector |
| #121212 | Fondo de tarjetas/secciones oscuras | bg computado de div, /en-us/ar (x4) |
| #1a1a1a | Fondo de tarjetas (radio 20px), el fondo más frecuente | bg computado de div, /en-us/ar (x23; 72 contenedores con radio 20px) |
| #ffffff | Titulares h1/h2/h3 sobre oscuro; fondo del botón primario "Download belo" | color h2/h3 y bg de button, /en-us/ar |
| #e8e8e8 | Titular h1 hero y texto principal | color computado de h1, /en-us/ar |
| #bdbdbd | Texto de navegación (Receive, Transfer...) | color computado de p, /en-us/ar |
| #999999 | Texto secundario y cuerpo | color computado de p (x31), /en-us/ar; también token CSS `#999` |
| #777777 / #636363 | Texto terciario / pies y enlaces del footer | color computado de p / a, /en-us/ar |
| #000000 | Texto del botón primario; relleno de iconos SVG | color de button; svg fill x383 |
| #00ffb2 | Verde menta de la "sonrisa" del logo (acento de marca) | relleno de un SVG, /en-us/ar. Solo aparece una vez: el logo |
| #00e5a0 | Verde menta en iconos de la página business | svg fill (x25), /en-us/business |
| #5d18d1 y #5300da | Violeta de marca (fondos/botones de tarjetas violetas) | tokens CSS de body, /en-us/ar (`#5d18d1`, `#5300da`); también bg computado #5818d7 en un enlace |
| #4d00ae | Violeta oscuro, iconos y marca "belo Business" | svg fill (x31), /en-us/business |
| #0d0817 / #0e0426 | Texto principal sobre fondo claro (violeta casi negro) | color computado, /en-us/business |
| #170b4d / #461699 / #1e0a4e | Violetas profundos (titulares y fondos de bloque) | color/bg computado, /en-us/business |
| #ede7fb, #f6f3fa | Fondos claros lavanda | bg computado, /en-us/business |
| #5c5070 | Texto secundario sobre claro | color computado, /en-us/business |
| #fffff2 | Titular h1 sobre foto (blanco cálido) | color de h1, /en-us/business |
| #ff0b25 | Resplandor rojo en un componente puntual (sombra, 4 elementos) | box-shadow, /en-us/ar. Es de esa sección, no de marca |
| #fafafa, #f5f5f5, #545454 | Tokens CSS sin nombre de la hoja de estilo | `--token-...` en body, /en-us/ar. Uso exacto no determinado |

Lo que es de marca frente a la página: marca = fondo casi negro, blanco, grises, violeta #5d18d1/#5300da y menta #00ffb2/#00e5a0 (logo e iconos). De página: rojo #ff0b25 y los colores de Google (#4285f4, #34a853, #fbbc05, #ea4335 son el logo de Google Play/Pay). Degradado violeta de tarjeta: [no verificado] los hex del degradado; solo se vio en captura (tarjeta "send money from the U.S."). El lavanda de fondo de /business se verificó como #ede7fb en 7 elementos, pero el fondo de página exacto no se aisló.

### Tipografías
| Uso | Familia | Peso / tamaño | Origen |
|---|---|---|---|
| h1 hero (/ar) | Inter | 700 / 60px | `font-family` computado |
| h1 hero (/business) | Inter | 700 / 50px | computado |
| h3 | Inter | 700 / 51px | computado |
| h2 etiqueta (mayúsculas) | Inter | 300 / 16px | computado |
| Navegación y párrafos | Inter | 600 / 14px (nav); 400 / 16px (cuerpo business) | computado |
| Botón primario | Inter | 600 / 13px | computado |

- Fuentes cargadas (`document.fonts`): Inter (pesos 300, 400, 500, 600, 700, 900 cargados) e Inter Variable. Declaradas pero sin cargar: Atkinson Hyperlegible, Sofia Sans Extra Condensed, Fragment Mono, Atkinson Hyperlegible Mono. Cargada: Architects Daughter 400 (aparente fuente de relleno del editor Framer; no se vio en uso).
- Origen (Google Fonts frente a archivos propios): no se pudo determinar, porque la consulta de URLs de las hojas de estilo fue bloqueada por la herramienta. Es irrelevante: Inter es libre (SIL OFL) y está en Google Fonts. Alternativa: usar Inter tal cual (`next/font/google`).
- El logo "belo®" es un wordmark propio con la sonrisa en menta: no se usa.

### Radios y sombras
- Tarjetas: radio 20px (el más común, fondo #1a1a1a), 24px (#000 y #121212), 18px, 33px en bloques grandes.
- Botón primario "Download belo": radio 100px (píldora), fondo #ffffff, texto #000000, sin sombra. Otros botones: 8px y 10px (#000).
- Sombras: casi ninguna (el diseño es plano). Excepciones: efecto inset blanco en 8 elementos (brillo de botón/tarjeta) y el resplandor rojo #ff0b25 puntual. [no verificado] si hay sombras sutiles en tarjetas de otras secciones.

### Estilo en 5 líneas
1. Tema oscuro casi negro (#0f0f0f a #1a1a1a) con tarjetas redondeadas de 20-24px y mucho espacio vacío.
2. Titulares grandes en Inter 700, blanco o gris claro, tono directo y cercano.
3. Botón primario blanco en forma de píldora con texto negro; navegación en una barra flotante redondeada.
4. Acentos escasos: violeta intenso (#5d18d1) en tarjetas con degradado y verde menta (#00ffb2) solo en la sonrisa del logo.
5. Fotografía de personas (freelancers, viajeros) y mockups de teléfono; la página de empresas cambia a tema claro lavanda con texto violeta oscuro.

### Media kit (https://esbiensimple.com/mediakit, solo visto, nada descargado)
- Es una página de "Es bien simple" (marca asociada, con el logo belo en violeta) titulada "Descargar los assets de marca de belo".
- Contiene tres botones (TARJETA, PIX, FREELANCERS) hacia imágenes y logos en SVG/PNG: fotos de freelancers, pagos Pix y la tarjeta belo Mastercard, "para que lo uses en tus materiales de comunicación".
- No muestra colores con hex, ni guía de tipografía, ni condiciones de uso de la marca. Condiciones de uso: no encontradas (los términos en help.belo.app dieron 403 en la consulta anterior y no se reabrieron).

### Recomendación para el prototipo no oficial
- [I] Inspirarse en la paleta (oscuro, blanco, violeta, menta) y en Inter; no usar el logo ni la sonrisa, ni las fotos ni la tarjeta del media kit. Aviso visible de "prototipo no oficial de hackathon".

## Tema 2 - Pitch del Hackathon 30X

### Lo que dice el brief local (docs/research/retos.md, leído de HackRadar el 27-nov)
- Entregable de los retos 1 y 2: pitch, demo y repo público. La demo del reto 1 debe mostrar al agente ejecutando una operación de punta a punta, con reglas y explicación.
- Criterio "Presentación": 10%, "¿Se entiende el problema, la solución y para quién es?". Impacto 30%, innovación 20%, viabilidad técnica 20%, viabilidad de implementación 20%. El top 10 por reto pasa a la final.
- Reto extra "Construye en Público": publicaciones con #Hackathon30X hasta el 1-dic.

### Formato del pitch: sin información pública
- [S] Tres búsquedas web (pitch/video/Demo Day, HackRadar, reglas 30X/Makers) no devolvieron ninguna página del evento con formato. Tampoco aparece HackRadar.
- Sin respuesta: si es video o en vivo, duración máxima, diapositivas, idioma, hora exacta de presentación en el Demo Day. No se supone nada.
- Acción: preguntar en el grupo de WhatsApp del reto o en HackRadar. Mientras tanto, preparar video de 2-3 min y 3-5 diapositivas de respaldo (decisión de equipo, [I]).

### Referencia general (NO es regla del evento)
Estructura típica de pitch corto de hackathon, de guías de practicantes (no hay estándar oficial):
1. Gancho/problema (0:00-0:20): quién sufre y por qué importa.
2. Para quién.
3. Demo con el producto funcionando (la parte más larga).
4. Cómo funciona (arquitectura en una imagen).
5. Por qué es viable (impacto, ruta a producto).
6. Qué sigue.
Consejos recurrentes: contar una historia y no una lista de funciones; los jueces miran el producto, no el código; grabar un video de respaldo de la demo; no dejar la subida para el último minuto; una persona habla y otra maneja la demo.
- [S] https://blogs.reskilll.com/hackathon-demo-presentation-tips-pitch-3-minutes-win-2026/
- [S] https://www.revenuecat.com/blog/engineering/how-to-win-shipaton-part-4-pitching-your-app
- [S] https://developer.salesforce.com/blogs/2014/07/deliver-winning-pitch-hackathons
- Estas fuentes solo salieron en resultados de búsqueda; no abrí las páginas. Nada específico de fintech.

### Alineación con la rúbrica (inferencia)
- [I] Cubrir en el pitch las tres obligaciones del reto 1 (reglas, aprobación humana, explicación) y decir explícitamente que usa datos simulados.
- [I] No prometer rendimiento ni afirmar autorización de la Superfinanciera (regla del proyecto).
