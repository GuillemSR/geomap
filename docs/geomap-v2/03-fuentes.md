# GeoMap · Fuentes, comprobaciones y política de publicación

**Corte del estudio · 26 de diciembre de 2026.** El estado se refiere a esta investigación, no a una garantía de disponibilidad futura. Una referencia candidata exige comprobar versión, cobertura, autorización y calidad antes de integrarla. La frecuencia propuesta es la de revisión por GeoMap, no una promesa del proveedor.

## 1. Qué he podido contrastar

| Fuente | Evidencia y cobertura | Decisión de uso |
|---|---|---|
| [WRI Global Power Plant Database](https://github.com/wri/global-power-plant-database) | CSV, [metadatos locales](../../public/data/raw/energy/README.txt) y documentación del mantenedor consultados. WRI 1.3.0, junio de 2021, CC BY 4.0. El mantenedor anuncia el fin de las actualizaciones. | Histórico mundial reproducible. Conservar `gppd_idnr`, fuente original, método, año de capacidad y series por separado. Sin inferencia de operación actual. |
| [PyPSA powerplantmatching](https://github.com/PyPSA/powerplantmatching/tree/4832b83fb64b91c29b1ff179c8e6302666721e55) | CSV contrastado. La documentación asigna CC BY 4.0 al archivo de salida predeterminado y MIT al programa. Mezcla de fuentes europeas y granularidades. | Segundo inventario para España y Portugal. Fijar edición y configuración. Revisar trimestralmente. Contrastar `projectID` con WRI, GEM y registros nacionales antes de enlazar. |
| [Natural Earth](https://github.com/nvkelso/natural-earth-vector) | Capa de puertos original verificada por hash, países v5.1.2 a 1:10 millones para control y fondo 1:50 millones en pruebas. Datos de dominio público según el proyecto. | Base generalizada y topónimos a escala mundial. Revisar por edición. Ni `scalerank` ni `natlscale` dan tráfico, carga o capacidad. |
| [UN/LOCODE 2025-1, copia etiquetada](https://github.com/datasets/un-locode/tree/70455a2848875847ea68cbe3babeba79321a4834) | Tabla consultada para el contraste de puertos. [Los mantenedores del espejo](https://github.com/datasets/un-locode#license) advierten de la incertidumbre sobre reutilización. | Usar la [publicación de UNECE](https://unlocode.unece.org/publications) como referencia de códigos logísticos. Confirmar [condiciones](https://unlocode.unece.org/terms) antes de redistribuir. Una localidad puede albergar varias terminales. |
| ICMM Global Mining Dataset | Archivo local con versión declarada «v1 Sept 2025». La configuración menciona ICMM y S&P Global. Sin licencia explícita en los metadatos de esa copia. | Auditoría interna de campos. Excluir el original, las teselas, índices y exportaciones derivados de la publicación hasta aclarar derechos con [ICMM](https://www.icmm.com/). |
| [Redes generadas localmente](../../scripts/networks/generateNetworksV2.js) | Nombres, puntos intermedios, estados y valores escritos en JavaScript. No hay registro de procedencia por tramo y periodo. | Conjunto de pruebas para geometría, visibilidad y antimeridiano. En producto solo como ilustraciones identificadas y revisadas. |
| [UN Comtrade, cliente del proveedor](https://github.com/uncomtrade/comtradeapicall) | Documentación consultada. El proxy rechazó la llamada de muestra a `comtradeapi.un.org` con HTTP 403 antes de llegar al servicio. | Fuente prioritaria de comercio declarado. Validar acceso, revisión HS, límites, metadatos, licencia y exhaustividad. No se verificó ninguna cuota real. |
| [Our World in Data Energy](https://github.com/owid/energy-data) | README consultado. El repositorio histórico advierte de archivo y cambios de método. | Usar el [catálogo vigente](https://ourworldindata.org/datasets/energy/owid-energy) y ficha por indicador si procede. Evitar empalmes automáticos y comprobar derechos de los proveedores originales. |
| [OpenInfraMap](https://github.com/openinframap/openinframap/blob/master/docs/architecture.md) y [PMTiles](https://github.com/protomaps/PMTiles) | Documentación técnica consultada. El primer proyecto describe MapLibre, PostGIS y Tegola. El segundo documenta archivos de teselas accesibles por rangos. | Referencias de arquitectura. El formato o la licencia del código no conceden derechos sobre las capas. |

## 2. Qué fuentes probaría después

Los enlaces siguientes identifican proveedores y productos **candidatos**. No descargué ni validé sus últimas ediciones. La primera tarea es obtener una muestra representativa y las condiciones vigentes de cada fuente elegida.

| Prioridad / tema | Fuente y grano esperado | Qué verificar y alternativa |
|---|---|---|
| P0 · Electricidad | [Global Energy Monitor](https://globalenergymonitor.org/projects/), inventarios por tecnología y unidad. [ENTSO-E Transparency](https://transparency.entsoe.eu/), series por zona y tiempo. [Cliente ENTSO-E](https://github.com/EnergieID/entsoe-py) documentado. | Revisar umbrales de inclusión, estado, fechas y licencias por edición. Para series, token, zona horaria, husos de mercado, cambios de hora y revisiones. Si faltan, mantener WRI como archivo y PyPSA como contraste. |
| P0 · Península ibérica | [Red Eléctrica](https://www.ree.es/), [REN](https://www.ren.pt/) y [DGEG](https://www.dgeg.gov.pt/). Series nacionales e información de instalaciones. | Contrastar totales comparables y fechas de cierre con regulador u operador. No repartir un total nacional entre activos por regla proporcional. |
| P0 · Gas | [CORES](https://www.cores.es/), [Enagás](https://www.enagas.es/), [ENTSOG](https://transparency.entsog.eu/) y [Medgaz](https://medgaz.com/). Importación por origen, flujo por punto y capacidad de diseño. | Certificar base energética, signo, sentido, día de gas y unidad. Comprobar si el punto corresponde al tramo preciso. Sin mediciones, dejar ese panel vacío y mantener la relación comercial independiente. |
| P0 · Aduanas | [UN Comtrade](https://comtradeplus.un.org/) y [Eurostat, comercio internacional de bienes](https://ec.europa.eu/eurostat/web/international-trade-in-goods/database). País declarante, socio, producto, flujo y periodo. | Probar un ejercicio cerrado y después una serie anual. Alternativa europea si falla el acceso de la ONU. Documentar diferencias HS/CN, estimaciones, confidencialidad, origen, expedición y valoración CIF/FOB. |
| P1 · Comercio reconciliado | [CEPII BACI](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37). Par de países y mercancía HS6, anual. | Aislar el método de conciliación de informes espejo. Revisar unidades de masa y valor, edición HS y derechos. No mezclar con registros declarados sin identificar el método. |
| P1 · Minerales | [USGS Mineral Commodity Summaries](https://www.usgs.gov/centers/national-minerals-information-center/mineral-commodity-summaries), [Cochilco](https://www.cochilco.cl/) y [MINEM Perú](https://www.gob.pe/minem). País, material y año, con publicaciones sectoriales. | Elegir tablas compatibles de producción minera, refino y reservas. Revisar notas, contenido metálico, cifras revisadas y estimaciones. Si no se autorizan puntos de minas, publicar únicamente agregados autorizados. |
| P1 · Mineroductos, gas y petróleo | [Global Energy Monitor](https://globalenergymonitor.org/projects/) para los inventarios disponibles del sector energético. [OpenStreetMap](https://www.openstreetmap.org/copyright) mediante [extractos](https://download.geofabrik.de/) para geometrías que existan. | Verificar operador, estado, fuente de geometría, precisión, alcance y fecha. Examinar atribución y obligaciones ODbL sobre bases derivadas antes de combinar. Sin cobertura, reconocer el hueco. |
| P1 · Puertos y actividad | [NGA World Port Index](https://msi.nga.mil/Publications/WPI), [Puertos del Estado](https://www.puertos.es/), [Autoridad Portuaria de Sines](https://www.apsinesalgarve.pt/) y [IMF PortWatch](https://portwatch.imf.org/). | Diferenciar puerto, autoridad, terminal, escalas, TEU y toneladas. Validar permisos de almacenamiento y publicación, método de estimación y revisiones. Evitar afirmar carga individual a partir de tráfico agregado. |
| P1 · Geopolítica | [ONU M49](https://unstats.un.org/unsd/methodology/m49/), [UE](https://european-union.europa.eu/principles-countries-history/eu-countries_es), [OMC](https://www.wto.org/) y fuentes oficiales de cada bloque. | Mantener fechas de adhesión y salida, categorías de miembro, observador o invitado y criterios de reconocimiento. Conservar «composición sin verificar» fuera del selector de análisis. |
| P2 · Propiedad y contexto | [GLEIF](https://www.gleif.org/) para entidades legales, documentación societaria primaria y [UNCTAD](https://unctadstat.unctad.org/) para contexto comercial. | Separar operador, propietario directo, matriz y participación económica. Exigir prueba fechada por vínculo. No asignar control estatal por domicilio. |

Para el caso de gas revisaría las tablas al publicarse cada nueva edición y comprobaría mensualmente si existen revisiones. En minerales, la referencia sería anual, con una revisión trimestral de novedades. En todos los casos, exponer periodo observado, fecha publicada, fecha de ingesta y fecha de revisión como campos distintos.

## 3. Tres pruebas de investigación

### A. Sines y el significado de una fecha

| Evidencia | Resultado | Interpretación permitida |
|---|---|---|
| Natural Earth `NE_1730088897` con contraste de ubicación | El conversor da España. El punto cae en Portugal y la localidad de referencia coincide con Sines. | Revisar el puerto en Portugal con fuente oficial y registrar por qué se rectifica el país. |
| WRI `WRI1023227` | Sines power station, carbón, 1.296 MW, `commissioning_year` 1986. | WRI define un año de operación ponderado por capacidad de unidades cuando hay datos. La potencia es histórica. |
| PyPSA, fila enlazada al mismo `WRI1023227` | `DateIn` 1985, `DateOut` 2021 y capacidad 1.296. | Mostrar la salida de servicio según ese inventario. Revisar la definición de fecha y confirmar con operador. PyPSA reutiliza GPD, por lo que la coincidencia no es una segunda prueba independiente. |
| Cálculo sobre las coordenadas del puerto y la central | 5,67 km entre los puntos por Haversine, radio terrestre de 6.371 km. | Proximidad aproximada entre referencias puntuales. No mide distancia por vía, perímetro, cadena de suministro ni transporte efectivo. |

Fórmula editorial para la ficha · «Central de Sines. Potencia histórica registrada de 1.296 MW. PyPSA sitúa la salida en 2021. Las fuentes emplean fechas de inicio diferentes». A continuación se muestran los campos originales y sus definiciones. Si se desconoce el criterio de una fuente, indicar «por verificar».

### B. Gas entre Argelia y España

**Consulta de referencia.** Año natural 2023 como ejemplo cerrado, importaciones de España (`724`), socio Argelia (`012`) frente a mundo (`000`). Producto HS `271121`, gas natural en estado gaseoso. Repetir por separado para gas natural licuado `271111`. Conservar la revisión HS realmente devuelta, régimen aduanero, transporte y segundo socio en niveles de total, unidades y banderas. Confirmar que el socio corresponde a la definición que se desea estudiar. Usar cadenas para códigos con ceros iniciales.

1. Obtener la fila bilateral y la fila mundo en el mismo extracto o edición. En una tabla detallada, excluir subtotales solapados antes de agregar. No sumar la fila mundo y los países. Comprobar límites de paginación con recuento y metadatos de disponibilidad.
2. Para valor, calcular **100 × valor de las importaciones españolas atribuidas a Argelia / valor mundial de las importaciones españolas**. Fijar producto, clasificación, moneda, declarante y periodo. Si no hay numerador, si el denominador es nulo o cero, si hay supresión o si las bases difieren, mostrar «No calculable» con causa. Un cero comunicado con total positivo sí da 0 %.
3. Para volumen, contrastar las estadísticas energéticas con una unidad explícita y compatible. No deducir metros cúbicos a partir de dólares. Si hay una conversión entre energía y volumen, publicar factor, periodo y condiciones de referencia. No mezclar poder calorífico superior e inferior.
4. Si se agrupan gaseoso y licuado, sumar numeradores compatibles y denominadores compatibles antes de dividir. Mostrar el resultado por modo y conjunto. No promediar porcentajes. El valor varía con los precios.
5. Presentar comercio, capacidad anual nominal y flujo observado por punto en carriles separados. El repositorio asigna 10,5 bcm/año a Medgaz en un script. Ese valor requiere una referencia fechada antes de publicarse. Una cuota de importación no equivale a dependencia sobre consumo ni a utilización del gasoducto.

**Prueba aritmética inventada para la suite, sin cifras de países reales.** Si un proveedor aporta 20 de 80 unidades monetarias en gaseoso y 10 de 20 en licuado, las cuotas son 25 % y 50 %. El total es 30 de 100, es decir, 30 %. Una media simple daría 37,5 %. No publicar esos ejemplos como observaciones.

**Extensión geopolítica.** Calcular la concentración HHI como la suma de cuadrados de las cuotas de cada proveedor en escala 0–1, indicando bien su escala. Con repartos completos 50/50 y 100/0 debe dar 0,5 y 1. Omitir el indicador si hay socios desconocidos, solapados o suprimidos que impiden reconstruir el reparto. Para bloques, fijar miembros, excluir operaciones internas si se mide exposición exterior y sumar flujos antes de obtener cuotas. Ningún HHI prueba por sí solo vulnerabilidad o intención política.

### C. Cobre de Chile y Perú

Primero se comparan funciones de instalaciones con las definiciones del [diagnóstico](01-analisis.md). Después se incorporan toneladas de cobre contenido en producción minera, producción refinada y reservas en series distintas. Solo se cruza por año cuando las definiciones son compatibles. Finalmente pueden estudiarse exportaciones de `260300` (minerales de cobre y concentrados) y `740311` (cátodos y secciones de cátodos de cobre refinado), fijando revisión HS. El segundo código no abarca todo el cobre refinado.

Un arco de exportación nacional termina en un territorio comercial. Para afirmar que un cargamento salió de una mina o de un puerto hacen falta registros adicionales. Si faltan, se puede guardar la hipótesis con las pruebas pendientes, claramente separada de los hechos.

## 4. Condiciones de aceptación de cada fuente

1. **Permisos y edición.** Ficha con titular, URL, versión, fecha, huella, método, ámbito, idioma, cita y permisos por operación. Si un permiso es desconocido, excluir de esa operación. El permiso de descargar no garantiza el de distribuir. Registrar atribuciones también en PNG, PDF, CSV y cuaderno.
2. **Contrato.** Definir el grano exacto, clave candidata, campos requeridos, precisión y unidad. Hacer fallar la actualización de la capa si cambia un campo crítico. Guardar originales restringidos fuera del artefacto público y de los registros de depuración.
3. **Identidad.** Enlazar primero identificadores estables con linaje conocido. Después proponer coincidencias por alias, país, tipo, periodo y distancia. Los casos ambiguos pasan a revisión. No fundir plantas, grupos y centrales por cercanía. Conservar la rectificación, con evidencia y autoría.
4. **Calidad.** Pruebas de rango, geometría, duplicación, integridad de enlaces, fechas y unidades. Publicar las tasas de cobertura y ausencias con denominadores. Tratar cambios bruscos, por ejemplo una pérdida de más del 5 % de filas o 3 puntos de cobertura, como alertas que requieren revisión, no como correcciones automáticas.
5. **Publicación reversible.** Ensayar reconstrucción desde la edición fijada, comparar cifras de control, revisar condiciones y generar manifiesto de artefactos permitidos. Cambiar el puntero de versión de forma atómica. Ante fallo, mantener la última edición válida con su fecha. Para una retirada de derechos, retirar también los artefactos afectados.
6. **Prueba de procedencia.** Desde una cifra llegar en dos acciones a las filas, filtros, fuente y cálculo o a la referencia autorizada si las filas no se pueden exponer. Una conclusión guardada conserva los límites que tenía al producirse.

[Diagnóstico](01-analisis.md) · [Diseño y arquitectura](02-propuesta.md) · [Plan de ejecución](04-plan.md)

