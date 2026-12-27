# GeoMap 4 · Investigar un suministro

**¿Cuánto gas declaró Italia que compró a Argelia? ¿Qué podría cubrir si se interrumpiera la entrada de Mazara?** Para responder a la primera pregunta hay que identificar una declaración, un período y un denominador. La segunda requiere mediciones de red y supuestos sobre otras entradas, consumo y almacenamiento. El caso guiado conserva ambos razonamientos para poder revisarlos y citarlos.

[Inicio y requisitos](../../README.md) · [Italia · 8 vistas](mediterraneo.json) · [España · 9 vistas](almeria.json) · [Litio y baterías · 10 vistas](baterias.json) · [Modelo del corte](METODO.md) · [Pruebas y rendimiento](VERIFICACION.md) · [Estudio de uso](uso/README.md) · [Fuentes y licencias](../../data-pipeline/README.md#procedencia-y-criterios)

![Atlas de Sines con la entrada al caso de investigación](imagenes/01-atlas.webp)

## Cómo abrirlo

- **Escritorio con WebGL o mapa 2D.** Extrae el ZIP. Abre `Guia.html` para recorrer las 24 páginas con capturas ampliables. Los tres cuadernos, sus informes y seis CSV están en `Ejemplos`. En la carpeta `GeoMap`, ejecuta `node iniciar.mjs` con Node.js 24. Abre la dirección de la terminal, normalmente `http://127.0.0.1:4173/`. Deja el proceso activo durante la consulta.
- **Archivo portátil.** Abre el HTML completo en un navegador de ordenador que permita archivos locales. Lleva la cartografía en Canvas, los datos y las fuentes tipográficas incorporados. Si el navegador bloquea los archivos locales, usa el ZIP.
- **En el código fuente.** Ejecuta `npm ci --include=dev --no-audit --no-fund` y después `npm run dev`. [Más instrucciones](../../README.md#arranque-local).

Si el mapa no aparece en el ZIP, pulsa **Usar mapa 2D**. Para elegir el motor en cualquier momento entra en **Atlas → Opciones de mapa → Motor del mapa**. El cambio conserva el lugar, la selección y la escala. La consulta y los datos de las exportaciones se mantienen, aunque algunos detalles gráficos varían. La preferencia queda en este navegador. El HTML portátil usa siempre el mapa 2D.

En una sesión vacía se abre el puerto de Sines. Al pie de su ficha, pulsa **Gas, litio y baterías** y elige **Italia · gas**. Si ya hay una sesión abierta, busca «Gas en el Mediterráneo» con `Ctrl K` o `⌘ K`. Pulsa **Añadir caso al cuaderno**. Las ocho vistas de ejemplo se guardan en este navegador. También se puede abrir cada consulta antes de añadirla. El último paso necesita la comparación guardada.

## Un caso en ocho vistas

Cada fila del índice del cuaderno muestra una consulta. Pulsa **Abrir vista** para manipular los datos y **Cuaderno** para volver al trabajo guardado. La estrella y el estado editorial ayudan a distinguir una pregunta pendiente de un resultado revisado.

| Vista | Qué comprobar | Qué no se puede concluir |
|---|---|---|
| 01 · Declaración de Italia | En 2023, 25.691,703 de 61.823,71 millones de m³ dan una cuota anual del 41,56 %. La suma de los doce meses da 2.442 de 61.603 millones de m³, un 3,96 %. | La diferencia no identifica por sí misma qué tabla clasifica a un socio de otra manera. |
| 02 · Comercio por valor | Los dos códigos de gas natural de BACI suman 13.234.728.234 USD. El flujo representa el 33,76 % de las compras italianas y el 57,62 % de las ventas argelinas. | El porcentaje en USD no equivale al porcentaje de energía consumida. |
| 03 · Red indirecta | Italia compra a mercados que a su vez compran a Argelia. Diez conexiones observadas aportan un indicador conjunto del 2,996 %. | Los dos tramos comerciales no demuestran que se haya reexportado el mismo gas. |
| 04 · Mazara del Vallo | ENTSOG registra 243.591,764 GWh de entrada en 365 días. Seis de ocho puntos italianos tienen datos completos. El punto representa el 48,90 % de esos seis. | Túnez es la red vecina. El punto no acredita un país de producción ni un vendedor. |
| 05 · Tramo submarino | La ficha `P6649` de GEM corresponde al tramo del gasoducto entre Túnez y Sicilia. El registro de titularidad y el operador de medición responden a preguntas diferentes. | Un porcentaje de participación en el tramo no es una cuota de los flujos. |
| 06 · Corte A | El 100 % del flujo medio, durante 90 días, deja 46.642,40 GWh sin cubrir tras las compensaciones elegidas. El primer saldo positivo aparece el día 13. | El saldo no es un pronóstico de desabastecimiento de Italia. |
| 07 · Respuesta B | Con 50 GWh diarios de ahorro, el 60 % del margen y cuatro días de rampa, el saldo cae a 38.086,22 GWh. | Las alternativas observadas no acreditan contratos de acceso a esa capacidad. |
| 08 · Diferencia | La mejora total es de 8.556,18 GWh. En **¿Qué explica la diferencia?**, pulsa **Partir de A**, marca **Ahorro diario** y comprueba el nuevo saldo de 42.142,40 GWh. | Las variaciones aisladas pueden interactuar. El reparto de los efectos es matemático y depende del modelo. |

![Cruce de las fuentes de Eurostat en la vista anual](imagenes/07-gas.webp)

### Seguir la evidencia

En **Comparar**, usa **Contrastar series**. Los 361 cruces reúnen cinco declarantes, los años 2019 a 2024 y un total anual con doce meses comparables del socio y del declarante. Hay 82 diferencias absolutas de al menos cinco puntos. El filtro afecta también al CSV. El signo es mensual menos anual. El cálculo usa los cocientes sin redondear. Por eso restar 41,56 de 3,96 en pantalla no reproduce exactamente los −37,59 puntos.

Al pasar al detalle mensual de un total anual se conserva **Total**. El GNL dispone de una base propia. La ficha señala las cifras provisionales y omite la diferencia cuando faltan observaciones comparables. Al saltar entre Comparar y Relaciones se conservan los campos compatibles y se avisa de los cambios de ámbito o unidad.

### Leer la red

**Relaciones → Dependencia → Red indirecta** desglosa el peso de cada intermediario. Para compras se multiplica la cuota del intermediario en las compras del mercado por la cuota de los proveedores elegidos en las compras del intermediario. Para ventas se invierte el sentido. El indicador se limita al mismo período y producto. No se agrega a la exposición directa. El CSV conserva cada enlace. La cobertura se refiere al resto de socios, excluido el grupo seleccionado.

![Aportes de Francia y otros intermediarios](imagenes/11-red.webp)

**Comparar productos** cubre cien partidas HS22 entre 2022 y 2024. Al filtrar una familia, consulta su peso en el valor bilateral total y el número de partidas con datos. Un hueco comercial no equivale a un valor nulo publicado. El HHI suma los cuadrados de las cuotas. El comercial se presenta en escala de 0 a 10.000 y la serie por volumen en escala de 0 a 1, con su equivalencia. Los agregados sin desglose y las discrepancias con el total pueden impedir calcularlo.

**Propiedad** permite seguir participaciones, localizar condiciones de revisión y copiar la ruta elegida. En Medgaz, el 49 % de Naturgy por el 26 % de Criteria Caixa equivale al 12,74 % para esa ruta. Las cadenas con valores desconocidos, imputados o con más del 100,5 % al mismo nivel no acreditan un producto válido. El umbral admite pequeños redondeos. Las ramas afines, las etiquetas agrupadas y las coincidencias de nombre no se suman para inferir control.

### Pasar del punto al escenario

Abre **Relaciones → Corredores de gas**. El mapa sitúa el punto y las entradas cercanas de la muestra. Elige un mes en el gráfico o en el **Calendario de cobertura**. El código de punto y el operador aparecen en Fuentes. En los paneles divididos, arrastra la separación, usa las flechas con el separador enfocado o pulsa Intro para recuperar el reparto inicial.

![Simulación del corte de suministro en Mazara](imagenes/16-corte.webp)

### Encontrar períodos comparables

En **Mediciones → Todos los puntos**, elige el año, el sentido y la zona. La tabla muestra **días medidos** por punto y mes. El total anual está en la última columna. Filtra por nombre, código ENTSOG, activo de GEM u operador. Al elegir salidas solo aparecen los puntos con una serie en ese sentido.

- **Celdas verdes**. Están medidos todos los días. En la escala de GWh/día, la intensidad compara sus medias con el máximo mensual completo de los puntos visibles. Al cambiar los filtros se ajusta la escala. Los valores pequeños positivos aparecen como «<1» y el detalle da la media con mayor precisión.
- **Punto en la esquina**. Hay al menos un cero medido. Cuenta para la cobertura. La ficha inferior identifica las fechas al recorrer los meses.
- **Naranja**. El período está incompleto. Puedes consultar el volumen observado y la media de los días medidos en la ficha inferior. En la escala de caudal se muestra «…» para evitar compararlo con referencias completas.
- **Trama gris y «s/d»**. Falta todo el período. Los guiones indican meses posteriores al último mes del archivo.

Usa las flechas, Inicio, Fin o Av Pág y Re Pág para moverte. Con Ctrl Inicio o Ctrl Fin puedes ir a los extremos. Pulsa Intro o haz clic para abrir una medición. Esc devuelve el foco al control de origen. **CSV de la selección** guarda las doce filas de cada punto visible, incluidos los meses fuera del archivo. Los filtros de esta ventana no alteran la consulta hasta elegir una celda.

![Cobertura y ritmos diarios en las entradas españolas de 2026](imagenes/cobertura.webp)

En España en 2026 se observan **72 meses completos de 90** en las nueve entradas hasta octubre. En 2023 hay **24 entradas con año completo de 30** para los seis países. Consulta el [inventario anual](evidencia/cobertura.csv), las [2.450 filas mensuales del archivo](evidencia/calendario.csv) y los [créditos y huellas de origen](evidencia/fuentes.csv).

### Simular una interrupción

**Simular corte** ofrece una curva diaria y acumulada, sensibilidad semanal, rutas activas, un tope conjunto, ahorro y reservas. El resumen permanece visible al desplazarse. Cambia la sustitución en la tabla de sensibilidad o descarta una entrada alternativa. Exporta el balance como CSV diario y la figura como PNG. [Cómo se calculan los límites y qué falta medir](METODO.md).

### ¿Qué cambiaría en Almería?

Elige **España · gas** en el selector de casos de Sines. También puedes descargar el [cuaderno de Almería](almeria.json) y abrirlo desde **Cuaderno → Mis vistas → Importar cuaderno**. En **Mis investigaciones**, el filtro de proyecto permite aislar las nueve consultas. Las anotaciones son ejemplos y se pueden editar.

1. Abre la observación de 2025 y revisa los **108.662,597 GWh** de entrada de ENTSOG. La transcripción de Enagás indica **107.179 GWh de saldo**. Las dos fuentes usan magnitudes distintas. La segunda vista conserva una ruta de propiedad de Medgaz.
2. En las vistas 03 y 04 cambia el período de referencia a **2023**. Argelia representa el 29,32 % del volumen de gas importado según Eurostat y el 32,77 % del valor según BACI. La coincidencia en la Asamblea General emplea un tercer denominador.
3. En las vistas 05 y 06 vuelve al flujo de 2025. En ambas pruebas el corte de 90 días afecta a 26.793,52 GWh y las reservas aportan 1.333,20 GWh. La segunda fija en cero el acceso a un incremento de la regasificación. El volumen de base de las terminales se mantiene.
4. Abre la comparación 07. El saldo pendiente aumenta **2.367,13 GWh**, del 28,26 % al 31,16 % del consumo interior medio correspondiente a 90 días. El tope es común a las terminales. Las cifras del boletín se han transcrito automáticamente y necesitan cotejo antes de tomar decisiones.
5. Contrasta los cuatro ceros de septiembre de 2026 con los cinco días sin medida de octubre en las vistas 08 y 09. Solo septiembre admite una simulación mensual completa.

![Comparación del acceso a la regasificación en Almería](imagenes/almeria.png)

### Del litio a las baterías

En **Gas, litio y baterías** elige **Litio y baterías**. Si conservas otros proyectos, filtra el índice del cuaderno por **Del litio a las baterías**. También puedes buscar el título desde el Atlas. Las diez consultas pasan por tres mercados y varias bases de cálculo.

1. Abre las vistas 01 y 02. La extracción se mide en toneladas de litio contenido. El comercio de carbonatos de litio, partida 283691, se mide en dólares corrientes. En 2024 Chile representó el 78,43 % de las compras chinas de carbonatos. China representó el 72,07 % de las ventas chilenas. Estas dos cuotas comparten numerador.
2. En la vista 05 cambian tanto el valor bilateral de las baterías de ion de litio como el total del mercado español. La cuota de China cae del 71,77 % en 2023 al 53,90 % en 2024. Se omite el HHI porque los datos incluyen S19, una agrupación sin desglose territorial.
3. En la vista 08 abre **¿Qué explica el cambio de la red?**. La suma de productos de cuotas sube de 13,383 % a 25,293 %. Pulsa un peso para revisar las dos operaciones. El nivel más alto de 2024 corresponde a Alemania. El mayor incremento corresponde a Hong Kong. La tabla separa 60 conexiones comunes, siete publicadas solo en A y once solo en B. El botón CSV incluye las 78 conexiones aunque se aplique un filtro de búsqueda.
4. Abre las vistas 09 y 10. Simula una interrupción comercial para España y examina el criterio de voto de la ONU. Después cambia de escala a las compras externas de la UE-27. Los miembros del bloque dejan de contarse como proveedores de otros miembros.

![Variación de las dos cuotas, conexiones y aportes a la red](imagenes/31-conexiones.webp)

El [informe de baterías](informe-baterias.html) lleva su JSON y el CSV de aportes incorporados. El peso de la red relaciona compras de la misma partida en un año. No acredita una reexportación, un vínculo industrial entre las partidas ni un origen físico del litio. Evita sumarlo a la cuota directa.

### Repetir los cálculos fuera de GeoMap

| Referencia | Consultas | Informe local | Tablas |
|---|---|---|---|
| Italia · 2023 | [8 vistas y anotaciones](mediterraneo.json) | [Gas en el Mediterráneo](informe-mediterraneo.html) | [Mazara A](balances/mazara-a.csv) · [Mazara B](balances/mazara-b.csv) |
| España · 2025 | [9 vistas y anotaciones](almeria.json) | [Almería y el gas de España](informe-almeria.html) | [Almería A](balances/almeria-a.csv) · [Almería B](balances/almeria-b.csv) |
| Litio y baterías · 2023–2024 | [10 vistas y anotaciones](baterias.json) | [Del litio a las baterías](informe-baterias.html) | [30 consultas](evidencia/redes.csv) · [78 conexiones](evidencia/aportes.csv) |

Estos archivos proceden de los controles de exportación y del [cotejo independiente de las cuotas](evidencia/redes.py). Los CSV usan UTF-8 con marca de orden de bytes, comas entre campos y punto decimal. En los cuatro balances de gas cada fila representa un día simulado. Los campos de referencia y los supuestos se repiten en cada fila. Suma `sin_cubrir_gwh` para obtener el saldo del período. No sumes el campo de existencias restantes, que es un nivel al cierre de cada día.

El [recálculo independiente en Python](../../data-pipeline/test_cases.py) parte de los agregados de origen y los parámetros de los cuadernos. Comprueba uno a uno los 360 días, los dos extremos de sensibilidad y los seis órdenes de cambio entre los dos escenarios de Mazara. Se ejecuta con `python3 -m unittest discover -s data-pipeline -p "test_cases.py"` desde la raíz del proyecto.

### Probar y conservar una comparación

Guarda dos consultas desde su vista, abre **Cuaderno** y elige **Comparar vistas**. Una comparación guarda los parámetros de las dos consultas con su edición. Se puede recuperar aunque elimines los originales. Se omiten las restas entre revisiones, unidades o referencias incompatibles. En los cortes de distinta duración se comparan métricas normalizadas.

![Prueba de cambios aislados dentro de la comparación](imagenes/05-aportes.webp)

En una pareja de escenarios compatibles, **Abrir prueba** traslada la combinación marcada al simulador. Si deseas conservarla, guárdala como otra vista. Las casillas de prueba no cambian las originales. La columna de aportes explica la diferencia completa entre A y B.

### Citar y compartir

- Pulsa el lápiz junto a un resultado para guardar la frase citada con tu hallazgo, hipótesis o pregunta. Puedes añadir una URL de referencia. Los comentarios conservan su fecha y la frase que los motivó.
- Filtra por proyecto, estado o favoritos. Selecciona las vistas en el orden de lectura y pulsa **Preparar informe**. Sin selección explícita se usa la ficha abierta.
- El **HTML navegable** incluye cifras, fuentes, figuras de escenarios y las consultas en JSON. Funciona sin red. Abrir la publicación de origen sí requiere conexión. El título y la introducción de la portada son públicos. Los enlaces a la instalación local son opcionales.
- El **JSON** se importa en **Cuaderno → Mis vistas → Importar cuaderno**. La selección de vistas se puede compartir sin notas. Para una copia personal completa activa **Incluir contenido privado**. Los títulos de las consultas y los parámetros viajan siempre.
- El almacenamiento es local a la combinación de navegador y dirección. El JSON facilita una copia de seguridad antes de borrar datos, cambiar de equipo o cerrar una sesión privada. Al importar se validan el formato, los límites y los identificadores. Si una edición no está, se conserva la consulta y se omiten los resultados no verificables.

## Otros recorridos útiles

- En **Explorar**, selecciona **Ver mundo** para salir del encuadre de Sines. La central portuguesa figura con 1.296 MW en el inventario histórico y una salida de servicio en 2021 según PyPSA. La cifra no acredita potencia operativa actual.
- En **Flujos físicos → GNL marítimo**, revisa el peso de las rutas dibujadas frente al conjunto mundial. Los volúmenes representan GNL líquido estimado. Los arcos esquematizan extremos y no indican el itinerario de un buque.
- En **Dependencia → Votos en la ONU**, prueba España y Argelia en 2023. Las 40 coincidencias se calculan sobre 88 registros al incluir abstenciones y sobre 64 al limitarlas a sí o no. La barra de composición conserva los 88. La coincidencia no mide por sí sola una alianza.
- En el [cuaderno de la edición anterior](../geomap-v3/cuaderno-mundial.json) hay diez investigaciones sobre otros mercados. Las cifras se recalculan con la edición `3af5cc1b85d1`.

La disponibilidad depende de los proveedores y del archivo seleccionado. El paquete se prepara para investigación local, con condiciones específicas por fuente. [Créditos, fechas y restricciones](../../data-pipeline/README.md#procedencia-y-criterios).
