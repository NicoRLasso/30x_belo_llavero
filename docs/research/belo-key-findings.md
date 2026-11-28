# Belo y hackathon 30X — hallazgos clave

Investigación del 27 de noviembre de 2026 (día del kickoff), hecha con 5 agentes de búsqueda web.
Marcas: **[V]** página leída · **[S]** solo resultado de búsqueda · **[I]** inferencia.

## 1. El hackathon

- Kickoff 27 nov, entrega 29 nov, Demo Day 30 nov y 1 dic, ganadores 2 dic. [V]
- Online para toda LatAm; hubs presenciales en Bogotá, Lima y Caracas. Organizan 30X y Makers. [V]
- Reglas: el proyecto empieza después del kickoff, herramientas de IA permitidas, repo público durante la revisión. [V]
- Reto, criterios y premios se revelan en el kickoff; no hay nada publicado. [V]
- Los ganadores pasan a evaluación para implementarse con la empresa. [V]
- 30X es una escuela de negocios para ejecutivos y fundadores (cofundador: Andrés Bilbao, de Rappi). [V]
- Precedente, "GTM Hackathon LATAM" (mayo, Bogotá y CDMX): 48 h, 25 empresas con retos, jurado de las propias empresas, bolsa de 200 USD por empresa. [S]
- Jurado probable: pesa más el encaje con el problema, la demo funcionando y la viabilidad que la profundidad técnica. [I]
- Lovable (partner) probablemente da créditos; no hay evidencia de que sea obligatorio. [I]

## 2. Belo, la empresa

- Billetera de stablecoins fundada en 2021 en Buenos Aires. CEO Manuel Beaudroit; cofundador Edwin Rager. [V]
- Más de 3 millones de usuarios, 14 países; dice ser rentable. [V]
- Serie A de 14 M USD liderada por Tether (abril de 2026). [S]
- Colombia: lanzamiento en mayo de 2026, meta de 1 millón de usuarios en el año. Opera desde el exterior, sin licencia colombiana. [V]
- Prioridad declarada (Rager, junio de 2026): "la activación de usuarios más que las descargas"; ~10% de crecimiento semanal, ~1.500 descargas por semana. [V]
- Hoja de ruta mencionada: crédito y tarjetas corporativas, acciones de EE. UU. [V]

## 3. Producto en Colombia [V]

- Compra, venta y conversión de USDT, USDC, COLt, BTC, ETH y SOL.
- Recibir por ACH (EE. UU.), SEPA (Europa) y Pix (Brasil).
- Tarjeta virtual en dólares, transferencias con `$belotag`, pagos con llaves Bre-B.
- Envíos a bancos de Venezuela (la web lo anuncia; Rager lo describió como "bajo análisis legal").
- Rendimiento: ~3-4% en USDT/USDC; en pesos se citan 8,5% y 10-11% según la fuente.
- Comisiones: compra y venta sin comisión con spread no publicado; tarjeta 1% internacional; retiros 1 USDT (Tron, Solana) o 1,7 (Ethereum).

## 4. Superficie para desarrolladores

- **Agentic Banking sobre MCP** (octubre de 2026): `belo.app/en-us/agentic`. Herramientas: inicio de sesión con Belo, saldos, rendimientos, actividad, cotización de cambio, rampa fiat/cripto, tarjeta (emitir, usar, congelar), aprobación de transacciones. Lema: "el agente propone, tú decides". Lista de espera; sin URL de servidor ni SDK públicos. [V]
- **belo as a Service** (API para empresas): `belo.app/en-us/apis`. Módulos: Pagos, Depósitos, Saldos, Swaps, Retiros. Cuentas multimoneda por usuario, cobros locales (Pix, CVU, transferencias en Colombia, Perú y Bolivia), swaps con tasa bloqueada ~40 s, webhooks firmados, KYC, conciliación diaria. Acceso por formulario de ventas. [V]
- Documentación técnica en `b2b.stgbelo.app/docs` (dominio de staging; devolvió 403 a los agentes, probar en navegador). [V]
- **Belo Business** (septiembre de 2026): cobros, pagos y liquidez transfronterizos para empresas; sin evidencia de operación en Colombia. [V]
- `docs.belo.app` vacío; GitHub `belo-app` sin API ni SDK públicos. [V]

## 5. Stack tecnológico de Belo

| Capa | Tecnología | Fuente |
|------|-----------|--------|
| Backend | Node.js, TypeScript, Fastify, NestJS, Jest | Ofertas y repo `yggdrasil` [V] |
| Datos | PostgreSQL, MongoDB, Redis, BigQuery | [V] |
| Nube | AWS (Lambda, S3, SQS), Docker, Kubernetes, Terraform | [V] |
| Móvil | React Native con Expo, Zustand, TanStack Query | [V] |
| Web | Next.js, Tailwind CSS | [V] |
| Observabilidad | pino, OpenTelemetry, Prometheus | [V] |
| Cripto | ethers, bitcoinjs-lib, Lightning | [V] |
| Redes | Tron, Solana, BNB Chain, Polygon, Ethereum, Optimism, Arbitrum, Base | [S] |
| KYC | Sumsub | [S], una sola fuente |

Convenciones internas: conventional commits, husky, ESLint y Prettier compartidos. [V]
No encontrado: CTO, blog de ingeniería, emisor de la tarjeta, proveedores bancarios y de Pix.

## 6. Bloques de construcción usables en un fin de semana

| Necesidad | Opción | Acceso |
|-----------|--------|--------|
| Billetera y envíos de USDT | Tether WDK (`@tetherto/wdk`, TypeScript, Apache-2.0, beta) | Libre [V] |
| USDC de prueba | Faucet de Circle con Solana devnet o Base Sepolia | Libre [I], sin verificar |
| Simular Pix | PayZu, Lunium | Sandbox libre [S] |
| Cuentas ACH, SEPA, Pix | Bridge | Requiere escribir a soporte [S] |
| Bre-B | EBANX Direct API | Sandbox incierto; no hay sandbox público del Banco de la República [S] |

- COLt lo emite Twin Finance (antes Num Finance), atado 1:1 al peso; cadena y contrato no encontrados. [S]
- Otras stablecoins en pesos: COPM (Minteo, Polygon), cCOP (Mento, Celo). [S]

## 7. Competidores en Colombia

| Competidor | Ventaja frente a Belo |
|------------|----------------------|
| Global66 | Vigilado por la Superfinanciera; más de 850 M USD movidos en Colombia en el primer semestre de 2026 |
| Wenia (Bancolombia) | Integrado en Mi Bancolombia y Nequi |
| Littio | Tarjeta física, fondeo por PSE y Nequi |
| ARQ (antes DolarApp) | Cuentas en USD y EUR vía banco de EE. UU.; ronda de 70 M USD |
| Plenti | Bre-B y rendimiento; también respaldado por Tether |

Ventaja posible de Belo: alcance regional (Pix, QR en varios países, corredor con Venezuela). [I]

## 8. Problemas donde un proyecto puede encajar [I]

1. Activación y confianza: verificación de identidad, bloqueos de cuenta, soporte lento.
2. Registros e impuestos para freelancers: la DIAN exige reporte de criptoactivos desde el año fiscal 2026 (resolución 000240); no se halló exportación tributaria en Belo.
3. Aceptación en comercios con Bre-B (más de 100 millones de llaves registradas).
4. Transparencia de comisiones y spread.
5. Belo Business en Colombia: pagos a proveedores, nómina, facturación.

## 9. Temas probables del reto [I]

1. Agentes sobre Agentic Banking / MCP con aprobación humana.
2. Activación y confianza de usuarios en Colombia.
3. Productos sobre la API de negocios.
4. Herramientas para freelancers (extractos, DIAN).
5. Cobro en comercios con Bre-B.

## 10. Cuidados para el pitch

- No prometer rendimiento sobre una stablecoin en pesos: la CNV argentina suspendió el token ARGt de Belo por eso (resoluciones 23483 y 23515, abril de 2026). [V]
- No afirmar que Belo está autorizado por la Superfinanciera. [V]
- Verificar los textos oficiales de la DIAN antes de citarlos. [S]

## 11. Vacíos y contradicciones

- No se pudieron leer LinkedIn, X, Instagram, Reddit, tiendas de apps ni `help.belo.app`; las quejas de usuarios son indicios débiles.
- Tarjeta: Visa en la página de Colombia, Mastercard en la página de la API.
- Sin historial encontrado de Belo como patrocinador de otros hackathons.

## Fuentes principales

- https://hackathon.30x.com/
- https://www.belo.app/en-us/co · `/en-us/apis` · `/en-us/agentic` · `/en-us/business`
- https://work.belo.app/jobs · https://careers.theventure.city/companies/belo
- https://github.com/belo-app
- https://www.valoraanalitik.com/?p=583712
- https://www.larepublica.co/finanzas/edwin-rager-cofundador-de-belo-destaco-que-colombia-es-su-tercer-mercado-4418421
- https://abogados.com.ar/cnv-stablecoins-y-el-eterno-retorno-del-howey-test-el-caso-beloargt/38961
- https://docs.wdk.tether.io/overview/about
