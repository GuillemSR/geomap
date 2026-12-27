# GeoMap · Qué tenemos y qué merece una segunda versión

**26 de diciembre de 2026 · Revisión local `4ac14e6` · Solo ordenador**

La prioridad es investigar recursos, energía, infraestructuras y relaciones geopolíticas. La decisión central es qué preguntas puede responder el mapa con rigor. El código y los archivos permiten medir la situación actual. Los hábitos del público, el interés por cada función y los objetivos de experiencia siguen siendo hipótesis que se deben probar.

## 1. Objetivo y diagnóstico

El único commit describe una plataforma de visualización geoespacial. La aplicación permite activar familias de puntos, superponer líneas, filtrar por regiones y bloques políticos e inspeccionar fichas. La combinación de esas capas sugiere un producto especializado en la **geografía física de la economía mundial**.

Hoy permite localizar activos. El salto de valor está en poder preguntar «¿qué parte de las compras españolas de gas procede de Argelia, qué infraestructura existe entre ambos países y qué parte de la respuesta puedo demostrar?». Hacen falta tres evidencias diferentes para hablar de comercio, capacidad y flujo físico. La interfaz actual puede dibujar una línea y enseñar una capacidad escrita en un script. Carece de series de comercio y mediciones de tránsito.

**Recomendación.** Reconstruir el núcleo de datos y la experiencia en paralelo a la aplicación actual. Conservar su alcance temático, los materiales con permiso, los casos de prueba y el motor de mapas mientras cumpla sus objetivos. La unidad que el usuario guarda debería ser una investigación reproducible que contenga una pregunta, un ámbito, un periodo, una selección, las fuentes y las limitaciones.

| Pregunta | Respuesta de la versión actual | Resultado que debería poder guardarse |
|---|---|---|
| ¿Qué hay en Sines? | Puntos que dependen de capas activas. El puerto está asignado al país equivocado. | Puerto y central diferenciados, con historial, ubicación, fuentes y grado de certeza. |
| ¿Qué proporción de las importaciones de gas se atribuye a Argelia? | Una línea sin serie de flujos. | Numerador, total mundial del declarante, periodo, producto, magnitud, cobertura y cita. |
| ¿Qué papel tienen Chile y Perú en el cobre? | Registros por material principal, con instalaciones de tipos distintos. | Separar extracción, transformación, producción nacional y comercio de concentrado o metal refinado. |
| ¿Qué cambia al pasar de país a bloque? | Listas fijas de miembros. | Lista fechada, criterio de agregación y opción de excluir intercambios internos. |

## 2. Qué hay realmente en los archivos

Mediciones de archivos y pruebas de la aplicación. [Resultados completos](evidencia/medidas.json) y [método de reproducción](evidencia/README.md).

| Conjunto | Magnitud observada | Consecuencia |
|---|---:|---|
| Energía, WRI 1.3.0 | 34.936 registros | El inventario se publicó el 2 de junio de 2021. WRI [dejó de mantenerlo](https://github.com/wri/global-power-plant-database). Las observaciones tienen fechas diferentes. |
| Minería, ICMM v1 septiembre 2025 según el fichero | 8.507 registros | 17 valores de tipo, incluidas instalaciones mixtas. Solo 7.796 dicen exactamente `Mine`. No acredita explotación activa. |
| Puertos, Natural Earth | 1.081 registros | 52 llevan `UNK`, ninguno lleva `PRT`. El nivel cartográfico se transformó en «tamaño» sin tonelaje que lo sustente. |
| Total de puntos | **44.524** | Los identificadores son únicos dentro de cada archivo y las coordenadas pasan el control de rango. Eso no garantiza una entidad por fila ni un país correcto. |
| Redes | **56 líneas y 112 extremos** | 23 gasoductos, 19 oleoductos y 14 rutas marítimas esquemáticas. Los dos extremos de cada línea son objetos de dibujo. |

### El país se pierde antes de llegar al mapa

[El conversor](../../scripts/convert-ports.js) devuelve el primer rectángulo que contiene el punto. Francia aparece antes que España, y España antes que Portugal. Barcelona y Bilbao terminan en Francia. Oporto, Lisboa y Sines quedan en España. Singapur figura en Indonesia. El GeoJSON original de puertos coincide byte a byte con [el archivo de Natural Earth contrastado](https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_ports.geojson). La asignación la añade GeoMap.

Crucé los puertos con dos referencias. Primero busqué un código portuario único por nombre normalizado y distancia en una copia etiquetada de UN/LOCODE 2025-1. Después exigí que el punto tocara un único país coincidente en la capa de Natural Earth 1:10 millones. El conjunto de candidatos cambia con la tolerancia.

| Radio máximo | Código único | Coinciden código y país del polígono | GeoMap discrepa o carece de país |
|---|---:|---:|---:|
| 5 km | 417 | 246 | 80 |
| 10 km | 470 | 277 | 85 |
| 20 km | 499 | 298 | 94 |

En la última fila hay **90 países distintos de la referencia y cuatro sin asignación**. Es una lista de revisión, con sesgo hacia nombres coincidentes y puntos en tierra. No permite estimar un porcentaje mundial de error. Hay 439 puntos que no intersectan ningún polígono de país. Para un puerto en el agua es perfectamente posible. Cambiar rectángulos por polígonos tampoco resolvería el problema completo. Conviene conservar código oficial, jurisdicción declarada, prueba geométrica, excepciones y decisión editorial por separado.

### El tiempo altera la respuesta

- **Filtro de 2019.** Al aplicar el rango 2019–2019 en el motor actual, pasan 18.074 registros. Solo 585 llevan ese año y los otros 17.489 carecen de fecha. [FilterEngine](../../src/services/filtering/FilterEngine.js) continúa con el siguiente filtro al encontrar un valor no numérico. Con un intervalo activo, los desconocidos deben mostrarse fuera del total salvo inclusión expresa.
- **Potencia.** El CSV conserva el año de referencia de la capacidad, vacío en 20.049 filas. El máximo observado son 22.500 MW y hay tres instalaciones por encima de los 10.000 que admite el control actual. Las unidades y el intervalo deben proceder del campo consultado.
- **Generación.** [El conversor de WRI](../../scripts/convert-power-plants.js) toma el último valor estimado positivo que encuentra y pierde el año y el método. El CSV contiene columnas de estimaciones para 2013–2017 y generación comunicada para 2013–2019. Reimportar desde el CSV conservando ambas series, incluidos los ceros.
- **Bloques.** [La configuración](../../src/config/geography.json) contiene cinco listas sin vigencia. Congelar la composición o reconstruirla por periodo son preguntas distintas. El selector debe hacerlo explícito.

### Qué se puede decir sobre el cobre

Dentro de la edición local, al exigir que el material principal sea `copper`, se obtienen estas cifras. Son agregados de auditoría. La licencia de redistribución de las fichas individuales está pendiente.

| Territorio | Registros | Tipo exactamente Mine | Incluye Mine, también instalaciones mixtas | Confianza Very Low |
|---|---:|---:|---:|---:|
| Chile | 95 | 80 | 86 | 36 |
| Perú | 32 | 28 | 31 | 2 |

«95 minas activas» sería una conclusión injustificada. Cambiar la definición modifica la comparación, y excluir de golpe los registros menos seguros afecta mucho más a Chile. La aplicación debería dejar alternar las definiciones y mostrar cuánto se excluye. Para producción se necesitan toneladas y año, con distinción entre mineral y contenido metálico. Para comercio se necesitan mercancías y contrapartes.

En toda la capa minera, 1.624 registros tienen `Very Low`. [El esquema](../../src/config/datasets.json) expresa `high` para el conjunto y convierte `groupNames` en «compañía». Este campo contiene también nombres y alias. No se debe inferir el propietario. Falta, además, el atributo `developmentStage` que solicita el catálogo de filtros.

## 3. Recorrido de escritorio comprobado

Se usaron Chromium y Playwright en 1440 × 1024. El acceso a CARTO fue rechazado por el proxy. Para aislar la lógica se sustituyó **solo en la prueba** la respuesta del estilo por un fondo local de Natural Earth a 1:50 millones y se centró la cámara por código en Sines. No hay cambios en la aplicación. Las capturas con ese fondo permiten juzgar las interacciones y los paneles, no la calidad del estilo de CARTO.

| Paso y captura | Qué observé | Criterio de producto |
|---|---|---|
| 1. [Abrir](evidencia/inicio.png) | El inicio vacío es intencionado. La búsqueda de Sines con las capas apagadas sigue mostrando cero. El fallo externo del mapa queda oculto. | Buscar en el catálogo completo. Abrir la capa al elegir. Diferenciar carga fallida, capa inactiva y cero coincidencias. |
| 2. [Activar energía con fondo local](evidencia/puntos-ne.png) | Los grupos ayudan a ver concentraciones, pero se pisan e invaden el mapa. Al pulsar grupos de 5 y 29 se registró el clic, sin ficha ni cambio de zoom. | Resumen por país a escala mundial. En detalle, agrupación local, lista navegable y ampliación con teclado o ratón. |
| 3. [Buscar Sines y abrir el puerto con fondo local](evidencia/sines.png) | El buscador encuentra un registro en Puertos. La ficha mezcla «Spain» y «Pequeño» y el contador dice «1 puntos». No permite comprobar el origen de la clasificación. | Inspector persistente con idioma coherente, fuente junto al dato y distinción entre dato ausente y valor cero. |
| 4. [Filtrar por Portugal con fondo local](evidencia/sinresultados.png) | El resultado cae a cero y la ficha permanece sobre una zona sin marcador. La lista muestra 479 puntos para Portugal, correspondientes a otro ámbito. | Si la selección queda fuera del filtro, indicarlo y ofrecer recuperarla. Etiquetar universo y coincidencias. |
| 5. [Activar rutas marítimas](evidencia/redes.png) | La pestaña de redes muestra 168 rutas y 42 marítimas. El recuento cuenta geometrías de todos los tipos. | Contar identidades de rutas y separar extremos. Mostrar si cada red participa en el filtro geográfico. |

**Otros comportamientos repetibles.** En una carga fría la primera apertura de Países dio una lista vacía. Tras volver desde Categorías aparecieron 173 entradas. Con Energía y Europa seleccionadas, cambiar a Países dejaba 10.764 puntos aunque se indicaban cero países seleccionados. «Nada» devolvía 34.936. La instancia memorizada de [GeographicFilter](../../src/components/sidebar/GeographicFilter.jsx) puede construirse antes de cargar los países. Cambiar el nivel en [el estado](../../src/store/useMapStore.js) tampoco vuelve a filtrar. Además, 125 puntos no resuelven país con el diccionario actual.

**Accesibilidad.** Los interruptores de red admiten teclado y hay etiquetas para varios controles. Los campos numéricos de rango carecen de etiquetas programáticas específicas, hay controles interactivos anidados y faltan equivalentes tabulares para recorrer el mapa. El contraste de textos secundarios merece medición. La revisión no constituye certificación WCAG ni prueba con lectores de pantalla.

## 4. De dónde vienen los límites técnicos

| Evidencia | Interpretación y decisión |
|---|---|
| [App](../../src/App.jsx) y [DataRegistry](../../src/services/data/DataRegistry.js) cargan y normalizan colecciones secuencialmente y después descargan las redes. | Las cinco respuestas de datos suman 20.378.605 bytes decodificados antes de activar capas. Su compresión gzip simulada por separado suma 1.948.379 bytes. La primera cifra no es tráfico de red medido. Preparar consultas e índices fuera del hilo de interfaz. |
| [Map.jsx](../../src/components/map/Map.jsx) reúne más de 1.100 líneas y vuelve a formar GeoJSON al filtrar. | Separar estilo, adaptación de datos, interacción y selección. MapLibre 5.16 instalado devuelve promesas para `getClusterLeaves` y `getClusterExpansionZoom`. La aplicación les pasa callbacks. En la prueba ambos grupos permitían zoom 3 según la API y seguían en 2 tras el clic. |
| [DataMerger](../../src/services/data/DataMerger.js) omite la deduplicación con una fuente. Con varias decide por radio y escanea lo ya aceptado. | Hoy cada colección tiene una fuente. Al añadir otra, dos unidades de un complejo podrían desaparecer. Además, la ruta de prioridad configurada no incluye `properties`. Resolver identidad y linaje durante la ingestión. |
| [El panel](../../src/components/sidebar/CategoryPanel.jsx) pide como máximo 200 valores para una faceta. | Hay 10.144 textos de propietario distintos y no vacíos en WRI. Buscar sobre el índice completo, paginar y señalar homónimos. |
| [generateNetworksV2](../../scripts/networks/generateNetworksV2.js) suaviza puntos elegidos manualmente y puede asignar `Operational` por defecto. | Etiquetar como esquemas o excluir. Mantener el caso del antimeridiano. El script anterior produce otras salidas que no usa la vista principal. |
| [InfrastructurePanel](../../src/components/sidebar/InfrastructurePanel.jsx) cuenta todas las geometrías y el mapa usa visibilidad independiente de los filtros de puntos. | Una consulta común debe definir qué significa «en este país» para cada capa. Un extremo en el país, atravesarlo y comerciar con él son relaciones distintas. |
| Vite publica `public/`. Los datos se interpolan en cadenas HTML para las fichas. | Entregar solo columnas permitidas y renderizar textos como texto, con enlaces validados. Revisar también el permiso de publicar las fuentes originales. |
| La compilación de referencia terminó con advertencia de tamaño. ESLint reprodujo 10 errores y un aviso. No hay script de pruebas. | Capturar primero invariantes de producto. Las alertas de estilo del código no justifican por sí solas una reescritura. |

## 5. Experimento de arquitectura y decisión

Preparé subconjuntos de las mismas 14 columnas de las centrales, comprobé la igualdad de filas en ambos sentidos con DuckDB y comparé tamaños. El JSON compacto contiene solo el array de registros. Las cifras dependen de la versión del compresor.

| Ámbito WRI | Filas | JSON compacto | JSON gzip, nivel 6 | Parquet Zstandard |
|---|---:|---:|---:|---:|
| Mundo | 34.936 | 11.423.971 B | 1.334.943 B | 1.078.960 B |
| España y Portugal | 1.298 | 409.440 B | 45.656 B | 44.128 B |

En el piloto la diferencia entre formatos comprimidos es de **1.528 bytes**. Seleccionar solo el ámbito necesario tiene mucho más efecto. Estos tamaños no miden tiempo de renderizado, coste de descompresión ni memoria. No hace falta enviar un motor SQL al navegador para consultar el primer subconjunto. DuckDB ya resulta útil durante la preparación.

Una segunda prueba con [powerplantmatching de PyPSA](https://github.com/PyPSA/powerplantmatching/tree/4832b83fb64b91c29b1ff179c8e6302666721e55) muestra 302.301 filas en 36 países, de las que 277.971 pertenecen a Alemania. España aporta 3.048 y Portugal 646. Hay referencias a `GPD` en 573 y 385 filas respectivamente. Los recuentos reflejan granularidad y cobertura heterogéneas. Sumar esos registros a WRI duplicaría activos y confundiría crecimiento con cambios de fuente.

**Conclusión.** Conviene rehacer la experiencia y los contratos de datos para impedir errores de interpretación. La ampliación territorial debe depender de la calidad y los derechos de cada capa. Mantendría la versión actual como control de regresiones hasta que la nueva supere pruebas con tareas de investigación reales.

Siguiente lectura · [Diseño y arquitectura](02-propuesta.md) · [Fuentes](03-fuentes.md) · [Plan de ejecución](04-plan.md)

