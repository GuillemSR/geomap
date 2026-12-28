# Verificación de GeoMap 6.0

El corte de investigación `6bc5cbde7e40` reúne 2.282 tablas, incluidas las 379 del atlas base. La publicación de código [`a85c5f8`](https://github.com/GuillemSR/geomap/commit/a85c5f89cadb8529a3872c45188f00ff9b9924cd) permite preparar esta edición. Las tablas de investigación se generan localmente. Consulta [Recuperación](RECUPERACION.md) para utilizar los archivos de entrega o reproducir los datos.

## Qué se comprobó

| Parte | Resultado |
|---|---|
| Código | 194 pruebas de TypeScript en 16 archivos, comprobación de tipos, formato, ESLint y compilación de producción |
| Datos | 52 pruebas de Python, auditoría de las doce ediciones instaladas en el origen y en el sitio compilado |
| Escritorio | 106 pruebas de navegador sobre el ZIP extraído, con presencia obligatoria del Observatorio y el catálogo comercial |
| Cuaderno | Tres repeticiones de cuatro pruebas de escritura y recuperación, entre ellas una con dos pestañas y un bloqueo real |
| Intercambio | Las 57 vistas y siete comparaciones de los casos nuevos se trasladaron al HTML sin conexión. Se verificaron también los tres casos heredados y la recuperación de una edición anterior |
| Inventario | 385 series y 570 filas de cobertura por nivel territorial. La suma de los recuentos reproduce las 1.621.291 observaciones |
| Libro | Once hojas verificadas con un segundo lector de Excel. Al volver a generarlo coinciden todas las partes del documento, salvo la fecha de creación |
| [Comparador](comparador/README.md) | 370 series, 1.077.919 observaciones y sus marcas verificadas frente a las tablas originales. CSV comprobados con España y Portugal, Japón y Chile, y un caso sin años comunes |
| Carpeta de consulta | Los 27 archivos de la entrega se abrieron o verificaron desde el ZIP. Se recorrieron la portada, el comparador y los diez documentos HTML desde una dirección local. Las pruebas de diseño cubrieron anchuras de 1.024 a 1.920 píxeles |
| Entregas | ZIP de escritorio de 186,83 MiB, HTML de 242,81 MiB, guía de 19 páginas y ejemplo de informe de España de siete páginas |

Los recorridos cubren navegación con y sin WebGL, teclado, recuperación de descargas incompletas, enlaces históricos y privacidad de las notas e importes personales. Las revisiones automáticas de accesibilidad con axe se limitan a las pantallas y controles ejercitados. Para el HTML portátil y el comparador se sirvió cada archivo por HTTP local y se desconectó el navegador durante la interacción. Se confirmó que ninguna consulta necesitaba descargar recursos externos. En este ordenador la política del navegador impide probar la apertura directa por `file://`.

La validación local usó Node.js 24.22.3, Python 3.12.14 y Chromium 156.0.8078.79. El análisis de npm informó de cero vulnerabilidades conocidas al revisar la versión bloqueada de las dependencias el 28 de diciembre de 2026. La comprobación de GitHub se ejecuta con el atlas base incluido en el repositorio. La validación ampliada requiere las tablas locales de investigación.

## Integridad y recuperación

Una copia nueva obtuvo las 56 entradas estadísticas y el archivo de Natural Earth a partir de las revisiones fijadas. Con las dependencias instaladas, una segunda copia recuperó los 57 archivos del ZIP de fuentes y regeneró la edición con la red deshabilitada para el proceso de cálculo. La revisión y las huellas SHA-256 de todas las tablas coincidieron. Una segunda restauración añadió cero archivos. También se ensayaron un archivo alterado, un conflicto local, una entrada ausente y una ruta adicional.

El control comercial recorre los 33.900.195 registros bilaterales agregados por producto y año. Contrasta los totales en dólares con las matrices del atlas y las coincidencias con los 100 productos del catálogo anterior. La serie de 2024 es provisional. La comprobación de integridad detecta discrepancias con la copia de referencia. Los proveedores pueden publicar revisiones posteriores.

Entre las comprobaciones contables y territoriales se incluyen 1.223 tasas de precios, 123 variaciones de PIB real, 62 saldos de las administraciones públicas, 31 ejercicios tributarios, 2.208 coincidencias de series autonómicas y 962 sumas comarcales. Las definiciones, niveles de cobertura y fechas de las series se detallan en [Método](METODO.md), [Laboratorio](LABORATORIO.md) y [Comercio](COMERCIO.md).

## Tiempos de respuesta

Las pruebas se realizaron en Linux, con 4 procesadores lógicos disponibles de un AMD EPYC 9V74 80-Core Processor, a 1.440 × 900 píxeles, movimiento reducido y zoom del 100 %. Se utilizó la compilación de producción en un servidor local. Los tiempos dependen del equipo, el navegador y la carga. Los percentiles resumen las repeticiones descritas en cada ensayo. El p50 es la mediana y el p75 es el valor que alcanza o mejora el 75 % de las mediciones.

### Observatorio y Laboratorio

Cada fila resume 9 aperturas con caché desactivada en local y otras 9 con la conexión limitada a 20 Mbit/s de descarga, 5 Mbit/s de subida y 60 ms de latencia. El cronómetro espera el contenido de la vista, las tipografías y dos fotogramas. Los bytes de tablas corresponden a los cuerpos codificados de los archivos `.bin`. La memoria es la mediana del espacio de objetos JavaScript tras solicitar una recogida de memoria. Excluye la memoria del resto del navegador.

| Consulta | Local p50, ms | Limitada p50, ms | Limitada p75, ms | Tablas, bytes | Ahorro en tablas | Memoria local, MiB |
|---|---:|---:|---:|---:|---:|---:|
| Resumen nacional de España | 756 | 1.352 | 1.377 | 868.753 | 55,8 % | 10,0 |
| España y Portugal en diciembre de 2023 | 817 | 1.337 | 1.354 | 810.321 | 57,5 % | 9,7 |
| Salarios y precios | 632 | 1.150 | 1.251 | 581.431 | 65,3 % | 8,8 |
| Barcelona y su provincia | 723 | 1.575 | 1.598 | 1.559.398 | 41,3 % | 13,2 |
| Pirámide de Japón | 647 | 1.391 | 1.461 | 1.418.222 | 43,6 % | 10,5 |
| Dependencia energética y combustibles | 776 | 1.084 | 1.107 | 639.121 | 63,1 % | 9,0 |
| Estudio de dependencia | 755 | 1.109 | 1.140 | 691.725 | 61,3 % | 9,4 |
| Balance eléctrico | 700 | 1.200 | 1.242 | 682.628 | 61,6 % | 9,9 |
| Aceite de oliva virgen extra, 150920 | 680 | 1.189 | 1.238 | 776.608 | 68,1 % | 9,5 |

La referencia del ahorro es `c5405ffe0a33`, con las mismas 385 series y la matriz comercial completa. La edición `6bc5cbde7e40` separa el directorio de países de los inventarios de activos. Ninguna de las aperturas estadísticas solicitó MapLibre ni la cartografía PMTiles del atlas. En la consulta de aceite se abrió un único perfil comercial, el de España. [Muestras de las consultas](mediciones/estadisticas.csv).

### Atlas

Se limitaron las conexiones con las condiciones anteriores. Cada apertura utilizó un contexto nuevo con WebGL por software. Las acciones de búsqueda y filtro se midieron sobre el último contexto, con el mapa cargado. Los objetivos proceden de la [verificación de la edición 4](../geomap-v4/VERIFICACION.md).

| Acción | Muestras | p50, ms | p75, ms | p95, ms | Objetivo, ms |
|---|---:|---:|---:|---:|---:|
| Resumen de Sines | 30 | 1.470 | 1.842 | 2.313 | p75 ≤ 2.500 |
| Primeras sugerencias | 30 | 1.613 | 1.911 | 2.417 | p75 ≤ 2.500 |
| Mapa listo | 30 | 2.382 | 2.685 | 3.208 | p75 ≤ 4.000 |
| Buscar | 100 | 33,3 | 33,6 | 50,0 | p95 ≤ 120 |
| Filtrar por potencia | 100 | 33,4 | 33,8 | 49,9 | p95 ≤ 200 |

[Muestras de arranque](mediciones/atlas.csv) · [Muestras de interacción](mediciones/interaccion.csv)

### Relaciones

Se ejecutaron 12 sesiones independientes en local. Cada sesión parte de Comercio y vuelve a cargar esa pantalla antes de abrir la matriz. Para la primera apertura se exige un p75 de hasta 450 ms y un máximo de 150.000 bytes entre las dos tablas de España y Argelia. Al volver a abrirla se comprueba que no se solicite ninguna tabla adicional.

| Acción | p50, ms | p75, ms | p95, ms | Bytes de tablas en el primer ensayo |
|---|---:|---:|---:|---:|
| Comparar productos | 68,0 | 76,7 | 88,0 | 108.449 |
| Reabrir la matriz | 34,9 | 37,2 | 45,2 | 0 |
| Dependencia | 183,6 | 193,9 | 1.479,7 | 240.822 |
| Corredores de gas | 134,3 | 172,1 | 706,8 | 1.359.601 |
| Simular corte | 131,9 | 151,5 | 165,2 | 0 |

El valor p95 de Dependencia llegó a 1.479,7 ms. Con doce rondas, el p95 representa aquí el caso más lento y la dispersión es alta. En Corredores de gas también conviene revisar el peor caso (706,8 ms) junto con la mediana. Se conservan las [muestras de Relaciones](mediciones/relaciones.csv) para ese análisis.

## Repetir las mediciones

Desde la raíz del proyecto con las tablas locales activas, un navegador Chromium disponible para Playwright y la aplicación compilada, ejecuta en una terminal compatible con Bash

```sh
npm run quality
ATLAS_OPENINGS=30 ATLAS_QUERIES=100 npm run measure
ATLAS_SAMPLES=12 npm run measure:research
ATLAS_SAMPLES=9 npm run measure:observatory
ATLAS_SAMPLES=9 npm run measure:observatory -- --network
```

Los archivos JSON de cada ensayo se generan en `test-results`. Guarda una copia antes de ejecutar otros recorridos de Playwright. Los CSV de esta página solo contienen magnitudes de la prueba y nombres de tablas. La aplicación no recopila telemetría de las investigaciones.
