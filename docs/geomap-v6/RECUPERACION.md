# Conservar y recuperar GeoMap 6.0

## Qué guardar

| Pieza | Contenido | Dónde está |
|---|---|---|
| Código | Aplicación, lector de ediciones, pruebas, compilador y catálogo base | Rama `recuperacion/geomap-6` de `GuillemSR/geomap` |
| Tablas publicadas para uso local | Las series, los mapas y las matrices comerciales, ya procesados | ZIP de escritorio y HTML portátil |
| Fuentes para recompilar | 56 archivos identificados por revisión, longitud y SHA-256, además de la cartografía heredada del atlas | [Inventario de entradas](../../data-pipeline/observatory/inputs.lock.json) y [copia local de las fuentes](#conservar-las-fuentes-para-recalcular) |
| Cuaderno personal | Vistas, orden y contenido privado opcional | Almacenamiento del navegador y copias JSON propias |

La rama de recuperación conserva el código, los controles y los identificadores de origen. Los ficheros binarios adicionales del Observatorio se preparan localmente para investigación no comercial. Una copia de la rama permite generar las tablas otra vez mientras se conserven las entradas. El ZIP de escritorio ya incluye las tablas y permite recuperar la edición sin volver a descargarlas de los proveedores.

Para trasladar el cuaderno personal abre **Mis vistas**, elige si deseas incluir notas privadas y salvedades y guarda la copia JSON por separado. La aplicación no sincroniza este contenido con GitHub. La misma instalación abierta en otro perfil o puerto puede tener un cuaderno vacío. En ese caso importa el JSON en el perfil nuevo. Un enlace incluye la revisión elegida, por lo que también hay que conservar la edición correspondiente.

Si otra pestaña está escribiendo en el cuaderno, **Guardando…** permanece visible hasta que se completa la escritura. Mientras esperas puedes descargar una copia privada o pulsar **Cancelar guardado** para seguir editando. El navegador puede pedir confirmación si intentas recargar con una escritura pendiente. Espera al cierre del formulario y comprueba la ficha en **Mis vistas** antes de salir. Un cierre forzado del proceso puede interrumpir una escritura.

## Recuperación sin conexión a GitHub

El archivo `GeoMap-respaldo-…zip` reúne el historial confirmado de la rama, el paquete de escritorio con sus ediciones, las instrucciones de apertura y un inventario de huellas. Si están disponibles, se añaden los PDF de la guía y del panorama nacional de la misma compilación. Extrae el respaldo en una carpeta local y abre **INICIO.txt**. Para recuperar el código sin GitHub, sitúate en la carpeta que contiene `GeoMap.bundle` y `GeoMap.zip`. Con Git y Python 3.12 ejecuta

```sh
git clone --branch recuperacion/geomap-6 GeoMap.bundle proyecto
cd proyecto
git rev-parse HEAD
python3 data-pipeline/observatory/restore.py ../GeoMap.zip --all
```

Comprueba que el identificador de Git coincide con el de **INICIO.txt**. Usa la rama que figure allí si el respaldo procede de otra rama. La copia restaurada tiene el archivo local como origen. Los ficheros de desarrollo se recuperan sin conexión. Para volver a compilar la aplicación hace falta instalar las dependencias de Node con `npm ci`. Para abrir la aplicación ya compilada basta el ZIP de escritorio y Node.js 24.

Las huellas internas de **SHA256SUMS** permiten detectar errores de almacenamiento. Para verificar también la procedencia compara la huella del archivo exterior con una referencia que hayas guardado por separado. Mantén una copia fuera de la máquina de trabajo.

## Abrir una entrega existente

1. Extrae toda la carpeta `GeoMap` del ZIP. En un equipo con Node.js 24, abre una terminal en esa carpeta y ejecuta `node iniciar.mjs`.
2. Visita en un navegador de escritorio la dirección que muestra la terminal. La predeterminada es `http://127.0.0.1:4173/`. Mantén la terminal abierta durante la sesión.
3. Pulsa **Observatorio** para abrir España. Para familiarizarte con las herramientas abre `Observatorio.html` junto a `LEEME.txt`. Los ejemplos se encuentran en `Ejemplos`, las dos tablas del catálogo en `Inventario` y la procedencia en `DATOS.md`.

El lanzador comprueba las huellas al principio y antes de servir cada tabla. Si encuentra archivos incompletos, vuelve a extraer el ZIP en otra carpeta. No arrastres tablas fuera de `sitio/editions/objetos`. Una sola copia física puede dar servicio a muchas ediciones.

## Recuperar la instalación de desarrollo

Para obtener la rama de recuperación en otra máquina usa una carpeta nueva. Desde la terminal ejecuta

```sh
git clone --branch recuperacion/geomap-6 --single-branch https://github.com/GuillemSR/geomap.git geomap-6
cd geomap-6
npm ci --include=dev --no-audit --no-fund
```

El lector web y las herramientas de desarrollo se prueban con Node.js 24. Las utilidades de datos se prueban con Python 3.12. Elige una de las dos formas siguientes de activar las tablas.

### Con el ZIP de escritorio

La restauración de los datos solo utiliza la biblioteca estándar de Python. Funciona incluso sin instalar las dependencias de desarrollo de Node. Indica la ruta real de tu ZIP.

```sh
npm run restore:research -- /ruta/GeoMap.zip --check --all
npm run restore:research -- /ruta/GeoMap.zip --all
```

La primera orden verifica sin activar. La segunda recupera las ediciones registradas que existan en ese archivo y selecciona su edición activa. Sin `--all` solo se recupera la activa. Para restaurar una versión concreta, añade por ejemplo `--revision e880838ec8a3`. En Windows la orden equivalente es `py -3.12 data-pipeline/observatory/restore.py C:\ruta\GeoMap.zip --all`.

La herramienta lee exclusivamente manifiestos registrados en [editions.lock.json](../../data-pipeline/observatory/editions.lock.json) y los objetos que estos identifican. Para cada objeto se comprueban tamaño y huella. Se validan los cálculos antes de cambiar `current.json`. Si una carpeta local contiene una versión distinta bajo el mismo identificador, la operación se interrumpe para preservarla. El ZIP conserva los datos procesados. Los archivos estadísticos originales siguen siendo necesarios si se quiere cambiar la transformación.

### Desde las fuentes

```sh
npm run setup:research
npm run data:observatory -- --check
```

La preparación crea un entorno aislado en `.venv/geomap-6`. La primera ejecución descarga las entradas fijadas en el inventario y comprueba sus huellas. Una descarga fallida puede reintentarse con la misma orden. La caché verificada se reutiliza. Un cambio de contenido con el mismo identificador de origen detiene la compilación. Para repetir el cálculo sin red, conserva también el entorno de Python, la carpeta `data-pipeline/cache/observatory` y el fichero `data-pipeline/cache/countries.geojson`. Utiliza `npm run data:observatory` cuando las dependencias estén preparadas.

### Comprobar y abrir

```sh
npm run data:verify
npm run dev
```

Un proyecto recién clonado abre el atlas base. Pulsa **Observatorio** en la barra superior para ver cómo activar las tablas. Si ya tienes una sesión abierta, vuelve a pulsar **Comprobar edición** después de instalar los datos. En el atlas completo aparecen tanto **Observatorio** como **Laboratorio**. Si el navegador reanuda una consulta antigua, abre la ruta `/?vista={}` para empezar desde la edición seleccionada.

Un enlace puede apuntar a una revisión anterior a las estadísticas o a un corte que no está en este ordenador. Si hay una edición compatible, GeoMap muestra su identificador antes de cambiar de versión. **Abrir el Observatorio** o **Abrir el Laboratorio** traslada la consulta. Comprueba las fechas y las fuentes de la revisión de destino antes de citar los resultados. Para reproducir las cifras originales, recupera el corte indicado en el enlace.

## Conservar las fuentes para recalcular

Si solo quieres abrir la aplicación o restaurar el corte existente, basta con el ZIP de escritorio. Para cambiar el proceso de cálculo o auditar los archivos de origen conviene conservar también una copia privada de las descargas. Después de compilar la edición completa ejecuta

```sh
npm run archive:inputs
```

El ZIP de fuentes en `dist-desktop` incorpora exactamente las 56 entradas identificadas en el inventario del Observatorio y la cartografía `countries.geojson` del atlas base. El registro `PROCEDENCIA.json` conserva las URL y las huellas SHA-256. No se incluyen otros archivos de la caché. Los archivos son copias de trabajo para investigación local. Las condiciones de reutilización varían por productor. Conserva este ZIP fuera de repositorios públicos.

Para reinstalarlos después de recuperar el código, indica el nombre real de tu copia. El primer comando solo comprueba la integridad. El segundo instala los archivos que faltan. Ambos funcionan también con `python3 data-pipeline/observatory/inputs.py` en lugar de `npm run archive:inputs --`, sin instalar módulos de terceros.

```sh
npm run archive:inputs -- --check /ruta/GeoMap-fuentes.zip
npm run archive:inputs -- --restore /ruta/GeoMap-fuentes.zip
```

El programa coteja el contenido con los inventarios de la rama recuperada antes de incorporar ningún fichero. Si la caché contiene un fichero con el mismo nombre y otra huella, conserva la copia local e indica el conflicto. Usa un sistema de archivos local compatible con enlaces físicos. La copia de fuentes y el escritorio se pueden verificar por separado.

Con Python y las [dependencias de cálculo](../../data-pipeline/observatory/requirements.txt) instaladas, utiliza `npm run data:observatory` para regenerar el Observatorio a partir de las fuentes locales. Si previamente recuperaste las tablas de escritorio, `npm run data:observatory -- --check` comprueba la igualdad de los resultados sin cambiar el corte activo.

## Ediciones registradas

| Revisión | Tablas | Alcance | Opción para recompilar |
|---|---:|---|---|
| `e880838ec8a3` | 791 | Primer Observatorio y Laboratorio, 352 series | `--national-only` |
| `5415acbaa477` | 2.248 | Añade la matriz completa de productos HS22 | `--first-hs22` |
| `c5405ffe0a33` | 2.281 | Incorpora las cestas de precios, rentas reales y consumo, 385 series | `--first-prices` |
| `6bc5cbde7e40` | 2.282 | Añade el directorio ligero de países para abrir directamente las consultas estadísticas | Opción predeterminada |

Cada una incluye las 379 tablas del atlas de referencia `c1f112539296`. Las opciones se pasan a `npm run data:observatory --`. Para dejar activa la última edición tras reproducir las históricas, termina con `npm run data:observatory`. El paquete de escritorio incorpora también las demás ediciones instaladas localmente y comparte entre ellas los objetos de contenido idéntico.

## Empaquetar con controles

```sh
npm run quality
npm run package:research
GEOMAP_REQUIRE_RESEARCH=1 npm run test:research
npm run package:portable
npm run test:portable
npm run test:exchange
npm run backup:research
```

La última orden crea en `dist-desktop` un respaldo identificado por commit, edición y huella. Requiere un clon de Git con el historial completo. Solo incluye la rama activa y sus antecesores. Antes de generarlo, revisa los cambios de código que quieras conservar y confírmalos en la rama adecuada. El directorio `apps/atlas/public/editions/` contiene las tablas de investigación locales y el selector `current.json`. Las cuatro carpetas generadas figuran en `.gitignore`. El selector `current.json` sigue bajo control de versiones para que un clon nuevo abra el atlas base. Excluye el directorio completo al confirmar cambios de código y revisa `git diff --cached --stat` antes de guardar. Un respaldo nuevo comprueba la integridad del ZIP de escritorio, su correspondencia con los archivos compilados, la restauración de las tablas disponibles y la validez del historial en un repositorio vacío.

El [libro de datos](LIBRO.md) es opcional. Para guardarlo en el mismo respaldo, genéralo con `npm run data:workbook` y utiliza `npm run backup:research -- --workbook`. Se comprueba el libro frente al mismo corte que contiene el escritorio.

Para comprobar únicamente el inventario de una copia ya creada, ejecuta `npm run backup:research -- --check /ruta/al/respaldo.zip`.

Los documentos y recorridos de navegador utilizan Chromium de Playwright o el ejecutable indicado por `CHROMIUM_PATH`. Si el sistema no tiene una instalación utilizable, ejecuta `npx playwright install chromium`. La guía se genera desde el sitio compilado con sus datos locales. Cada captura conserva la vista y el código de edición de la sesión. Cada informe debe permitir recuperar las mismas consultas que su JSON. Los resultados se guardan en `dist-desktop`.

La prueba de intercambio usa contextos independientes. El HTML se sirve como un único archivo y el navegador se desconecta después de cargarlo. La prueba adicional `npm run test:portable -- --file` depende de que el administrador del navegador permita abrir archivos locales.
