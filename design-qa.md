# GeoMap · Revisión visual del escritorio

26 de diciembre de 2026. Revisión de la interfaz ejecutable en Chromium para Linux con el idioma es-ES y movimiento reducido. Las imágenes de referencia fijan la jerarquía, la composición y el lenguaje visual. Las geometrías, posiciones, escalas, fechas y filas proceden de las fuentes de datos del piloto.

## Relaciones · edición `3af5cc1b85d1`

La [guía visual](docs/geomap-v3/README.md) reproduce las vistas guardadas en la edición actual. Las capturas proceden de una sesión sin red del HTML autónomo en Chromium, con una ventana de 1540 × 920 píxeles, relación de píxel 1 y movimiento reducido. La comprobación de escritorio usa MapLibre GL en Chromium con representación por software. El HTML dibuja la cartografía en Canvas 2D.

| Objeto de revisión | Evidencia y criterio |
|---|---|
| [Comercio](docs/geomap-v3/imagenes/comercio.png) | La cabecera distingue exportador e importador. Al intercambiarlos desde la flecha se conserva la venta y se cambia el punto de vista. La matriz conserva las cien filas y permite ordenarlas. |
| [Electricidad](docs/geomap-v3/imagenes/electricidad.png) | Saldo con signo, inversión del sentido y fechas de 23 o 25 horas. Los períodos parciales tienen trama y una fracción de cobertura. |
| [Gas de red](docs/geomap-v3/imagenes/entrada.png) | Se revisaron las posiciones de los puntos y la selección de Sines con el ratón. Se contrastaron las 696 filas procedentes de 64 exportaciones de ocho puntos por ocho años con las sumas de origen y los 21.104 días válidos. |
| [GNL marítimo](docs/geomap-v3/imagenes/gnl.png) | Las fechas corresponden a descargas. La confianza y el número de viajes cambian al filtrar. Se muestra la unidad del GNL líquido. |
| [Propiedad](docs/geomap-v3/imagenes/cadena.png) | El nombre, la fecha de la ficha y las cuotas permanecen legibles. La cadena Medgaz → Naturgy → Criteria Caixa da el 12,74 % por esa vía. |
| [Dependencia](docs/geomap-v3/imagenes/dependencia.png) | El valor expuesto y la fracción descubierta responden a los controles de corte y sustitución. La cifra de Eurostat mantiene su propio denominador. |
| [Votos en la ONU](docs/geomap-v3/imagenes/asamblea.png) | El gráfico admite teclado y tiene una lista de socios. Al excluir las abstenciones de España y Argelia en 2023 cambia la base de 88 a 64, con 40 coincidencias. |

Se abrieron las vistas de Relaciones en ventanas de escritorio y con anchuras reducidas por el zoom. Se revisó la posición del botón de método, que provocaba desplazamiento horizontal de hasta 14 px con 640 px de ancho. Ahora el texto explicativo se ajusta al espacio sobrante y se reserva el ancho del botón. Se añadió una comprobación del desplazamiento de la página completa en los [recorridos de navegador](apps/atlas/tests/relations.spec.ts).

La exportación de las 14 consultas de ejemplo excluye las notas personales. Se comprobó una doble importación en un perfil vacío, sin crear duplicados, y la impresión de 14 folios con la edición correcta. El servidor de prueba del HTML solo expone el documento y el navegador se desconecta tras recibirlo. Este entorno bloquea el acceso directo a documentos locales en Chromium. La comprobación `npm run test:portable -- --file` está incluida en el flujo de integración. Queda fuera de la comprobación local la apertura por doble clic en otros sistemas operativos.

Las barras con etiquetas numéricas presentan su valor redondeado y año como nombre accesible. La descripción aporta la cifra precisa, unidad y cobertura. Se comprobó el control de 2023 en Almería con 86 días, incluido el acceso por teclado.

El [cuaderno mundial](docs/geomap-v3/cuaderno-mundial.json) contiene diez casos adicionales. Se comprobaron los 24 identificadores únicos de las dos colecciones y la apertura de las diez vistas internacionales sin red. Se recalcularon las cuotas comerciales, los recuentos de voto, los saldos eléctricos Alemania–Luxemburgo / Francia, las llegadas desde Pluto y las participaciones de T1.

La verificación incluyó 72 pruebas de Vitest, 9 de Python y 45 recorridos Playwright sobre el ZIP extraído. Tras ajustar el texto de los informes históricos y documentar la categoría S19 se volvieron a ejecutar los 9 recorridos de Relaciones y del cuaderno de ejemplo sobre el ZIP de entrega. También se verificaron los rangos de cartografía, la caché y el rechazo de una copia de prueba alterada.

## Piloto anterior · referencias y estados

| Pantalla | Imagen de referencia | Estado reproducido |
|---|---|---|
| Atlas | `/workspace/generated_images/exec-3c17573f-6351-43e9-98b4-d0747958e134.png` | Inicio en Sines, puerto seleccionado, central próxima, inspector abierto y herramientas plegadas. |
| Comparar | `/workspace/generated_images/exec-d4058973-60f5-4699-9c93-778666a5d107.png` | España y Portugal, potencia WRI, cuatro tecnologías, Sines como selección inicial y primera página de la tabla. |
| Cuaderno | `/workspace/generated_images/exec-5aba882a-dbea-4f0f-9f32-4e08496dbbcc.png` | Primera historia, Costa atlántica, «El carbón de Sines», hito 2021 activo. |

La referencia y la captura de cada pantalla miden **1487 × 1058 px**. El área de la página es de **1487 × 1058 píxeles CSS**, con DPR 1 y zoom del navegador al 100 %. Se tomó la captura del contenido sin marco tras cargar tipografías, datos y mapas. Cada comparación incluye la referencia a la izquierda y la aplicación a la derecha en la misma imagen, separadas por 8 píxeles antes del escalado. Vista general al 58,5 % de ambos originales. Recortes de detalle al 100 %, en idénticas coordenadas de la referencia y la captura.

Las series de evidencia se guardan en `/workspace/scratch/geo/v2/`. Cada identificador de captura se completa con `-pair.png` para la vista conjunta y `-f0.png`, `-f1.png` o `-f2.png` para los detalles.

## Historial de hallazgos y correcciones

| Prioridad y ubicación | Evidencia inicial y efecto | Corrección y nueva comparación |
|---|---|---|
| P1 · Leyenda del Atlas | En `QA1-atlas-pair.png` la leyenda se ve, pero su nombre accesible reemplazaba los términos visibles. Dificultaba la navegación por voz. | Se conserva el contenido visible y se describe la acción de abrir Capas. Se revisó con axe y teclado, y se comparó la posición en `QA2-atlas-pair.png` y `QA3-atlas-pair.png`. |
| P2 · Atlas, océano y terreno | En `QA1-atlas-f2.png` perdían contraste la rotulación y las laderas. | Se atenuaron las guías marinas y se ajustó el halo y el contraste de la sombra. `QA2-atlas-f2.png` y `QA3-atlas-f2.png` muestran las dos marcas, su llamada y las carreteras sobre el relieve. |
| P2 · Comparar | El símbolo de marca en blanco, el relieve y la selección se distinguían con dificultad en `QA1-compare-pair.png`. | Se reforzó la marca azul y la línea de costa. Sines ocupa la primera fila hasta ordenar explícitamente. Se comprobaron `QA2-compare-pair.png`, `QA3-compare-f0.png` y `QA3-compare-f1.png`. |
| P2 · Cuaderno | En `QA1-book-pair.png` las curvas y las vías competían entre sí. Las fechas carecían de la jerarquía del original. | Se cambió el contraste de las curvas, la tinta de los caminos, el tratamiento del papel y el tamaño de las fechas. `QA2-book-pair.png` y `QA3-book-f0.png`, `QA3-book-f2.png` muestran la cronología y los dos hitos geográficos. |
| P2 · Escritorio con zoom | En ventanas estrechas aparecían solapamientos de escala y selectores. La tabla y la ficha reducían el área de trabajo. | Se adaptó el número de tramos de escala, la disposición de los selectores y la forma de plegar y ampliar paneles. Se revisaron las capturas compactas del Atlas, gráficos, historias y lector. La prueba de escritorio recorre siete tamaños. |
| P1 · Impresión | La hoja de estilo base podía imponer el fondo oscuro de la interfaz al imprimir con fondos activados, con pérdida de contraste en títulos y atribuciones. | Se aisló la paleta de impresión, se numeraron las fichas y se probó el color calculado con medio de impresión. `sample-1.png` muestra el resultado de la primera página y `single-1.png` el informe que contiene los dos mapas. |

## Diferencias intencionadas y refinamientos menores

- **P3 · Atlas.** La posición de la central es más próxima al puerto que en el boceto. Se mantienen los puntos WRI y Natural Earth, la escala y las carreteras documentadas. La forma local del fondo marino depende de la resolución de las fuentes. Las guías interpoladas carecen de cifras.
- **P3 · Comparar.** Se usa el símbolo de contornos de la marca en azul. El título tiene selectores, las filas incluyen inicio y la selección inicial refleja la consulta real. La casilla de una fila indica una marca explícita del usuario. La fila resaltada indica la central seleccionada.
- **P3 · Cuaderno.** La geometría de los muelles y del viario procede de datos geográficos. El dibujo del concepto editorial se sustituye por una capa consultable. Los controles de biblioteca y guardado se mantienen accesibles.
- Se añadieron acciones de navegación, fuente, cierre y referencia para usar las pantallas con teclado o ratón. El atajo mostrado depende de la plataforma.

## Comparación final de la copia portátil

Se extrajo el ZIP de la compilación revisada y se ejecutó el servidor incluido. La cuarta ronda comprobó la imagen tras desactivar el suavizado de WebGL. Se revisó cada pareja completa y cada recorte con la escala indicada en el encabezado. La quinta ronda se realizó tras las correcciones de escritura del cuaderno entre pestañas. Los tres archivos de captura, las tres parejas y los nueve recortes `QA5` coinciden byte a byte con los archivos `QA4`. La versión revisada del ZIP lleva la huella SHA-256 `8ffba539f9ac7f39add11e82d4f65a5ea3745e1ac4137b3b2cc822553e492547`.

| Captura de la aplicación | Composición general | Comprobación al 100 % |
|---|---|---|
| [Atlas](docs/geomap-v2/evidencia/QA5-atlas.png) | [QA5-atlas-pair.png](docs/geomap-v2/evidencia/QA5-atlas-pair.png) conserva el mapa oscuro, el inspector a la derecha y el pie de escala. | `QA5-atlas-f0.png` muestra la jerarquía del inspector. `QA5-atlas-f1.png` contrasta marca y buscador. En `QA5-atlas-f2.png` se distinguen los dos símbolos próximos y la llamada del puerto. |
| [Comparar](docs/geomap-v2/evidencia/QA5-compare.png) | [QA5-compare-pair.png](docs/geomap-v2/evidencia/QA5-compare-pair.png) mantiene el mapa y las barras con la tabla alineada debajo. | `QA5-compare-f0.png` muestra el encuadre y los selectores de país. `QA5-compare-f1.png` comprueba filas y selección. En `QA5-compare-f2.png` los ocho valores en MW coinciden y la barra más larga lleva la cifra dentro. |
| [Cuaderno](docs/geomap-v2/evidencia/QA5-book.png) | [QA5-book-pair.png](docs/geomap-v2/evidencia/QA5-book-pair.png) mantiene la columna editorial, la cronología y el mapa sobre papel. | `QA5-book-f0.png` reproduce los saltos del título y el hito de cierre. `QA5-book-f1.png` confirma la navegación y la escala. `QA5-book-f2.png` muestra las dos llamadas con trazados, viario y curvas legibles. |

Se comprobaron los registros de consola y la carga de recursos en los tres estados. No se observaron errores de la aplicación. SwiftShader emitió avisos de rendimiento de lectura de píxeles al capturar. La prueba de escritorio recorrió tamaños de página en píxeles CSS de 1280 × 720, 1440 × 900, 1920 × 1080 y 2560 × 1440, además de 1024 × 576, 800 × 512 y 640 × 360 para simular el espacio disponible con ampliación. Las simulaciones de tamaño no cubren todos los ajustes de escala del sistema.

Pasaron los 37 recorridos de Chromium sobre el paquete extraído. Incluyen búsquedas por teclado, navegación entre vistas, medición, dibujo de un área, dimensionado de paneles, filtros, selección, revisión de fuentes, sincronización de mapas, guardado, restauración, impresión y descarga. También se probaron la tabla sin WebGL, la recuperación tras fallos de archivos, la falta de espacio al guardar y cuatro situaciones de edición del cuaderno. Dos pestañas pueden añadir fichas, deshacer una eliminación sin borrar incorporaciones posteriores y conservar versiones independientes si una ficha cambia o desaparece. Las comprobaciones automatizadas con axe en los estados cubiertos no señalaron infracciones de las reglas seleccionadas.

No se identificaron defectos visuales P0, P1 o P2 pendientes en esta comparación. Quedan la prueba con personas, la lectura con tecnologías de apoyo, la comprobación en GPU física y la validación en Firefox, Edge y Safari. El entorno rechazó la descarga de Firefox con HTTP 403. Esta revisión visual no certifica el cumplimiento de todas las pautas WCAG.

final result: passed
