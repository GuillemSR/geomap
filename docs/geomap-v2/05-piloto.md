# GeoMap · Primer piloto de investigación

**26 de diciembre de 2026 · Edición de datos `6ebcfb533035`.** Aplicación web local para ordenador. El [plan](04-plan.md) es la propuesta inicial. Este informe describe el software ejecutable y qué falta para abrirlo al público.

## Cómo probarlo

Desde la raíz, ejecuta `npm ci --include=dev --no-audit --no-fund` y `npm run dev` con Node.js 24. En la copia portátil basta extraer `GeoMap`, ejecutar `node iniciar.mjs` y visitar la dirección indicada por la terminal. La cartografía y las consultas funcionan sin conexión. Para seguir los enlaces a las fuentes originales se necesita Internet.

Busca **Ejemplos** con `Ctrl K` o `⌘ K`. El cuaderno de la edición actual ofrece ocho preguntas con resultados calculados, límites y fuentes. Al pulsar **Abrir vista** recuperas las selecciones de la página. Puedes guardar tu propia investigación con `Ctrl S` o `⌘ S`. Leer o descargar el ejemplo deja intacta tu colección personal.

- **Atlas de campo.** La primera apertura se sitúa en el puerto de Sines, como en la referencia visual elegida. El buscador abarca todo el catálogo. En **Capas → Inventario** se sale del caso inicial de dos registros. Elige un territorio, usa **T** para abrir la tabla o dibuja un rectángulo en **Filtros**. Mayús y clic en una central o puerto permiten fijarlo como referencia al seleccionar otro.
- **Comparar.** El título y el indicador son selectores. La potencia histórica, el gas anual, los proveedores en dos años, el gas mensual y los minerales tienen unidades y criterios independientes. El desglose de cada cálculo se abre desde la cifra o la fuente. En el contraste temporal se puede mover una sola cámara o las dos a la vez.
- **Cuaderno.** Hay tres historias cartográficas y una biblioteca personal. Permite editar, ordenar, eliminar con opción de deshacer, imprimir y recuperar consultas a partir de JSON. El selector de ejemplos ofrece únicamente preguntas compatibles con la edición abierta. Si cambia una ficha en otra pestaña, puedes conservar tu borrador en una copia. Si se agota el espacio local, puedes descargar el borrador con tus notas y reintentar el guardado.

## Qué se puede comprobar

| Pregunta | Reproducción en el piloto | Límite |
|---|---|---|
| ¿Qué pasó en Sines? | Abre la central desde la ficha del puerto. WRI recoge 1.296 MW y 1986. PyPSA indica 1985 y salida en 2021 para el mismo identificador. Los puntos están a unos 5,67 km en línea recta. | El inventario es histórico. La cercanía no demuestra suministro ni actividad actual. |
| ¿Qué compara el gráfico ibérico? | En **Comparar**, España y Portugal suman 1.298 registros de WRI. El botón de todas las tecnologías amplía las cuatro filas iniciales. La tabla permite ordenar, marcar y filtrar. | Los símbolos de mayor potencia tienen prioridad si se solapan. Los totales se calculan sobre el conjunto filtrado de registros únicos. |
| ¿Qué parte del gas de España corresponde a Argelia? | Busca **Gas de Argelia**. Para 2023, 10.340,177 de 35.261,253 millones de m³ dan el 29,32 %. En 2024 son 11.669,922 de 30.166,274 millones de m³, un 38,69 %. | Volumen anual declarado por el importador. El esquema de Medgaz se activa por separado. Faltan mediciones de tránsito por punto de conexión. |
| ¿Y el GNL en 2023? | **Ver desglose mensual** da 1.983,733 de 24.647,517 millones de m³ de GNL, un 8,05 %. Al sumar los doce meses de gas natural total se obtiene 29,54 %. | Las series mensual y anual se revisan de forma independiente. La diferencia se muestra sin ajustar el dato original. |
| ¿Cómo cambió la cuota de Rusia? | Busca **Gas ruso en la UE**. Para la UE-27 fija y solo operaciones exteriores, 44,05 % en 2021 y 13,62 % en 2024. El cambio entre cuotas sin redondear es −30,44 puntos porcentuales. | El área de cada círculo representa la cuota de un origen. Los socios sin posición siguen en la tabla. El cambio no atribuye causalidad política. |
| ¿Qué pasa con el Brexit? | En **Ejemplos**, abre el Reino Unido y la UE histórica en 2019 y 2020. El primer año figura como socio interno excluido. En 2020 representa un 2,27 % del total exterior calculado. | Se agrupan declaraciones anuales completas según los miembros a 31 de diciembre. El cambio de composición impide restar las cuotas. |
| ¿Dónde se produce el cobre? | Busca **Cobre en los Andes**. En miles de toneladas, el USGS estima para 2025 una extracción de 5.300 en Chile y 2.700 en Perú. Al pasar a refino son 1.700 y 340. | Son cifras nacionales y dos etapas diferentes. No justifican colocar minas individuales ni inferir destinos de exportación. |

## Alcance frente al plan

| Criterios | Implementación y comprobación | Trabajo pendiente |
|---|---|---|
| D01–D03, Q01 | Registro de fuentes, permisos, huellas y créditos. 34.936 centrales, 1.081 puertos, 56 redes de trazado esquemático. Se excluyen los 112 extremos como activos independientes. Se prueban las dos fechas de Sines, las 585 altas de 2019, los 17.489 registros sin año y los 22.500 MW. | Revisar los 36 puertos todavía sin territorio resuelto y validar las licencias para el destino de distribución. |
| U01–U04 | Búsqueda en segundo plano, filtros compartidos, desambiguación, referencia fijada, tabla paginada, perfiles nacionales, historial, restauración de cámara y área, cuatro ediciones locales y alternativa de tabla sin WebGL. | Prueba guiada con cinco participantes, lector de pantalla y dispositivos de entrada físicos. |
| D04–D06 | Volumen Eurostat anual de 1990 a 2024. UE fija e histórica, operaciones externas, análisis por importador, series, rupturas y concentración HHI. Meses de 2019 a 2025 para cinco declarantes y UE-27, total, GNL y resto calculado. | No hay un extracto aduanero autorizado de HS 271121 y 271111 en USD. Falta acreditar capacidades y flujos físicos. Se mantienen como investigaciones pendientes. |
| D07 | USGS 2026, 2024 y 2025. Cobre, litio, cobalto, níquel y tierras raras. El cobre permite separar extracción y refino. | Derechos y comprobación de instalaciones, propiedad y comercio de concentrados y cátodos. El paquete omite los registros ICMM. |
| U05–U07 | Mapa, gráfico, tabla y fuentes. Dos mapas para contrastar años de gas, cámaras enlazadas o independientes, títulos y notas personales, PNG con escalas, CSV con atribución, JSON y plantilla de impresión A4. | La comparación con doble mapa se limita a ese indicador. Las tablas de inventario se paginan y tienen columnas definidas por vista. |
| Q02 y fase E | Pruebas automáticas de incertidumbre, archivos incompletos, versiones, restauración, visualización y recorridos completos. | Revisión independiente de resultados y derechos, pruebas con personas y medición sobre el ordenador objetivo. La publicación y retirada del visor anterior siguen pendientes. |

## Decisiones de implementación

La [interfaz](../../apps/atlas/src) usa TypeScript estricto, React, Vite, MapLibre GL, PMTiles y Zustand. Inter, Source Serif 4 e IBM Plex Mono se sirven localmente. El mapamundi y la cartografía detallada de Sines son navegables. Las líneas auxiliares del mar sin cifra son guías gráficas. Únicamente las cotas documentadas llevan un valor numérico.

[Python y DuckDB](../../data-pipeline/README.md) preparan los datos. El cliente abre dos tablas iniciales, solicita fragmentos adicionales al necesitarlos y usa rangos HTTP para la cartografía. La compilación queda en `apps/atlas/dist`. El visor previo y su carpeta `public/data` se mantienen separados. La lista de archivos permitidos se comprueba sobre la salida compilada.

La edición se guarda con cada consulta y los datos de las cuatro ediciones se reconstruyeron desde los archivos fijados. La comparación de las carpetas reconstruidas coincidió byte a byte, incluidos los mapas. El fondo cartográfico es común a las cuatro ediciones. Hace falta conservar también la compilación para reproducir una presentación anterior.

La [especificación](../../contracts/README.md) describe la persistencia. Los títulos privados, notas y salvedades se excluyen del enlace. La URL contiene la consulta y puede revelar los territorios de interés. Por defecto las notas se omiten en la exportación. El almacenamiento local depende del perfil, protocolo, dirección y puerto. Para conservar una copia privada usa **Mis vistas → Incluir notas privadas y salvedades → Descargar JSON**. En el paquete local, los enlaces impresos abren la propia instalación si está en marcha en el puerto correspondiente.

## Mediciones

Chromium 156 en Linux, cuatro procesadores lógicos disponibles, 1440 × 900, WebGL con SwiftShader, caché del navegador desactivada y red simulada a 20 Mbit/s de descarga y 60 ms de latencia. El [método y los datos de las mediciones](evidencia/README.md) permiten repetirlas.

| Indicador | Mediana | Percentil exigido en el plan | Objetivo |
|---|---:|---:|---:|
| Ficha de inicio, 30 aperturas | 1,459 s | p75 de 1,644 s | ≤ 2,5 s |
| Primera respuesta del buscador, 30 aperturas | 2,194 s | p75 de 2,403 s | ≤ 2,5 s |
| Mapa cargado, 30 aperturas | 2,928 s | p75 de 3,371 s | ≤ 4 s |
| 100 búsquedas en la edición actual | 33,3 ms | p95 de 45,8 ms | ≤ 120 ms |
| 100 filtros en la edición actual | 45,8 ms | p95 de 101 ms | ≤ 200 ms |
| 100 búsquedas con 100.000 centrales simuladas | 49,1 ms | p95 de 80,1 ms | ≤ 120 ms |
| 100 filtros con 100.000 centrales simuladas | 55,6 ms | p95 de 174,9 ms | ≤ 200 ms |

Hasta la primera carga del mapa se registraron 2.117.896 bytes de contenido codificado en la mediana, 558.172 correspondientes a cartografía y motor de mapa. Cero solicitudes de tablas de gas, minerales o detalles de centrales en esas aperturas. Los máximos de búsqueda y filtro fueron 97,2 y 709,2 ms para la edición del piloto, y 119,6 y 1.032,2 ms en el ensayo sintético.

La [prueba adicional](evidencia/stress-composicion.json) con toda la composición gráfica forzada por software y la muestra de 100.000 centrales dio p95 de 126,8 ms en búsquedas y 171 ms en filtros. En esta configuración la búsqueda supera el límite propuesto de 120 ms. El filtro se mantiene por debajo de los 200 ms. Las cifras dependen del equipo, de la carga del proceso gráfico y de la transición entre vistas. Falta certificar los presupuestos en el portátil de referencia. Los resultados de la nube no permiten acreditar 45 imágenes por segundo en una GPU integrada.

El [ensayo de desplazamiento](evidencia/motion.json) repitió diez arrastres de 30 segundos a 1440 × 900 con cambios de selección y de capas entre recorridos. Con SwiftShader se registró una mediana de 10 repintados de símbolos por segundo y una pausa máxima de 450 ms. La navegación en este entorno se percibe entrecortada. Conviene repetir la prueba con aceleración gráfica antes de evaluar la fluidez en un ordenador de uso diario.

Al volver a Sines y liberar objetos de JavaScript, la memoria del contexto principal pasó de 25,24 MB antes del primer recorrido a 26,54 MB tras el primero y 26,84 MB tras el décimo. El máximo fue de 27,08 MB en la sexta vuelta. Se conservaron un documento, 263 nodos y 220 escuchadores de eventos al cierre de cada recorrido. La medición excluye la memoria de vídeo y la de otros procesos del navegador.

## Verificación de la entrega

- En una instalación independiente con `npm ci` se repitió `npm run quality`. Pasaron formato, lint, comprobación de tipos, 48 pruebas de aplicación y 8 de datos, compilación y verificación de los archivos que se sirven. La verificación de la carpeta compilada abarcó 176 archivos.
- `npm run test:desktop` extrajo `dist-desktop/GeoMap.zip` en una carpeta temporal. Los 37 recorridos de Chromium pasaron sobre el servidor incluido. Se probaron también la caché HTTP, las peticiones parciales de cartografía y el rechazo de un archivo truncado. La [revisión visual](../../design-qa.md) contrasta las tres vistas con sus referencias.
- Se abrieron las ocho consultas enlazadas del PDF en el servidor extraído. Se cotejaron las cifras y se importó el JSON en una biblioteca nueva. Tras recargar, las ocho vistas seguían disponibles y se conservaba el orden. La prueba no registró peticiones externas.
- `npm run build:legacy` compiló el visor anterior en `dist-legacy/`. El ZIP del piloto solo incluye el atlas nuevo.
- Las compilaciones del escritorio produjeron copias idénticas del ZIP en este entorno. Su SHA-256 es `8ffba539f9ac7f39add11e82d4f65a5ea3745e1ac4137b3b2cc822553e492547`. Una nueva versión del código, los datos, las licencias o las herramientas de compilación puede cambiar la huella.

La descarga de Firefox para Playwright devolvió HTTP 403. Quedan por validar Firefox, Edge, Safari y el rendimiento en el equipo de referencia. El piloto está preparado para una [evaluación local con participantes](06-validacion.md). No se ha desplegado ningún servicio público.
