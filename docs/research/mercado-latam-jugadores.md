# Mercado LatAm: jugadores, transparencia de costo, países, regulación y huecos

Investigación del 27 de nov de 2026, hecha con búsquedas web (una sola pasada, sin leer a fondo cada proveedor).
Marcas: **[V]** página leída · **[S]** solo resultado/resumen de búsqueda (no abrí la página) · **[I]** inferencia.
Casi todo es [S]: las cifras de usuarios y volumen son autorreportadas por las empresas (comunicados, notas de prensa) salvo que se indique. No repite `costos-corredores.md` (tasas, dataset del Banco Mundial, comisiones publicadas).

## 1. Jugadores

### 1.1 Billeteras de stablecoins y dólares digitales

| Jugador | Origen / opera | Usuarios o volumen (autorreportado) | Rieles | Cómo gana | ¿Publica spread? | Propuesta |
|---|---|---|---|---|---|---|
| Belo | Argentina; 14 países (ver belo-key-findings) | +3 M usuarios [V, otro doc] | ACH, SEPA, Pix, CVU, Bre-B, redes cripto | Spread (sin comisión de compra/venta), tarjeta 1% internacional, retiros | No (spread no publicado) [V, otro doc] | Billetera de dólares digitales + agentes (MCP) |
| Lemon | Argentina; AR, PE, CO, BR | 2,5 M tarjetas Visa emitidas (iProUP) o 5 M usuarios (Forbes AR); cifras no coinciden [S] | Visa, redes cripto, CVU | Spread, comisión, intercambio de tarjeta [I] | Estimaciones de terceros contradictorias (ver 2) [S] | Billetera cripto + tarjeta Visa para pagar con USDC |
| Ripio | Argentina | Sin cifra 2026 hallada | CVU, redes cripto | Spread/comisión; lanzó USDar y WARS (stablecoin en pesos) [S]; market maker de Meli Dólar [S] | No verificado | Exchange/billetera, créditos cripto |
| Buenbit | Argentina; adquirida por Nexo (2025) [S] | Sin cifra | CVU | Spread/comisión; cripto-créditos | Terceros estiman 1,5% + 1% spread [S, poco fiable] | Cuenta cripto con crédito |
| Bitso | México; MX, BR, AR, CO | Bitso Business: ~82 B USD en 2025; ~15,6 B en México [S]; una nota de nov 2026 habla de +150 B anualizado, sin fuente primaria [S] | SPEI, Pix, CVU, redes cripto | Spread/comisión de exchange, B2B | Sí, por pares en app [I, no verificado] | Exchange líder + rampas B2B |
| Littio | Colombia | +1.000 M USD movilizados (may 2026) [S]; envía USD/EUR por WhatsApp (ago 2026) [S] | PSE, Nequi, Bre-B [S, otro doc] | Spread, tarjeta [I] | No hallado | Billetera multimoneda con tarjeta física |
| Wenia (Bancolombia/Cibest) | Colombia | +170.000 usuarios, cuadruplicó base en 2026 [S]; USDW emitida bajo regulación de Bermudas [S] | Dentro de Mi Bancolombia y Nequi | Spread; recompensas 6% en USDC (2025) [S] | No hallado | Dólar digital integrado en banca |
| Plenti | Colombia; planea Perú y Bolivia | +150.000 usuarios; respaldo de Tether [S] | Bre-B [S, otro doc] | Spread [I] | No hallado | Compra de dólares a tasa competitiva |
| ARQ (ex DolarApp) | México/Argentina; LatAm | +2 M clientes, +10 B USD anualizado; ronda 70 M (mar 2026, Sequoia, Founders Fund) [S] | Cuentas USD/EUR vía banco de EE. UU., SPEI y otros [S/I] | Spread/FX, tarjetas (incl. metálica) | Dice tasa cercana a la de referencia [I, no verificado] | Cuenta global multimoneda para consumidor de ingreso alto |
| Takenos | Argentina; 20 países LatAm | +500 mil usuarios, +500 M USD en pagos, token propio sobre Solana; +350 mil usuarios en Bolivia desde abr 2025 [S, nota local/comunicado] | Solana, rieles locales | Spread/comisión | No hallado | Cobro para freelancers y Bolivia |
| Airtm | EE. UU./LatAm | Sin cifras [S]; alianza BVNK (Stellar), crédito con Tala (may 2026) [S] | USDC/USDT, Stellar, Visa | Comisión/spread P2P | No hallado | Billetera USD vía P2P para mercados con restricciones |
| El Dorado | Venezuela/regional | "+1 M usuarios" (blog de Arbitrum, texto de la empresa) [S] | USDT/USDM, Arbitrum, +80 apps locales; AR, BO, BR, CO, PA, PE, VE | Spread P2P [I] | No hallado | Superapp P2P de USDT |
| Kontigo | Origen venezolano, registrada en EE. UU.; VE, CO, MX, BR | Sin cifras [S] | Circle, Coinbase, Stripe | No hallado | No hallado | Neobanco de stablecoins |
| Meru | LatAm | Sin cifras; lanzó Meru Business en 2026 [S] | Cuenta USD/EUR con IBAN EE. UU./Europa | No hallado | No hallado | Cuenta global para freelancers |
| Zinli, Tropykus | - | **No hallé nada** | - | - | - | - |

### 1.2 Cuentas globales y remesas fintech

| Jugador | Origen / opera | Cifras | Rieles | Cómo gana | ¿Publica? | Propuesta |
|---|---|---|---|---|---|---|
| Wise | Reino Unido; global | No buscado | Redes bancarias locales | Comisión visible (% del monto, mínimo en montos pequeños) sobre tasa media [V] | Sí, página de precios por moneda [V] | Referencia de transparencia |
| Global66 | Chile; CL, CO, MX, PE y más | 354.000 clientes registrados en Colombia al cierre de 2025; +850 M USD movidos en Colombia en 1S 2026 [S] | Transferencias bancarias locales | Comisión (~1% en Colombia según un comparador) + margen sobre tasa media [S, conflicto] | Dice "sin costos ocultos"; terceros ven margen [S] | Cuenta y envíos entre países, vigilada |
| Remitly | EE. UU.; global | Billetera de stablecoins con Circle y Bridge [S] | Bancarios, billeteras, efectivo, USDC | Comisión + margen en tasa [V, blog de Wise] | Muestra tasa y comisión; margen no explícito [V, blog competidor] | Remesas de EE. UU. a LatAm |
| Félix Pago | EE. UU./México; MX, GT, HN, SV, DO, CO, EC | Serie B 200 M USD; +5.000 M USD acumulados; CO es el corredor de más rápido crecimiento [S] | WhatsApp, USDC, alianzas con Mercado Pago y Nu México [S] | Spread/comisión [I] | No hallado | Remesas por chat |
| Western Union | EE. UU. | USDPT (stablecoin en Solana, Anchorage) mayo 2026 [S, sin verificar]; alianza con Yape en Perú [S] | Efectivo, cuentas, Yape | Comisión + margen | Calculadora | Red de pago en efectivo y banco |
| Revolut | Reino Unido; entra a México como banco | +10,5 B USD acumulados en pagos con stablecoins a dic 2025 [S] | SPEI [I] | Planes, FX | No hallado | Cuenta multimoneda |
| Nu (México) | Brasil; BR, MX, CO | Licencia bancaria en México [S]; **no hallé** stablecoin de Nu Global | Pix, SPEI | Intercambio, crédito | - | Banco digital local |
| Mercado Pago | Argentina; AR, BR, MX, CL... | Meli Dólar (stablecoin USD): Brasil ago 2024, Chile abr 2025; Argentina "en exploración"; Brasil-only para comprar [S]; México no hallado | Pix, CVU | Sin comisión de compra/venta en Brasil [S] | Sin comisión declarada | Dólar digital dentro del ecosistema |
| Yape (BCP) | Perú | 17 M usuarios (BCRP, feb 2025); envía a Mercado Pago Argentina (abr 2026) [S] | Yape/Plin | - | - | Pagos locales, ya cruza fronteras |
| PayPal/Payoneer, Deel, Ontop | - | **No investigados** | - | - | - | - |

### 1.3 Infraestructura B2B

| Jugador | Cifras y alcance | Notas |
|---|---|---|
| Bridge (Stripe) | Adquirida por Stripe (anunciada oct 2024) [S]; alianza con Visa para LatAm [S]; pareja con Remitly [S] | Cobra hasta ~1% en FX según un competidor [S, sin verificar]; suele combinarse con un especialista regional [S] |
| Conduit | TPV anualizado 10 B USD (ene 2025) [S, TechCrunch]; ~10 pb (competidor, no verificado) | Profundidad en BR, MX, CO, AR [S, guía de un competidor] |
| Koywe | Activa en CL, MX, CO, PE; ronda de 7,5 M USD (nov 2025) [S, fuentes discrepan en el total]; B2B a Asia en 2027 [S] | API de pagos, facturación y tesorería |
| Kira | Semilla de 6,7 M USD (ago 2025) liderada por Blockchange; foco Sudamérica [S] | API fintech con IA |
| Bitso Business | ~82 B USD en 2025; +1.900 clientes institucionales [S] | Lidera por volumen regional |
| Mural, Manteca | Mural: pagos y nómina globales [S]; **Manteca: no hallé nada** | - |
| Contexto | 324 B USD en stablecoins en LatAm en 2025, +89% (resumen en LinkedIn de un informe de pago, sin verificar) [S] | - |

## 2. Cómo muestra cada uno el costo (corazón del proyecto)

| Jugador | Tasa vs. referencia | Comisión y spread separados | Monto final antes de confirmar | Compara con otros | Evidencia |
|---|---|---|---|---|---|
| Wise | Siempre tasa media, sin margen; permite fijar la tasa en algunas monedas | Solo comisión (porcentaje, con mínimo) | Sí; en Swift muestra comisión total y hora de llegada | Sí (páginas "compare" con competidores) | [V] help.wise.com y [S] pricing; todo declarado por Wise |
| Remitly | Muestra su tasa, no cuánto se aleja de la media | Comisión fija visible; margen incluido | Sí ("ves la tasa exacta") | No | [V] blog de Wise (competidor), [S] páginas Remitly Business |
| Global66 | Dice sin margen; terceros dicen que sí hay | Comisión (~1% CO) | Calculadora, sí [S] | Sí, blog propio contra otros | [S] |
| Belo, Lemon, Buenbit, Ripio | No muestran referencia; spread implícito | "Sin comisión" + spread no publicado | Sí al cotizar | No | [S]; estimaciones de terceros van de +0,5% a +2% sobre el MEP y se contradicen entre sí |
| Mercado Pago (Meli Dólar) | Sin comisión declarada | - | - | No | [S] |
| Bitso, Wenia, Littio, Plenti, ARQ | No verificado | No verificado | No verificado | No | No cargué las páginas |

Conclusiones:
- Wise es el más transparente en el modelo (tasa media más comisión visible), pero no cubre la ruta con stablecoins ni muchos corredores LatAm↔LatAm [I].
- El costo se esconde en el spread en las billeteras de stablecoins ("sin comisión") y en Remitly/Global66 según terceros. Los números de terceros no coinciden entre sí, lo que en sí prueba el hueco [I].
- En Argentina, Wise publica una guía para comprar USDT y explica que el spread "puede no anunciarse como comisión" [S].
- Lo que no hallé: capturas de pantalla ni reseñas de usuarios sobre cómo se ve el costo en cada app (App Store, Reddit y redes no se pueden leer).

## 3. Panorama por país

| País | Dólar, entrada y salida | Pagos instantáneos | Remesas y adopción |
|---|---|---|---|
| Argentina | Levantaron el cepo a personas en abr 2025; los reportes de jul-ago 2026 hablan de un nuevo esquema de flotación con bandas y restricciones remanentes (CNV sobre dólar MEP/CCL). Fechas y cifras contradictorias entre fuentes [S]. Blue 1.445 vs mayorista 1.468 a fines de jul 2026 [S] | Transferencias con CVU | Mayor uso de stablecoins per cápita: Lemon reporta 12,4% de la población como activos mensuales [S, propio] |
| Brasil | BCB: Res. 519-521 (nov 2025) crean SPSAV y tratan pagos o transferencias internacionales con cripto como operaciones de cambio [S]. IOF 3,5% propuesto; Receita (COSIT 218/2026, 6 nov 2026) dice que no aplica a trading aislado en el exterior [S] | Pix: 79,8 mil M de operaciones en 2025, +170 M de usuarios [S] | Stablecoins ≈80% del volumen cripto declarado [S] |
| México | Peso flotante. Banxico mantiene restricción a bancos y fintech para ofrecer cripto directo (desde 2021) [S, CriptoNoticias]; nunca autorizó stablecoin en pesos [S] | SPEI | Remesas cayeron: el BID proyectó -4,5% en 2025; Banxico dio -5,5% en 9 meses [S]. ~47% de remesas EE. UU.-México vía stablecoins en 2024 (Chainalysis vía prensa) [S, dudoso] |
| Colombia | Peso flotante, sin controles cambiarios graves [I] | Bre-B: 116 M de llaves, +36 M de usuarios, ~5 M ops/día (mayo 2026) [S] | Corredor de más rápido crecimiento de Félix Pago [S]; DIAN exige reporte desde 2026 (Res. 240 de 2025) [S] |
| Perú | Sol estable [I] | Yape (17 M de usuarios) y Plin; Yape envía a Mercado Pago AR [S] | Remesas 5.368 M USD en 2025, 1,6% del PIB [S, BCRP] |
| Chile | Peso flotante [I] | TEF 24/7: 1.800 M en 2025 [S] | Remesas salientes 2.270 M USD en 2025 [S, vía Wise] |
| Venezuela | Brecha oficial vs paralelo bajó de 50% (ene) a ~15% (nov 2026); bolívar -67% en 10 meses [S, La Patilla]; Binance P2P USDT-VES es la referencia del paralelo [S] | Sin dato | Uso alto de USDT; envíos bancarios desde Belo "bajo análisis legal" [V, otro doc] |
| Bolivia | Oficial 6,86/6,96 vs USDT ~9,4 (+35% a +40% en jul 2026) [S]. BCB permitió operaciones con cripto (Res. 084/2024) y evalúa marco para USDT (jul 2026, propuesta) [S] | Sin dato | Takenos +350 mil usuarios; Plenti expande a Bolivia [S]. Escasez de dólares |

Regional: remesas a ALC 173,7 mil M USD en 2025, +7,3% (BID) [S]. Costo medio global 6,49% en T1 2025 (Banco Mundial vía prensa) [S]; no hallé cifra LAC.

## 4. Regulación que condiciona el producto

| País | Qué hay | Estado |
|---|---|---|
| Brasil | Res. BCB 519/520/521 (10 nov 2025): licencias SPSAV y cripto como cambio. Vigencia: fuentes dan 2 feb 2026, otra mayo 2026 y un voto CMN 7/2026 menciona posponer a 2027 | **Sin resolver**: verificar en normativos.bcb.gov.br [S] |
| Argentina | PSAV registrados ante la CNV; RG 1139/2026 (obligaciones PSAV, contenido no hallado); CNV suspendió ARGt de Belo (ver belo-key-findings) | Activo [S] |
| México | Ley Fintech 2018 permite activos virtuales, Banxico los restringe en bancos/fintech | Restrictivo [S] |
| Chile | Ley Fintec 21.521, NCG 502 (registro), NCG 559 (feb 2026); CMF canceló inscripciones en jun 2026, entre ellas Plusspay y otras 16 [S] | Activo |
| Colombia | Sin norma: proyecto de ley del Gobierno listo, proyecto 510/2025 de PSAV; Belo opera sin licencia [S, otro doc] | Vacío regulatorio |
| Perú | Sin licencia cripto; UIF/SBS aplica prevención de lavado a PSAV (Res. SBS 02648-2024); regla de viaje con fecha discutida [S] | Parcial |
| Bolivia | Res. BCB 084/2024 permite cripto [S] | Abierto, propuestas en curso |
| EE. UU. (remesas) | Regla de remesas de la CFPB: tasa exacta, comisiones y monto estimado al recibir; circular 2024-02 apunta a "gratis" que esconden costo de conversión [S] | Vigente |
| UE | Reglamento 2019/518: mostrar el cargo de conversión como margen sobre la tasa de referencia del BCE, antes del pago [S] | Vigente |
| LatAm, transparencia de precios en remesas | **No hallé** una regla equivalente a la de EE. UU./UE. Falta verificarlo país por país | - |

## 5. Huecos (los que ninguno o casi ninguno cubre) [I, derivado de lo anterior]

1. Desglose por tramo de una ruta (pesos, dólar digital, red, rampa de salida), con costo y tiempo de cada tramo. Nadie lo muestra; las billeteras ocultan el spread.
2. Comparación LatAm↔LatAm. Wise, Remitly y Félix Pago se centran en salidas desde EE. UU./UE; Global66 y Yape son lo más cercano.
3. Mostrar el spread frente a una tasa de referencia (MEP, P2P, tasa media) en lenguaje simple. Hoy solo lo hace Wise.
4. Estimación de tiempo realista y de probabilidad de rechazo o bloqueo (KYC, límites, red). No hallé a nadie que la muestre.
5. Recomendación de cuándo convertir o enviar (brecha cambiaria, comisiones de red, ventana horaria).
6. Venezuela y Bolivia: corredores con brecha grande donde la comparación entre vías es más valiosa y más riesgosa legalmente.

## No encontrado o sin verificar

- Páginas de precios de Bitso, Lemon, Buenbit, Ripio, Littio, Wenia, Plenti, ARQ, Takenos: no las abrí.
- Zinli, Tropykus, Manteca, PayPal, Payoneer, Deel, Ontop, Nu Global (stablecoin).
- Capturas y reseñas de usuarios (tiendas de apps, Reddit, redes: no accesibles).
- Estado vigente del cepo argentino y de la vigencia de las resoluciones brasileñas.
- Remesas como % del PIB por país (salvo Perú); costo LAC del Banco Mundial.
- Fechas de varias notas de prensa venían inconsistentes; todo [S] debe contrastarse antes de citarlo en el pitch.

## Fuentes principales

- Wise (precios): https://www.wise.com/help/articles/2522717/fees-for-sending-money · https://wise.com/us/blog/remitly-one
- Bitso Business: https://www.pymnts.com/cryptocurrency/2025/bitso-business-tpv-signals-global-shift-stablecoins/
- ARQ: https://www.forbesargentina.com/negocios/dolarapp-levanta-us-70-millones-cambia-nombre-seguir-desafiando-bancos-n87139 · https://www.bloomberg.com/news/articles/2026-03-03/sequoia-founders-fund-back-70-million-raise-for-latam-s-arq
- Félix Pago: https://www.portafolio.co/emprendimiento/la-fintech-de-remesas-felix-pago-levanta-us-200-millones-colombia-es-su-corredor-de-mas-rapido-crecimiento-501625
- Global66: https://www.larepublica.co/finanzas/quien-es-quien-en-las-comisiones-de-plataformas-para-comprar-dolares-4402134 · https://moneytransfers.com/es/empresas/global66-opiniones
- Lemon/iProUP: https://www.iproup.com/economia-digital/70560-argentinos-ahorro-vacaciones-de-invierno-gracias-al-dolar-cripto-stablecoins-agosto-2026
- Wenia/Littio/Plenti: https://www.valoraanalitik.com/?p=623387 · https://www.larepublica.co/finanzas/littio-permitira-enviar-dolares-y-euros-digitales-entre-usuarios-por-whatsapp-4451049 · https://www.portafolio.co/tecnologia/plenti-capta-us-3-millones-con-tether-y-acelera-su-expansion-regional-hacia-peru-y-bolivia-503608
- Takenos/El Dorado/Meru: https://www.criptonoticias.com/comunidad/adopcion/fintech-argentina-bolivia-sucursal-stablecoins/ · https://blog.arbitrum.io/el-dorados-stablecoin-powered-superapp-is-driving-tether-adoption-on-arbitrum-in-latam/ · https://www.latamfintech.co/articles/meru-la-solucion-para-freelancers-en-latam-que-permite-ahorrar-recibir-pagos-y-gastar-globalmente
- B2B: https://techcrunch.com/2025/01/31/stablecoins-are-finding-product-market-fit-in-emerging-markets · https://latamlist.com/kira-raises-6-7m-seed-round-led-by-blockchange-venture-capital/
- Mercado Pago: https://thepaypers.com/crypto-web3-and-cbdc/news/mercado-pago-launches-dollar-backed-stablecoin-in-brazil
- Remesas ALC: https://www.iadb.org/es/blog/migracion/las-remesas-hacia-america-latina-y-el-caribe-se-moderan-tras-el-fuerte-aumento-de-2025
- Brasil: https://agenciabrasil.ebc.com.br/economia/noticia/2025-11/banco-central-estabelece-regras-para-o-mercado-de-criptoativos · https://normativos.bcb.gov.br/Votos/CMN/20267/Voto_do_CMN_7_2026.pdf · https://www.bcb.gov.br/content/estabilidadefinanceira/pix/relatorio_de_gestao_pix/relatorio_gestao_pix_2026.pdf
- Colombia: https://banrep.gov.co/es/noticias/seis-meses-bre-b-acumula-34-millones-usuarios · https://www.valoraanalitik.com/?p=557383
- Bolivia/Venezuela: https://www.criptonoticias.com/mercados/usdt-35-dolar-bolivia-stablecoin-criptomonedas/ · https://lapatilla.com/2026/11/17/venezuela-destina-a-sostener-su-moneda-los-12-000-millones-de-la-venta-tutelada-de-petroleo/
- CFPB/UE: https://www.consumerfinance.gov/compliance/circulars/consumer-financial-protection-circular-2024-02/ · https://www.cliffordchance.com/content/dam/cliffordchance/briefings/2019/07/eu-crossborder-payments-price-equality-and-fx-transparency.pdf
- Perú: https://forbes.pe/economia-y-finanzas/2026-02-27/bcrp-las-remesas-del-exterior-crecieron-117-en-2025/ · https://cms.law/en/int/expert-guides/cms-expert-guide-to-crypto-regulation/peru
- Chile: https://cms.law/en/int/expert-guides/cms-expert-guide-to-crypto-regulation/chile
