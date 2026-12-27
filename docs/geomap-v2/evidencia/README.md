# Evidencia del diagnóstico

El análisis corresponde a `4ac14e6792e66d08ea73b23165e3919ba49add36`. La aplicación se examinó sin modificar código, configuración o datos originales. La medición es independiente del servidor. No contiene descargas automáticas ni requiere tokens.

## Repetir las cifras

Desde la raíz del repositorio con Python 3.12, la parte local utiliza solo la biblioteca estándar.

```sh
python3 docs/geomap-v2/evidencia/medir.py
python3 docs/geomap-v2/evidencia/medir.py --urls
```

El segundo comando enumera archivo, URL fijada y SHA-256 de las tres muestras externas. Para la prueba completa, guardar las tres muestras legítimamente accesibles con esos nombres en una carpeta fuera de `public/`. El script comprueba la huella antes de utilizarlas. No se incluyen las tablas de terceros. En el estudio se usaron DuckDB 1.4.4, Shapely 2.1.2 y NumPy 2.3.5.

```sh
trabajo=$(mktemp -d)
python3 -m venv "$trabajo/venv"
"$trabajo/venv/bin/python" -m pip install duckdb==1.4.4 shapely==2.1.2 numpy==2.3.5
"$trabajo/venv/bin/python" docs/geomap-v2/evidencia/medir.py --formatos --externos /ruta/a/las/muestras > "$trabajo/medidas.json"
diff -u docs/geomap-v2/evidencia/medidas.json "$trabajo/medidas.json"
```

`--formatos` y `--externos` son independientes. Los tamaños comprimidos pueden variar con versiones de zlib, arquitectura o implementación. El experimento Parquet controla la igualdad multiconjunto en ambos sentidos, sobre la tabla leída en DuckDB. Las cifras de «país sin resolver» emulan las claves del diccionario local de esta revisión. La sensibilidad portuaria con radios de 5, 10 y 20 km no constituye una geocodificación de producción.

## Repetir los recorridos

1. Ejecutar `npm ci` y `npm run dev` en una copia de la revisión de referencia con Node 24. Usar Chromium con configuración regional española, perfil vacío y ventana de 1440 × 1024. Registrar si se ha podido cargar el estilo de CARTO. En este entorno el túnel devolvió 403.
2. En la primera apertura, comprobar el listado de países antes de pasar por Categorías. Buscar Sines con las capas apagadas. Activar Puertos, centrar la cámara en la costa portuguesa y abrir la ficha. Aplicar Países → Portugal. Contrastar el contador, el país de la ficha y su permanencia.
3. En una consulta nueva, activar Energía. Abrir Europa y alternar entre Continentes y Países. Aplicar 2019 como los dos límites de año. El diagnóstico de rango usó directamente la acción del estado `setRangeFilter("energy", "commissioningYear", 2019, 2019)` para aislar el motor del control deslizante.
4. Abrir Redes. Contrastar el contador con el número de líneas y de extremos de `networks.json`. Para los grupos de energía, comparar el zoom inicial, el destino que devuelve la API de MapLibre y la reacción al clic.

### Capturas originales

- [Inicio](inicio.png) y [Redes](redes.png) registran el fallo de carga de CARTO en este entorno. No permiten inferir que el proveedor esté caído en general.
- [Grupos de energía](puntos-ne.png), [puerto de Sines](sines.png) y [filtro de Portugal](sinresultados.png) usan el mismo código con una respuesta local de estilo solo en la prueba de Playwright. [Natural Earth 1:50 millones](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_50m_admin_0_countries.geojson) se dibujó sobre un fondo oscuro para que la capa de datos pudiera inicializarse. El mapa de Sines se centró con `jumpTo`. Esas capturas no representan el estilo predeterminado.

La inspección de la interfaz y la reproducción numérica son pruebas diferentes. `medir.py` verifica los datos y las hipótesis aritméticas, no interactúa con la UI. Los bocetos del informe son propuestas generadas, ajenas a estas pruebas.

## Implementación nueva · pruebas de escritorio

La [medición](../../../apps/atlas/measure.ts) se ejecuta contra la salida de Vite en `127.0.0.1:4281`. Se preparan 30 contextos de navegador independientes con caché desactivada, vista de 1440 × 900 píxeles, movimiento reducido, descarga de 20 Mbit/s y latencia de 60 ms. En la última apertura se aplican cien textos de búsqueda distintos y cien cambios de potencia entre ocho límites. La herramienta usa el tiempo de la página y espera al siguiente fotograma tras detectar las sugerencias o el nuevo recuento. Es una aproximación al cambio visible.

```sh
npm run build
ATLAS_SOFTWARE_GL=1 npm run measure
ATLAS_SOFTWARE_GL=1 npm run measure -- --stress
ATLAS_SOFTWARE_GL=1 npm run measure -- --stress --force-angle
```

- [Edición local](desktop.json). Chromium 156, Linux y SwiftShader para WebGL. Se mide el tiempo hasta el inspector, el primer resultado tras enfocar el buscador y el evento de mapa cargado. Se contabilizan los bytes de respuesta codificados disponibles en Resource Timing hasta ese momento. Los bytes de cartografía incluyen fragmentos de MapLibre, MapView y PMTiles. No se incluyen cabeceras, peticiones posteriores ni tráfico de proveedores externos. La comprobación de capas inactivas cubre series, minerales y detalles fragmentados de centrales.
- [Ensayo de carga](stress.json). En un único contexto, Playwright amplía en memoria el catálogo hasta 100.000 centrales, reutilizando posiciones y creando identificadores y nombres de prueba. La interceptación cambia la descarga. Solo se comparan las interacciones, sin extrapolar el arranque en frío. Esta muestra no se publica.
- [Ensayo de composición completa por software](stress-composicion.json). Mismo catálogo de ensayo y navegador, con `--use-angle=swiftshader` forzado. Sirve para evaluar la sensibilidad a la configuración del proceso gráfico.

Se archivan la distribución y las muestras individuales. El máximo también se comunica para las interacciones, porque el percentil 95 puede ocultar un bloqueo corto durante la carga de cartografía. La medición de referencia con una GPU integrada real y los demás navegadores sigue pendiente. Las ejecuciones de Playwright regeneran `test-results`. Archiva los JSON que quieras conservar antes de comenzar otra tanda.

## Desplazamiento y memoria

El [ensayo](../../../apps/atlas/measure-motion.ts) abre la versión compilada en el puerto local 4282. Se calientan los índices y la selección antes de la primera muestra. Se repite diez veces un arrastre de 30 segundos, con el puerto de Sines seleccionado, a 1440 × 900. El movimiento sigue una figura de ocho sobre el mapa. El programa comprueba que cambia la cámara, selecciona la central, activa todo el inventario, desactiva las capas y vuelve al caso inicial. Informa de los errores de red, de JavaScript y de mapa.

En cada intervalo de animación se cuenta como máximo un repintado de la capa de símbolos. Los contadores se agrupan por segundos y se conserva la mayor pausa por recorrido. El movimiento proviene de eventos de ratón sintéticos que recibe el mapa. Se mide el trabajo del navegador. La tasa de presentación efectiva de la GPU y del monitor exige otra medición en el ordenador de destino.

La muestra de memoria fuerza una recolección de basura en Chromium tras cada vuelta a la misma vista. Registra el espacio ocupado por JavaScript del contexto principal, documentos, nodos y escuchadores de eventos. El total del navegador, la memoria de vídeo y la memoria de otros procesos tienen que medirse por separado.

```sh
npm run build
ATLAS_SOFTWARE_GL=1 npm run measure:motion
```

Para el uso con GPU física, ejecuta `npm run measure:motion -- --headed` sin fijar `ATLAS_SOFTWARE_GL`. Mantén la ventana visible y comprueba el identificador de GPU registrado en `test-results/motion.json`. En una comprobación corta se pueden ajustar las variables `ATLAS_CYCLES` y `ATLAS_PAN_SECONDS`.

Los [resultados del desplazamiento](motion.json) recogen las diez vueltas con SwiftShader. Incluyen los repintados de símbolos por segundo, las llamadas de animación, el intervalo máximo entre fotogramas y las muestras de memoria del contexto principal.

