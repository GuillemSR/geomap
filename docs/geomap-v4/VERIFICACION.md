# GeoMap 4.0 · Verificación de la entrega

**27 de diciembre de 2026** · Método `2026.12.1` · Edición `c1f112539296` · Referencia de la auditoría `3af5cc1b85d1`

[Guía de investigación](README.md) · [Modelo y ejemplos numéricos](METODO.md) · [Muestras para recalcular](evidencia/) · [Fuentes y restricciones](../../data-pipeline/README.md)

## Qué se puede comprobar en la interfaz

| Pregunta de aceptación | Prueba manual | Resultado que se debe obtener |
|---|---|---|
| ¿Qué se está midiendo? | En Comparar, elige gas, Italia y 2023. Abre Contrastar con la serie mensual. Después abre la tabla completa. | Total se compara con Total. Hay 361 pares comparables. Al fijar una diferencia absoluta mínima de 5 puntos quedan 82. Cambiar a GNL modifica la base. |
| ¿Se conserva la consulta? | Cambia a 2024, abre Relaciones, ajusta el separador con las flechas y alterna Comercio y Dependencia. Cierra Fuentes con Esc. | Continúan Italia, Argelia, gas y 2024. Las dos anchuras se recuerdan por separado y el mapa mantiene la cámara. El foco vuelve al botón que abrió Fuentes. |
| ¿Qué significa depender de un socio? | En 2023, abre la red indirecta de Italia. Consulta las compras de Francia y el denominador de cada tramo. Recorre después Medgaz en Propiedad. | El peso indirecto es un cálculo por valor. La cadena Naturgy y Criteria Caixa da 12,74 % en ese camino. Ninguno de estos cálculos acredita el recorrido físico de una molécula o el control de una empresa. |
| ¿Cómo afectan los supuestos? | En el caso del Mediterráneo compara dos cortes de 90 días en Mazara. En el caso de Almería limita el acceso a la regasificación adicional. | La segunda respuesta reduce el saldo de Mazara en 8.556,18 GWh. En Almería, con el tope, el saldo aumenta 2.367,13 GWh. Los valores se calculan antes del redondeo. |
| ¿Qué cambia en una red? | En Litio y baterías, abre la vista 08. Busca Alemania y compara ambos años. Después, quita el filtro y localiza Hong Kong. | Alemania tiene el mayor peso en 2024. Hong Kong presenta el mayor aumento desde 2023. El cambio total es de +11,910 puntos e incluye las conexiones que se observan un solo año. |
| ¿Puede otro investigador revisarlo? | Abre la pareja guardada. Edita una nota, publica sin activar campos privados, descarga el JSON y ábrelo en otro navegador. | Se pueden recuperar consultas, hipótesis, edición, citas y comparación. Los títulos y la portada se comparten. Las anotaciones personales quedan fuera. Para migrar el trabajo privado hay que elegir expresamente esa opción. |

En **Todos los puntos**, el detalle bajo la tabla permite distinguir un mes sin medida, un mes con ceros y un mes fuera del archivo. Para reproducirlo, elige España y 2026. Abre septiembre en Almería con las flechas e Intro. Los cuatro días con flujo cero se ven también en el CSV. Selecciona después octubre para revisar el cierre incompleto.

La prueba automatizada comprueba resultados, fechas, descargas y recorridos. Queda por hacer el estudio de interpretación con cinco investigadores propuesto en la auditoría. Una forma de medirlo es pedir tres tareas sin instrucciones de interfaz y comprobar que al menos cuatro personas distinguen el denominador de la cuota, la entrada física y el alcance de una participación. Registrar aciertos por tarea, tiempo hasta la cita y confusiones, con consentimiento.

## Exactitud y alcance

- **Épocas y fuentes.** Hay 30 puntos, cinco con entrada y salida, en seis países. Las 65.287 observaciones de ENTSOG TP cubren enero de 2021 a octubre de 2026, con huecos. Octubre es parcial. El producto conserva sumas, máscaras de días, ceros y máximos semanales. Para recuperar cada caudal diario se necesitan los archivos de origen. El número de días sin registro se mantiene separado de los días con caudal cero.
- **Datos externos.** El extracto de ENTSOG procede de un archivo intermedio con una regla de selección de duplicados. El archivo histórico de Bruegel se presenta separado. GIE aporta referencias de existencias en cinco países. La transcripción de los boletines de Enagás requiere cotejo en el original antes de utilizarla para decidir. La muestra no incluye una validación independiente completa con CORES ni capacidades firmes para todas las rutas.
- **Comercio.** El índice por importador o exportador se reconstruye a partir de las cien partidas HS22. Se contrastan valores y ausencias con los datos anteriores en 1.200 celdas. La verificación del conjunto comprueba ambos sentidos, incluida la UE. Una prueba sustituye un índice por un archivo truncado y verifica la recuperación y la exportación de las cien filas.
- **Balances.** [La prueba independiente de Python](../../data-pipeline/test_cases.py) usa las hipótesis de los casos, los agregados de origen y los cuatro CSV de [balances](balances/). Recalcula las 360 jornadas, los límites del 0 y el 100 % y los seis órdenes de incorporación de los tres cambios en Mazara. Los escenarios representan saldos contables dentro de la muestra. No predicen cortes a usuarios finales ni disponibilidad contractual.
- **Distribución.** Edición local de investigación. Las condiciones de cada proveedor se mantienen en el [registro de fuentes](../../data-pipeline/sources.lock.json) y en los créditos. Los enlaces a los proveedores aportan referencias para el cotejo. No se verificó la disponibilidad actual de cada enlace externo. Revisar los permisos fuente por fuente antes de redistribuir o comercializar datos.

## Arranque y respuesta en el Atlas

Se usaron Chromium 156.0.8078.79, Linux, cuatro procesadores lógicos disponibles de un AMD EPYC 9V74, escritorio de 1440 × 900 píxeles CSS, escala 1 y movimiento reducido. La cartografía usó WebGL con SwiftShader. Las mediciones representan este entorno. No permiten inferir el rendimiento de campo.

En una prueba independiente, Vite sirvió la compilación de producción con 20 Mbit/s de descarga, 60 ms de latencia y caché desactivada. Cada apertura utilizó un contexto nuevo. Los tiempos se cuentan desde el inicio de la navegación. El ensayo espera el resumen, la primera lista de sugerencias y el indicador de carga cartográfica. Tras el último arranque se simulan las acciones y se espera el cambio del listado o contador y un fotograma.

| Medida | n | p50 | p75 | p95 | Máximo | Objetivo |
|---|---:|---:|---:|---:|---:|---:|
| Resumen de Sines | 30 | 1.432 ms | 1.641 ms | 1.984 ms | 2.084 ms | p75 ≤ 2.500 ms |
| Sugerencias | 30 | 1.553 ms | 1.772 ms | 2.105 ms | 2.201 ms | p75 ≤ 2.500 ms |
| Mapa | 30 | 2.573 ms | 2.901 ms | 3.794 ms | 3.878 ms | p75 ≤ 4.000 ms |
| Búsqueda | 100 | 34,9 ms | 49,5 ms | 64,8 ms | 109,7 ms | p95 ≤ 120 ms |
| Mínimo de potencia | 100 | 40,1 ms | 49,3 ms | 76,9 ms | 327,7 ms | p95 ≤ 200 ms |
| Búsqueda con 100.000 centrales | 100 | 33,6 ms | 49,8 ms | 61,7 ms | 85,8 ms | p95 ≤ 120 ms |
| Filtro con 100.000 centrales | 100 | 37,1 ms | 52,1 ms | 92,4 ms | 671,8 ms | p95 ≤ 200 ms |

Las 30 aperturas no solicitaron tablas inactivas de gas, series mensuales, minerales o capacidad eléctrica anual. El ensayo de carga usa una sola apertura y repite coordenadas conocidas para alcanzar 100.000 filas. Aporta información sobre el volumen de cálculo, con una distribución espacial artificial. Las series completas figuran en [atlas.json](evidencia/atlas.json) y [carga.json](evidencia/carga.json).

**¿Cuánto varía la prueba de 100.000 centrales?** Se repitió diez veces el mismo ensayo completo en [procesos independientes](evidencia/variacion.json). Cada arranque abre un navegador, ejecuta las mismas 100 búsquedas y después los mismos 100 cambios de potencia. Se conserva aparte la única sesión de la tabla anterior. El p95 conjunto utiliza las 1.000 acciones de cada clase, sin promediar percentiles. La mediana de los diez p95 resume una sesión típica.

| Operación | P95 conjunto | Mediana de p95 | Sesiones en plazo | Acciones por encima | Al principio¹ | P95 del 9 al 100 | Máximo |
|---|---:|---:|---:|---:|---:|---:|---:|
| Búsquedas · ≤ 120 ms | 77 ms | 78 ms | 10 de 10 | 21 de 1.000 | 2 de 80 | 76,7 ms | 275,9 ms |
| Filtros de potencia · ≤ 200 ms | 109,5 ms | 102,5 ms | 10 de 10 | 27 de 1.000 | 20 de 80 | 80 ms | 905,7 ms |

¹ Acciones por encima del límite entre las ocho primeras de cada bloque. Para el filtro son los ocho valores distintos de potencia que se vuelven a introducir en el mismo orden. Las otras 920 acciones ilustran el comportamiento después de ese primer ciclo. Todas las acciones cuentan para el objetivo.

La prueba que motivó esta revisión dio un p95 de **218,2 ms** para el filtro en 100 cambios. Los datos se conservan en el campo `previous` del JSON, fuera de las diez sesiones de esta compilación. Se empezó a reutilizar la proyección de las coordenadas dentro de cada catálogo. Una sola ejecución anterior resulta insuficiente para atribuir una diferencia a este cambio.

**El Atlas del ZIP sin interacción.** En [doce parejas distintas](evidencia/apertura.csv) se abrió el puerto de Sines y se recargó la página en el mismo contexto. Se usaron ambos servidores locales a 1440 × 900, sin limitación de red. La ficha y el buscador deben estar presentes para registrar el primer indicador. La vista preparada requiere además el mapa, las tipografías y dos fotogramas. El bloqueo suma la porción superior a 50 ms de las tareas largas observadas que empezaron antes de preparar la vista.

| Estado · tiempos | p75 anterior | p75 actual | Cambio emparejado | Tiempo menor |
|---|---:|---:|---:|---:|
| Inicial · Ficha y buscador | 777,2 ms | 735,3 ms | -34,7 ms | 6 de 12 |
| Inicial · Mapa | 2.063,8 ms | 1.637,9 ms | -443,5 ms | 7 de 12 |
| Inicial · Vista preparada | 2.213,9 ms | 1.833,4 ms | -377,3 ms | 7 de 12 |
| Inicial · Bloqueo acumulado | 770 ms | 615 ms | 4 ms | 6 de 12 |
| Recarga · Ficha y buscador | 665,5 ms | 555,7 ms | -39,4 ms | 7 de 12 |
| Recarga · Mapa | 1.752,4 ms | 1.433,1 ms | -221,8 ms | 11 de 12 |
| Recarga · Vista preparada | 1.890 ms | 1.611,6 ms | -187,7 ms | 11 de 12 |
| Recarga · Bloqueo acumulado | 636 ms | 532 ms | -88,5 ms | 8 de 12 |

El cambio emparejado es la mediana de las doce diferencias, restando en cada caso la medida anterior de la actual. Un signo negativo indica una espera menor. Un cambio en esta mediana puede tener un signo distinto al cambio del p75. El CSV conserva también el número de solicitudes y los bytes transferidos.

**Primera búsqueda durante la carga.** En [12 parejas adicionales](evidencia/primera.json) de aperturas del ZIP se introdujo `WRI1023227` después de ver la ficha de Sines. La prueba da el foco al buscador en el siguiente fotograma y escribe el código completo en el fotograma posterior, aunque el mapa aún esté cargando. Exige una única respuesta, «Central de Sines», y dos fotogramas adicionales. Intro debe abrir la ficha de la central. La red simulada es idéntica a la del ensayo en Vite. El índice de lugares, el catálogo y el manifiesto se leen una sola vez por sesión.

| Medición | p75 anterior | p75 actual | Máximo actual | Parejas con menor tiempo |
|---|---:|---:|---:|---:|
| Apertura de la ficha del puerto | 2.364 ms | 2.053 ms | 2.325 ms | 10 de 12 |
| Introducción de la consulta | 2.588 ms | 2.264 ms | 2.588 ms | 10 de 12 |
| Desde la entrada hasta la respuesta | 829 ms | 345 ms | 510 ms | 12 de 12 |
| Desde la apertura hasta la respuesta | 3.159 ms | 2.558 ms | 3.098 ms | 10 de 12 |
| Desde la apertura hasta el mapa | 3.984 ms | 3.290 ms | 3.969 ms | 10 de 12 |

El indicador de sugerencias mide el primer listado al dar foco. En la nueva edición se pueden consultar las cuatro sugerencias iniciales mientras se termina de preparar el índice de texto. La primera consulta escrita incluye esa espera. Cada indicador se calcula por separado. El p75 de la espera se obtiene de las doce diferencias emparejadas entre la entrada y la respuesta dentro de cada sesión.

**Ensayo previo.** Se conservan aparte las [24 sesiones de los dos prototipos](evidencia/arranque.csv). Se usó Vite en producción, la misma red simulada y perfiles independientes. La primera variante esperaba al cliente principal para solicitar el manifiesto. La segunda anticipaba las lecturas e incorporaba ajustes de búsqueda por prefijos. Se introdujo el código después de ver las primeras sugerencias. El p75 de la ficha pasó de 2.412 a 2.271 ms y el del mapa de 4.892 a 4.209 ms. Ambos prototipos excedieron el objetivo cartográfico. Esta comparación exploratoria no aísla el efecto de un único cambio. Las columnas con sufijo `_ms` indican instantes desde la navegación, salvo `abrir` y `teclado`, que indican intervalos desde el foco y la escritura. `ambos` espera a los resultados y al mapa más dos fotogramas.

**Cambiar de sección desde el Atlas.** Para el [recorrido de navegación](evidencia/navegacion.json) se hicieron 32 sesiones locales con perfiles nuevos, sin limitación de red. En cada pareja se repitió el mismo gesto en la edición anterior y en la actual, alternando el orden. En cada formato se usaron cuatro parejas con el foco y la tecla Intro, y cuatro con el puntero y un clic. La pausa programada tras situar el foco o el puntero sobre el botón es de 240 ms. El campo `lead` del JSON registra el intervalo efectivo hasta activarlo, incluido el tiempo del controlador del navegador. El tiempo empieza en el clic, incluido el generado por Intro. La última columna indica en cuántas sesiones se observó en el documento un estado de carga de la sección.

| Formato y cambio | p75 anterior | p75 actual | Cambio emparejado | Tiempo menor | Carga intermedia antes → ahora |
|---|---:|---:|---:|---:|---:|
| ZIP · Atlas a Relaciones | 230,4 ms | 300,7 ms | 59,5 ms | 3 de 8 | 0 → 0 |
| ZIP · Relaciones a Comparar | 419,6 ms | 377,8 ms | -54 ms | 7 de 8 | 0 → 0 |
| HTML · Atlas a Relaciones | 220,5 ms | 188,1 ms | -0,8 ms | 4 de 8 | 0 → 0 |
| HTML · Relaciones a Comparar | 281,9 ms | 194,9 ms | -66 ms | 7 de 8 | 0 → 0 |

Cada tiempo comprende dos fotogramas después de ver el importe de 4.618 M USD o el selector de comparación. Antes del segundo paso se espera a tener el mapa y se dejan pasar otros 300 ms. El cambio emparejado es la mediana de las diferencias individuales. Durante la preparación, el ZIP puede cargar código local y estilos. El registro de recursos permite comprobar que no se inició la descarga de tablas binarias antes de activar la sección. El HTML ya contiene las tablas. La prueba representa un gesto deliberado. Un clic inmediato puede dar resultados diferentes.

**Prueba anterior entre dos prototipos de GeoMap 4.** La espera intermedia ya se había investigado antes de la comparación con la auditoría. El [CSV](evidencia/preparacion.csv) recoge 64 cambios de sección en dos compilaciones de producción, servidas con Vite o como HTML. Se dejó la misma pausa de 240 ms y se alternó el orden de las compilaciones. La segunda conservaba el componente preparado y anticipaba el código al recibir el foco o tras 90 ms bajo el puntero. Los dos ajustes se probaron juntos. Las huellas identifican el documento HTML de entrada en cada compilación. Estos tiempos se conservan aparte de las mediciones de la entrega frente a la edición anterior.

| Formato y destino | p75 sin preparación anticipada | p75 con preparación | Tiempo menor |
|---|---:|---:|---:|
| Vite · Relaciones | 598,8 ms | 325,2 ms | 8 de 8 |
| Vite · Comparar | 502,6 ms | 310,9 ms | 8 de 8 |
| HTML · Relaciones | 520,8 ms | 191,3 ms | 8 de 8 |
| HTML · Comparar | 462 ms | 167,3 ms | 8 de 8 |

**Filtro.** Al cambiar el mínimo de potencia, 3 de las 100 acciones superaron 150 ms. El máximo de 327,7 ms corresponde a la acción 8. En el ensayo sintético, 4 de las 100 acciones superaron 150 ms, con un máximo de 671,8 ms en la acción 5. El p95 y el máximo contestan preguntas diferentes.

**Mientras se dibuja el mundo.** [384 cambios de potencia en el ZIP](evidencia/transicion.csv) tras restablecer los filtros en Sines. Seis pares alternados de sesiones nuevas a 1440 × 900, 20 Mbit/s y 60 ms de latencia. En cada sesión se introducen cuatro veces ocho valores entre 0 y 10.000 MW. Se mide hasta el fotograma posterior al cambio del contador, no hasta el último dibujo del mapa. Esta prueba es independiente del ensayo en Vite. La pausa antes del primer cambio no garantiza que el mapa esté listo.

| Antes del primer cambio | n | p95 | p95 del 9 al 32 | Máximo | Más de 200 ms |
|---|---:|---:|---:|---:|---:|
| Sin espera | 192 | 291,5 ms | 236,5 ms | 808,9 ms | 18 |
| Pausa de 2,4 segundos | 192 | 73,1 ms | 58,6 ms | 165,4 ms | 0 |

**¿Cuánto influye la cartografía?** [Otras seis parejas del ZIP](evidencia/cartografia.csv) repitieron la serie de 32 cambios sin pausa. En una sesión de cada pareja se retrasó la entrega de las respuestas de los archivos cartográficos hasta terminar la última acción. Se alternó el orden. Los ocho recuentos coincidieron. Los tres percentiles se calculan por separado y no se suman.

| Entrega de cartografía | p95 evento | p95 tras el evento | p95 total | Máximo | Más de 200 ms |
|---|---:|---:|---:|---:|---:|
| Normal | 28,9 ms | 270,9 ms | 324,7 ms | 724,2 ms | 14 |
| Al terminar | 27,9 ms | 43,6 ms | 62,7 ms | 94,9 ms | 0 |

El evento abarca el envío del cambio de potencia y su procesamiento síncrono. El segundo intervalo llega hasta el fotograma posterior a la actualización del contador. Retener las respuestas mantiene el mapa incompleto. El control de laboratorio agrupa la entrega, el análisis de teselas, el dibujo y la coordinación del navegador. La aplicación distribuida siempre permite la entrega normal de la cartografía.

**Elegir el motor del ZIP.** [Seis parejas adicionales](evidencia/motores.csv) con entrega normal, orden alterno y 192 cambios por motor. Las 12 sesiones devolvieron los mismos ocho recuentos exactos. El mínimo de 500 MW dio 4.315 resultados en las 48 repeticiones. Las cuatro primeras cifras describen cada acción. Las dos últimas son medianas desde el inicio del restablecimiento de filtros hasta el final de la serie y hasta la última orden de dibujo detectada en el mapa base, respectivamente.

| Motor | Mediana | p95 | Máximo | Más de 200 ms | Serie completa | Último dibujo |
|---|---:|---:|---:|---:|---:|---:|
| WebGL | 34,5 ms | 303,6 ms | 703,2 ms | 17 | 2.492,4 ms | 1.453,7 ms |
| Mapa 2D | 34,2 ms | 131,3 ms | 318,1 ms | 2 | 1.864,4 ms | 549,5 ms |

Se instrumentaron `drawElements` y `drawArrays` en WebGL y `drawImage` en 2D. La imagen puede llegar a la pantalla después de la llamada. La medición excluye el dibujo de los símbolos en una capa aparte. El resultado depende del equipo y de la escena. El ZIP abre WebGL por defecto. El selector **Atlas → Opciones de mapa → Motor del mapa** guarda la preferencia del dispositivo. También se ofrece **Usar mapa 2D** si WebGL falla. El archivo portátil usa siempre el motor 2D.

**Movimiento y memoria.** [Diez recorridos](evidencia/movimiento.json) de 30 segundos, con altas y bajas de capas y cambios de selección. La mediana es de 9 redibujados de la capa de símbolos por segundo. El espacio de objetos JavaScript tras solicitar la liberación de memoria pasa de 24,49 MiB antes del primer recorrido a 25,81 MiB después del primero y 26,28 MiB después del décimo. El máximo al cerrar un recorrido fue de 26,48 MiB. Se registraron 316 nodos y 225 manejadores. La verificación de **45 imágenes por segundo en una GPU física sigue pendiente**. Este ensayo no certifica la fluidez en equipos de usuario ni descarta fugas en sesiones más largas.

**Mapa 2D.** En [diez recorridos adicionales](evidencia/movimiento-2d.json) con el trazado de 30 segundos, la mediana fue de 42 redibujados por segundo. El mayor intervalo observado entre actualizaciones fue de 317 ms. La memoria de JavaScript pasó de 21,08 a 22,66 MiB. El motor 2D captura un puntero y recibe eventos de puntero. WebGL recibe eventos de ratón. El ensayo contabiliza como máximo un cambio de la capa de símbolos entre dos avisos de actualización del navegador. La tasa de presentación de la cartografía completa queda sin medir.

## Rendimiento al investigar

[El ensayo de 12 contextos](evidencia/investigacion.json) abre y recarga el comercio de gas de España con Argelia. Pulsa Comparar productos y espera las cien filas. Después vuelve a abrir la matriz, pasa a Dependencia, abre Mazara y simula el corte. Se miden los tiempos hasta actualizar la interfaz más un fotograma.

| Acción | p50 | p75 | p95 |
|---|---:|---:|---:|
| Primera matriz | 114,9 ms | **154,1 ms** | 218,1 ms |
| Reabrir matriz | 57,3 ms | 74,4 ms | 185,6 ms |
| Dependencia | 353,7 ms | 596,8 ms | 1.006,7 ms |
| Corredores de gas | 207,2 ms | 230,3 ms | 492,6 ms |
| Simular corte | 208,6 ms | 234,8 ms | 400,3 ms |

El presupuesto de 450 ms en el p75 se aplica a la primera matriz. Se usaron dos índices, `matrix-ESP` y `matrix-DZA`, con 108.449 bytes combinados. La segunda apertura no necesitó volver a leerlos. Se mantienen como máximo 24 tablas resueltas o 20 MiB de JSON descomprimido en caché, con expulsión por uso reciente. Los componentes que sigan en pantalla pueden conservar referencias. El límite se aplica a la caché y no equivale a una cota para toda la memoria del navegador.

## Comparación emparejada con la auditoría

Se volvieron a ejecutar las dos versiones en la misma máquina. Cada formato recibió **16 parejas** con orden alterno. En cada pareja se crean dos contextos independientes. Cada contexto abre España y Argelia en Relaciones, recarga la consulta y realiza once acciones. Las 64 sesiones y las 704 acciones se conservan en [sesiones.csv](evidencia/sesiones.csv) y [acciones.csv](evidencia/acciones.csv). Se excluyeron los identificadores locales del navegador.

Los dos ZIP usaron sus servidores locales con SwiftShader. Ambos HTML se sirvieron por HTTP local en memoria con WebGL desactivado. Se compara cada formato con su antecesor. La prueba no aplica el límite de ancho de banda del Atlas. No debe mezclarse con los valores históricos publicados en otro momento del día, con el ensayo de doce aperturas o con una descarga por Internet.

Para los tiempos se usa el elemento de posición `techo(n × p)` tras ordenar las muestras de menor a mayor. En 16 parejas el p75 es el duodécimo valor. La apertura completa incluye el importe visible, el mapa preparado, las fuentes y dos fotogramas. Las otras acciones esperan el resultado y un fotograma. La memoria se expresa como la mediana de 16 lecturas de JavaScript tras solicitar la liberación de memoria. Excluye la memoria gráfica y otros costes del proceso.

| p75 en milisegundos | ZIP anterior | ZIP 4 | HTML anterior | HTML 4 |
|---|---:|---:|---:|---:|
| Primera cifra de Comercio | 1.163,5 | 1.101,1 | 1.443,7 | 1.610,2 |
| Apertura completa | 3.074,9 | 2.355,6 | 2.056,3 | 1.886,8 |
| Recarga completa | 2.573,3 | 2.074,4 | 1.946,7 | 1.878,5 |
| **Primera matriz** | **1.170,9** | **110,7** | **752,0** | **118,1** |
| Volver a abrir la matriz | 183,5 | 52,5 | 203,4 | 44,3 |
| Dependencia | 483,0 | 505,7 | 224,6 | 293,3 |
| Flujos eléctricos | 323,6 | 195,9 | 116,8 | 120,7 |
| GNL marítimo | 168,7 | 201,6 | 132,0 | 152,4 |
| Ver el mundo | 214,1 | 206,0 | 165,0 | 338,1 |
| Entradas ibéricas históricas | 498,6 | 176,0 | 420,3 | 194,8 |
| Propiedad | 187,2 | 260,0 | 99,7 | 194,3 |
| Volver a Comercio | 180,5 | 240,6 | 131,1 | 131,6 |

La primera matriz fue más rápida **en 32 de las 32 parejas**, con una reducción del p75 del 90,5 % en el ZIP y del 84,3 % en el HTML. En el ZIP se pasó de 100 solicitudes y 2.969.941 bytes de tablas a 2 solicitudes y 108.449 bytes, un 96,3 % menos. El HTML ya contiene todo ese material desde la carga inicial.

### ¿Qué tarda al cambiar de vista?

En un [recorrido instrumentado de los dos ZIP](evidencia/desglose.json), se alternaron seis parejas de perfiles nuevos. Se cronometró la aparición de un texto de resultado y el intervalo desde el texto hasta dos avisos de actualización del navegador. Las columnas temporales son medianas sobre seis muestras. Las dos últimas columnas cuentan las solicitudes de contexto WebGL y de liberación explícita de contexto y las tablas solicitadas por las seis sesiones juntas.

| Acción · versión | Hasta el texto | Después | JavaScript | Estilo y diseño | Contextos, pedir / liberar | Lecturas |
|---|---:|---:|---:|---:|---:|---:|
| Dependencia · Anterior | 331,2 ms | 39,1 ms | 111,8 ms | 33,5 ms | 6 / 6 | 6 |
| Dependencia · Actual | 259,9 ms | 43,4 ms | 73 ms | 55,6 ms | 0 / 0 | 6 |
| GNL marítimo · Anterior | 70,9 ms | 73 ms | 118,9 ms | 20,7 ms | 6 / 6 | 6 |
| GNL marítimo · Actual | 78,6 ms | 71,3 ms | 132,2 ms | 20,1 ms | 6 / 6 | 6 |
| Propiedad · Anterior | 113,7 ms | 69,1 ms | 183,4 ms | 22,6 ms | 8 / 6 | 0 |
| Propiedad · Actual | 84,4 ms | 92,5 ms | 97,5 ms | 26,8 ms | 8 / 3 | 6 |
| Volver a Comercio · Anterior | 78,7 ms | 108,2 ms | 168,2 ms | 53,8 ms | 6 / 6 | 0 |
| Volver a Comercio · Actual | 122,2 ms | 105,2 ms | 134,1 ms | 47,2 ms | 6 / 6 | 0 |

Las medidas de trabajo del navegador pueden solaparse con las de tiempo real. No se deben sumar. Los observadores introducen su propio coste y solo se usan para este diagnóstico. La detección del texto en el documento no asegura que los píxeles hayan llegado al monitor. Cada registro conserva además los intervalos de lectura de tablas y análisis de JSON.

En las siguientes operaciones el p75 fue superior al de la versión auditada. Con muestras de este tamaño y una máquina compartida, conviene leer las filas individuales antes de atribuir esas diferencias a una causa.

- **ZIP** · Dependencia (+22,7 ms), GNL marítimo (+32,9 ms), Propiedad (+72,8 ms), Volver a Comercio (+60,1 ms).
- **HTML** · Primera cifra de Comercio (+166,5 ms), Dependencia (+68,7 ms), Flujos eléctricos (+3,9 ms), GNL marítimo (+20,4 ms), Ver el mundo (+173,1 ms), Propiedad (+94,6 ms), Volver a Comercio (+0,5 ms).

| Memoria JavaScript, mediana en MiB | ZIP anterior | ZIP 4 | HTML anterior | HTML 4 |
|---|---:|---:|---:|---:|
| Antes de abrir la matriz | 22,71 | 22,91 | 56,77 | 20,27 |
| Cien partidas visibles | 41,49 | 23,91 | 71,75 | 21,24 |
| Después de cerrar la matriz | 41,09 | 23,44 | 71,32 | 20,78 |
| Después del recorrido completo | 67,19 | 50,45 | 93,55 | 47,16 |

El HTML incluye más datos. Los tamaños medidos corresponden al espacio de objetos JavaScript. No contabilizan la memoria de todo el navegador, incluida la copia del archivo integrado que conserva el documento. Después de cerrar la matriz, la versión nueva usó menos memoria de objetos en 32 de las 32 parejas. El ZIP de entrega se redujo de 61.609.554 a 40.242.448 bytes con la guía y los ejemplos incluidos. El HTML pasó de 42.188.087 a 49.763.816 bytes. Se guardan objetos binarios por contenido, un único ejemplar por huella y 966 rutas históricas y actuales de datos. El sitio mantiene 1.025 rutas.

### Recorridos largos

En [doce vueltas consecutivas](evidencia/continuidad.json) por Comercio, matriz, Dependencia, electricidad, GNL y Propiedad, una misma pestaña conserva las tablas recientes. Se solicitó la recolección de memoria en cada regreso. Los puntos de lectura son independientes de las parejas del cuadro anterior.

| Memoria JavaScript en MiB | Inicial | Vuelta 1 | Vuelta 6 | Vuelta 12 |
|---|---:|---:|---:|---:|
| ZIP | 22,21 | 49,73 | 51,08 | 51,53 |
| HTML | 19,71 | 46,24 | 47,11 | 47,44 |

Entre el primer recorrido y el duodécimo, la variación en el espacio de objetos JavaScript es de 1,20 MiB en el HTML y de 1,80 MiB en el ZIP. A partir del primer recorrido se registraron 4.288 nodos en el ZIP y 4.279 en el HTML. Conviene mantener este control al ampliar las capas o el número de puntos.

## Accesibilidad y conservación de la consulta

En cada formato se enfocó y activó con Intro cada uno de los controles Fuentes, Mis vistas, Guardar vista, Exportar y Compartir vista. Se realizaron dos cierres por control, uno con Esc y otro con el botón de cerrar. La prueba [acceso.json](evidencia/acceso.json) registra el foco antes, durante y después.

| Comprobación en 1366 × 768 | Edición auditada | GeoMap 4 |
|---|---:|---:|
| Regresos de foco al control de origen, ZIP y HTML | 0 de 20 | 20 de 20 |
| Centros de marca tapados, escala lineal, por formato | 15 de 27 | 0 de 27 |
| Centros de marca tapados, escala logarítmica, por formato | 5 de 27 | 0 de 27 |
| Marcas sin punto de pulsación localizado, escala lineal | 2 de 27 | 0 de 27 |
| Pasar desde el gas de Italia en 2024 a Relaciones | España, 2023 | Italia, 2024 |

Las marcas corresponden al mercado español de gas en 2023 con el criterio de voto binario. En cada formato se comprobó con `elementFromPoint` qué objetivo recibiría el clic en el centro de cada botón y en una malla interior con paso de 1,5 píxeles. La navegación por flecha alcanzó los 27 socios. La lista alternativa también conserva los 27. Este resultado corresponde a esa consulta y tamaño. Otras combinaciones pueden ser más densas.

## Qué hay detrás del indicador de cobertura

En **Relaciones → Corredores de gas → Mediciones → Todos los puntos**, elige una dirección. Cambia de año, busca por operador y alterna días y GWh/día. Un punto en la esquina identifica al menos un cero medido. Las celdas sin dato se marcan con una trama. Se puede abrir una medición parcial, pero la simulación requiere una entrada de periodo completo.

![Comparación de las nueve entradas españolas hasta octubre de 2026](imagenes/cobertura.webp)

| Año | Entradas con año íntegro, de 30 | Meses de entrada completos | Días medidos¹ | A cero¹ | Sin medida¹ | Fuera del archivo¹ |
|---|---:|---:|---:|---:|---:|---:|
| 2021 | 22 | 275 de 360 | 9.854 | 1.497 | 2.921 | 0 |
| 2022 | 22 | 277 de 360 | 10.134 | 1.505 | 2.641 | 0 |
| 2023 | 24 | 311 de 360 | 11.316 | 1.849 | 1.459 | 0 |
| 2024 | 27 | 335 de 360 | 12.049 | 1.805 | 761 | 0 |
| 2025 | 25 | 331 de 360 | 12.024 | 1.628 | 751 | 0 |
| 2026 | 0 | 252 de 300 | 9.910 | 1.320 | 730 | 2.135 |

¹ Los cuatro últimos campos incluyen las **35 series**, 30 de entrada y cinco de salida. Cada combinación de día, punto y sentido se cuenta una vez. Los 9.604 ceros están incluidos en las 65.287 observaciones. En octubre de 2026 el archivo aún es parcial. Los 61 días de noviembre y diciembre, por 35 series, quedan fuera. No se presume que un periodo sin medida corresponda a un fallo del proveedor o a una instalación en servicio.

- [Inventario anual](evidencia/cobertura.csv) · 210 filas con días observados, ceros, huecos, meses completos y correspondencias con activos de GEM.
- [Calendario mensual](evidencia/calendario.csv) · 2.450 filas de cobertura, con 1.781 meses de entrada completos y 2.151 periodos con al menos una ventana de siete días consecutivos. La diferencia con la copia de Bruegel se expresa en MWh. En 205 meses completos y tres con igual recuento parcial se mantiene dentro de 0,5 MWh. Se omite en ocho meses con distinto número de días. [Cómo se hizo el contraste](METODO.md#contraste-entre-archivos).
- [Inventario de origen](evidencia/fuentes.csv) · 237 archivos del registro, 107 de ellos en el manifiesto activo, más las cinco entradas usadas para preparar los corredores. La etiqueta `internal` identifica una preparación local. El procesamiento de un archivo no da licencia para redistribuir los datos usados como entrada.

Los scripts [cobertura.py](evidencia/cobertura.py), [calendario.py](evidencia/calendario.py) y [fuentes.py](evidencia/fuentes.py) vuelven a generar estos CSV desde la copia de la edición y el registro en el código fuente. Se pueden ejecutar por separado con Python 3.11 o posterior. El verificador los reconstruye en memoria y exige igualdad de bytes.

### Por qué conviene contrastar la cuota de cada socio

Se reprodujeron los 361 cruces del [CSV de GeoMap](evidencia/contraste.csv) a partir de las tablas de gas anual y mensual. También se cotejaron con el CSV de la auditoría anterior. Los volúmenes del archivo previo se expresaban en miles de m³ y ahora se descargan en millones de m³. Al igualar las unidades coinciden numeradores, denominadores, volúmenes de GNL y marcas provisionales. Las cuotas y las diferencias se comparan con una tolerancia de 10⁻¹⁰ puntos.

| Declarante | Cruces nacionales | Diferencia absoluta ≥ 5 pp | Solo una serie a cero | Provisionales |
|---|---:|---:|---:|---:|
| Bélgica | 56 | 15 | 10 | 0 |
| España | 93 | 3 | 6 | 0 |
| Francia | 40 | 24 | 1 | 7 |
| Italia | 81 | 19 | 19 | 0 |
| Países Bajos | 91 | 21 | 2 | 0 |
| **Total** | **361** | **82** | **38** | **7** |

Cada cruce corresponde a un declarante, un socio y un año de 2019 a 2024. Las dos cuotas son de gas total G3000 y se exige algún flujo positivo, doce meses y bases válidas. Las categorías de las tres últimas columnas se pueden solapar. La tabla excluye el agregado UE. El umbral es una señal de revisión. La coincidencia en las sumas tampoco identifica por sí misma el origen o la ruta del suministro.

[El recálculo](evidencia/contraste.py) acepta la opción `--auditoria /ruta/metrics/gas-contraste.csv` para cotejar el archivo del paquete anterior. Con el ZIP actual en el puerto elegido se puede volver a descargar el CSV desde el diálogo de contraste y repetir la prueba.

```bash
GEO_DESK_PORT=4173 node docs/geomap-v4/evidencia/medir/contraste.cjs
python3 docs/geomap-v4/evidencia/contraste.py --actual test-results/mediciones/contraste.csv
```

### Almería y Tarifa mes a mes

El [detalle de España](evidencia/boletin.csv) cubre los 577 días de enero de 2025 a julio de 2026. **Tarifa** tiene 577 salidas medidas, 16 de ellas a cero, y ningún día con medición de entrada. En estas condiciones GeoMap deja vacío el neto de ENTSOG. En 2025 se observan 10.328,466 GWh de salida. El saldo de la transcripción del boletín es de −10.375 GWh. En **Almería**, ENTSOG recoge 108.662,597 GWh de entrada y el boletín refleja un saldo de 107.179 GWh para ese año. Las entradas, las salidas y los saldos se documentan en columnas independientes.

- Se cotejaron 95 cifras mensuales de la edición con la transcripción automática de las páginas 11 y 15 o 16 de Enagás. Están incluidas las capacidades contratada, disponible y total de regasificación del TVB. La suma de los dos componentes coincide con el total en los 19 meses.
- La fuente intermedia distingue `mes` y `acumulado_anual`. Se comparó cada acumulado con la suma de los meses del año transcurridos hasta entonces. En 30 de 38 casos coinciden. En Almería, de marzo a junio de 2025, y en Tarifa, de abril a julio de 2026, la suma queda 1 GWh por debajo del acumulado. Se conservan las cifras mensuales. Estos controles comprueban la transcripción utilizada y su coherencia interna. Sigue pendiente cotejar los originales de Enagás.

Para regenerar el CSV basta con el archivo de fuentes. La segunda orden es opcional y requiere el `bulletin.csv` fijado en [el extractor de corredores](../../data-pipeline/extract_corridors.py).

```bash
python3 docs/geomap-v4/evidencia/boletin.py
python3 docs/geomap-v4/evidencia/boletin.py --origen /ruta/a/bulletin.csv
```

## Comparar el balance en todas las referencias

El [programa de medición](evidencia/medir/escenarios.mjs) ejecuta el modelo TypeScript sobre la tabla publicada. La [referencia Python](evidencia/escenarios.py) lee el extracto de origen y construye su propio calendario. Trabaja con diferencias de cada ruta respecto a su media y aplica el tope de existencias a la suma acumulada de las retiradas solicitadas. Así se comprueba por otra vía la evolución de las reservas que el cliente descuenta cada día.

Las 35 series, 30 de entrada y cinco de salida, tienen 70 meses seleccionables y seis consultas anuales por serie, incluida la de 2026 con cierre parcial. Se verificaron energía, días, cuota y saldo neto cuando correspondía en las **2.660 referencias**. De ellas, 379 entradas carecen de todos los días necesarios y otras 380 son salidas. Se comprobó que quedan excluidas de la simulación.

| País | Meses completos de entrada | Años completos de entrada | Entradas incompletas | Salidas | Simulaciones | Días simulados |
|---|---:|---:|---:|---:|---:|---:|
| Bélgica | 203 | 13 | 12 | 152 | 1.296 | 69.336 |
| España | 532 | 36 | 116 | 76 | 3.408 | 182.328 |
| Francia | 314 | 22 | 120 | 76 | 2.016 | 107.856 |
| Italia | 476 | 31 | 101 | 76 | 3.042 | 162.747 |
| Países Bajos | 187 | 13 | 28 | 0 | 1.200 | 64.200 |
| Portugal | 69 | 5 | 2 | 0 | 444 | 23.754 |
| **Total** | **1.781** | **120** | **379** | **380** | **11.406** | **610.221** |

Se aplicaron [seis perfiles](evidencia/perfiles.json) de 90, 180, 15, 1, 31 y 4 días a las 1.901 referencias de entrada completas. Las exclusiones alternas eliminan la primera ruta y una de cada dos tras ordenar los demás puntos del país por código. No representan una preferencia real. Los [recuentos](evidencia/escenarios.json) conservan también cuántas referencias carecían de existencias (74) o de una base de consumo válida (82). En 480 simulaciones se obtuvo un límite de acceso al Tanque Virtual de Balance. Este recuento incluye límites que no llegaron a restringir el flujo.

Se cotejaron seis magnitudes diarias con tolerancia absoluta de `1e-7` GWh, los totales, los saldos semanales y las fechas del primer día con déficit y de agotamiento. El cliente también comprueba en la prueba que aumentar el porcentaje de sustitución no eleve el saldo sin cubrir, manteniendo los demás supuestos. Las mismas observaciones se reutilizan en varios escenarios. El ensayo comprueba la ejecución del método con datos fijos. No predice cuánta energía se entregaría.

Para regenerar el contraste desde el código fuente, ejecuta estas instrucciones. El segundo comando compara los resultados con el resumen publicado sin sustituirlo.

```bash
node docs/geomap-v4/evidencia/medir/escenarios.mjs
python3 docs/geomap-v4/evidencia/escenarios.py --lectura test-results/mediciones/escenarios.jsonl.gz
```

## Dependencia comercial y comparación de redes

Los cálculos del cliente se contrastaron con una implementación independiente en Python que reconstruye las compras y ventas, a partir de las filas de comercio de la edición fijada. No utiliza los índices de la matriz. [Doce selecciones](evidencia/redes-perfiles.json) recorren 366 combinaciones de producto y año en las dos direcciones. En las [8.784 consultas](evidencia/redes.json) de 104 productos hay 2.196 con la UE consolidada, 2.196 con más de un socio y 3.676 sin importe bilateral publicado. Las categorías pueden solaparse.

| Qué se comprobó | Resultado en la muestra |
|---|---|
| Valor bilateral, total del mercado, total del socio, recíproca y flujo inverso | 8.784 consultas. La ausencia de importe no se rellena con cero. |
| Índice Herfindahl-Hirschman y peso de los tres primeros | Disponibles en 5.179 consultas. La presencia del agregado S19 impide interpretar el reparto por países. |
| Compras o ventas a través de otros socios | 6.595 consultas con indicador y 120.248 aportaciones contabilizadas, incluidas las repeticiones entre consultas. |
| Comparación de la red entre dos años de la serie | 4.448 cambios comprobados, con 63.330 pares comunes, 18.497 observados solo en A y 19.264 solo en B. |
| Hipótesis de interrupción comercial | Un recorte del 50 % y una recuperación del 20 % de lo retirado dejan el 40 % del valor afectado sin cubrir. Se comprueba por separado la ponderación de las conexiones indirectas. |

Los [30 ejemplos de comercio](evidencia/redes.csv) conservan cifras en dólares y denominadores. En el [informe de litio y baterías](informe-baterias.html), el peso de China en el valor de las importaciones españolas de baterías de ion de litio baja del 71,77 % en 2023 al 53,90 % en 2024. El indicador indirecto sube de 13,383 % a 25,293 %. Estos porcentajes no se deben sumar. Las dos compras que forman cada conexión pueden corresponder a mercancías distintas.

En las [78 conexiones](evidencia/aportes.csv) se cotejaron los importes de los dos tramos con las filas de BACI y se repitió la descomposición del cambio. Hay 60 parejas comunes. El primer tramo aporta +10,695121 puntos y el segundo, +1,261441. Las siete exclusivas de 2023 restan 0,046612 puntos y las once exclusivas de 2024 añaden 0,000532. El cambio total es de +11,910482 puntos. Una conexión exclusiva puede reflejar un límite de publicación. Estos cálculos no establecen el origen de una batería, el recorrido de un cargamento ni una relación de control societario.

Para repetir la prueba desde la raíz, tras instalar las dependencias, ejecuta las dos primeras órdenes. La última permite revisar por separado los CSV sin cargar la aplicación. La comparación con el cliente usa una tolerancia relativa de `1e-12` y absoluta de `1e-11` para las cantidades de coma flotante. Las cuentas impresas tienen su propio redondeo.

```sh
node docs/geomap-v4/evidencia/medir/redes.mjs
python3 docs/geomap-v4/evidencia/redes.py --lectura test-results/mediciones/redes.json.gz
python3 docs/geomap-v4/evidencia/aportes.py
```

## Distribución y pruebas de regresión

| Control | Resultado |
|---|---|
| TypeScript, ESLint y Prettier | Compilación correcta, sin infracciones de estilo. Vite avisa del tamaño del módulo cartográfico aislado y de anotaciones eliminadas en dependencias. |
| Vitest y pruebas de datos en Python | 132 de aplicación y 23 de datos. Incluyen balances, calendario, revisión de fuentes, importación de cuadernos, coherencia de índices y límites de memoria. |
| Playwright | 68 pruebas en el ZIP extraído y las mismas 68 sobre la compilación limpia. Se conserva la cobertura anterior y se añaden 23 recorridos. |
| Archivo portátil | Verificación de las 983 rutas, 395 objetos y lecturas parciales. Arranque en el Atlas, uso de Relaciones, escenario, exportación e importación de consultas, comparación y lectura sin red. Sin solicitudes de recursos externos. |
| Traslado de la investigación | Los tres casos del ZIP se abrieron en el HTML sin conexión. Se recuperaron sus 27 consultas desde los informes y se comprobó el CSV adjunto de baterías. También se importaron diez vistas anteriores junto a las ocho del caso italiano. El ZIP incluye los tres informes y seis CSV. |
| Código y compilación | Instalación desde el archivo de fuentes en un directorio nuevo. Compilación del cliente y generación del HTML y ZIP con igualdad byte a byte. |
| Reconstrucción de datos | Se regeneraron el extracto de corredores y las 379 tablas activas partiendo de los insumos fijados. La edición anterior volvió a producir las mismas 148 tablas sin sustituir el puntero activo. |
| Ediciones históricas | Verificadas las [huellas](evidencia/historico.json) de los 594 archivos de las siete ediciones anteriores frente a la copia de partida. La edición activa es la octava. |

**Comprobar el archivo descargado.** En el informe de verificación, abre **Descargas** y pulsa **Comprobar archivos**. Selecciona las copias originales que quieras comparar. El navegador compara el tamaño y SHA-256 sin enviar archivos ni guardar rutas. Identifica los 17 [archivos de referencia](evidencia/entrega.json) por contenido incluso si han cambiado de nombre. El ZIP, el HTML y la guía de trabajo anteriores al selector de motor aparecen como provisionales. La comprobación de código fuente y del propio lector se hace con la lista de huellas externa. Una copia editada o una compilación diferente puede dar otra huella.

También puedes usar `python3 docs/geomap-v4/evidencia/entrega.py dist-desktop/GeoMap.zip dist-desktop/GeoMap.html`. El programa devuelve cero si todos los archivos coinciden con la entrega definitiva.

El servidor del ZIP escucha en el propio ordenador, verifica el inventario de archivos y admite las solicitudes parciales de cartografía. La prueba incluye un archivo truncado y respuestas de rango. Las huellas detectan diferencias respecto a las copias registradas. Por sí solas no autentican al editor.

El navegador gestionado de este entorno bloqueó la navegación directa `file://`. El HTML autónomo se verificó sirviendo un único archivo por HTTP local y desconectando el navegador después de cargarlo, con WebGL inhabilitado. Sigue pendiente abrir el archivo por doble clic en un navegador de usuario. Para un entorno con restricciones de archivos locales se recomienda el ZIP con Node.js 24.

## Revisión visual

La [evidencia por pantalla](evidencia/pantallas.json) cubre cuatro tamaños de escritorio, cada uno con 25 estados. Se revisaron el inicio, el alta del caso, el cuaderno y el informe, las pantallas de Comparar, la matriz comercial, los puntos de red, el calendario por día, las dos escalas de la nueva tabla, la propiedad, el escenario y los votos. Se midió el tamaño del documento y se usó axe con reglas A y AA aplicables de WCAG 2.0, 2.1 y 2.2.

| Entrega | Tamaño CSS |
|---|---|
| HTML, sin WebGL | 1280 × 720 |
| ZIP extraído | 1366 × 768 y 1920 × 1080 |
| Compilación de producción en Vite | 1536 × 960 |

Las 100 comprobaciones pasaron sin infracciones automáticas de esas reglas. Otras 11 capturas en el ZIP a 1280 × 720, 1440 × 900 y 1920 × 1080 comprobaron el [cambio de motor](imagenes/mapa-2d.webp), la recuperación sin WebGL y la consulta de potencia en el mundo. En los tres tamaños, el mínimo de 500 MW devuelve 4.315 resultados. Se validó que la caja activa del mapa recibe el foco al iniciar la alternativa. Se verificaron también la guía en ocho anchuras y los tres informes en cuatro anchuras cada uno. Se revisaron otros 28 estados de los tres casos, desde el selector hasta la comparación de redes y el acceso al intermediario, en cuatro resoluciones de escritorio. El lector interactivo de resultados se revisó en once anchuras y se cotejaron 38 descargas contra los archivos de este proyecto, tanto por separado como dentro del ZIP de mediciones. Las pruebas automáticas no sustituyen una revisión manual con lectores de pantalla o una evaluación de conformidad completa.

### Las 17 tareas de la auditoría

El informe interactivo **GeoMap-verificacion.html → Ver las 17 tareas** permite alternar entre cada captura y su antecedente. El mismo material se puede consultar desde la tabla siguiente. Con el foco en la captura se usan ← y → para recorrer tareas, A para la auditoría y B para la nueva edición. Intro abre el visor. Al cambiar de edición se conserva la posición de ampliación.

Los [recuentos](evidencia/recorrido.json) corresponden a los elementos muestreados en la franja visible de cada pantalla y las dimensiones CSS originales. Se incluyen elementos del documento con texto directo. Quedan fuera las etiquetas dibujadas en el lienzo cartográfico. Un mismo elemento puede aparecer en más de un paso. Los textos por debajo de 12 píxeles pasaron de **65 de 824** a **0 de 888**. Los de menos de 13 píxeles pasaron de 204 a 82.

Los controles cuya caja tiene algún lado de menos de 24 píxeles pasaron de 79 de 603 a 7 de 641. Las siete son casillas con etiquetas pulsables de al menos 24 × 24. Su geometría queda registrada en `cajas`. Una prueba adicional pulsa el margen de la etiqueta al preparar el informe y comprueba que la casilla cambia sin abrir la vista. En algunas tareas cambió el contenido visible, como al bajar para comparar los meses en el paso 16. Estas cifras indican dónde revisar. La evaluación formal requiere comprobar también separación, área activa, alternativas y excepciones de cada control.

| Tarea | Entrega y pantalla | Capturas | Texto < 12 px, antes y ahora | Controles de lado < 24 px, antes y ahora |
|---|---|---|---:|---:|
| 01 · Explorar Sines | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/01-puerto-antes.webp) · [Ahora](evidencia/recorrido/01-puerto-ahora.webp) | 1 → 0 | 1 → 0 |
| 02 · Potencia de Sines | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/02-comparar-antes.webp) · [Ahora](evidencia/recorrido/02-comparar-ahora.webp) | 1 → 0 | 18 → 3 |
| 03 · Gas de España | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/03-volumen-antes.webp) · [Ahora](evidencia/recorrido/03-volumen-ahora.webp) | 1 → 0 | 3 → 1 |
| 04 · Del volumen al valor | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/04-comercio-antes.webp) · [Ahora](evidencia/recorrido/04-comercio-ahora.webp) | 3 → 0 | 2 → 0 |
| 05 · Dos proveedores | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/05-escenario-antes.webp) · [Ahora](evidencia/recorrido/05-escenario-ahora.webp) | 1 → 0 | 1 → 0 |
| 06 · Votos de la ONU | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/06-votos-antes.webp) · [Ahora](evidencia/recorrido/06-votos-ahora.webp) | 11 → 0 | 31 → 1 |
| 07 · Propiedad de Medgaz | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/07-propiedad-antes.webp) · [Ahora](evidencia/recorrido/07-propiedad-ahora.webp) | 2 → 0 | 3 → 0 |
| 08 · Cobertura de Almería | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/08-flujo-antes.webp) · [Ahora](evidencia/recorrido/08-flujo-ahora.webp) | 9 → 0 | 0 → 0 |
| 09 · Comprobar el origen | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/09-fuente-antes.webp) · [Ahora](evidencia/recorrido/09-fuente-ahora.webp) | 10 → 0 | 0 → 0 |
| 10 · Recuperar una nota | ZIP · 1366 × 768 | [Antes](evidencia/recorrido/10-cuaderno-antes.webp) · [Ahora](evidencia/recorrido/10-cuaderno-ahora.webp) | 1 → 0 | 5 → 2 |
| 11 · Sesión sin WebGL | HTML · 1366 × 768 | [Antes](evidencia/recorrido/11-portatil-antes.webp) · [Ahora](evidencia/recorrido/11-portatil-ahora.webp) | 3 → 0 | 2 → 0 |
| 12 · Llegadas de GNL | HTML · 1280 × 720 | [Antes](evidencia/recorrido/12-gnl-antes.webp) · [Ahora](evidencia/recorrido/12-gnl-ahora.webp) | 17 → 0 | 0 → 0 |
| 13 · Muestra mundial | HTML · 1920 × 1080 | [Antes](evidencia/recorrido/13-mundo-antes.webp) · [Ahora](evidencia/recorrido/13-mundo-ahora.webp) | 1 → 0 | 0 → 0 |
| 14 · Italia en la serie anual | HTML · 1440 × 900 | [Antes](evidencia/recorrido/14-italia-antes.webp) · [Ahora](evidencia/recorrido/14-italia-ahora.webp) | 1 → 0 | 2 → 0 |
| 15 · Pasar al detalle mensual | HTML · 1440 × 900 | [Antes](evidencia/recorrido/15-mensual-antes.webp) · [Ahora](evidencia/recorrido/15-mensual-ahora.webp) | 1 → 0 | 1 → 0 |
| 16 · Comprobar los meses | HTML · 1440 × 900 | [Antes](evidencia/recorrido/16-total-antes.webp) · [Ahora](evidencia/recorrido/16-total-ahora.webp) | 1 → 0 | 1 → 0 |
| 17 · Contrastar Eurostat | HTML · 1440 × 900 | [Antes](evidencia/recorrido/17-contraste-antes.webp) · [Ahora](evidencia/recorrido/17-contraste-ahora.webp) | 1 → 0 | 9 → 0 |

### Estudio de interpretación

Se incluye una [ficha de moderación](uso/README.md) con tres tareas y orden compensado para cinco personas. El cronómetro permite marcar la primera cita, excluir pausas y evaluar si se cumplen los criterios sin ayuda. El JSON permite reanudar la sesión y el CSV conserva el resultado de cada intento. Se han probado registros sintéticos, la pérdida de conexión y la restauración. **La ficha se entrega vacía. La evaluación con participantes reales sigue pendiente.**

## Repetir las pruebas

### 1. Comprobar estas mediciones sin navegador

Desde la raíz del código fuente, con Python 3.11 o posterior y sin dependencias externas.

```bash
python3 docs/geomap-v4/evidencia/comprobar.py
```

El programa comprueba orden y longitud de las series, recalcula percentiles a partir de las muestras, verifica los presupuestos y muestra los resultados de accesibilidad y memoria. Las fechas, acciones y magnitudes de la prueba de movimiento se conservan en los JSON. La columna `menor` indica el número de parejas en que la medida de GeoMap 4 fue inferior. Los CSV de sesiones usan `cold` para el primer acceso y `reload` para la recarga. En las acciones, `ms` incluye la espera al resultado, `tables` cuenta solicitudes de tablas y `encoded` suma sus bytes de contenido codificado. El HTML integra los datos y esas dos últimas columnas quedan a cero.

### 2. Reconstruir el cliente y comprobar las ediciones

Entorno de esta entrega con Node.js 24.22.3, npm 11.19.1, Python 3.12.14 y Chromium 156.0.8078.79. La instalación de npm usa `package-lock.json`. Si Chromium no está en la ruta habitual de Linux, se puede indicar `CHROMIUM_PATH` o instalarlo con `npx playwright install chromium`. Usar una copia limpia del proyecto y las dependencias de desarrollo.

```bash
npm ci --include=dev
npm run quality
python3 data-pipeline/package_desktop.py
npm run package:portable
npm run test:desktop
npm run test:e2e
npm run test:portable
npm run test:exchange
npm run test:documents
```

El último control genera dos documentos en `test-results/documentos/`. Verifica los cálculos del informe histórico con la opción `--informe`, que enumera las desviaciones de tiempo sin impedir la comprobación de sus tablas. La ejecución ordinaria de `comprobar.py` devuelve un código de error si alguna medida no alcanza su objetivo. Para localizar las piezas del cliente y del empaquetador consulta la [guía de mantenimiento](MANTENIMIENTO.md).

La ruta `test-results/` se reutiliza. Recoger las evidencias antes de lanzar otra batería de Playwright. La instalación de dependencias y la descarga de fuentes externas necesitan red si no existen copias locales. Las [instrucciones de reconstrucción](../../data-pipeline/README.md) detallan la diferencia entre arrancar con las ediciones incluidas y regenerar las tablas desde sus archivos de origen. Se conserva la selección mensual y las huellas, sin incluir las cachés brutas de proveedores ni las dependencias instaladas.

### 3. Volver a medir

En la misma máquina, sin otras cargas intensivas. Para evaluar velocidad de desplazamiento en un equipo real hay que usar su GPU y seguir las [instrucciones de movimiento](../../README.md). La variable de software reproduce la configuración de esta sesión en Linux.

```bash
export ATLAS_SOFTWARE_GL=1
npm run measure:research
npm run measure
npm run measure -- --stress
node docs/geomap-v4/evidencia/medir/variacion.mjs
python3 docs/geomap-v4/evidencia/variacion.py --lectura test-results/mediciones/variacion.json
npm run measure:motion
npm run measure:motion -- --canvas
mkdir -p test-results/documentos
python3 docs/geomap-v4/evidencia/generar.py test-results/documentos/GeoMap-verificacion.html
```

El último comando regenera el informe visual a partir de la **evidencia archivada** con las tipografías instaladas. No sustituye sus cifras históricas por mediciones nuevas. El programa y las plantillas están en [evidencia](evidencia/).

El generador guarda también `GeoMap-mediciones.zip` junto al HTML. Es el mismo archivo que se obtiene sin conexión en **Descargas → Datos y mediciones → Descargar todo**. Puedes filtrar las 38 descargas por tema, formato o nombre. La selección no limita el ZIP. Incluye `LEEME.txt` con las descripciones y `SHA256SUMS` con 39 huellas. Tras extraerlo, ejecuta `sha256sum --check SHA256SUMS` desde esa carpeta. Estas huellas sirven para comprobar la integridad interna del archivo.

En una ejecución de la prueba de descargas, Chromium dejó de confirmar archivos después de diez clics en menos de un segundo. Se reprodujo cambiando el orden, con distintos ficheros. El recorrido automatizado separa los clics con pulsaciones de 150 ms y comprueba todas las descargas individuales. Además, usa el teclado para descargar el ZIP con un filtro activo, verifica sus huellas y compara los 38 archivos con los del proyecto.

### 4. Comparar dos entregas locales

Para la prueba emparejada se necesitan el ZIP y el HTML anteriores conservados en la auditoría y sus equivalentes de la versión 4. En dos terminales, ejecuta `GEOMAP_PORT=4172 node iniciar.mjs` en la carpeta de la edición anterior y `GEOMAP_PORT=4173 node iniciar.mjs` en la nueva. En una tercera terminal, desde la raíz de la versión 4, usa la ruta de tu copia del HTML anterior.

```bash
M=docs/geomap-v4/evidencia/medir
export V3_PORT=4172 GEO_DESK_PORT=4173
export V3_HTML=/ruta/edicion-anterior/GeoMap.html
export V4_HTML=dist-desktop/GeoMap.html
APP=desk INITIAL=atlas PAIRS=12 node "$M/paired.cjs"
python3 docs/geomap-v4/evidencia/apertura.py test-results/mediciones/paired-desk-atlas.json test-results/mediciones/apertura.csv
APP=desk node "$M/paired.cjs"
APP=html node "$M/paired.cjs"
node "$M/navegacion.cjs"
python3 docs/geomap-v4/evidencia/navegacion.py --lectura test-results/mediciones/navegacion.json
node "$M/desglose.cjs"
python3 docs/geomap-v4/evidencia/desglose.py test-results/mediciones/desglose.json
node "$M/retention.cjs"
node "$M/standalone.cjs"
node "$M/primera.cjs"
node "$M/filter.cjs"
node "$M/filter.cjs" --comparar-motores
python3 docs/geomap-v4/evidencia/motores.py --lectura test-results/mediciones/motores.json --csv test-results/mediciones/motores.csv
node "$M/filter.cjs" --aislar-cartografia
python3 docs/geomap-v4/evidencia/cartografia.py --lectura test-results/mediciones/cartografia.json --csv test-results/mediciones/cartografia.csv
python3 docs/geomap-v4/evidencia/transicion.py test-results/mediciones/filter.json test-results/mediciones/transicion.csv
```

Los scripts guardan resultados nuevos en `test-results/mediciones`. La tabla de transición indica para cada acción el tiempo desde su inicio hasta el retorno del evento, la detección del cambio de contador y el fotograma posterior. Los tres valores son acumulativos, en milisegundos. Las variables `PAIRS` e `INITIAL` permiten limitar la muestra de 1 a 16 parejas y cambiar `trade` por `atlas`. El ensayo de filtros se puede dirigir a la previsualización local de la compilación mediante `GEO_DESK_PORT`. Los controles de foco se ejecutan con `standalone.cjs`, que abre un servidor temporal en la interfaz local para el HTML. Los scripts están adaptados a las pantallas, nombres de controles y revisiones concretas de esta comparación.

### 5. Recorrer las pantallas

Usa el mismo servidor de la versión 4 y las variables del apartado anterior. El primer comando mide la versión modular desde el ZIP. El segundo comprueba el HTML con un servidor local temporal y sin WebGL. Se usan contextos limpios y los cuadernos de ejemplo. Las capturas y el registro de accesibilidad se guardan bajo `test-results/mediciones/`. Una ejecución posterior en la misma resolución sustituye las capturas del mismo nombre.

```bash
W=1366 H=768 node "$M/pantallas.cjs"
W=1280 H=720 node "$M/standalone.cjs" --pantallas
node "$M/recuperacion.cjs"
```

El tercer comando comprueba el mapa del ZIP con WebGL desactivado o activo en tres tamaños. Revisa las salidas en `recuperacion/` y `recuperacion.json`. Para repetir una selección concreta de los dos primeros comandos añade los identificadores al final del comando. Por ejemplo, `26-cobertura 27-intensidad` revisa las dos escalas de la tabla de puntos. El script mide desbordamientos del documento y busca posibles recortes en controles de uso frecuente. Paneles con desplazamiento interno o gráficas que se amplían requieren inspección visual.

Para probar los tres casos guiados y las publicaciones, indica en `GUIDE_ROOT` la ruta de la carpeta GeoMap ya extraída. El primer comando de Node recorre siete estados en cuatro resoluciones con el servidor de `GEO_DESK_PORT`. Los otros comandos sirven temporalmente la guía del ZIP o los informes de la documentación, en la propia máquina.

```bash
export GUIDE_ROOT=/ruta/al/ZIP/extraido/GeoMap
node "$M/casos.cjs"
node "$M/guia.cjs"
for caso in mediterraneo almeria baterias
do
  CASE_NAME="$caso" node "$M/informe.cjs"
done
```

Los JSON de resultados aparecen en `test-results/mediciones/`. Las imágenes y las pruebas de impresión en PDF se guardan en la subcarpeta `casos/`. La prueba de los informes navega sin conexión y requiere que los enlaces de cada índice lleven a las consultas guardadas.

### 6. Repetir las 17 tareas de la auditoría

En una copia limpia, con el ZIP de la edición actual en el puerto indicado, el HTML en `dist-desktop/` y las dependencias de desarrollo instaladas, ejecuta las dos entregas de este recorrido.

```bash
M=docs/geomap-v4/evidencia/medir
GEO_DESK_PORT=4173 node "$M/recorrido.cjs"
node "$M/standalone.cjs" --recorrido
```

El [guion de pruebas](evidencia/medir/recorrido.cjs) recorre las tareas 01 a 10 en el ZIP y 11 a 17 en el HTML local, ya sin red. Guarda las capturas PNG en `test-results/mediciones/recorrido/` y las lecturas en `test-results/mediciones/recorrido-{desk,html}.json`. Usa las rutas de interfaz disponibles en la edición actual. Para que las dos sesiones sean comparables se selecciona 2023 expresamente tras comprobar que 2024 se conserva al pasar de Comparar a Comercio. En la tarea 16 se comprueba GNL y se vuelve a Total antes de bajar hasta la advertencia. La tarea 17 abre el contraste para revisar ambas bases.

La [verificación de las capturas incluidas](evidencia/recorrido.py) se ejecuta con `comprobar.py` y funciona sin ImageMagick. Si se quieren sustituir las imágenes de esta validación por las de una ejecución propia, se necesita además el paquete original `GeoMap-evidencias.zip`, cuya huella está fijada en el script, e ImageMagick con `convert` y soporte WebP. La opción de preparación vuelve a escribir las capturas y el manifiesto dentro de la copia de trabajo.

```bash
python3 docs/geomap-v4/evidencia/recorrido.py --preparar /ruta/a/GeoMap-evidencias.zip
```

Cada captura conservada se ha convertido a WebP sin pérdida tras cotejar los cuatro canales de cada píxel con el PNG. Se mantienen los tres resúmenes SHA-256 por imagen para identificar el original, los canales en orden RGBA de 8 bits y la copia del informe. Los textos explicativos de [tareas.json](evidencia/tareas.json) se refieren a esta entrega. Revisa las notas antes de generar otro informe con nuevas capturas.
