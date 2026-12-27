# Ediciones de GeoMap

Una edición congela el catálogo, las series y sus referencias. El cliente abre `apps/atlas/public/editions/current.json` o el manifiesto solicitado por `?v=…`. Los datos se sirven como archivos estáticos del mismo origen. Las [tablas y unidades](../contracts/README.md) son públicas dentro del paquete del piloto.

## Verificar o recuperar sin red

Solo se necesita Python 3.12 con la biblioteca estándar para estas operaciones. Desde la raíz del proyecto ejecuta

```sh
npm run data:verify
npm run test:data
npm run data:edition
```

| Edición | Cobertura y reconstrucción |
|---|---|
| `df88b09058db` | Primera versión con socios de volumen positivo. Se reconstruye con `python3 data-pipeline/build.py --baseline`. |
| `57accfeb4b97` | Se añaden los ceros publicados de pares con alguna observación positiva y los indicadores de ruptura de serie. Usa `--annual`. |
| `21de7a577ada` | Incorpora gas y GNL mensuales. Usa `--monthly`. |
| `6ebcfb533035` | Añade el grupo europeo al 31 de diciembre de cada año y las filas de respaldo del Reino Unido. Usa `--historical`. |
| `29df327ac94b` | Añade 109 tablas de comercio, transporte, electricidad y propiedad. Usa `--relations`. |
| `b4e9aa53c0fe` | Añade los recuentos de votación por par de países y año. Usa `--assembly`. |
| `3af5cc1b85d1` | Incluye la entrada física de gas en ocho puntos ibéricos. Usa `--entries`. |
| `c1f112539296` | Activa. Añade los corredores de gas, las referencias de demanda, almacenamiento y regasificación y los índices por mercado de la matriz comercial. Usa `npm run data:build`. |

Para consultar una edición basta con el parámetro `v`. Para cambiar el valor por defecto ejecuta, por ejemplo, `npm run data:edition -- 21de7a577ada`. El script comprueba la edición, sustituye el puntero con un cambio atómico y lo restaura si la validación del conjunto falla. Para volver a la edición más reciente ejecuta `npm run data:edition -- c1f112539296` y reconstruye el cliente con `npm run build`. Las URL y los cuadernos existentes continúan anclados a su edición. Una sesión recordada también puede estar anclada. Una URL con `?vista={}` abre la edición por defecto sin reutilizar esa sesión.

La cartografía es común a las ocho ediciones y se controla por separado mediante [assets.lock.json](assets.lock.json). Recuperar el aspecto exacto de una versión anterior requiere conservar la compilación entera. Un cambio de puntero por sí solo conserva la interfaz actual.

## Reconstrucción completa

Usa Python 3.12, Node.js 24 y un entorno virtual. El espacio de trabajo necesita varios cientos de MB para las descargas, más espacio para el material intermedio. La caché permanece fuera de Git y del paquete del navegador. La compilación de la interfaz utiliza las tablas ya incluidas.

```sh
npm ci --include=dev --no-audit --no-fund
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r data-pipeline/requirements.txt
export OPENBLAS_NUM_THREADS=1
python3 data-pipeline/build.py --baseline
python3 data-pipeline/build.py --annual
python3 data-pipeline/build.py --monthly
python3 data-pipeline/build.py --historical
python3 data-pipeline/build.py --relations
python3 data-pipeline/build.py --assembly
python3 data-pipeline/build.py --entries
npm run data:build
npm run data:map
npm run data:verify
npm run build
npm run data:verify -- --dist
```

- [sources.lock.json](sources.lock.json) contiene las huellas SHA-256, los créditos, las licencias y las ubicaciones permitidas. Las copias remotas proceden de revisiones fijadas en GitHub. Ante una caché vacía, [sources.py](sources.py) descarga solo los archivos declarados que necesite el compilador y verifica el contenido antes de utilizarlo. Una caché disponible y verificada permite repetir el proceso sin conexión.
- [build.py](build.py) procesa la potencia con DuckDB y conserva un Parquet analítico en `data-pipeline/cache`. Las tablas de salida usan JSON compacto con gzip reproducible. Se verifican el contenido y el manifiesto antes de sustituir el puntero activo. Las seis opciones de archivo histórico conservan el puntero.
- [market.py](market.py) convierte las matrices BACI. [infrastructure.py](infrastructure.py) selecciona campos de los inventarios, limita el grafo a los propietarios alcanzables y enlaza las terminales de GNL. [check_relations.py](check_relations.py) verifica las salidas sin depender de DuckDB ni de los lectores de hojas de cálculo. La edición activa añade unas decenas de descargas en caché, entre ellas 73 archivos de partidas HS4 y cuatro libros de GEM. Las coordenadas, los periodos y las condiciones de enlace se describen abajo.
- El subconjunto de electricidad ya está fijado en `fixtures`. Si tienes que reconstruirlo, guarda el [archivo de la revisión del feed](https://codeload.github.com/joaopasbento/eupowerdata-feed/tar.gz/010a46557450a03b85a5256590fc9c96d6f88deb) y ejecuta `python3 data-pipeline/extract_grid.py /ruta/al/archivo.tar.gz`. [El extractor](extract_grid.py) exige la huella SHA-256 revisada del archivo completo, recorre los JSON diarios en memoria sin extraer otros archivos y escribe únicamente la selección admitida. Usa la zona IANA `Europe/Brussels`.
- [extract_assembly.py](extract_assembly.py) reconstruye el resumen anual a partir de una copia local del archivo `2026_10_15_votes_ga.csv.gz` de la Biblioteca Dag Hammarskjöld, edición 6. El documento original de referencia está en el [registro 4060887](https://digitallibrary.un.org/record/4060887). Para reproducir la transformación puedes utilizar [la copia de investigación fijada](https://github.com/finlay-mcafee2005/DL-Final-Project/blob/e0bd8f85656b1596835f45eac70546591abdf209/data/2026_10_15_votes_ga.csv.gz). Guarda el archivo fuera del directorio público. Ejecuta `python3 data-pipeline/extract_assembly.py /ruta/2026_10_15_votes_ga.csv.gz`. El lector comprueba la huella, la fecha, los países y las cuatro categorías de voto de cada registro frente a los totales publicados. La tabla de resultados ya está incluida en `fixtures`. El original nominal queda fuera del repositorio y las distribuciones.
- [extract_entries.py](extract_entries.py) reproduce `fixtures/gas-entries.json.gz` desde ocho archivos de [Bruegel](https://github.com/greenbruegel/gas-imports/tree/01c488248b7b18a16c6450ec14c62ad76ecf07da/raw%20data). Guarda los CSV `2016manual_EU27.csv` a `2021manual_EU27.csv`, `2022a_manual_EU27.csv` y `2022b_manual_EU27.csv` en un directorio aparte. Ejecuta `python3 data-pipeline/extract_entries.py /ruta/al/directorio`. Se comprueban las ocho huellas antes de publicar el resumen. No hacen falta para compilar a partir del agregado.
- [cartography.py](cartography.py), [tile.mjs](tile.mjs), [tiles.py](tiles.py), [shelf.py](shelf.py), [world.py](world.py) y [relief.py](relief.py) producen seis archivos PMTiles. Se pueden rehacer por grupos con `npm run data:map -- earth sines global relief` o indicando uno solo. Los cortes de los archivos se sirven con HTTP Range.
- Las pruebas [test_release.py](test_release.py) usan copias temporales. Simulan permisos incompletos, metadatos manipulados, alteraciones y restauración. [verify.py](verify.py) bloquea rutas adicionales, contratos imprevistos y archivos con huellas diferentes.
- Para un cambio real de fuente, revisa versión, permiso, atribución, campos publicables y casos de prueba antes de modificar el catálogo. Conserva los archivos de las ediciones autorizadas y su código de lectura. El verificador compara los metadatos históricos con las entradas del catálogo. Para coexistir con otra revisión de la misma fuente, usa otra clave y actualiza la lista de entradas válidas por edición. Cambiar una huella sin revisar el origen dejaría sin valor esta comprobación.

### Regenerar el agregado de corredores

El archivo `fixtures/corridors.json.gz` ya está fijado para la compilación. Solo para rehacerlo a partir de las cinco instantáneas de origen, usa un entorno separado con DuckDB 2.0.1. La base del monitor necesita esta versión. El resto del proceso conserva las versiones de `requirements.txt`. En una terminal desde la raíz, ejecuta

```sh
python3 -m venv .venv/corridors
.venv/corridors/bin/python -m pip install duckdb==2.0.1
OPENBLAS_NUM_THREADS=1 .venv/corridors/bin/python data-pipeline/extract_corridors.py data-pipeline/cache/corridors --fetch
```

El extractor comprueba las cinco huellas antes de leer los datos y abre la base en modo de solo lectura sin acceso externo. Sin `--fetch` usa únicamente los archivos ya descargados. La selección congelada tiene SHA-256 `9206a2307d7e3464bc3f87cea04bfa7fdb5ea0311021e6cc1083ef96baed3c4f`. Vuelve al entorno principal para ejecutar `npm run data:build`. Si cambian las fuentes, revisa las condiciones de uso y conserva las ediciones previas con sus bloqueos y verificadores.

## Procedencia y criterios

### Comercio bilateral y exposición

[CEPII, BACI V202601](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37), actualización del 30 de enero de 2026. Gaulier, G. y Zignago, S. (2010), *BACI: International Trade Database at the Product-Level. The 1994–2007 Version*, CEPII Working Paper 2010-23. [Licencia abierta Etalab 2.0](https://www.data.gouv.fr/pages/legal/licences/etalab-2-0). BACI reconcilia las declaraciones espejo de exportación e importación recopiladas por Naciones Unidas. GeoMap utiliza extractos versionados. El valor se expresa en dólares corrientes. El último año, 2024, es provisional.

- **HS22, 2022–2024.** [Supply Chain Nexus, revisión bb794a7](https://github.com/JerfiW/Supply-Chain-Nexus/tree/bb794a761808d6658dbe725648f6c22d48e94e5f/frontend/public/data) distribuye totales anuales y valores por producto. Se valida el diccionario y la huella de cada partida. Se conservan las parejas positivas vendedor → comprador. El total mundial procede de los 5.606 códigos. La selección de cien subpartidas de seis dígitos responde a preguntas sobre energía, minerales, alimentación, tecnología e industria. El agregado de gas suma 271111 y 271121 por par y año. **No se suman los agregados a sus componentes.**
- **HS92, 1995–2024.** Crudo (2709) y GNL (271111) procedentes de `trade_flow.parquet`, N. Nag (2026), [Global Energy Map 1.1, revisión 12307a3](https://github.com/narendranag/global-energy-map/tree/12307a3ed8e0290e9d5a4126b06dc7f135dede0b/public/data). El extracto histórico excluye agregados regionales. Se conserva como serie independiente, sin enlazarla con HS22 ni utilizar cantidades físicas imputadas.
- **Territorios.** En el atlas, Sudán del Sur se identifica como `SDS`. El código estadístico 490, otras economías de Asia sin especificar, conserva la etiqueta residual `S19` incluso cuando un intermediario le atribuye un territorio. Carece de punto cartográfico. Elegir UE-27 sustituye sus 27 integrantes actuales por un solo nodo en ambos sentidos, también antes de su adhesión. Se eliminan los flujos internos. El Reino Unido queda fuera del grupo en todos los años.
- **Cuotas.** El numerador bilateral se divide por las compras del importador y, por separado, por las ventas del exportador del mismo producto y periodo. Se conservan los socios sin punto en el mapa. Un par ausente no equivale a cero. La matriz ignora agregados e históricos. Un cambio interanual requiere datos en ambos años. El índice de Herfindahl-Hirschman (HHI) de comercio es 10.000 veces la suma de los cuadrados de las cuotas en fracción. La razón de concentración de los tres primeros socios (CR3) suma sus cuotas. Ambos se omiten si el mercado o algún socio positivo es el residual S19.
- **Carga de la matriz.** Los 230 índices por mercado son vistas derivadas de BACI que permiten leer dos extremos en lugar de descomprimir redes mundiales. Incluyen el valor bilateral de todas las mercancías como base de la proporción cubierta por la selección. Los cálculos de cuotas y concentración se realizan al consultar. La verificación reconstruye cada operación de 2022–2024 por separado desde ventas y compras y coteja la suma externa de la UE con las filas nacionales.
- **Interrupción.** Se suman los importes de los socios elegidos. El valor sin cubrir es la suma por la fracción de interrupción por la fracción sin sustitución. Se divide por el total del mercado de referencia para expresar el resultado en porcentaje. Se suspende el cálculo si falta uno de los valores. Se mantienen los precios del año elegido. Para las compras de gas con datos compatibles se aplica el mismo supuesto a las cantidades de Eurostat, con validación independiente. No se convierte el importe en volumen. La operación no incorpora elasticidades, costes de sustitución, inventarios, producción, uso interno ni respuestas políticas.

### Coincidencia en la Asamblea General

Cálculos de GeoMap sobre **© Naciones Unidas, Dag Hammarskjöld Library, [United Nations General Assembly Voting Data](https://digitallibrary.un.org/record/4060887)**, versión 6 de 15 de octubre de 2026. Piloto de investigación local no comercial. Las Naciones Unidas no avalan la aplicación. El paquete contiene recuentos propios por pareja de Estados y ejercicio, sin títulos de resoluciones, votos individuales ni copia del fichero de la ONU. La marca interna del catálogo identifica este resumen elaborado por GeoMap. Antes de otros usos, en particular comerciales, comprueba los [términos de la ONU](https://www.un.org/es/about-us/terms-of-use) y los permisos aplicables.

Se estudian las resoluciones adoptadas por la Asamblea General con votación registrada, por año natural. Se incluyen 89 en 2022, 88 en 2023 y 95 en 2024. Quedan fuera las decisiones por consenso, propuestas no aprobadas, enmiendas individuales y votaciones de otros órganos. Los 193 Estados se cotejan en 18.528 pares no ordenados por año. La UE, categorías residuales y territorios sin voto propio carecen de resultado. La posición de cada Estado se compara con la de cada socio por separado.

- **Con abstenciones.** Se consideran los casos con dos posiciones registradas (sí, no o abstención). Suman al numerador el sí común, el no común y la abstención conjunta. Una sola abstención entra únicamente en el denominador.
- **Solo sí o no.** Se requieren dos votos explícitos de sí o no. Los votos opuestos entran únicamente en el denominador.
- **Sin voto.** Si uno o ambos carecen de voto registrado, el caso se excluye siempre. La categoría no presupone que el representante estuviera ausente.

Todas las resoluciones tienen el mismo peso. El número y la temática de las resoluciones varían entre ejercicios. La cuota comercial y la coincidencia diplomática tienen bases diferentes. Su asociación no identifica alianzas, motivos ni causas. Cambiar la escala horizontal solo distribuye las cuotas positivas sobre el gráfico.

### Intercambios eléctricos

[ENTSO-E Transparency Platform](https://transparency.entsoe.eu/transmission-domain/physicalFlow/show), Cross-border Physical Flow 12.1.G (A11), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), medias diarias distribuidas por [eupowerdata-feed, revisión 010a465](https://github.com/joaopasbento/eupowerdata-feed/tree/010a46557450a03b85a5256590fc9c96d6f88deb). GeoMap selecciona 44 enlaces de zonas con 64.061 pares diarios de 2022 a 2025. Se excluyen GB, observaciones con restricciones y días sin muestras completas en ambos sentidos. Para cada sentido se comprueba la resolución compatible con intervalos de 15, 30 o 60 minutos y el cierre del último intervalo.

Las potencias medias se publican redondeadas en MW. La energía aproximada en MWh se obtiene multiplicando por las 23, 24 o 25 horas del día en horario de Bruselas. El saldo es la ida menos la vuelta sobre las mismas fechas. Ante lagunas se muestran la cobertura y las sumas observadas. Se miden intercambios físicos entre zonas. El origen de generación, los contratos y la ruta hasta el consumidor quedan fuera de esta medición.

Las etiquetas de país orientan la lectura. DE incluye Luxemburgo. DK, NO, SE e IT representan DK1, NO2, SE3 e Italia Norte, con excepciones. Italia–Montenegro usa Italia Centro-Sur. Lituania–Suecia usa SE4. Noruega–Suecia agrupa NO1–SE3, NO3–SE2, NO4–SE1 y NO4–SE2.

### Entradas físicas de gas

Source: ENTSOG TP [26-12-2026] https://transparency.entsog.eu/ · Indicador *Physical Flow*, frecuencia diaria en kWh, sentido de entrada. La fecha corresponde a la consulta por GeoMap de la [copia histórica de Bruegel](https://github.com/greenbruegel/gas-imports/tree/01c488248b7b18a16c6450ec14c62ad76ecf07da/raw%20data) en la revisión `01c4882`. La fecha original de consulta de la plataforma no se publica por observación. [Condiciones de uso de ENTSOG TP](https://transparency.entsog.eu/pdf/TRA0394_20161115_ENTSOG_TP_Privacy_TC_of_Use_Rev_3.pdf) y [método de Bruegel](https://github.com/greenbruegel/gas-imports/blob/01c488248b7b18a16c6450ec14c62ad76ecf07da/weekly%20updates/entsog%20EU27%2004.01.2024.ipynb). El campo `internal` identifica un resumen calculado por GeoMap. Las condiciones del proveedor siguen vigentes.

Desde enero de 2016 hasta marzo de 2023 se agrupan 21.104 observaciones válidas en 696 combinaciones de punto y mes. Se conservan combinaciones estables de punto, operador, país de la red y sentido `entry`. Cada fecha cuenta una vez. Se descartan valores vacíos y siete combinaciones de punto y fecha con valores contradictorios. Se mantienen los ceros explícitos. El total en GWh es la suma de kWh entre 1.000.000. La serie se detiene el 27 de marzo de 2023 en España y el día 29 en Sines. La cobertura se compara con el calendario completo. La variación interanual requiere dos períodos completos y una base positiva.

| Punto ENTSOG | Instalación de referencia | Activo GEM |
|---|---|---|
| ITP-00048 | Almería · Medgaz | P2055 |
| ITP-00082 | Tarifa · Magreb–Europa | P0453 |
| LNG-00026 | Sines | G100002050000 |
| LNG-00018 | Huelva | G100002053200 |
| LNG-00022 | Cartagena | G100002052600 |
| LNG-00023 | Sagunto | G100002053600 |
| LNG-00012 | Barcelona | G100002052200 |
| LNG-00013 | Bilbao | G100002052400 |

Los siete puntos españoles se toman de `ES-TSO-0006` y Sines de `PT-TSO-0001`. Se omite el punto virtual agregado `VTP-00043`. Es una selección de entradas brutas. No representa un total nacional, el saldo de la conexión ni el país de producción del gas. En las terminales se considera la inyección a la red, que puede diferir en fecha y cantidad de la descarga marítima. Los vínculos con GEM se revisan por instalación. Para los dos gasoductos se marca el extremo ibérico del trazado y para las seis terminales el punto aproximado del inventario. No se conoce la ubicación exacta de cada contador. El inventario y los datos de participación tienen fechas posteriores al archivo físico. No se deduce utilización, venta, titularidad histórica ni control a partir de estas coincidencias.

### Corredores, consumo y reservas

**Source: ENTSOG TP [26-12-2026]** · [Transparency Platform](https://transparency.entsog.eu/) · [Condiciones](https://transparency.entsog.eu/pdf/TRA0394_20161115_ENTSOG_TP_Privacy_TC_of_Use_Rev_3.pdf). Indicador Physical Flow. La fecha es de consulta del archivo. [Monitor de Lorenzo Arbolino](https://github.com/LorenzoArbolino/gas_tightness_monitor/tree/6f6fb930ead09065aa1dbb3b66deb5a6ccc5d774), tablas `border_flows` y `entsog_border_points.csv`. Son observaciones de una copia intermedia que conserva el máximo por punto, operador, dirección y fecha inicial del día gasista. El último día disponible depende del punto. El corte de octubre de 2026 es parcial. El método del monitor y sus fechas de revisión pueden diferir de los del archivo ibérico de Bruegel.

GeoMap resume 65.287 observaciones de punto, día y sentido entre enero de 2021 y octubre de 2026. Se incluyen 30 entradas y cinco series de salida en Bélgica, España, Francia, Italia, Países Bajos y Portugal. Las cifras mensuales en GWh se redondean a 0,001 GWh. Se guardan dos calendarios de presencia y de ceros sin los volúmenes diarios originales. De los 2.450 registros mensuales de punto y sentido, 273 no tienen medidas y 60 incluyen al menos una laguna entre el primer y el último registro. Un cero observado cuenta como dato. Hay 9.604 días de punto y sentido con cero. Las medias semanales exigen siete días consecutivos del mismo mes. Se registra la fecha inicial de la semana de mayor media en 2.151 meses. En caso de empate antes del redondeo se elige la primera. La comparación de años completos, la cuota de la muestra y el balance neto requieren cobertura íntegra de las series utilizadas. La ubicación de cada símbolo es orientativa. El código de activo de GEM contextualiza el punto. No atribuye el gas a una empresa ni identifica su origen contractual.

- **Existencias**. [GIE AGSI+](https://agsi.gie.eu/) mediante [Supply-Demand-Flows · gie_agsi.parquet](https://github.com/yieldchaser/Supply-Demand-Flows/blob/b1f4cf2c45201808850c03d26edba4d66cb56b0f/data/curated/gie_agsi.parquet). Cinco países, 350 meses hasta octubre de 2026. Mediana de existencias diarias y media de extracción durante el período. La referencia anual es la mediana de las doce medianas mensuales. El límite de extracción adicional resta la media de extracción del período al mayor promedio de siete días en un mes del período. No acredita acceso a las existencias.
- **Consumo interior**. [Eurostat nrg_cb_gasm](https://ec.europa.eu/eurostat/databrowser/view/nrg_cb_gasm/default/table) · IC_OBS, G3000, TJ_GCV, CC BY 4.0, modificación de unidades. [Archivo de Supply-Demand-Flows](https://github.com/yieldchaser/Supply-Demand-Flows/blob/b1f4cf2c45201808850c03d26edba4d66cb56b0f/data/curated/eurostat_gas.parquet), 22-12-2026. La copia divide TJ por 3.600 y redondea TWh a cuatro decimales. GeoMap multiplica por 1.000 para obtener GWh. En España, agosto de 2026 figura a cero. Se conserva la observación, se advierte y se excluye cualquier denominador afectado. Portugal carece de serie de consumo y almacenamiento en esta selección.
- **España**. Enagás, Boletín Estadístico del Gas, saldos de Almería y Tarifa en la página 11, capacidad de regasificación contratada y disponible del Tanque Virtual de Balance en la página 15 o 16. [Transcripción de AnderCortaTH12](https://github.com/AnderCortaTH12/Enagas/blob/8a7e91e37876bece5bec6fc8d32313a0a51cb3f1/data/gas.csv). Incluye 19 meses de enero de 2025 a julio de 2026. La transcripción se hizo con asistencia de modelos. Se verifican fechas, signos, unidades y sumas de capacidades. Es necesario contrastar las cifras con los boletines originales antes de usarlas para tomar decisiones. El saldo nacional por interconexión y la entrada bruta de ENTSOG son magnitudes diferentes.
- **Escenarios**. El corte mantiene constante la media diaria histórica de una entrada íntegra. La sustitución usa el máximo mensual simultáneo de los demás puntos elegidos menos su media de base durante el período. Se descartan meses con lagunas y se limitan las alternativas a los doce meses terminados en la referencia. Puede imponerse un tope diario o, en España y con cobertura completa, un límite al aumento conjunto del GNL basado en una fracción del disponible agregado. Se aplica primero el ahorro, luego la sustitución con rampa y finalmente las retiradas de reservas. El cociente sobre consumo es una comparación de escala. No indica la demanda nacional que quedaría desatendida.

Los enlaces identifican copias de investigación y los cálculos son de GeoMap. Cada proveedor conserva sus condiciones. Ninguno avala los resultados. El uso local no otorga por sí mismo derechos de publicación, explotación comercial ni redistribución de las series.

### Viajes de gas natural licuado

Zhou, C. (2026), [LNG-T3, DOI 10.5281/zenodo.19571058](https://doi.org/10.5281/zenodo.19571058), versión `v1-2026-04-01`, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). GeoMap utiliza `lng_voyage.parquet` y las coordenadas de las terminales de esta fuente en `assets_open.parquet` vía [N. Nag, Global Energy Map 1.1](https://github.com/narendranag/global-energy-map/tree/12307a3ed8e0290e9d5a4126b06dc7f135dede0b/public/data). Se incluyen 8.570 viajes de exportación internacionales con volumen positivo entre 2020 y 2024. Se excluyen los retornos y las cargas domésticas.

La fecha de llegada determina el mes y el año. Se preserva la puntuación de confianza de 1 a 5. Las cargas son **estimaciones de m³ de GNL líquido** basadas en identificación automática de buques (AIS). La cobertura es parcial. El mapa conecta puntos de carga y descarga mediante arcos esquemáticos. Para relacionar una terminal con el inventario de GEM se exigen el mismo país y nombre, una distancia máxima de 3 km y un único proyecto compatible. Pueden coexistir varias unidades dentro del proyecto. El viaje no se asigna a una unidad concreta. El volumen no se suma al gas de Eurostat.

### Infraestructuras y participación accionarial

© [Global Energy Monitor](https://globalenergymonitor.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se han seleccionado, enlazado, traducido y transformado campos de los [libros disponibles en GulfView, revisión 2efcb09](https://github.com/marcocruising/gulfview/tree/2efcb09ed23840347cf1de5f45e478e4911bb3a5/data/globalenergymonitor).

| Inventario | Corte y unidad de análisis |
|---|---|
| [Global Gas Infrastructure Tracker](https://globalenergymonitor.org/projects/global-gas-infrastructure-tracker/) | Noviembre de 2025 para 4.246 gasoductos o tramos. Septiembre de 2025 para 1.206 unidades de GNL. |
| [Global Oil Infrastructure Tracker](https://globalenergymonitor.org/projects/global-oil-infrastructure-tracker/) | Marzo de 2025 para 1.874 oleoductos o tramos. |
| [Global Energy Ownership Tracker](https://globalenergymonitor.org/projects/global-energy-ownership-tracker/) | Marzo de 2026, versión 1. Hojas de activos, entidades y relaciones entre entidades. |

Se leen los identificadores de tramo o unidad y las fechas de revisión de cada ficha. Los 3.870 trazados simplificados compatibles se toman de `pipelines.geojson` de GEM vía [N. Nag, Global Energy Map 1.1](https://github.com/narendranag/global-energy-map/tree/12307a3ed8e0290e9d5a4126b06dc7f135dede0b/public/data). Se exigen coincidencias de identificador y nombre. La capacidad de diseño es histórica y puede haber cambiado desde la revisión de la ficha. Sumar tramos de un mismo sistema duplicaría capacidad. Los trazados y la propiedad por sí solos no permiten asignar un caudal medido.

Los conductos tienen 6.679 vínculos directos, 781 con cuota imputada. En GNL se conservan 1.788 entradas literales. Se enlazan con una entidad cuando identificador, nombre y cuota coinciden sin ambigüedad. La sección asociada del grafo contiene 2.801 entidades y 3.131 vínculos entre ellas. Se distinguen operador, titular, jurisdicción registral y sede. Los porcentajes originales se conservan aunque falten, sean imputados o su suma difiera de cien.

La participación por una cadena concreta es el producto de sus fracciones. Requiere que todas sean conocidas y evita ciclos. Se muestran hasta doce pasos. Pueden existir otras cadenas, pactos de voto, participaciones cruzadas o cambios posteriores. El producto calculado por una vía no certifica el control, la titularidad efectiva ni la exposición financiera total. La vista de cartera conserva una vía breve por activo. Las etiquetas de propietario de centrales proceden de WRI y se comparan literalmente, sin atribuirles identidad jurídica en GEM.

### Puertos, energía y redes

**Global Power Plant Database 1.3.0**, World Resources Institute y colaboradores, 2021, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). El atlas agrupa por tecnología principal. El año de inicio para filtrar se obtiene tomando la parte entera inferior del campo `commissioning_year`, que puede representar una media ponderada. La ficha conserva el campo original. Las series comunicadas y estimadas de generación tienen columnas y periodos distintos. Los 34.936 registros son históricos.

**[PyPSA powerplantmatching](https://github.com/PyPSA/powerplantmatching/tree/4832b83fb64b91c29b1ff179c8e6302666721e55)**, CC BY 4.0. Tres enlaces revisados contrastan el identificador WRI en el detalle de la fila. Al vincular las fuentes se evita volver a sumar la central. En Sines se conservan 1986 en WRI, 1985 en `DateIn` y 2021 en `DateOut`. Los 1.296 MW corresponden al registro histórico.

**Natural Earth**, dominio público. Los puertos se resuelven por [revisión documentada](../fixtures/ports.csv) en 14 casos. En los demás se exige un solo territorio candidato dentro de una ventana de ±0,045° de latitud y una longitud corregida por el coseno de la latitud, de unos 5 km por lado desde el punto. Hay 610 asignaciones interiores, 421 próximas a costa y 36 pendientes. Es una heurística geográfica. Las localidades de Natural Earth tienen identificadores distintos de los puertos. El topónimo de Sines procede del extracto de OpenStreetMap identificado en el catálogo.

**Esquemas heredados de GeoMap**, revisión `4ac14e6`. Se importan 56 líneas y se comprueba la existencia de sus 112 extremos. Solo se conservan nombre, geometría, tipo e identificador. Los extremos no se convierten en instalaciones independientes. Los trazados sirven de contexto y carecen de información de tránsito verificada.

### Gas natural

[Eurostat anual](https://ec.europa.eu/eurostat/databrowser/view/nrg_ti_gas/default/table) vía [archivo DataHub](https://github.com/datasets/eu-gas-imports/tree/e52942e9bfc6cad20fb654d47a367ee2dde5bda3/archive), CC BY 4.0. Cobertura de 1990 a 2024. Se lee `A / G3000 / MIO_M3`. La cuota compara el volumen de un socio y el `TOTAL` del mismo declarante, año y ámbito. Se excluyen observaciones confidenciales o sin valor. Se rechazan duplicados, cantidades negativas o estados desconocidos. Bélgica presenta una ruptura en 2017.

- **UE-27 fija** parte de `EU27_2020`, incluso en los años anteriores. **UE histórica** es un cálculo propio de GeoMap a partir de las declaraciones nacionales completas de quienes pertenecían a la CEE o la UE el 31 de diciembre. Véanse la [cronología editorial](../fixtures/eu-membership.csv) y la [historia de la Unión](https://european-union.europa.eu/principles-countries-history/history-eu_es). El grupo cambia en 1995, 2004, 2007, 2013 y 2020. Se aplica el criterio de fin de año al ejercicio completo, sin interpolar los meses de una adhesión o salida.
- El ámbito exterior descuenta las compras a los miembros del grupo de ese año tanto del desglose como del denominador. La tabla nacional permite comprobar cada país sobre su propio total con todos los socios. La suma nacional de 2022 supera el total UE-27 publicado en 0,001 millones de m³. En 2024 la suma de socios de Francia, Chequia y Dinamarca excede sus totales en 0,001 millones de m³ por país. Se conserva cada cifra.
- La clasificación muestra volúmenes positivos. Las ediciones posteriores a la primera incluyen también los ceros publicados de pares activos en algún año. Cuando falta un registro se distingue de un cero. El HHI es la suma de las cuotas al cuadrado expresadas entre 0 y 1. Se omite si los socios individuales identificados no suman exactamente el total o existen categorías residuales positivas. Una ruptura de fuente o de composición corta la variación interanual.

[Eurostat mensual](https://ec.europa.eu/eurostat/databrowser/view/nrg_ti_gasm/default/table) vía [European LNG Market Intelligence](https://github.com/lakshana26sri/European-LNG-Market-/tree/d3f57e8b09f1164a0c20943e0ad15662f73bdf57/data), CC BY 4.0. Se leen 137.061 celdas del extracto de 2019 a 2025 de España, Francia, Italia, Bélgica, Países Bajos y UE-27. El total `G3000` contiene el GNL `G3200`. El gas no licuado se estima por diferencia mes a mes. Para sumar un año se exigen doce meses completos en cada serie necesaria. Se conservan las marcas provisionales. En dos celdas del grupo UE-27 el GNL supera al total, para Nigeria en mayo de 2024 y EE. UU. en julio de 2025. En ambos casos se omite la diferencia afectada.

Las series anual y mensual tienen revisiones y criterios propios. El socio puede ser el último expedidor. Los volúmenes no prueban una ruta, utilización de un gasoducto, dependencia política ni valor aduanero. La vista de Comercio contrasta las cuotas de Eurostat con BACI sobre bases independientes cuando coinciden producto, ejercicio y socios.

### Dos años de importaciones

En la comparación temporal, cada cuota utiliza el total del declarante en su año y ámbito. Se resta la cuota inicial de la final con toda su precisión. El cambio se expresa en puntos porcentuales. Si entre ambas fechas cambia el conjunto de miembros o la serie atraviesa una ruptura, se ofrecen las dos observaciones y se omite la diferencia. También se omite cuando una de las cuotas carece de denominador válido o de observación. En el CSV, una diferencia vacía va acompañada de su motivo.

El área de cada círculo es proporcional a la cuota en su año. El mapa sitúa los países por un punto de referencia y conserva en la tabla orígenes que carecen de posición. Las categorías regionales y los socios sin identificar siguen formando parte del total publicado. Las fechas seleccionadas se conservan en el enlace, el cuaderno y las exportaciones.

### Minerales y cartografía

Las cifras de [minerales](../fixtures/minerals.csv) se transcriben de la página 2 de las fichas del [USGS Mineral Commodity Summaries 2026](https://pubs.usgs.gov/periodicals/mcs2026/) con las referencias PDF del catálogo. Son agregados nacionales de 2024 y 2025, con estimaciones y redondeos. Se separan extracción y refino de cobre. El total de litio excluye la cifra reservada de EE. UU. Las tierras raras se expresan como equivalente de óxidos. Los puntos representan países. No se distribuye el inventario ICMM.

El fondo combina Natural Earth, CAOP 2025 de la Direção-Geral do Território (CC BY 4.0), Copernicus DEM GLO-30 y un extracto local independiente de [OpenStreetMap](https://www.openstreetmap.org/copyright) bajo ODbL 1.0. Los créditos y el acceso al archivo OSM se ofrecen en la aplicación. La batimetría incluye guías interpoladas sin rótulos numéricos. Solo las profundidades de la fuente llevan cifras. La resolución es mayor en el suroeste de Portugal. Este mapa de investigación carece de validez para navegación marítima.

Los proveedores de datos no avalan las interpretaciones. Valida las condiciones de reutilización, las atribuciones y el alcance territorial antes de ofrecer el paquete a terceros.
