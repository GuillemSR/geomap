# GeoMap · Producto y arquitectura propuestos

**Un atlas de investigación para ordenador, en español.** El usuario parte de un recurso, un lugar o una pregunta. Termina con una conclusión que puede volver a abrir, contrastar y citar. La pantalla principal debería permitir observar el territorio y seguir una pista sin perder de vista la pregunta original.

## 1. La sesión que debe hacer bien

### El gas entre Argelia y España

1. Escribir «gas Argelia España» en el buscador. Devolver sugerencias agrupadas de países, productos, infraestructuras y consultas guardadas, aunque las capas estén apagadas. Seleccionar **Importaciones españolas**.
2. Una barra resume la consulta en lenguaje corriente. «España importa gas natural en estado gaseoso de Argelia · 2023 · valor declarado en USD». Cada término se puede editar. Mostrar la última edición validada y permitir cambiar el año.
3. Ver la relación comercial entre países, con el total mundial del mismo declarante como denominador. Abrir la tabla y comparar con gas natural licuado. Los enlaces estadísticos se dibujan como arcos abstractos con extremos en los territorios. La leyenda explica su significado.
4. Activar **Infraestructura**. Localizar Medgaz en una capa distinta, con el trazado marcado como esquemático hasta verificarlo. El inspector distingue capacidad nominal, flujo medido en un punto de conexión y compra declarada por aduanas. Si no hay serie operativa, muestra «Sin medición de flujo para este periodo».
5. Fijar Argelia y cambiar la referencia a otro proveedor o al conjunto de la UE. Al agregar la UE se ofrece excluir los intercambios internos y se explicita su composición en el periodo. Volver a la vista bilateral con una acción.
6. Seleccionar una cifra para abrir sus filas de origen y su cálculo. Guardar una nota con la consulta y una salvedad. Al reabrir, la misma edición reproduce el mismo resultado. Una actualización posterior se ofrece como comparación, nunca como sustitución silenciosa.

**Prueba de valor.** Una persona debe poder explicar qué se compró, quién lo declaró, con qué unidad se calculó la cuota y por qué esa cuota no revela qué pasó por una tubería. Esta tarea tiene prioridad sobre acumular capas.

### Otros dos recorridos para validar el modelo

| Investigación | Lo que debe verse | Trampa que detecta |
|---|---|---|
| ¿Qué pasó en Sines? | Puerto, central, cronología comparada, diferencias de fuente, distancia entre puntos y ficha de procedencia. | Una central cerrada no cuenta como capacidad operativa. La cercanía no documenta suministro. |
| ¿Dónde se extrae y transforma el cobre andino? | Activos de Chile y Perú separados por función, producción nacional fechada y comercio de concentrado y refinado en vistas independientes. | Una instalación mixta cuenta una vez en el total, puede tener varios roles y no implica propiedad o destino de exportación. |

### Qué distinguirá a GeoMap

[OpenInfraMap](https://github.com/openinframap/openinframap) sirve como referencia para la lectura territorial de redes. [UN Comtrade](https://comtradeplus.un.org/) inspira la precisión de las dimensiones comerciales. [Our World in Data](https://ourworldindata.org/energy) es una referencia para explicar series y metodología. El espacio de producto elegido es el paso de una escala a otra manteniendo la prueba de cada afirmación. Es una hipótesis de valor a validar con usuarios, no un estudio de cuota de mercado.

## 2. Un escritorio con tres modos

**Explorar** es el estado inicial. **Comparar** usa la misma selección y añade una referencia. **Cuaderno** conserva las vistas, notas y sus fuentes. Una sola consulta viaja con el usuario. Cambiar de modo mantiene ámbito, fecha e instalación seleccionada y deja rastro en el historial del navegador.

- **Primera apertura.** Mapa mundial útil con una capa de disponibilidad por país y una leyenda discreta. Buscador con ejemplos «Sines», «Cobre en los Andes» y «Gas de Argelia». El primer ejemplo se resuelve con datos incluidos. Los demás aparecen solo si hay cobertura o se presentan como guías. Siguientes aperturas recuperan la sesión local con opción de empezar de cero.
- **Explorar.** Un clic muestra una ficha anclada. Al mover el ratón solo cambia el resaltado. Una segunda selección puede fijarse para comparar. Cuando coinciden varios puntos, una lista ordenada evita elegir al azar. Al salir del filtro, la ficha muestra «Fuera de la selección» y ofrece restablecer la consulta o cerrar.
- **Comparar.** Un mapa con dos selecciones y una escala común por defecto. Gráfico de barras con eje en cero, tabla ordenable, denominador y cobertura visibles. Permitir dos mapas sincronizados para el mismo territorio en dos fechas o cámaras independientes si difieren las extensiones. Un cambio de método interrumpe la serie.
- **Cuaderno.** Guardar una vista fija con una frase editable, las evidencias utilizadas y los límites. Arrastrar escenas o reordenarlas con teclado. Crear un resumen legible sin los controles del mapa. Descargar PNG con escala y atribución, CSV de campos permitidos y un archivo de investigación en JSON. PDF mediante plantilla de impresión. El usuario elige cuándo incluir notas privadas.

### Anatomía y comportamiento en ordenador

| Zona | A 1440 × 1024 | Comportamiento |
|---|---|---|
| Cabecera | 56 px | Marca, modos, búsqueda centrada, guardar. Indicador sobrio de cambios locales. |
| Herramientas | Carril de 48 px, panel de 280 px al desplegar | Capas, leyenda, filtros, selección de área y fuentes. Permite fijar, plegar y redimensionar. |
| Mapa | Centro flexible, mínimo útil de 640 px de ancho mientras sea posible | Desplazar, zoom al cursor, ajustar selección, volver a la extensión anterior. Muestra escala y créditos. |
| Inspector | 340–420 px | Resumen, evidencia, relaciones e historial. Muestra primero la unidad, periodo, fuente y estado de cada dato. |
| Resultados | Cajón inferior de 240–420 px | Tabla virtualizada con encabezado fijo, selección compartida y columnas configurables. Puede sustituir al mapa. |

En 1280 × 720, abrir el inspector pliega el panel de capas si falta espacio. La tabla puede ocupar todo el centro. Con zoom de interfaz elevado se conserva un panel de trabajo por vez y el foco vuelve al control de origen. A 1920 × 1080 pueden convivir paneles y tabla. En ultrapanorámico, ampliar el mapa o comparar dos vistas sin estirar párrafos. Se recuerda la distribución por equipo. Se descartan la navegación táctil específica y un diseño para teléfono.

**Ratón y teclado.** `/` enfoca la búsqueda fuera de campos editables. Flechas y Enter recorren resultados. Escape deshace el último nivel abierto. Tab y Mayús+Tab alcanzan cada control. Un botón visible ofrece cada operación disponible en el menú contextual. Mayús+clic añade a la selección. Los atajos de carácter se pueden desactivar. El foco del teclado y la selección persistente tienen marcas distintas. La tabla permite completar la investigación sin WebGL.

### Dirección visual

Propondría tomar como base el primer concepto para la distribución del espacio, incorporar del segundo la claridad de la comparación y reservar la lectura editorial del tercero para el cuaderno. Son hipótesis de diseño. Los tres bocetos generados ilustran jerarquías y no sirven como mapas de referencia.

- **Cartografía.** Fondo oceánico tinta `#0A1924`, tierra pizarra `#243849`, texto principal `#F2F6F7`. Un único color de acción turquesa `#65E2CC`. Ámbar para energía, cuadrado azul para puertos y rombo violeta para minería. Aclarar el fondo en modo impresión. Verificar contraste sobre la cartografía final.
- **Escala.** Al alejar, mostrar países o agrupaciones agregadas con medida explícita. A escala regional pasar a símbolos proporcionales por área. En detalle mostrar activos y etiquetas con prioridad para la selección. Nunca sumar el mismo activo dos veces por aparecer en varias teselas. Normalizar el cruce del antimeridiano y probar islas y territorios no contiguos.
- **Líneas.** Geometría documentada continua, esquema discontinuo, vínculo comercial curvo en capa separada. Reservar anchura para magnitudes comparables y flechas para dirección documentada. Una línea sin medición no se anima. Leyenda sensible a la capa, con definición y unidad accesibles.
- **Tipografía.** Inter local para interfaz, números tabulares, 14–16 px en lectura habitual. Source Serif 4 para títulos y textos del cuaderno. Nombres locales como alias y traducción española consistente. Mostrar «1 punto», «sin dato», «0 MW», «valor estimado» y «sin permiso de exportación» como estados diferentes.
- **Pulido.** Al abrir un panel, mantener la selección a la vista. Resaltar fila y geometría de forma bidireccional sin mover la cámara al pasar por encima. Transiciones de 120–180 ms, sin vuelo automático largo, respetando movimiento reducido. No sustituir resultados válidos por una pantalla vacía al refrescar.

## 3. Arquitectura y elección de tecnologías

**Decisión propuesta.** Aplicación web de escritorio en TypeScript estricto, React y Vite. Conservar MapLibre GL JS y probar su API con las versiones fijadas. Introducir Python, DuckDB y Parquet para preparar datos fuera del navegador. Servir ediciones inmutables de forma estática. Esta elección se puede revisar tras el piloto.

| Camino | Ventaja para esta tarea | Coste específico | Veredicto |
|---|---|---|---|
| Extender los componentes actuales en JS | Entrega correcciones puntuales con rapidez. | Los filtros, la mezcla de geometrías y el HTML de las fichas seguirían condicionando las nuevas fuentes. | Solo mantenimiento urgente. |
| React + TypeScript + MapLibre, datos preparados por lotes | Reutiliza conocimiento del renderer, deja tipar las observaciones y permite publicar un catálogo sin servidor permanente. | Exige separar de verdad la consulta de los componentes y generar versiones consistentes. | **Preferido para el piloto y la primera publicación.** |
| Svelte 5 + TypeScript + MapLibre | Interfaz reactiva concisa, buena opción si el equipo lo domina. | Reescribe la integración sin resolver por sí sola la semántica de los datos. | Elegirlo si la experiencia del equipo o una prueba de interacción lo justifican. |
| Aplicación instalada con Tauri, SQLite y archivos locales | Atractiva para expedientes sensibles, uso desconectado y archivos grandes. | Empaquetado, firma y actualización por sistema operativo. | Reservar para un requisito real de instalación o trabajo desconectado. |
| API + PostgreSQL/PostGIS desde el principio | Excelente para filtros espaciales arbitrarios y permisos por usuario. | Aumenta operación, superficie de acceso y coste antes de demostrar demanda. | Adelantar si una licencia exige consulta restringida o los filtros no caben en el cliente. |

No hay un requisito de posicionamiento público que obligue a renderizar el mapa en servidor. Next.js se justificaría por un futuro portal editorial indexable. deck.gl se evaluaría si una capa densa de flujos incumple el presupuesto de renderizado después de medir MapLibre. Cesium se reserva para tareas realmente tridimensionales. Cambiar de framework no corrige la asignación de Sines.

### Capas y responsabilidades

1. **Fuentes.** Adaptadores Python por proveedor. Descarga autorizada, metadatos de licencia, edición y suma de comprobación. Los originales con restricciones nunca se copian al directorio público. Los esquemas y los casos de aceptación viven en control de versiones.
2. **Preparación.** DuckDB para normalizar CSV y Parquet. Shapely o la extensión espacial de DuckDB para validar geometrías y producir candidatos. GeoParquet para capas con geometría interoperable. Parquet normal para series y tablas. Mantener el valor de origen y la transformación aplicada. Ningún fallo de una nueva edición sobrescribe la última válida.
3. **Publicación.** Manifiesto por versión con esquema, hashes, ámbitos, licencias, fecha de corte y ediciones. Índice global pequeño de búsqueda, resúmenes por país, paquetes por familia y territorio, detalle por identificador. JSON comprimido para el piloto. Teselas vectoriales en PMTiles para el fondo o líneas complejas al crecer. Probar rangos HTTP, CORS y caché de CDN. Fondo local simplificado, glifos y sprites propios disponibles si falla el proveedor.
4. **Consulta.** Contratos TypeScript y validación de entradas con Zod. Un Web Worker calcula selección, facetas y agregaciones. La cámara no cambia el universo hasta activar «Solo área visible». Cada respuesta lleva edición y número de consulta para descartar respuestas antiguas. TanStack Table y Virtual para filas, SVG y escalas D3 para gráficos sencillos.
5. **Interfaz.** React organiza el espacio de trabajo. Zustand guarda solo estado compartido pequeño con selectores, nunca una copia completa de todos los registros por vista. Un adaptador imperativo posee MapLibre y su ciclo de vida. La consulta serializable y el conjunto de identificadores gobiernan mapa, tabla, gráfico y exportación. Controles accesibles nativos o React Aria. Variables CSS para tema, densidad y tipografía.
6. **Persistencia.** IndexedDB para notas, preferencias y escenas. URL versionada para filtros y referencias públicas, sin anotaciones privadas. Archivo portable con versión de esquema y migraciones para copias. Si falta una edición, ofrecer recuperarla o migrar con un resumen de cambios. Las copias locales pueden perderse al limpiar el navegador.

### Modelo mínimo

| Objeto | Grano y campos esenciales | Regla |
|---|---|---|
| `source_release` | Proveedor, versión, fecha de publicación y descarga, hash, licencia, permisos, método | Los permisos de visualizar, derivar, almacenar y redistribuir se deciden por separado. |
| `asset` y `asset_role` | ID estable, tipo, nombres y alias, roles, instalación matriz y unidades | Un centro puede extraer y refinar. Las unidades no se suman junto con su central matriz. |
| `source_record` y `identity_link` | Edición y clave originales, ID canónico, método de enlace, revisor, decisión | El enlace se puede deshacer. Un radio geográfico solo propone candidatos. |
| `geometry_version` | Entidad, geometría WGS84, método, precisión declarada, periodo, fuente | Conservar diferencias de ubicación y separar esquemas de recorridos medidos. |
| `territory` y `membership` | Códigos, alias, criterio territorial, bloque, rol, intervalo de pertenencia | Separar territorio aduanero de soberanía y de zona eléctrica. Indicar fronteras disputadas y la perspectiva del mapa. |
| `observation` | Sujeto, indicador, valor, unidad, periodo, fecha de conocimiento, edición, método, condición | Distinguir estimado, comunicado, ausente, suprimido y cero. Mantener las revisiones en vez de sobrescribir. |
| `relation` y `flow` | Origen, destino, clase de vínculo, producto, medida, emisor, periodo y prueba | Comercio agregado, conexión física, proximidad y propiedad son relaciones distintas. Sin evidencia, no crear enlace. |
| `investigation` y `scene` | Consulta normalizada, edición, cámara, vistas, selecciones, evidencia y notas | La exportación debe poder reconstruirse y respetar los permisos de cada campo. |

### El contrato de consulta

Ejemplo ilustrativo para validar con UN Comtrade. Los códigos de país son M49 en forma textual. La edición quedará fijada únicamente al completar la ingestión.

```json
{
  "schema": 1,
  "subject": "trade",
  "reporter": "724",
  "partner": "012",
  "direction": "import",
  "classification": "HS",
  "commodity": "271121",
  "period": "2023",
  "measure": "primaryValue",
  "unit": "USD",
  "denominator": "reporter_world_imports",
  "missing": "exclude_and_report",
  "viewportFilter": false
}
```

El adaptador resuelve la revisión HS de los datos publicados, la fija junto a la edición y convierte los códigos al formato del proveedor. Para calcular la cuota requiere una fila bilateral y su total mundial comparable. La respuesta incluye el valor, la cuenta de observaciones, el motivo si falta una, la cobertura, las referencias y la versión de cálculo. Solo se puede guardar como hallazgo una consulta resuelta o marcada explícitamente como pendiente.

### Cuándo escalar

- Si el índice o las capas de una vista superan el presupuesto de arranque, separar primero índices, detalle y geometría. Si aun así 100.000 registros seleccionables exceden 200 ms en el percentil 95 de filtros, comparar índices en el Worker, DuckDB-Wasm y una consulta a servidor con el mismo conjunto de pruebas.
- Si se precisan polígonos arbitrarios globales, datos con acceso restringido o colaboración, adoptar una API modular con FastAPI, PostgreSQL/PostGIS e índices espaciales. Mantener el contrato de consulta. No enviar claves ni campos restringidos al navegador. Si un proveedor prohíbe el uso, una API no resuelve el permiso.
- Si se necesita uso desconectado, ensayar un paquete regional firmado con manifiesto y archivos permitidos antes de elegir una aplicación instalada. No prometer que una caché de navegador persistirá.
- Si una IA aporta valor, limitarla inicialmente a traducir preguntas a filtros visibles y redactar borradores con citas. Los cálculos siguen siendo deterministas. Un texto importado se trata como contenido. Las notas no salen del equipo por defecto.

## 4. Ambición después del primer lanzamiento

**Atlas de cadenas de valor.** Recorrer extracción, fundición, refino, puertos y destino comercial. Dejar huecos explícitos donde solo existan totales nacionales. Un país puede ser productor, transformador o intermediario según la etapa.

**Comparador geopolítico.** Elegir bloques históricos o una composición fija, separar importación interna y externa, comparar concentración por proveedor y detectar revisiones en el tiempo. Mostrar qué parte del resultado cambia al excluir datos inciertos.

**Expedientes y seguimiento.** Guardar una investigación y, al aparecer una edición nueva, mostrar altas, bajas, correcciones metodológicas y cambios reales de estado por separado. Permitir adjuntar documentos o capas locales autorizadas y redactar historias enlazadas al mapa.

**Escenarios.** Explorar una hipótesis de cambio de suministro con supuestos explícitos, intervalos y sensibilidad. Un escenario hipotético viaja en su propia vista y nunca sustituye a la serie observada. Sin balance físico, capacidades comparables y validación, limitarlo a aritmética de exposición.

[Diagnóstico](01-analisis.md) · [Inventario de fuentes](03-fuentes.md) · [Plan de ejecución](04-plan.md)

