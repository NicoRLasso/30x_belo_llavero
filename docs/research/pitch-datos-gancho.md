# Datos-gancho para abrir el pitch (no bancarizados, remesas, uso)

Investigado el 28 de noviembre de 2026. Marcas: **[V]** página o API leída por mí · **[S]** solo resultado de búsqueda · **[I]** inferencia o cálculo mío.
Confianza: **Alta** = leído en fuente primaria; **Media** = leído en prensa que cita la fuente primaria, o cálculo sobre cifras verificadas; **Baja/No verificada** = no pude leer la fuente.

## 1. Respuesta corta

- **La cifra del guion (42,9 %) es aritméticamente correcta, pero está mal descrita y tiene un riesgo alto.**
  - El Banco Mundial publica el 57,06 % de **tenencia de cuenta** en Colombia (encuesta de 2024). 100 − 57,06 = **42,94 %** sin cuenta. Es una resta nuestra, no una cifra que el Banco publique como titular. [V, API]
  - Mide: personas de **15 años o más** que dicen (autodeclarado) **no tener cuenta en una institución financiera ni usar un servicio de dinero móvil**. No son "adultos" de 18+, no es "sin producto financiero".
  - El dato es de la **encuesta de 2024**; la edición se llama "Global Findex 2025" porque se publicó el 16 de julio de 2025.
  - **Choca con dos fuentes colombianas** que un jurado puede citar: Superfinanciera/Banca de las Oportunidades dice que el **96,5 %** de los adultos tiene al menos un depósito (2025), y el Banco de la República dice que el **77,7 %** de la población tiene al menos un producto financiero (encuesta 2026). Hay que decir "según el Banco Mundial" y "encuesta", nunca "en Colombia el 43 % no tiene cuenta" a secas. Detalle en la sección 2.
- **Mejor gancho recomendado:** el que une remesas con mujeres sin cuenta (gancho 1, sección 7): 13.098 millones de dólares de remesas en 2025 y casi una de cada dos colombianas (49 %) sin cuenta según el Banco Mundial. Ambas cifras verificadas; la segunda es de género, que encaja con "la mamá" y esquiva la discusión 57 % frente a 96,5 % porque no afirma un total nacional.
- **Lo que no encontré:** cómo recibe la gente las remesas (efectivo frente a depósito) en Colombia, número verificado de hogares receptores, número de colombianos en el exterior, razones de no tener cuenta **para Colombia**, cualquier cifra confiable de Telegram en Colombia, y cualquier cifra de uso de apps financieras por **adultos mayores** (60+). Ver sección 8.

## 2. Bancarización e inclusión financiera

### 2.1 Banco Mundial, Global Findex 2025 (encuesta 2024)

Fuente: API del Banco Mundial, indicador `FX.OWN.TOTL.ZS`, "Account ownership at a financial institution or with a mobile-money-service provider (% of population ages 15+)", fuente Global Findex, actualizado el 11-nov-2026. [V]
URL: https://api.worldbank.org/v2/country/COL;LCN;WLD/indicator/FX.OWN.TOTL.ZS?format=json&date=2011:2025&per_page=100
Nota de la serie: https://api.worldbank.org/v2/indicator/FX.OWN.TOTL.ZS?format=json

| Dato (Colombia, 2024, población 15+) | Tiene cuenta | Sin cuenta [I, 100 − x] | Confianza |
|---|---|---|---|
| Total | 57,06 % | 42,94 % | Alta (cifra); la resta es mía |
| Mujeres | 50,99 % | 49,01 % | Alta |
| Hombres | 63,66 % | 36,34 % | Alta |
| 40 % más pobre | 42,92 % | 57,08 % | Alta |
| Primaria o menos | 36,22 % | 63,78 % | Alta |
| Secundaria o más | 64,51 % | 35,49 % | Alta |
| 25 años o más ("older adults") | 55,77 % | 44,23 % | Alta, pero **no es adultos mayores** |
| 15 a 24 años | 62,24 % | 37,76 % | Alta |

URL de esas series: https://api.worldbank.org/v2/sources/2/country/COL/series/FX.OWN.TOTL.FE.ZS;FX.OWN.TOTL.MA.ZS;FX.OWN.TOTL.OL.ZS;FX.OWN.TOTL.40.ZS;FX.OWN.TOTL.60.ZS;FX.OWN.TOTL.PL.ZS;FX.OWN.TOTL.SO.ZS/time/YR2024?format=json [V]

Serie histórica de Colombia: 30,4 % (2011), 39,0 % (2014), 45,8 % (2017), 59,7 % (2021), **57,1 % (2024)**. [V] Bajó 2,7 puntos entre 2021 y 2024. **No tengo el margen de error**; no digas "retrocedió" como hecho.

Trampa conocida: la serie "older adults" es **25 años o más**, no 60+. Citarla como "adultos mayores" sería un error.

Región: el comunicado del Banco Mundial del 16-jul-2025 dice "Latin America and the Caribbean: About 70% of adults have an account, and over half use their account digitally using a card or phone." [V] https://www.worldbank.org/en/news/press-release/2025/07/16/mobile-phone-technology-powers-saving-surge-in-developing-economies
- "70 %" es del comunicado; el 30 % restante sin cuenta es una resta mía. Findev Gateway lo resume como 70 % "excluyendo economías de ingreso alto, 3 puntos más que en 2021" [S]. La API muestra para el agregado LAC 73,55 % en 2021 (agregado distinto; no mezclar).
- Dinero móvil en LAC: 37 % de los adultos en 2024, frente a 22 % en 2021. [V] https://blogs.worldbank.org/en/developmenttalk/digital-technology-is-unlocking-financial-inclusion
- Mundo: 79 % tiene cuenta; 1.300 millones de adultos sin cuenta. [V, mismas fuentes]
- CGAP cita 86,3 % para LAC y 77 % de pagos digitales; no coincide con el 70 % del Banco Mundial (definiciones distintas, no investigué). **No usar** hasta aclararlo. [S]

Por qué choca con las fuentes colombianas (la objeción más probable):

| Fuente | Cifra | Qué mide | Confianza |
|---|---|---|---|
| Banco Mundial, Findex (2024) | 57,1 % tiene cuenta | Encuesta, personas 15+, cuenta en institución o dinero móvil | Alta |
| Banco de la República, encuesta de percepción de instrumentos de pago (publicada 13-nov-2026) | "El 77,7 % de la población tiene al menos un producto financiero" | Encuesta; no pude ver muestra ni definición de "población" | Alta (cita) / sin metodología [V] https://www.banrep.gov.co/es/publicaciones-investigaciones/encuesta-percepcion-uso-instrumentos-pagos/2026 |
| Superfinanciera + Banca de las Oportunidades, RIF 2025 (nota del 24-ago-2026) | 96,5 % de adultos con al menos un depósito (37,9 millones); 85,5 % con un depósito **activo** (33,5 millones) | Registros administrativos de entidades; la nota no define "acceso" ni "activo" | Alta (cita) / sin definición [V] https://www.superfinanciera.gov.co/publicaciones/10116222/reporte-de-inclusion-financiera-2025-avances-en-depositos-credito-cobertura-y-transacciones/ |

[I] Hipótesis de por qué difieren: el dato administrativo cuenta productos (incluye depósitos de bajo monto, que pasaron de 45,7 % en 2020 a 76,9 % en 2025 según el RIF) y no pregunta si la persona se considera titular; la encuesta pregunta a la persona. No lo pude confirmar en un documento metodológico.

### 2.2 Colombia: acceso frente a USO (RIF 2025, Superfinanciera y Banca de las Oportunidades)

Todas [V] de la misma nota, fecha 24-ago-2026, salvo indicación:
- Acceso (al menos un depósito): **96,5 %** en 2025 (37,9 millones), 96,7 % en 2024.
- Uso (al menos un depósito activo): **85,5 %** (33,5 millones), 83,6 % en 2024. Serie 2020-2025: acceso 85,7 % a 96,5 %; uso 68,4 % a 85,5 %.
- [I] Diferencia: 37,9 − 33,5 = **4,4 millones de adultos con un depósito pero ninguno activo** (11 puntos). Es un cálculo mío. La nota no define "activo"; no uses "cuenta inactiva" como definición oficial.
- Rural y urbano: acceso 110,5 % en ciudades y aglomeraciones frente a 49,1 % en rural disperso; uso 99,3 % frente a 40 %. **El 110,5 % supera 100**, lo que indica que el indicador no es exactamente "porcentaje de adultos" en ese corte (o hay un error). Si citas la brecha, usa solo "40 % de uso en rural disperso" y avisa que la métrica del RIF no es la de una encuesta.
- Crédito con entidades vigiladas: 35,6 %; jóvenes de 18 a 25: 19,4 % (nota del 23-oct-2026). [V] https://www.superfinanciera.gov.co/publicaciones/10116303/aumentar-el-uso-de-los-productos-uno-de-los-grandes-retos-de-la-inclusion-financiera/
- Género en el RIF: solo hay brecha de crédito (hombres 38,4 %, mujeres 34,7 %); no hay depósitos por género. **Edad:** no hay cifras por rango en la nota. [V]
- Digital: internet y apps móviles son cerca de 7 de cada 10 transacciones monetarias; datáfonos 13,5 %. [V]
- Una nota que decía "un tercio de quienes tienen cuenta de ahorro no la usan" (La República): **no pude confirmarla**; no la uses. [S]
- La presentación del RIF 2025 en PDF (bancadelasoportunidades.gov.co/sites/default/files/2026-08/presentacion-rif_2025.pdf) no se pudo leer (devolvió solo el título).

### 2.3 Razones para no tener cuenta

- **Colombia: no encontré el dato.** El Findex 2025 lo tiene en las tablas por país, pero no logré abrirlas (el PDF de "Little Data Book" se descargó como binario y no lo leí).
- LAC: "casi 20 % de los adultos sin cuenta señalan desconfianza y costos altos"; "casi uno de cada tres sin cuenta desconfía de las instituciones" [S, resumen de un buscador; el blog del PNUD dio 403]. Confianza baja. https://www.undp.org/latin-america/blog/still-under-mattress-lacs-incomplete-bancarization

## 3. Remesas

| Dato | Cifra | Fuente, año y URL | Confianza |
|---|---|---|---|
| Remesas a Colombia, 2025 | **US$ 13.098 millones**, récord (quinto año seguido); 2024: US$ 11.848 millones; +10,6 % | Banco de la República citado por La República, enero de 2026. https://www.larepublica.co/economia/cifras-de-remesas-de-los-colombianos-hacia-el-pais-en-2025-4311440 [V] | Media (no leí banrep.gov.co) |
| Mes récord | Diciembre 2025: US$ 1.173 millones | Mismo artículo [V] | Media |
| 2026 | Enero-septiembre: US$ 9.977 millones, +2,2 % (una sola fuente: Portafolio, vía Balanza Cambiaria). Enero-abril: US$ 4.448 millones frente a 4.226 | [S] búsqueda; no abrí el artículo | Baja |
| En pesos y peso en el gasto | 53 billones de pesos en 2025; **4,3 %** del gasto de los hogares (4,1 % en 2024); 2,86 % del PIB | El Tiempo, 19-jun-2026, cifras de Camilo Herrera (Raddar, consultora privada). https://www.eltiempo.com/economia/sectores/los-emigrantes-envian-remesas-que-alcanzaron-53-billones-de-pesos-en-2025-y-financiaron-el-4-3-del-gasto-de-los-hogares-3565305 [V] | Media (fuente privada) |
| Quién recibe | 60 % mujeres, 40 % hombres; envío promedio ≈ 1,35 millones de pesos | Estudio de Grupo Cibest citado por La República, 9-sep-2025. https://www.larepublica.co/finanzas/las-mujeres-reciben-60-de-las-remesas-que-llegan-a-colombia-y-los-hombres-40-4219790 [V]. No dice si es por monto o por personas; el artículo mezcla datos de Colombia y de LAC | Media-baja |
| Costo EE. UU.→Colombia | **4,96 %** (corredor, Banco Mundial); fecha del dato no indicada | Portafolio, 19-nov-2026. https://www.portafolio.co/tecnologia/colombia-recibe-mas-de-us-1-000-millones-al-mes-en-remesas-pero-enviarlas-todavia-cuesta-casi-506694 [V]. Ya estaba en `costos-corredores.md` | Media |
| Costo promedio a LAC | 5,72 % (US$200, T1 2025) frente a 6,49 % mundial | Dato de Remittance Prices Worldwide citado en un documento del Banco de Reserva de Sudáfrica [S] | Baja |
| Costo en efectivo frente a cuenta | EE. UU.→LAC, enero 2024: cuenta a cuenta 2,67 %; cuenta a efectivo 3,56 %; promedio 3,89 % | Inter-American Dialogue [S]; **solo EE. UU., 2024** | Baja |
| Hogares que reciben remesas | "18 % de los hogares" y "más de 9 millones de personas" aparecen en un resultado de búsqueda atribuido a El Colombiano y al Banco de la República; **al abrir el artículo no estaba**. La República cita otra cifra ("hasta 2,1 millones de colombianos") sin explicar la diferencia | **No verificado** | No verificada |
| Findex, Colombia, recibió remesas del exterior | 98 de 1.000 encuestados (9,8 %) dijeron que sí; el propio catálogo advierte que son casos de muestra y **no estadísticas poblacionales** | Microdatos del Banco Mundial [S] | No usar |
| Findex, LAC | 9 % de los adultos recibió remesas en 2024 | Informe de FXC Intelligence [S]; la página dio 502 | Baja |

Cifras que **no** encontré: colombianos residentes en el exterior (cifra citable), porcentaje de remesas a Colombia que se cobra en efectivo frente a depósito, y cómo se recibe.

Cuidado: la presentación de "13.098 millones" como "lo que reciben las familias sin banco" sería falsa. Es el total de remesas; no dice nada sobre bancarización de los receptores.

## 4. Efectivo, billeteras y Bre-B

| Dato | Cifra | Fuente | Confianza |
|---|---|---|---|
| Efectivo, instrumento principal | "Más de la mitad de la población utiliza el efectivo como principal instrumento para sus pagos habituales" (alimentos, transporte); los de menores ingresos dependen más del efectivo. La página no da el porcentaje exacto | Banco de la República, encuesta nacional sobre billetes, monedas e instrumentos de pago (Epbmip) 2026, publicada 13-nov-2026. https://www.banrep.gov.co/es/publicaciones-investigaciones/encuesta-percepcion-uso-instrumentos-pagos/2026 [V] | Alta (cita), sin % |
| Preferencia por efectivo | 91 % (2012) a **66 %** (2026), por número de operaciones | Portafolio, citando la misma serie [S]; el % exacto no lo vi en la fuente primaria | Baja-media |
| Comercios | 74,0 % acepta transferencias; solo 14,0 % dice que es el instrumento más usado por sus clientes | Misma página del Banco de la República [V] | Alta |
| Efectivo en pagos presenciales | ≈ 32 % del valor, 2025 | Global Payments Report 2026 vía Noticias RCN [S]; **no es del Banco de la República** y no coincide con las otras | Baja |
| Bre-B, 6 meses | 103,38 millones de llaves, 34,66 millones de usuarios, 638,69 millones de transacciones (corte 5-abril-2026). Llaves: 20,1 % son número de celular | La República, 6-abril-2026, cifras del Emisor. https://www.larepublica.co/finanzas/sistema-bre-b-del-emisor-supero-las-100-millones-de-llaves-en-seis-meses-de-operacion-4364886 [V] | Media-alta |
| Bre-B, 1 año | **116 millones de llaves, 36 millones de clientes** (32,2 millones personas naturales); valor medio por transacción 146.872 pesos | La República, 7-oct-2026, citando al Banco de la República. https://www.larepublica.co/finanzas/que-bancos-lideran-por-llaves-y-transacciones-en-el-primer-aniversario-de-bre-b-4498200 [V]. Ojo: el mismo artículo da un valor total ("262 billones") que no cuadra con otro resultado ("22 billones al año"); **no cites el valor total** | Media-alta |
| Comercios con llave Bre-B | 91.138 llaves de comercio activas, abril 2026, +10 % | La República [S, no abrí] | Baja |
| QR en comercios de barrio | **No encontré** cifra de pagos con QR en comercios de barrio. El Banco de la República prevé que en el segundo semestre de 2026 las personas naturales también generen QR [S] | | No encontrado |
| Billeteras (Nequi, Daviplata) | No encontré cifra de adopción de billeteras 2025-2026 que pueda citar | | No encontrado |

Una llave no es una persona: hay unas 3 llaves por cliente (116 millones / 36 millones). No digas "116 millones de colombianos".

## 5. Adultos mayores y tecnología

- **No encontré cifra verificada de uso de apps bancarias o billeteras en 60+ en Colombia.**
- Cuasi-datos [S], todos sin abrir: más de 2,8 millones de adultos mayores con dificultades para trámites bancarios (ENTIC, vía El Colombiano, feb-2026; mezcla 65+ y "adultos mayores"); "solo 2 % de los 60+ tiene billetera móvil" en un informe regional sin fecha. Confianza baja; no los uses como cifra de gancho.
- DANE, Encuesta de Calidad de Vida 2025 (personas de 5 años o más): 82,3 % usa internet y 91,9 % tiene celular, según prensa [S]. El boletín de DANE (bol-ECV-2025.pdf) se descargó pero no pude leer las tablas, así que **no tengo el corte 60+**.

## 6. Mensajería: WhatsApp y Telegram

- **WhatsApp:** "cerca de 75 % de la población" lo usa en Colombia, según Infobip (Tendencias de Mensajería 2026), reportado por Portafolio el 29-jul-2026. [V] https://www.portafolio.co/tecnologia/whatsapp-mantiene-su-corona-entre-los-colombianos-y-ahora-se-abre-paso-en-el-mundo-empresarial-499183 Es un reporte de un proveedor de mensajería (tiene interés comercial); la métrica exacta ("alcance" o "población") no está clara. Confianza media-baja.
- **Internet:** 41,7 millones de usuarios, 77,8 % de penetración (octubre de 2025); 37,7 millones de identidades en redes sociales (70,4 %); 83 millones de conexiones móviles. DataReportal, Digital 2026 Colombia, publicado 8-nov-2025. [V] https://datareportal.com/reports/digital-2026-colombia La página **no menciona WhatsApp ni Telegram**.
- **Telegram: no encontré ninguna cifra confiable de usuarios en Colombia.** Los resultados dieron 48,3 % (La FM, sin fecha ni método) y 2,6 % de detección en sitios web (wmtips); ninguna sirve. **No afirmes penetración de Telegram.** [S]
- [I] Frase honesta: "la demo usa Telegram; el canal que la gente ya usa es el chat, y en Colombia el chat dominante es WhatsApp (≈75 %, Infobip)".

## 7. Ganchos propuestos (de más fuerte a más débil)

Todos respetan los límites: sin comparar precios, sin rendimiento, sin mencionar autorización de la Superfinanciera, sin cifras atribuidas a Belo. "≤ 12 s" a unas 2,5 palabras por segundo equivale a unas 28 palabras como máximo.

**Gancho 1 (combina no bancarizados y remesas). Recomendado.**
- Frase: "En 2025 llegaron a Colombia más de trece mil millones de dólares en remesas. Y casi una de cada dos colombianas no tiene cuenta, según el Banco Mundial."
- Datos: remesas 2025 US$ 13.098 millones (Banco de la República vía La República) + 49,0 % de las mujeres de 15+ sin cuenta, Findex (encuesta 2024; 100 − 50,99).
- Conecta: la plata llega, pero muchas de las mujeres que la esperan (como Gloria) no tienen dónde recibirla ni usarla. Prepara "Gloria no tiene cuenta propia".
- Riesgo: (a) no se afirma que las receptoras sean las mujeres sin cuenta; son dos cifras distintas y no hay que sugerirlo. (b) "casi una de cada dos" es 49,0 %: correcto. (c) "colombianas" = mujeres de 15 años o más en la encuesta. (d) el 13.098 viene de prensa que cita al Banco de la República; ten el enlace. Riesgo bajo.

**Gancho 2 (sin bancarizar, puro, los más pobres).**
- Frase: "En Colombia, entre el 40 % más pobre, 57 de cada 100 personas no tiene cuenta. Para ellas, la plata que llega de afuera termina en efectivo o en la tarjeta de otro."
- Dato: 42,92 % de tenencia en el 40 % más pobre → 57,08 % sin cuenta (Findex, 2024, 15+).
- Conecta: "quien nunca tuvo banco". La segunda frase es nuestra inferencia, **no un dato**; di "puede terminar", no "termina", o quítala.
- Riesgo: medio. Se enfrenta al 96,5 % del RIF. Defensa: "es lo que responden las personas en una encuesta del Banco Mundial". La parte "efectivo o tarjeta de otro" no tiene fuente.

**Gancho 3 (centrado en uso: tiene cuenta, no la usa).**
- Frase: "En Colombia, 4,4 millones de adultos tienen un producto de depósito, pero ninguno activo. Tener cuenta no es lo mismo que poder usarla."
- Datos: 96,5 % con depósito (37,9 M) frente a 85,5 % con depósito activo (33,5 M); RIF 2025, Superfinanciera y Banca de las Oportunidades, 24-ago-2026. La resta (4,4 M) es mía.
- Conecta: Gloria puede "tener" una cuenta y aun así depender de efectivo o de la tarjeta de su hijo; la llave resuelve el uso, no el acceso.
- Riesgo: medio. La nota no define "activo" y el 4,4 M es un cálculo. Di "más de cuatro millones". No lo combines con el 42,9 % del Banco Mundial en la misma frase (se contradicen en apariencia).

**Gancho 4 (contraste: Bre-B frente a efectivo).**
- Frase: "Bre-B ya tiene 116 millones de llaves. Y aun así, más de la mitad de los colombianos sigue pagando sus compras diarias en efectivo."
- Datos: 116 M llaves (La República, 7-oct-2026, vía Banco de la República) + "más de la mitad de la población usa el efectivo como principal instrumento" (Banco de la República, 13-nov-2026).
- Conecta: hay riel de pago por QR, pero no llega a quien no tiene cuenta o no confía; el producto pone el QR en un chat.
- Riesgo: medio. Una llave no es una persona (≈3 llaves por cliente); la segunda cifra es "más de la mitad", sin % exacto. No añadas 66 % ni 91 %. Un jurado puede preguntar si "más de la mitad" cuenta por valor o por número: la página habla de "principal instrumento para pagos habituales".

**Gancho 5 (uso rural).**
- Frase: "En las zonas rurales dispersas de Colombia, solo 4 de cada 10 adultos tiene un depósito activo."
- Dato: 40 % de uso rural disperso (RIF 2025; el mismo reporte da 49,1 % de acceso).
- Conecta: las familias que reciben plata afuera de las ciudades. Pero la demo de Pereira es urbana.
- Riesgo: alto-medio. El mismo RIF da 110,5 % de acceso urbano (más de 100), lo que cuestiona la métrica. Citar solo si te defiendes con "indicador administrativo del RIF". Además, el RIF no dice cuántos adultos viven en esas zonas.

**Gancho 6 (el original del guion, reformulado).**
- Frase: "Según el Banco Mundial, 43 de cada 100 personas en Colombia no tiene una cuenta. Y es plata que llega, pero no tiene dónde quedarse."
- Dato: 42,94 % sin cuenta (Findex, encuesta 2024, 15+).
- Conecta: el problema general, sin el ángulo de género o pobreza. La segunda frase es retórica, sin fuente.
- Riesgo: alto. Es el que más choca con 96,5 % y 77,7 %. Mantenerlo solo con "según el Banco Mundial" y "personas de 15 años o más".

### Recomendación y frase puente

- **Abrir con el gancho 1.** Es el que mezcla las dos cifras más sólidas y deja claro el "para quién": quien recibe es muy probablemente una mujer (60 % de receptoras, Cibest, media-baja) y casi la mitad de las colombianas no tiene cuenta. No digas "60 %" en el gancho: está en media-baja.
- **Frase puente al problema (propuesta):** "Camilo trabaja en Houston y le manda plata a su mamá, Gloria, que vive en Pereira. Ella es una de esas colombianas sin cuenta propia." (Gloria es personaje ficticio: dilo, no la presentes como estadística.) Después sigue el guion actual: "Hoy, mandarle plata termina en un giro..."
- **Respaldo si preguntan por el 96,5 %:** "El Banco Mundial pregunta a las personas si tienen cuenta propia; la Superfinanciera cuenta productos registrados. Por eso hablamos de uso, no solo de acceso." (Es una explicación nuestra [I]; no hay documento que confirme la diferencia de metodología.)
- Gancho 3 sirve de segunda frase opcional si quieres mostrar "uso", pero evita ponerlo junto al 49 %.

## 8. No encontrado, no verificado o cifras que suelen citarse mal

- **42,9 %**: correcto como resta, pero es 15+, encuesta 2024, autodeclarada, y choca con 96,5 % (RIF) y 77,7 % (Banco de la República). El guion dice "adultos" y "Global Findex 2025": el segundo es el nombre de la edición, no el año de la encuesta.
- **"Adultos mayores" en Findex = 25+**, no 60+.
- **Bre-B "100 millones de llaves"** = llaves, no personas ni clientes (36 millones).
- **"Remesas récord"**: 2025 fue récord; 2026 crece solo +2,2 % hasta septiembre (una fuente, no verificada) y el Banco de la República espera moderación. No digas "siguen subiendo" sin el dato.
- **Hogares que reciben remesas (18 %) y 9 millones de personas**: no los encontré en la fuente atribuida. No usar.
- **Costo de remesas**: 4,96 % es de un corredor (EE. UU.→Colombia) sin fecha clara; el promedio regional (5,72 %) y el mundial (6,49 %) son de T1 2025 y de segunda mano. La página de Remittance Prices Worldwide dio 403 en la investigación anterior. **Por tus reglas, no los uses para implicar que el producto es más barato.**
- **Efectivo frente a depósito en remesas a Colombia**: no encontré.
- **Colombianos en el exterior**: no encontré cifra citable.
- **Razones para no tener cuenta en Colombia**: no encontré.
- **QR en comercios de barrio y adopción de billeteras**: no encontré cifra.
- **Telegram en Colombia**: no encontré cifra confiable.
- **Adultos mayores y apps financieras**: no encontré cifra confiable.
- **Cuentas inactivas con definición**: el RIF no define "activo"; la cifra de "un tercio de las cuentas de ahorro no se usa" no se confirmó.
- **Páginas que no cargaron o no se pudieron leer:** PDF del Little Data Book 2025 (binario), presentación del RIF 2025 (solo título), boletín DANE ECV 2025 (binario), blog del PNUD (403), Infobip (403), FXC Intelligence (502), página de la Encuesta de Servicios de Pago Electrónicos 2025 del Banco de la República (redirigió a un control anti-bot), remittanceprices.worldbank.org (403 en la investigación previa).
- No leí `banrep.gov.co` para la cifra de remesas; la cifra viene de La República citando al Banco de la República.

## 9. Coherencia con lo que ya tenemos

- `belo-key-findings.md`: sin contradicciones. Mantener "más de 100 millones de llaves" como llaves registradas; ya hay 116 millones (oct-2026).
- `costos-corredores.md`: el 4,96 % sigue sin fecha del dato y sin separar efectivo frente a cuenta; no cambia.
- `docs/pitch/guion-pitch-para-grabar.md`: el B1 usa "42,9 % de los adultos en Colombia no tiene cuenta. Fuente: Global Findex 2025". Cambios mínimos recomendados (no los apliqué, es decisión tuya y del equipo): decir "según el Banco Mundial" y "personas de 15 años o más" o pasar al gancho 1; en la descripción de YouTube cambiar "adultos" por "personas de 15 años o más (encuesta 2024)".
