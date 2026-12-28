# GeoMap 6 · Observatorio nacional

Atlas de investigación en español para **ordenador**. Conecta comercio internacional, flujos de energía, propiedad de infraestructuras y exposición económica. Las fichas se pueden guardar con su consulta, periodo, edición y fuentes en un cuaderno local.

**[Cómo recuperar la edición](docs/geomap-v6/RECUPERACION.md)** · **[Indicadores y territorio](docs/geomap-v6/METODO.md)** · **[Estudios y simulación](docs/geomap-v6/LABORATORIO.md)** · **[Comercio HS22](docs/geomap-v6/COMERCIO.md)** · **[Libro de datos](docs/geomap-v6/LIBRO.md)** · **[Comparador sin instalación](docs/geomap-v6/comparador/README.md)** · **[Verificación 6.0](docs/geomap-v6/VERIFICACION.md)**

**[Cuaderno de investigación y casos guiados](docs/geomap-v4/README.md)** · [Modelo del corte](docs/geomap-v4/METODO.md) · [Verificación 4.0](docs/geomap-v4/VERIFICACION.md) · [Guía de Relaciones de la edición anterior](docs/geomap-v3/README.md) · [Cómo leer las fuentes](data-pipeline/README.md#procedencia-y-criterios) · [Qué guarda cada vista](contracts/README.md)

El código del atlas está en [apps/atlas](apps/atlas). El [estado inicial del piloto](docs/geomap-v2/05-piloto.md) resume el alcance, los controles de calidad y las decisiones pendientes del [plan](docs/geomap-v2/04-plan.md). El visor de la revisión `4ac14e6` permanece separado.

## Edición de investigación 6.0

El **Observatorio nacional** integra 385 series en 12 áreas y 1.621.291 observaciones. España aporta datos nacionales en 366 series. Hay datos para 230 países y territorios y 8.135 municipios españoles, con cobertura propia para cada indicador. **Seguimiento** compara hasta doce indicadores con fechas y frecuencias explícitas. **Panorama por áreas** elige una serie por tema. **Informe** permite imprimir el panel o compartirlo en HTML con gráficos, datos CSV y una consulta reutilizable en JSON. **Poder de compra** combina salarios o pensiones con nueve opciones de precios en España y permite seguir el valor de un importe constante en otras economías.

El **Laboratorio** contiene 16 estudios, cinco simulaciones y un balance de generación eléctrica. En **Catálogo HS22** se recorren 5.606 productos y 33.900.195 registros bilaterales agregados por producto y año entre 2022 y 2024. El año 2024 es provisional. **Relaciones** enlaza ese comercio con infraestructuras, intercambios físicos, propiedad y exposición. El **Cuaderno** conserva las consultas y las fuentes de diez investigaciones guiadas, con 84 vistas en total.

El [comparador nacional en HTML](docs/geomap-v6/comparador/README.md) permite consultar las 370 series con datos nacionales sin instalar el atlas. Cada fila comparable conserva el periodo más reciente con datos para ambos países. Los [archivos de Excel](docs/geomap-v6/LIBRO.md) y CSV permiten continuar el análisis fuera del navegador.

Esta rama conserva el código, el atlas base, los identificadores de origen y las huellas SHA-256 de las entradas. Las tablas de investigación se generan en local. La compilación de referencia utiliza Node.js 24 y Python 3.12 con `venv` y `pip`. Desde la raíz de la copia de Git, ejecuta

```sh
npm ci --include=dev --no-audit --no-fund
npm run setup:research
npm run dev
```

El segundo comando prepara cinco dependencias en `.venv/geomap-6`, descarga unos 245 MiB de entradas públicas fijadas, verifica las fuentes y activa la edición. No requiere claves de API. Si se interrumpe una descarga, repítelo para continuar. La edición previa sigue activa hasta que finalicen todas las comprobaciones. En Windows se puede usar `py -3.12 data-pipeline/observatory/prepare.py --install` en lugar del segundo comando. Para trabajar con un entorno de Python propio, instala [estas dependencias](data-pipeline/observatory/requirements.txt) y ejecuta `python3 data-pipeline/observatory/build.py`.

| Para qué | Comando |
|---|---|
| Restaurar las tablas desde la entrega de escritorio sin volver a descargar las fuentes | `npm run restore:research -- /ruta/GeoMap.zip --all` |
| Preparar el [libro de datos](docs/geomap-v6/LIBRO.md) y contrastar sus cifras con la edición local | `npm run data:workbook` con las dependencias opcionales |
| [Conservar las 57 entradas originales](docs/geomap-v6/RECUPERACION.md#conservar-las-fuentes-para-recalcular) para poder volver a calcular la edición sin descargarlas | `npm run archive:inputs` tras generar la edición completa |
| Guardar la rama y el escritorio compilado en un único respaldo local | `npm run backup:research` después de `npm run package:research` |
| Verificar la integridad de todas las ediciones disponibles | `npm run data:verify` |
| Volver a calcular las tablas y comprobar que coinciden con la edición activa | `npm run data:observatory -- --check` |
| Generar un inventario legible y dos CSV de cobertura en `dist-desktop/inventario` | `npm run data:inventory` |
| Generar el comparador nacional en `dist-desktop/Comparador.html` | `node docs/geomap-v6/comparador/generar.mjs` |
| Probar el comparador y generar una ficha PDF de España y Portugal | `node docs/geomap-v6/comparador/prueba.mjs` |
| Reproducir el primer corte nacional sin el catálogo comercial ampliado | `npm run data:observatory -- --national-only` |
| Recuperar la primera edición comercial, sin la ampliación de renta y precios | `npm run data:observatory -- --first-hs22` |
| Recuperar la primera edición de poder de compra, anterior al directorio ligero | `npm run data:observatory -- --first-prices` |
| Volver a activar el corte completo tras utilizar otro | `npm run data:observatory` |

La rama de recuperación incorpora el Laboratorio reconstruido. El espacio de trabajo que contenía la 5.0 original se perdió antes de guardar una copia en GitHub. El Laboratorio se ha desarrollado de nuevo a partir de las necesidades de investigación y fuentes disponibles. Las ediciones históricas del atlas conservan sus propios datos. Las entregas de escritorio con las tablas ya incluidas se pueden utilizar directamente. La investigación es local y no comercial. Antes de redistribuir un conjunto revisa los créditos y las condiciones de cada proveedor.

El paquete de software puede probarse con los datos del atlas base. Para exigir también los recorridos nacionales y comerciales ejecuta `GEOMAP_REQUIRE_RESEARCH=1 npm run test:e2e` tras activar la edición avanzada y compilarla.

## Arranque local del atlas base

Usa Node.js 24 y npm. Desde la raíz del repositorio ejecuta

```sh
npm ci --include=dev --no-audit --no-fund
npm run dev
```

Abre en un navegador de escritorio la dirección que indique Vite. Con `npm run dev -- --port 4173 --strictPort` puedes fijar el puerto. La interfaz incluye tipografías, datos y cartografía. La consulta funciona sin claves de proveedor ni instalación de Python. La reconstrucción de fuentes tiene [requisitos adicionales](data-pipeline/README.md).

## Empezar una investigación

En una sesión nueva, tanto el ZIP como el HTML abren Sines. Pulsa **Observatorio** para empezar por España. Prueba **Poder de compra**, cambia el IPC o pulsa el icono del libro para recorrer las ocho fichas del caso salarial. En el buscador global, usa «municipio 08019», «IPC España», «relevo generacional» o el código de producto «150920». En el Laboratorio, abre **Catálogo HS22**, cambia a exportaciones y estudia los destinos del aceite de oliva virgen extra.

**Ver mundo** da acceso al inventario. En la ficha de Sines, abre el selector de casos y elige **Italia · gas → Añadir caso al cuaderno**. También puedes buscar «Mazara» o «Gas en el Mediterráneo» con Ctrl K. El caso incluye ocho vistas para examinar las compras de Italia a Argelia en 2023, distinguir dos series divergentes, investigar una infraestructura y comparar dos respuestas a un corte.

En ese mismo selector, **España · gas** reúne nueve vistas sobre Almería, Medgaz, el calendario y el límite de regasificación. **Litio y baterías** propone diez vistas sobre extracción en Chile y Australia, el comercio con China y la red de proveedores de España. Abre la vista 08 para separar el cambio observado en las dos cuotas de una conexión y revisar qué pares solo se publicaron en uno de los años. Cada aportación se puede consultar, abrir en el mapa y descargar en CSV.

**Cuaderno** abre las investigaciones guardadas. Si está vacío, muestra las historias editoriales. Con el índice puedes preparar un informe HTML autónomo, una impresión o una copia JSON. El contenido privado es opcional. **Mis vistas** gestiona el archivo, la importación, el orden y las copias de seguridad.

## Relaciones

Selecciona **Relaciones** en la barra superior. En una sesión nueva, el recorrido comercial inicial sigue el gas de Argelia a España en 2023.

| Sección | Recorrido de prueba |
|---|---|
| Comercio | Cambia entre compras y ventas, invierte el punto de vista y contrasta la cuota en dólares con el volumen de Eurostat. **Comparar productos** abre la matriz de cien códigos HS22. También puedes buscar por código con Ctrl K. |
| Flujos físicos | Inspecciona la electricidad España–Portugal por año, mes y día. En **GNL marítimo**, revisa una descarga estimada y su confianza. En **Entradas de gas**, contrasta Almería, Tarifa y seis terminales entre 2016 y marzo de 2023. |
| Corredores de gas | Compara entradas en 30 puntos y salidas en cinco, con su calendario. En Almería, selecciona 2025 y simula un corte. Ajusta la disponibilidad conjunta de regasificación, las reservas y el ahorro. |
| Propiedad | Busca Medgaz o su código P2055. Sigue Naturgy → Criteria Caixa para comprobar el cálculo por cadena. Busca otras instalaciones de la entidad. En Centrales eléctricas, escribe «Sines» o «WRI1023227». |
| Dependencia | Añade otro socio, simula una interrupción y ajusta la sustitución. Contrasta los resultados por importe y por volumen para el gas. **Red indirecta** desglosa las contribuciones de dos tramos. **Votos en la ONU** compara las cuotas comerciales y la coincidencia entre Estados de 2022 a 2024. |

Las compras de gas en USD, el gas declarado en millones de m³, las entradas a la red en GWh y las cargas estimadas en m³ de GNL líquido tienen unidades y coberturas distintas. Un arco comercial une socios. El único flujo eléctrico que se cuenta es el de los días con observaciones completas en ambos sentidos. La propiedad y la capacidad declaradas requieren consultar sus fechas. Los escenarios son ejercicios contables. Los recuentos de la Asamblea General se incluyen para investigación local no comercial. Una coincidencia de voto no demuestra una alianza.

## Otros recorridos

[Atlas de campo](docs/geomap-v2/evidencia/QA5-atlas.png) · [Comparación](docs/geomap-v2/evidencia/QA5-compare.png) · [Cuaderno](docs/geomap-v2/evidencia/QA5-book.png)

| En el buscador escribe | Qué puedes investigar |
|---|---|
| **Ejemplos** | Abre un cuaderno con catorce preguntas resueltas en la edición actual. Lee, imprime o descarga una copia sin alterar tus notas. |
| **Sines** | Abre la central y su ficha de fuentes. Compara los años de entrada de WRI y PyPSA, la salida de 2021 y la distancia al puerto. |
| **Portugal** | Inspecciona la ficha nacional y abre la comparación con España. Revisa tecnologías, MW históricos y centrales que explican el gráfico. |
| **Gas de Argelia** | Cambia de año, reconstruye la cuota española y compara volumen, cuota y concentración. El trazado de Medgaz es un esquema. |
| **GNL** | Examina doce meses de gas licuado, gas natural total y la diferencia entre ambos. Comprueba los meses ausentes y las revisiones en fuentes. |
| **Gas ruso en la UE** | Compara los orígenes en 2021 y 2024 sobre dos mapas. Desactiva «Sincronizar mapas» si quieres examinar cada año a una escala distinta. |
| **Brexit** | Cambia entre 2019 y 2020 con el Reino Unido como origen. Contrasta los miembros de fin de año con la UE-27 fija y revisa los importadores uno por uno. |
| **Cobre en los Andes** | Compara extracción y refino en Chile y Perú. Las cifras del USGS corresponden a países. Los datos de 2025 son estimaciones. |

En **Capas → Inventario** se sale del caso de dos registros. Activa puertos, centrales o redes. Usa **Filtros** para acotar tecnología, periodo, potencia, territorio o un rectángulo. Las agrupaciones dan acceso a sus filas. Con la tecla Mayús y un clic puedes fijar una referencia.

**Cuaderno → Mis vistas** permite reordenar investigaciones, leerlas por páginas, imprimirlas e importar o descargar un JSON. Las vistas se guardan en el almacenamiento local de ese navegador y origen. Una ventana privada, otro puerto o el borrado del almacenamiento pueden dejarte sin acceso a ellas. Haz copias de seguridad y marca la opción de incluir notas si quieres trasladarlas. Si editas la misma ficha en dos pestañas, puedes conservar el segundo borrador como copia. Ante un fallo de escritura se ofrece una descarga privada del borrador. El enlace contiene la consulta y la edición. Las notas y los títulos personales se quedan fuera del enlace.

| Tecla | Acción |
|---|---|
| `Ctrl K` o `⌘ K`, también `/` | Buscar en el atlas y en los títulos guardados |
| `T` | Abrir o cerrar la tabla del atlas |
| `Ctrl S` o `⌘ S` | Guardar una vista |
| `?` | Consultar la ayuda |
| `Esc` | Cerrar el nivel activo |

En **Propiedad**, las flechas recorren las coincidencias del inventario. Con una sola coincidencia puedes abrirla con Intro desde el campo de búsqueda. Esc cierra el buscador y devuelve el foco al botón que lo abrió. Los separadores de las vistas de análisis se pueden arrastrar, ajustar con las flechas o restablecer con doble clic.

## Compilación y controles

```sh
npm run quality
npx playwright install chromium
npm run test:e2e
npm run preview
```

`quality` ejecuta formato, ESLint, pruebas de TypeScript, validación de fuentes, pruebas de publicación, comprobación de tipos y compilación. Necesita Python 3.12 con la biblioteca estándar. Las pruebas de navegador consumen la compilación ya generada. De forma local también se admite `CHROMIUM_PATH` y se detecta `/usr/bin/chromium`. Para trabajar únicamente en el cliente bastan `npm run check`, `npm test` y `npm run build`. [CI](.github/workflows/atlas.yml) ejecuta las comprobaciones sobre una instalación limpia.

Para verificar el traslado entre las dos versiones, prepara el ZIP y el HTML y ejecuta `npm run test:exchange`. Chromium abre el ZIP extraído, exporta el caso con los campos privados desactivados, lo importa en el HTML en otro contexto sin conexión y recupera las consultas desde el informe. También prueba la convivencia con el cuaderno histórico. La variable opcional `ATLAS_CASE_OUTPUT` guarda una copia del caso de ejemplo y del informe comprobado en el directorio indicado.

`npm run test:documents` reconstruye el informe interactivo de la entrega y la [ficha de uso](docs/geomap-v4/uso/README.md) en `test-results/documentos`. Recalcula las muestras archivadas, comprueba los 38 archivos descargables del informe, el ZIP conjunto `GeoMap-mediciones.zip` y sus huellas, y recorre las dos herramientas en Chromium. En **Descargas → Datos y mediciones** puedes buscar por tema, nombre o formato. La descarga conjunta conserva todos los archivos aunque filtres la lista. Es una prueba del material de la entrega. Para repetir las mediciones de rendimiento con código nuevo, sigue [el procedimiento de verificación](docs/geomap-v4/VERIFICACION.md#repetir-las-pruebas).

`npm run measure:observatory` mide nueve aperturas en frío, el tráfico y la memoria tras la primera consulta de cada vista. Con `-- --network` añade una conexión simulada de 20 Mbit/s y 60 ms de latencia. La medición comprueba que la entrada estadística utiliza el directorio ligero y que la consulta HS22 solicita un único mercado. `ATLAS_SAMPLES` fija el tamaño de la muestra.

`npm run measure:research` prueba la apertura y reapertura de 100 productos en 12 contextos independientes de Chromium. Comprueba que se leen los índices de España y Argelia, con un máximo conjunto de 150 kB, que no hay nuevas descargas al reabrir la matriz y que la primera apertura cumple el objetivo de 450 ms en el percentil 75. También mide dependencia, flujo y escenario. Guarda `test-results/research.json`. Haz las mediciones sin otros ensayos intensivos y conserva los resultados antes de volver a ejecutar Playwright.

`npm run measure` mide 30 aperturas, 100 búsquedas y 100 cambios de filtro en Chromium con una conexión simulada. Escribe `test-results/desktop.json`. Ajusta `ATLAS_OPENINGS` y `ATLAS_QUERIES` para un diagnóstico corto. En un entorno sin GPU se puede establecer `ATLAS_SOFTWARE_GL=1`. Esas mediciones sirven para localizar esperas y requieren contraste en el equipo de destino. Con `npm run measure -- --stress` se simulan 100.000 centrales en memoria dentro de Playwright. La salida se guarda en `test-results/stress.json` y la edición distribuida conserva sus datos.

Para medir la variación, `node docs/geomap-v4/evidencia/medir/variacion.mjs` lanza diez ejecuciones completas con 100.000 centrales y conserva `stress.json`. Analiza las 1.000 búsquedas y los 1.000 filtros con `python3 docs/geomap-v4/evidencia/variacion.py --lectura test-results/mediciones/variacion.json`. La prueba guarda cada sesión de modo que se pueden contrastar los p95 por separado y el agregado.

Con `npm run measure:motion` se repite diez veces un desplazamiento de 30 segundos, cambiando la selección y las capas entre recorridos. Se registran los repintados de la capa de símbolos y la memoria de JavaScript tras la recolección de basura. Con `npm run measure:motion -- --canvas` se mide el mismo trazado en el mapa 2D. Las series se guardan por separado en `test-results/motion.json` y `test-results/motion-canvas.json`. Para una prueba corta usa `ATLAS_PAN_SECONDS` y `ATLAS_CYCLES`. En una estación con GPU física ejecuta `npm run measure:motion -- --headed` y mantén la ventana activa. [Método de medición](docs/geomap-v2/evidencia/README.md).

La aplicación se sirve desde la raíz de un origen HTTP. La compilación web que se debe servir está en **`apps/atlas/dist/`**. Debe conservar `licenses.md` y las fuentes de datos. El servidor ha de responder `206 Partial Content` a las solicitudes de rango de `.pmtiles` y servir las tablas `.bin` sin añadir `Content-Encoding: gzip` sobre los bytes ya comprimidos. Usa HTTPS o localhost para habilitar Web Crypto y el portapapeles. Conviene revalidar `index.html` y `editions/current.json` en cada apertura. Las vistas versionadas requieren conservar sus carpetas.

## Dos formas de distribuirlo en un ordenador

**HTML autónomo**. Ejecuta `npm run package:portable` y abre `dist-desktop/GeoMap.html` en un navegador de escritorio reciente que admita archivos locales con JavaScript. Integra los datos, los mapas y las tipografías. Usa Canvas 2D aunque WebGL esté deshabilitado. Guarda las vistas compartidas como JSON. La persistencia local de un documento `file:` varía entre navegadores y puede cambiar si mueves el archivo. Descarga el cuaderno antes de trasladarlo. Para probarlo, `npm run test:portable` sirve únicamente el HTML y desconecta el navegador tras la carga. En equipos que permiten la navegación local añade `-- --file` para probar el archivo directamente.

**ZIP con servidor local y dos motores de mapa**

`npm run package:desktop` genera `dist-desktop/GeoMap.zip` con la compilación validada, su procedencia y un servidor local que solo usa las bibliotecas de Node. Extrae la carpeta `GeoMap`, entra en ella, ejecuta `node iniciar.mjs` y abre `http://127.0.0.1:4173/`. El servidor escucha en la interfaz de bucle local, comprueba los archivos al inicio y sirve únicamente el contenido listado. Las ediciones incluidas comparten las tablas idénticas. Conserva `archivos.json` y utiliza el lanzador incluido para resolver cada ruta de datos. La consulta del atlas funciona sin conexión. Cada perfil y origen del navegador tiene su propio cuaderno.

Con la edición de investigación activa, `npm run package:research` añade al ZIP **Observatorio.html**, 16 capturas ampliables, el informe nacional de España, siete nuevos cuadernos importables con sus informes y el inventario del catálogo. También genera los PDF imprimibles `Observatorio.pdf` y `Panorama.pdf` en `dist-desktop/guia6/`. Requiere Chromium. `npm run documents:research` vuelve a producir solo este material a partir de una compilación actual. `GEOMAP_REQUIRE_RESEARCH=1 npm run test:research` valida el ZIP completo y abre la aplicación extraída con Playwright.

El mapa usa MapLibre GL de inicio. Si WebGL está deshabilitado, pulsa **Usar mapa 2D**. También puedes cambiar el motor en **Atlas → Opciones de mapa**. Ambos usan la misma cartografía y mantienen la consulta. El trazado y la colocación de rótulos pueden variar. El motor elegido se guarda en ese navegador y queda fuera de vistas, enlaces y cuadernos.

Después de generar el ZIP, `python3 data-pipeline/check_desktop.py` comprueba la extracción en un directorio temporal, las respuestas HTTP de rango y el rechazo de un archivo truncado. `npm run test:desktop` añade todos los recorridos de Playwright contra el servidor extraído. Las dos opciones conservan el ZIP original.

## Estructura

- [Guía de mantenimiento](docs/geomap-v4/MANTENIMIENTO.md) con los componentes, límites de memoria y verificaciones de cada formato.
- [Cliente](apps/atlas/src) con React, TypeScript, Vite, MapLibre GL, PMTiles y Zustand.
- [Preparación de datos](data-pipeline/README.md) con Python, DuckDB, geometrías, afirmaciones permitidas y recuperación de ediciones.
- [Contratos de datos y vistas](contracts/README.md) con las unidades internas, identificadores y privacidad.
- [Pruebas de navegador](apps/atlas/tests), [revisión visual](design-qa.md) y [análisis original](docs/geomap-v2/README.md).
- `npm run dev:legacy` y `npm run build:legacy` conservan la referencia anterior. La salida de esa compilación se guarda en `dist-legacy/`. El directorio histórico `public/` contiene material de estudio con permisos distintos de los del atlas.

El atlas es un piloto local. Verifica las fuentes y los derechos de cada capa antes de redistribuirlo. La potencia histórica, la producción nacional, el volumen importado y el tránsito físico miden cosas diferentes.
