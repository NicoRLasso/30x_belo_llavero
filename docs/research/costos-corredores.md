# Costos y fuentes de datos por corredor (LatAm)

Investigado el 27 de noviembre de 2026. Marcas: **[V]** página leída o endpoint probado · **[S]** solo resultado de búsqueda · **[I]** inferencia. Muchas páginas de proveedores devolvieron 403 (ver "No encontrado").

## 1. Fuentes de tasas (todas probadas hoy salvo indicación)

| Fuente | Endpoint | Cubre | Llave / límite | Oficial o mercado | Condiciones |
|---|---|---|---|---|---|
| open.er-api.com [V] | `https://open.er-api.com/v6/latest/USD` | Las 10 monedas pedidas, con BOB y VES | Sin llave; 1 actualización cada 24 h; 429 si se abusa (bloqueo 20 min) | Referencia agregada. VES = 926,36, igual al BCV oficial | Exige enlace "Rates By Exchange Rate API"; se puede cachear; no se puede redistribuir. https://www.exchangerate-api.com/docs/free |
| Frankfurter [V] | `https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,BRL,MXN` | 219 monedas + USDT/USDC según su sitio; en la prueba solo pedí EUR, BRL, MXN | Sin llave, sin cuotas (hay limitación anti-abuso) | Mezcla de 112 bancos centrales | Gratis, uso comercial permitido. https://www.frankfurter.dev/ |
| datos.gov.co TRM [V] | `https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=2&$order=vigenciadesde DESC` | Solo COP/USD | Sin llave (Socrata) | Oficial (Superfinanciera) | Datos abiertos |
| CoinGecko [V] | `https://api.coingecko.com/api/v3/simple/price?ids=tether,usd-coin&vs_currencies=usd,cop,ars,brl,mxn,pen,clp,eur` | USDT/USDC contra 8 monedas; no probé BOB ni VES | Sin llave en la prueba; límite no verificado | Mercado cripto | No leí los términos |
| DolarApi AR [V] | `https://dolarapi.com/v1/dolares` | Argentina: oficial, blue, bolsa, CCL, mayorista, cripto, tarjeta | Sin llave; límites no publicados | Oficial y mercado, separados | MIT (https://dolarapi.com/docs) |
| DolarApi VE [V] | `https://ve.dolarapi.com/v1/dolares` | Venezuela: oficial (BCV) y paralelo | Sin llave | Ambos | Igual |
| DolarApi BO [V] | `https://bo.dolarapi.com/v1/dolares` | Bolivia: oficial y Binance | Sin llave | Ambos | Igual |
| CriptoYa [V] | `https://criptoya.com/api/usdt/ars/100` | 38 exchanges, **incluye `belo`** (ask/bid) | Sin llave | Mercado | No leí los términos |

DolarApi también lista Chile, Uruguay, México, Brasil y Colombia [V, docs]. No probé esos subdominios.

**Valores de hoy (para validar la demo)**

| Par | Valor | Fuente |
|---|---|---|
| USD→COP | TRM 3.630,89 (vigente 26-nov); er-api 3.577,08; USDT en CoinGecko 3.492,7 | [V] datos.gov.co, er-api, CoinGecko |
| USD→ARS | oficial 1.575/1.625; mayorista 1.596/1.605; blue 1.675/1.695; CCL 1.748/1.751; cripto 1.729/1.750 | [V] DolarApi |
| USDT→ARS (Belo) | ask 1.755, bid 1.735; spread compra-venta implícito ≈1,15% | [V] CriptoYa, cálculo propio |
| USD→VES | oficial 926,36; paralelo 1.083,84 (brecha ≈17%) | [V] ve.dolarapi.com |
| USD→BOB | oficial 11,85; Binance 12,00/12,04 | [V] bo.dolarapi.com |
| USD→BRL | er-api 5,767; Frankfurter 5,498; CoinGecko USDT 5,52 | [V] |

Alertas:
- er-api da BRL 5,77 y las otras dos fuentes 5,50-5,52 (≈4,5% de diferencia). Sirve para mostrar que "la tasa de referencia" depende de la fuente; hay que citarla en pantalla.
- En COP, USDT en CoinGecko (3.493) queda ≈3,8% por debajo de la TRM (3.631). Puede ser un desfase de datos. No lo investigué.
- Frankfurter solo se probó con USD, EUR, BRL y MXN. Para BOB y VES usar er-api o DolarApi. [I]

## 2. Costos por corredor (cifras concretas escasas)

Dataset Banco Mundial Remittance Prices Worldwide:
- Se descarga en Excel desde la pestaña "Data download" de https://remittanceprices.worldbank.org, 2011 hasta Q1 2025 según la página en caché [S].
- Se cita como "The World Bank, Remittance Prices Worldwide" [S].
- **Las páginas del sitio devolvieron 403 y el PDF del informe también**, así que no pude leer la licencia, el trimestre más reciente ni la lista de corredores.
- La API pública del Banco Mundial sí responde (`https://api.worldbank.org/v2/country/COL/indicator/SI.RMT.COST.IB.ZS?format=json`, lastupdated 2026-11-11) [V]. Solo da promedios por país con último dato de **2023**, y no coinciden con las cifras por corredor de abajo. No sirve para corredores.

| Corredor | Costo total | Fuente y calidad |
|---|---|---|
| EE. UU.→Colombia (US$200) | **4,96%** (≈US$10 de cada US$200); fecha del dato no indicada | Portafolio, 19-nov-2026, citando al Banco Mundial [V, secundaria]: https://www.portafolio.co/tecnologia/colombia-recibe-mas-de-us-1-000-millones-al-mes-en-remesas-pero-enviarlas-todavia-cuesta-casi-506694 |
| EE. UU.→Colombia (US$500, abril 2026) | Wise ≈1,0-1,2%; Remitly→Nequi ≈1,0-1,6% [I del sitio]; Western Union comisión 1,6-3% más margen; transferencia bancaria 7-13% | Comparador cuantomecuesta.com, "indicativo" [V, tercero]: https://cuantomecuesta.com/us/enviar-dinero-colombia/ |
| EE. UU.→Colombia, Western Union (US$1.000, en línea) | Comisión desde US$0 (billetera, banco) hasta US$33,99 (tarjeta de crédito); no incluye margen cambiario | Blog de Wise, revisado 23-nov-2026 [V, parcial por ser competidor]: https://wise.com/co/blog/tarifas-giros-internacionales-western-union-colombia |
| España→Colombia (€1.000) | Western Union: efectivo €4,90, banco/billetera €0 el primer envío; margen 0-6% (cifra general, no de Colombia) | Mismo blog de Wise [V] |
| Promedio EE. UU.→LatAm | 3,89% (enero 2024); México 3,68% | Inter-American Dialogue [S] |
| Promedio a LatAm | 5,8% en 2023 | Mastercard, citando al Banco Mundial [S]; **contradice** la cifra del Diálogo |
| Promedio global | 6,5% en 2025 | FXC Intelligence [S] |

**No encontré cifra reciente y citable** para EE. UU.→México, Argentina→Venezuela, Colombia→Venezuela, Brasil→Perú ni Chile→Venezuela. Sí hay datos de Venezuela en otros apartados:
- Tasa oficial frente a paralela (sección 1).
- Pago ASAP conecta Bre-B con Pago Móvil, sin tarifas publicadas [S].
- Global66 tiene una página COP→VES sin la comisión visible [S].

## 3. Costos publicados por proveedor

| Proveedor | Dato | Estado y URL |
|---|---|---|
| Payoneer | Recibir por cuenta local en moneda local: gratis. Cobro por ACH desde pagador de EE. UU.: 1%. Retiro a banco local en moneda local: US$1,50. Retiro a banco con conversión: 1,2%-4%. Entre saldos: 0,50% | [V] https://www.payoneer.com/pricing/ |
| Littio | Retiro a banco colombiano: 0 (≥20.000 COPm). A banco de EE. UU.: 2,99 USDc. A banco europeo: 2,99 EURc. A banco mexicano: 3 MXNb. A wallet USDC: 1%. A tercero en Colombia: 2 USDc. Tarjeta: 0 en su moneda, 2% en otra moneda | [V] https://intercom.help/littio/es/articles/6443593-cuales-son-las-comisiones-por-retirar-o-transferir-desde-mi-cuenta-littio (tarjeta [S]) |
| Littio, spread USDC→COP | Antes 70 COP bajo spot (25 COP para quien recargó por ACH o blockchain en 30 días); desde 4-sep-2026 bajó unos 50 COP (nuevo margen **calculado** ≈20 COP, ≈0,6%); ACH o IBAN entrante: 2,99 fijos | [V] https://www.larepublica.co/finanzas/littio-ajusto-su-tasa-de-conversion-para-ofrecer-hasta-50-por-cada-dolar-digital-4485267 |
| Wise | Comisión variable 0,3%-3% según ruta, tasa media de mercado [S de blog de Wise]; en el flujo de envío se ve el costo exacto | [S] https://wise.com/co/blog/tarifas-giros-internacionales-western-union-colombia. La página de precios de Wise no dio cifras por país |
| Western Union | Ver sección 2 (tabla para EE. UU.→Colombia y España→Colombia) | [V] vía Wise |
| Remitly | Ejemplo Colombia: US$0-3,99 más margen ≈1% (Nequi), US$3,99 (banco). México: comisiones de US$3,99 bajo US$500 según una reseña de Wise, sin fecha | [S] sitio de Remitly no cargó; cuantomecuesta.com [V] |
| PayPal / Xoom | Xoom a Colombia desde saldo PayPal: sin comisión desde el 20-feb-2026. PayPal: conversión de moneda con cargo, 4% **no confirmado** para Colombia/Argentina. Retiro a banco sin conversión: gratis | [S] https://partner.xoom.com/legal/past-policy-updates; página de PayPal dio 403 |
| Global66 | Sin comisión inicial; gana con el margen cambiario. Costos fijos o variables de pago local en algunos países. Doble conversión si la moneda no es USD ni EUR. Entre usuarios en la misma moneda es gratis. Tope 30.000 USD/mes | [S] https://moneytransfers.com/es/empresas/global66-opiniones y blog de Global66; **sin tabla de tarifas** |
| ARQ (antes DolarApp) | Dice convertir a tasa interbancaria sin spread; 3 USDc por enviar o recibir desde EE. UU. según su blog; 0,2% de conversión en acciones y ETF desde el 20-jul-2026 | [S] https://www.arqfinance.com/ (fuente de la propia empresa) |
| Bitso | Depósitos bancarios locales gratis; trading 0,3% maker / 0,36% taker en BTC/USDC; spread de conversión **no publicado** | [S] fuentes de terceros; sin tarifa oficial |
| Airtm | Sin tarifario oficial encontrado; US$4,99 por retiro en una página de terceros, sin país | [S] |
| Belo | Ver sección 4 | |
| SWIFT entrante, México | BBVA: US$30 + IVA por recibir según prensa (Cronista); su página personal dice 0 desde la app. Contradictorio | [S] https://www.bbva.mx/personas/servicios-digitales/transferencias-internacionales.html |
| SWIFT entrante, Colombia | Bancolombia: dice no cobrar por recibir, pero los bancos intermediarios descuentan; tarifa de "respuesta de pagos SWIFT" US$1,3 por mensaje más mensualidad US$37,45 desde 2-ene-2026 (aplicación a recepción no confirmada). Davivienda ≈US$20 + IVA por recibir [S]. Enviar desde Bancolombia: US$12-29 | [S] https://www.bancolombia.com/personas/tarifario/servicios-transaccionales |
| SWIFT entrante, Perú | BBVA Perú: cargo del corresponsal de US$40 descontado del monto, sin confirmar si es para recepción | [S] https://www.bbva.pe/empresas/productos/comercio-internacional/transferencias-al-exterior/transferencias-del-exterior.html |
| SWIFT entrante, Argentina | **No encontré nada** | |
| Transferencia bancaria desde EE. UU. | US$25-45 de salida + US$10-20 del banco receptor | [V] cuantomecuesta.com (abril 2026) |

## 4. Costos de Belo

| Concepto | Dato | Fuente |
|---|---|---|
| Compra y venta, conversión | **Spread no publicado.** Las páginas dicen que se ve antes de confirmar y que no hay costos ocultos | [V] https://www.belo.app/en-us/pe, `/co` |
| Spread observado (ARS) | Compra 1.755 y venta 1.735 por USDT, ≈1,15% entre puntas, a las ~20:24 UTC | [V] CriptoYa |
| Recibir por ACH, SEPA o Pix | Sin tarifa publicada. Más del 95% llega en 24 h, más del 50% en menos de 20 s; SWIFT hasta 3 días hábiles | [V] https://www.belo.app/en-us/br |
| Envío entre usuarios (`$belotag`) | Gratis | [V] `/co` |
| Retiro cripto, red por red | USDT: 1 en Tron, Solana, Polygon, BNB Chain, Optimism, Arbitrum, Plasma, Avalanche; 1,7 en Ethereum. USDC: 1 en Solana, Base, Polygon, BNB, Optimism, Arbitrum, Avalanche; 2 en Ethereum. Mínimos: 10 en Tron, Solana, Base; 20 en Ethereum | [V] https://help.belo.app/en/articles/5215371-minimums-and-fees-for-cryptocurrency-transfers. La búsqueda lo devolvió, pero la lectura directa dio 403; la tabla salió de la versión en español: https://intercom.help/belo/es/articles/5215371-minimos-y-comisiones-de-transferencias-de-criptomonedas |
| Tarjeta virtual | Sin costo de emisión ni mantenimiento; 1% en compras internacionales; saldo mínimo 25 USDT; emitida en Puerto Rico | [V] https://intercom.help/belo/es/articles/13687748-como-funciona-la-tarjeta-global-lux |
| Retiro a banco local | **No encontré tarifa.** La página `/apis` muestra retiros a banco, Pix o wallet y no lista comisiones | [V] https://www.belo.app/en-us/apis |

Para la demo: el spread de Belo va como valor ilustrativo marcado como tal. Como referencia, ≈1,15% entre puntas en ARS (CriptoYa) y el spread de Littio (≈0,6%).

## 5. Redes de stablecoins (comisión de enviar USDT/USDC)

| Red | Dato medido hoy | Comisión estimada [I] | Tiempo [I, sin fuente leída] | API gratuita |
|---|---|---|---|---|
| Tron | Energía 100 sun, comisión de ancho de banda 1000 sun [V]; TRX US$0,30 [V] | ≈6,5 TRX ≈ US$1,95 si se quema energía (~65.000 energía); ≈US$3,9 si el receptor no tenía USDT. CriptoNoticias midió US$2,24 [S] | ~1 min | `https://api.trongrid.io/wallet/getchainparameters` [V] |
| Ethereum | Gas 0,081 gwei [V]; ETH US$1.665 [V] | ≈US$0,01 (65.000 gas) | ~13 min (finalidad) | `https://api.etherscan.io/v2/api?chainid=1&module=gastracker&action=gasoracle` [V]; sin llave, 1 petición cada 5 s |
| Polygon | maxFee estándar ≈417 gwei [V]; POL US$0,078 [V] | ≈US$0,002 | segundos | `https://gasstation.polygon.technology/v2` [V] |
| Solana | RPC público alcanzable, pero devolvió una página, no JSON | Tarifa base 5.000 lamports ≈US$0,0004 a SOL=US$72 [V precio]; ≈US$0,15 si el receptor necesita cuenta de token (renta ≈0,002 SOL) [I] | ~1 min | RPC público `api.mainnet-beta.solana.com` (método `getRecentPrioritizationFees`); no probé el POST |
| Base | `mainnet.base.org` devolvió 405 al GET; no medí | No medí | ~2 s por bloque | RPC público; no probado |

Cálculos de comisión son inferencia mía (gas × precio). Los tiempos son conocimiento general, no leídos hoy. En la demo conviene mostrar la comisión fija que cobra Belo (1 USDT) como "costo del retiro" y la red real como dato de contexto.

## 6. Corredores donde opera Belo

Países en `/apis`: EE. UU., México, Colombia, Venezuela, Perú, Bolivia, Brasil, Uruguay, Chile, Argentina, Europa, China y "30 más" [V] https://www.belo.app/en-us/apis

| País | Entrada | Salida | Fuente |
|---|---|---|---|
| EE. UU., Europa | ACH, SEPA (recibir) | no aplica | [V] `/pe`, `/co` |
| Brasil | Pix recibir; escanear QR Pix en BR, PE, BO | Retiro no descrito | [V] `/br` |
| Argentina | CVU y alias para cobros | Retiro a banco argentino (ejemplo en `/apis`) | [V] `/apis`; `/ar` sin detalle |
| Colombia | Transferencias locales | Bre-B (de la investigación previa) | [V] `/apis`; ver `belo-key-findings.md` |
| Perú | Transferencias locales (cobros) | **No se describe retiro a banco peruano** | [V] `/pe` |
| Bolivia | Link de pago desde banco boliviano, vale 24 h | **No se describe retiro** | [V] `/bo` |
| Venezuela | Página `/ve` dio 404; la web de Colombia anuncia envíos a bancos venezolanos, que Rager llamó "bajo análisis legal" | | [V] `/co`; ver `belo-key-findings.md` |
| 50+ países | "Envíos en moneda local del receptor" | | [V] `/pe` |

Belo declara operar desde el exterior y no ser entidad regulada en Perú ni Bolivia [V]. Rutas con respaldo publicado para la demo: EE. UU.→Colombia o Argentina por ACH, Europa→Argentina por SEPA, Brasil Pix→Perú o Argentina, y Colombia→Venezuela con una nota de riesgo legal.

## 7. Proyectos parecidos

- Monito es un comparador que no transfiere dinero; sus listas son más cortas en rutas poco comunes, sus tasas a veces difieren de las reales y depende de que los proveedores actualicen precios [S]. https://www.monito.com
- **No encontré** nada sobre comparadores con rutas de stablecoins, desglose por tramo o corredores LatAm↔LatAm. Que no aparezca en una búsqueda no prueba que no exista. [I]
- Comparadores locales vistos: cuantomecuesta.com y comparalatam.com, ambos con tablas por proveedor, ninguno con ruta por tramos [S/V].
- No probé Wise Compare ni el comparador de Remitly (no cargaron o no los busqué).

## No encontrado

- Páginas con 403: remittanceprices.worldbank.org (todas), help.belo.app, Belo `/ve`, PayPal, belo.app `/ve`. Wise `/pricing` no listó tarifas.
- Cifras recientes y citables por corredor para EE. UU.→México, Argentina→Venezuela, Colombia→Venezuela, Brasil→Perú y Chile→Venezuela.
- Spread de Belo, comisión de retiro a banco local, comisión de ACH/SEPA/Pix.
- Tarifa SWIFT entrante en Argentina; confirmación de la de Perú.
- Tiempos de red leídos de una fuente; Base y Solana sin medir.
- Licencia de CoinGecko y CriptoYa, límites de DolarApi.
