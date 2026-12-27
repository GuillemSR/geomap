# Mantenimiento de GeoMap 4

El cliente en [apps/atlas](../../apps/atlas) y el [proceso de datos](../../data-pipeline) forman una entrega local de escritorio. Las consultas operan sobre una edición publicada. Ningún análisis necesita enviar la consulta, las notas o el historial de navegación a un servicio remoto.

[Guía del producto](README.md) · [Contratos](../../contracts/README.md) · [Método de escenarios](METODO.md) · [Resultados de verificación](VERIFICACION.md)

## Localizar un cambio

| Tarea | Dónde empezar | Qué conservar |
|---|---|---|
| Incorporar otra fuente | [Proceso y fuentes](../../data-pipeline/README.md) y [contratos](../../contracts/README.md) | Origen y copia intermedia, revisión, permisos, huella, unidades y cobertura. Una edición publicada se conserva al cambiar la predeterminada. |
| Explicar una magnitud | [Observaciones](../../apps/atlas/src/research/observations.ts), [evidencia](../../apps/atlas/src/lib/evidence.ts) y [exportaciones](../../apps/atlas/src/lib/exports.ts) | La tabla, la selección, el CSV y el informe han de coincidir en período, base, fuente, discrepancias y tratamiento de ausencias. |
| Conservar el contexto | [Estado de navegación](../../apps/atlas/src/lib/store.ts), [esquemas y enlaces](../../apps/atlas/src/lib/scene.ts) y [apertura de relaciones](../../apps/atlas/src/relations/launch.ts) | Transferir lo compatible y avisar de los cambios necesarios. Mantener el código de edición de cada vista. |
| Cambiar una gráfica o un mapa | [Motor de mapas](../../apps/atlas/src/map), [equivalente 2D](../../apps/atlas/portable/canvas.js), [separador](../../apps/atlas/src/ui/Divider.tsx) y [votaciones](../../apps/atlas/src/relations/Assembly.tsx) | La cámara es independiente de los datos. Mantener acceso a la tabla, etiquetas, foco y navegación por teclado cuando falte el mapa. |
| Ampliar el análisis bilateral | [Índices HS22](../../data-pipeline/market.py), [matriz](../../apps/atlas/src/relations/matrix.ts) y [red](../../apps/atlas/src/relations/indirect.ts) | Comprobar ambos sentidos, agregados del bloque y pares ausentes. Un tránsito estimado por valor no demuestra reexportación. |
| Examinar titulares | [Participaciones](../../apps/atlas/src/relations/capital.ts), [árbol](../../apps/atlas/src/relations/Structure.tsx) y [búsqueda](../../apps/atlas/src/relations/assetSearch.ts) | Separar nombre registrado, entidad y cadena. Respetar cuotas desconocidas, imputaciones y niveles incoherentes. |
| Añadir una hipótesis | [Modelo](../../apps/atlas/src/corridors/model.ts), [atribución](../../apps/atlas/src/corridors/drivers.ts), [instantánea](../../apps/atlas/src/corridors/snapshot.ts) y [prueba independiente](../../data-pipeline/test_cases.py) | Incluirla en el enlace, controles, cita, informe, comparación y comprobación de compatibilidad. Verificar los balances diarios antes del redondeo. |
| Editar o trasladar una investigación | [Cuaderno](../../apps/atlas/src/notebook/workspace.ts), [diferencias](../../apps/atlas/src/notebook/difference.ts), [referencias](../../apps/atlas/src/notebook/references.ts) y [publicación](../../apps/atlas/src/notebook/dossier.ts) | Verificar exportación limpia y privada por separado, importación de ediciones anteriores y reconstrucción del informe sin red. |

## Carga de una sesión

1. [El arranque](../../apps/atlas/src/main.tsx) interpreta el enlace o la última sesión. Se preparan el catálogo, las localidades y las tablas asociadas a la pantalla de destino. Una revisión no disponible deja intactas las vistas guardadas.
2. [El lector](../../apps/atlas/src/lib/data.ts) comparte solicitudes por huella y descarta las que fallan para permitir el reintento. Comprueba SHA-256 cuando Web Crypto está disponible. Antes de publicar, la verificación en Python coteja las huellas de todas las tablas.
3. La caché conserva un máximo de 24 tablas resueltas y 20 MiB de JSON descomprimido. Las solicitudes en curso y las referencias en uso quedan fuera del cómputo. El tamaño del JSON no equivale al coste del objeto en memoria.
4. [El buscador](../../apps/atlas/src/atlas/Search.tsx) puede mostrar los casos iniciales antes de recibir resultados del [hilo de búsqueda](../../apps/atlas/src/lib/search.worker.ts). Si ese hilo falla, se usa el mismo algoritmo en la página. Los títulos privados se añaden localmente al resultado. Los atajos introducidos mientras llega una respuesta se vinculan al texto consultado.
5. [Las agrupaciones mundiales](../../apps/atlas/src/map/worldGroups.ts) usan una rejilla en las escalas enteras 0 a 4 a partir de 512 puntos. Para el resto se usa Supercluster. Al cambiar la biblioteca, la proyección o el radio, revisa [las pruebas de equivalencia](../../apps/atlas/src/lib/catalogue.test.ts) en el mundo, en ventanas acotadas y al cruzar el antimeridiano.

### Preparación de una pantalla

[La carga de módulos](../../apps/atlas/src/lib/prepared.ts) comparte el trabajo que ya está en curso. Si la sección o el motor llegaron durante la lectura del catálogo, el primer render usa el componente disponible. Si siguen pendientes, se muestra la espera existente. El componente se mantiene estable mientras la vista está montada para conservar el estado local. Un fallo en la preparación permite un nuevo intento al abrir la vista.

En la navegación superior, [el botón de sección](../../apps/atlas/src/ui/SectionButton.tsx) solicita código local al recibir el foco o tras 90 ms bajo el puntero. Salir antes cancela el temporizador. El foco por sí solo conserva la dirección, la vista elegida y el mapa. Las tablas de datos se piden al activar la sección. La prueba de [preparación y navegación](../../apps/atlas/tests/prefetch.spec.ts) comprueba las peticiones y la permanencia en la ficha original.

## Dos formatos de entrega

**ZIP.** [El empaquetador](../../data-pipeline/package_desktop.py) conserva las direcciones de las tablas y asigna las repeticiones al mismo objeto físico por huella. [El servidor](../../apps/atlas/desktop/iniciar.mjs) verifica el inventario antes de atender peticiones locales y admite rangos de cartografía. La guía y los ejemplos se mantienen junto al sitio. La aplicación espera el servidor del ZIP en ejecución.

**Motores.** [El selector](../../apps/atlas/src/map/renderer.ts) lee `geomap.map.engine` en el navegador. El ZIP usa WebGL por defecto. El [arranque](../../apps/atlas/src/lib/opening.ts) omite la precarga de MapLibre si se ha elegido el lienzo 2D. Mantén independientes las dos [funciones de carga](../../apps/atlas/src/map/engine.ts) y la hoja de estilo WebGL. Tras optimizar el código, Vite puede asociar a un condicional entre dos `import()` la lista de recursos del otro motor. [La prueba de navegador](../../apps/atlas/tests/renderer.spec.ts) inspecciona las solicitudes tras cambiar de preferencia y recargar, simula fallos en el módulo y las teselas, y verifica la recuperación del foco, la sincronización y la descarga de dos mapas en un PNG. La vista 2D abre los mismos archivos PMTiles mediante solicitudes parciales en el ZIP y lecturas internas en el HTML.

**HTML.** [El generador](../../apps/atlas/portable/build.mjs) incrusta un directorio compacto, un bloque de texto de datos, el código, estilos, imágenes y tipos de letra. [El lector de fragmentos](../../apps/atlas/src/lib/embedded.ts) traduce un intervalo de bytes a grupos completos de base64 y descarta los bytes de relleno en los extremos. [La prueba de directorio](../../apps/atlas/portable/check-directory.mjs) contrasta cada ruta y lee fragmentos de los mapas cercanos al principio, centro y cierre de los archivos. Este formato conserva una copia del texto dentro del documento. La memoria de objetos de JavaScript solo cubre parte del coste.

Las consultas exportadas indican la edición y el método. Las notas no se comparten por defecto. Los títulos, el contenido de portada y los parámetros de las vistas sí se pueden divulgar al publicar. Antes de actualizar de versión o cambiar de navegador, guarda una copia JSON con el contenido privado que quieras conservar.

## Dos implementaciones para comprobar los balances

`npm run test:documents` también ejecuta el modelo de la aplicación con los [seis perfiles](evidencia/perfiles.json) de referencia. El [programa de contraste](evidencia/escenarios.py) lee el extracto de `fixtures` y verifica de forma independiente los datos de cada período y los balances. La referencia de Python limita las solicitudes acumuladas de reserva y calcula los cambios de cada ruta con respecto a su propia media. Los resultados detallados quedan en `test-results/mediciones/escenarios.jsonl.gz` y se comparan con el [resumen](evidencia/escenarios.json). Si cambia la edición de datos, revisa los nuevos períodos y sus supuestos antes de cambiar los valores de referencia.

## Cómo verificar una entrega

Desde la raíz, tras instalar Node.js 24, Python 3.12 y las dependencias de desarrollo, prepara Chromium como explica el [inicio rápido](../../README.md#compilación-y-controles). Después ejecuta los controles en este orden.

```sh
npm run quality
python3 data-pipeline/package_desktop.py
npm run package:portable
npm run test:desktop
npm run test:portable
npm run test:exchange
npm run test:documents
```

El último comando reconstruye dos HTML en `test-results/documentos`. Comprueba el informe histórico, incluidos los archivos de evidencia, y prueba la ficha del estudio con respuestas sintéticas. La opción `--informe` permite completar la comprobación de los documentos cuando la muestra archivada supera un tiempo objetivo. Los incumplimientos se enumeran. Un error de integridad interrumpe siempre el proceso.

Para exigir también los objetivos temporales de las muestras archivadas ejecuta `python3 docs/geomap-v4/evidencia/comprobar.py`. Para medir otra compilación usa [el protocolo de rendimiento](VERIFICACION.md#repetir-las-pruebas). Mantén las muestras nuevas aparte hasta comprobar la edición, las condiciones del ensayo y los indicadores. Conserva los archivos de `test-results` que necesites antes de volver a ejecutar Playwright, que limpia su directorio de resultados.

Para renovar los datos consulta [cómo restaurar, comprobar y reconstruir las ediciones](../../data-pipeline/README.md). Al actualizar las series, vuelve a producir los inventarios, revisa las notas sobre periodos incompletos y no mezcles esas observaciones con los resultados publicados de esta entrega.

## Tres ejercicios y comparaciones de redes

- El selector de [casos de investigación](../../apps/atlas/src/notebook/CaseBook.tsx) utiliza tres conjuntos de consultas. La escena guarda los parámetros. Cada apertura calcula las cifras desde la edición correspondiente. Los comentarios de ejemplo contienen interpretaciones fechadas. Comprueba su vigencia al cambiar de edición.
- [Comparar redes](../../apps/atlas/src/relations/contributions.ts) agrupa conexiones por los identificadores del intermediario y del socio, incluso en los escenarios con varios socios. Invierte A y B para comprobar la simetría. [El método](METODO.md#comparar-dos-redes-comerciales) detalla las limitaciones. El CSV del navegador y el adjunto del informe se producen desde las mismas filas. El control de traslado compara sus bytes y verifica que no se incluyen campos privados por defecto.
- [El verificador de comercio](evidencia/redes.py) lee las 104 tablas de pares y genera los dos sentidos independientemente de los índices rápidos. El programa de la aplicación usa esos mismos archivos y los [doce perfiles](evidencia/redes-perfiles.json). El [cotejo del detalle](evidencia/aportes.py) compara el CSV incluido en el ejemplo con los importes originales y recalcula sus componentes.
- Al dibujar el Atlas, [los símbolos](../../apps/atlas/src/atlas/markers.ts) pertenecen a cada catálogo en memoria. La proyección de las coordenadas puede reutilizarse hasta descartar esa edición. Cambiar los filtros reconstruye los grupos en orden. Los símbolos del piloto de Sines conservan el tamaño propio de su escala. Las pruebas comparan cada grupo de los niveles mundiales con el índice de referencia y fuerzan cambios de edición, límites y antimeridiano.

Para contrastar el comercio de forma aislada desde la raíz, ejecuta las dos órdenes siguientes.

```bash
node docs/geomap-v4/evidencia/medir/redes.mjs
python3 docs/geomap-v4/evidencia/redes.py --lectura test-results/mediciones/redes.json.gz
```

El programa puede actualizar las tablas de referencia con `--escribir` cuando se revisa el material de publicación. La comprobación ordinaria compara las copias existentes y conserva su contenido. `npm run test:documents` comprueba también el modelo de gas y los lectores sin conexión.
