# Observatorio nacional · cómo interpretar las cifras

## Empezar por la pregunta

Un mismo país tiene cifras publicadas con distinta frecuencia, metodología y fecha de revisión. Para investigar España conviene partir de las series nacionales. Para comparar con otras economías, elige una serie internacional y comprueba su definición. La ficha de cada indicador identifica al productor, la copia estadística, el periodo y la unidad.

Las claves territoriales se mantienen al pasar de un módulo a otro. Cuando dos municipios comparten el nombre, las leyendas y los informes incorporan la provincia. Los identificadores MAF y SXM distinguen respectivamente la parte francesa de San Martín y Sint Maarten, perteneciente al Reino de los Países Bajos.

Cada indicador conserva su identidad al cambiar de vista. El Observatorio compara territorios dentro de una misma serie. Una serie de la EPA y otra modelizada por la OIT tienen identificadores distintos aunque las dos midan desempleo.

### Tres recorridos

1. **Salarios y precios.** Elige España y abre Poder de compra. Compara los cuartos trimestres de 2019 y 2025 con el IPC general. Prueba después el subyacente y revisa cómo cambia el resultado. La remuneración por asalariado de las cuentas nacionales incluye también cotizaciones a cargo del empleador. Para estudiar el componente salarial se utiliza aquí la Encuesta Trimestral de Coste Laboral.
2. **Deuda y recursos.** Compara España con Portugal, Francia e Italia en la deuda pública bruta del FMI. Fija el último ejercicio común. Examina después la dependencia energética armonizada y las importaciones de combustibles. En el atlas se pueden estudiar las infraestructuras de suministro. Una coincidencia entre tasas no demuestra que una variable cause la otra.
3. **Envejecimiento local.** Abre Población, consulta la pirámide de España y cambia a una provincia. Después busca un municipio por nombre o código INE. La población empadronada y las estimaciones a mitad de año tienen fechas y definiciones distintas.

## Calendario y ausencias

- Cada tarjeta del resumen muestra el periodo más reciente de su propia serie. Pueden coexistir un trimestre de producción, un mes de inflación y un ejercicio de cuentas públicas.
- **Último disponible** toma como referencia el territorio principal. Una referencia sin observación en esa fecha queda vacía.
- **Último común** busca el periodo más reciente con datos simultáneos de las referencias elegidas. Una observación de cero cumple esta condición.
- **Periodo fijo** permite leer la distribución entre territorios en una única fecha. Las observaciones de otros ejercicios quedan fuera de la clasificación.
- Los huecos se conservan. Una serie interrumpida aparece como segmentos independientes. La falta de datos puede proceder de secreto estadístico, discontinuidad de la publicación o cobertura parcial de la copia.
- El sello del archivo indica la versión consultada. La fecha del dato se muestra aparte. El atlas consulta la edición local sin pedir datos externos durante la sesión.

## Cómo se calculan los cambios

| Magnitud | Cálculo anual | Ejemplo |
|---|---|---|
| Tasa, cuota o proporción expresada en porcentaje | Valor menos valor comparable de hace un año, en puntos porcentuales | Pasar de 12 % a 10 % equivale a −2 pp. |
| Nivel positivo | 100 × (valor actual − anterior) / anterior, solo con base positiva | Pasar de 80 a 88 equivale a +10 %. |
| Saldo o magnitud en unidades naturales | Diferencia en su unidad | Un saldo de −30 M€ que pasa a −10 M€ mejora en 20 M€. |

El año anterior equivale exactamente a 12 meses, 4 trimestres o 1 ejercicio. Si falta la base se deja vacío el cambio anual. Las tasas de inflación o crecimiento vienen expresadas en porcentaje. Su diferencia anual se lee en puntos porcentuales.

El gráfico **Base 100** emplea el primer periodo compartido del intervalo con todos los valores de partida positivos. Si hay una ruptura metodológica en alguna de las series, se fija la base a partir de la última ruptura. Así se evita medir como crecimiento un cambio de definición. El cambio interanual también se omite si atraviesa una ruptura. Cada serie se divide entre su propia base y se multiplica por cien. El resultado representa la trayectoria relativa desde un mismo punto de partida. Para comparar niveles, selecciona **Valor**.

La posición se calcula por valor descendente, incluso al ordenar la tabla alfabéticamente. Los empates comparten posición. Si dos territorios están en primer lugar, el siguiente ocupa el tercero. La mediana utiliza una observación por territorio con dato, sin ponderación por habitantes. El resultado de un agregado publicado por Eurostat puede ser diferente.

## Seguimiento y cierres históricos

El panel ofrece ocho selecciones iniciales y una lista personal de hasta doce indicadores. En **Panorama por áreas** se elige un indicador por tema disponible. España tiene una selección de doce series nacionales. Para otros países se priorizan las series internacionales. En un territorio con cobertura parcial se omiten los temas sin ninguna serie. La selección se fija antes de aplicar el mes de cierre. Por eso, al retroceder en el tiempo puede haber series sin dato. Para mantener los mismos indicadores al cambiar de país, utiliza **Personalizar**. Desde la ficha de una serie también se puede añadir a la selección. Los huecos en una lista personal se conservan.

El mes de cierre limita **la fecha de término del periodo observado**. Con mayo de 2024 se admiten mayo, el primer trimestre de 2024 y el ejercicio 2023. El segundo trimestre entra al cerrar junio. El archivo utiliza las cifras revisadas de esta edición. Una reconstrucción de lo que se sabía exactamente en mayo de 2024 requeriría las publicaciones disponibles en aquel momento.

- **Último común** busca por fila el dato simultáneo más reciente. Si falta toda coincidencia, solo muestra la cifra propia y avisa.
- **Último propio** fija la fecha de la serie principal y solo admite una referencia del mismo periodo.
- **Δ anual** mide el cambio del territorio principal frente al mismo periodo del año anterior. La diferencia territorial resta al dato principal el de la referencia. Las unidades deben ser compatibles.
- **Dato más antiguo** avisa de un retraso de al menos dos intervalos de la frecuencia de la serie. Es una señal de revisión. Cada productor sigue su calendario.
- Los trazos muestran hasta cinco años en su propia escala, con interrupciones donde falten observaciones. Una línea más inclinada en otra fila puede deberse al rango de su eje.

El CSV conserva los periodos efectivos, los identificadores, las cifras originales y el desfase de las referencias. El cuaderno permite fijar dos cierres y comparar los indicadores compatibles.

**Informe** descarga un HTML autónomo con una tabla de síntesis enlazada a las fichas. Cada ficha incluye el valor del mismo periodo del año anterior, la definición, el gráfico y los avisos. Despliega **Valores por periodo** para ver las cifras de los últimos cinco años y **Fuente y atribución** para comprobar los ficheros de origen. El trazo de referencia se dibuja si las cifras del periodo seleccionado son comparables. Los valores históricos se conservan en la tabla. El informe incluye dos descargas. **Tabla CSV** guarda los datos del panel. **Consulta JSON** se puede importar desde **Mis vistas**. Al imprimir se omiten los controles y las tablas desplegables. En el paquete completo, abre `Ejemplos/panorama-espana.html` para probarlo sin iniciar el servidor.

## Poder de compra

### La magnitud y su cesta

En España se puede seguir el coste salarial mensual por trabajador, su componente ordinario y el coste por hora de trabajo efectiva. Las tres medidas proceden de la ETCL del INE. Las pensiones contributivas, de jubilación, de incapacidad permanente y de viudedad son importes mensuales medios de cada año. Los cambios en las altas, las bajas y la composición del colectivo también mueven las medias. Para obtener el ingreso disponible de un hogar concreto se necesitarían su situación laboral, tributaria y familiar.

Se ofrecen el IPC general, el subyacente, seis grupos de consumo y el IPCA. Los seis grupos describen energía, alimentos sin elaborar, alimentos elaborados con bebidas y tabaco, alquiler efectivo de vivienda, bienes industriales sin energía y servicios. Elegir un grupo mide la capacidad de adquirir esa cesta parcial. El componente de alquiler del IPC difiere tanto del precio de compra de una vivienda como de las ofertas de nuevos contratos.

### De los índices a los euros

El índice mensual de precios tiene media 100 en 2025. Para cada trimestre se promedian exactamente sus tres meses y para cada ejercicio, los doce. Si falta un mes o el índice es nulo o negativo, la agregación queda vacía. La comparación necesita ambos extremos y se interrumpe si atraviesa una ruptura conocida. No se busca otra fecha cuando falta un extremo fijado por el usuario.

Si **I** es el ingreso nominal y **P** el índice del mismo periodo, el importe en euros de 2025 es **100 × I / P**. Con fechas 0 y 1 se calculan

- **Subida acumulada de precios** = 100 × (P₁ / P₀ − 1).
- **Variación real** = 100 × ((I₁ / I₀) / (P₁ / P₀) − 1).
- **Importe necesario al cierre** = I₀ × P₁ / P₀ en euros del periodo final.

| España · coste salarial por trabajador y mes | 4T 2019 | 4T 2025 |
|---|---:|---:|
| Coste nominal, ETCL67 | 2.075,43 € | 2.531,22 € |
| IPC general trimestral, IPC290751 | 82,833 | 100,993 |
| Coste en euros de 2025 | 2.505,55 € | 2.506,32 € |

El incremento nominal fue del 21,96 % y la subida acumulada de precios, del 21,92 %. El cociente con toda la precisión da un aumento real del **0,03 %**. A precios medios de 2025, la diferencia fue de 0,77 €. En euros del cuarto trimestre de 2025, el importe necesario para mantener la capacidad inicial era de 2.530,44 € y el observado lo superaba en 0,78 €. La diferencia de un céntimo corresponde a las dos fechas de valoración. La estacionalidad de las pagas aconseja comparar trimestres equivalentes.

### Comparación internacional y privacidad

Con **Importe constante** el valor nominal se mantiene fijo. Una subida de precios del 25 % reduce su poder de compra un 20 %. Fuera de España se utiliza el índice anual de precios del Banco Mundial. Cada economía parte de 100 unidades de su propia moneda. Se compara la evolución interna, sin convertir monedas. Las reformas monetarias pueden cambiar la unidad. Para contrastar niveles medios de consumo existe una serie por habitante en dólares internacionales constantes de 2021, obtenida con el consumo de hogares e instituciones sin fines de lucro al servicio de los hogares y la población de la misma economía y año.

La cantidad introducida en la calculadora se mantiene en memoria de la pantalla. Los enlaces, las citas, el cuaderno y los archivos descargados utilizan una base de 100 para los ejercicios con importe constante. Si escribes datos propios en el título o los comentarios de una vista, se aplican las opciones de privacidad del cuaderno.

## Escalas geográficas

Los códigos geográficos se conservan como texto, incluidos los ceros iniciales. España tiene dos ciudades autónomas que se incluyen en el nivel autonómico y en la división estadística provincial. La pertenencia de los municipios a comarcas se establece con la cartografía de Cataluña de referencia. Los límites actuales se aplican también a años anteriores. Las fusiones, segregaciones y cambios de delimitación pueden producir saltos.

La cartografía del atlas se generaliza para uso estadístico. En el mapa nacional Canarias, Ceuta y Melilla figuran en recuadros. Para localizar territorios muy pequeños se puede utilizar el listado equivalente. Los agregados publicados del mundo y de la Unión Europea se tratan como referencias y se excluyen al clasificar países.

### Pirámides por edad

- **España.** A partir de edades simples se forman grupos quinquenales. La última franja reúne los 100 años o más. La vista autonómica suma los efectivos de las provincias. Las proyecciones demográficas se excluyen.
- **Comparación mundial.** Los Indicadores del Desarrollo Mundial publican totales por sexo y porcentajes en cada grupo de edad. Cada distribución se convierte en recuentos estimados. Se asigna primero la parte entera y se distribuye el resto entre las mayores fracciones. La última franja reúne los 80 años o más.
- Los porcentajes de ambos lados utilizan la misma población total como denominador. La dependencia demográfica agrupa a los menores de 15 años y a las personas de 65 años o más respecto a la población de 15 a 64 años. La situación laboral individual no forma parte del cálculo.

## Lectura económica y advertencias

| Series cercanas | Qué conviene distinguir |
|---|---|
| PIB corriente y volumen | El PIB en dólares corrientes incorpora precios y tipos de cambio. El crecimiento real se obtiene a precios constantes. |
| Ingresos tributarios y presión fiscal | La cobertura del gobierno central, el conjunto de las administraciones y los impuestos recaudados por la AEAT difieren. Incluye cotizaciones solo cuando lo indique la definición. |
| Deuda, déficit y saldo primario | La deuda describe un stock. El saldo describe un periodo. El saldo primario ajusta el efecto de los intereses. Un saldo negativo indica necesidad de financiación. |
| Paro EPA y registros de empleo | La EPA estima personas activas y paradas mediante encuesta. El paro registrado cuenta demandantes que cumplen criterios administrativos. Los contratos son operaciones y una persona puede suscribir varios. |
| Índices de vivienda y precios en euros | La base de un índice corresponde a cada territorio. Un valor de 140 no revela el coste de un metro cuadrado. |
| Energía y electricidad | La generación eléctrica cubre una parte de los usos energéticos. Para medir dependencia revisa si la serie emplea oferta bruta, consumo final o generación. |
| Emisiones de CO₂ y gases de efecto invernadero | Los gases equivalentes incluyen metano y otros compuestos. Los totales dependen del tratamiento de los usos del suelo. |
| Renta y desigualdad | Una mediana identifica el punto central. Un índice de Gini mide la distribución. Las encuestas pueden medir renta o consumo y usar diferentes unidades de convivencia. |

## Citar y comprobar

Identifica la serie por su código, territorio, periodo, proveedor, revisión de GeoMap y unidad. Para una cifra calculada indica la fórmula y la fecha base. Las exportaciones CSV mantienen el identificador de la edición y separan los campos mediante punto y coma, con coma decimal y codificación UTF-8. Una celda vacía representa una observación ausente.

Los archivos de entrada son copias públicas versionadas. El panel de fuente enlaza la institución responsable y el archivo archivado identificado por huella SHA-256. Esta verificación detecta cambios del archivo. Para decisiones que dependan de la última revisión oficial conviene contrastar la cifra con el productor. Consulta las condiciones de reutilización de cada fuente antes de republicar series o mapas.

## Cruzar dos indicadores

Abre **Cruzar indicadores**. Elige la serie del eje X y otra para el eje Y. Solo aparecen referencias con igual frecuencia y solapamiento de calendario. Una coincidencia de fechas no garantiza que ambas series tengan exactamente la misma cobertura estadística. Revisa las dos fichas, sobre todo si una identifica el año de encuesta y la otra el ejercicio de ingresos.

- En **Evolución** cada punto es un periodo del territorio elegido. Igual que en el gráfico principal, un intervalo de cinco años termina en la fecha elegida y comprende hasta 5 ejercicios, 20 trimestres o 60 meses. Por ejemplo, al cerrar en marzo de 2025, el intervalo mensual arranca en abril de 2020. Se omiten los periodos sin ambas observaciones.
- En **Territorios** cada punto es un territorio durante el mismo periodo. **Mayor cobertura** busca el periodo con más parejas completas dentro del ámbito elegido. Si dos cortes tienen el mismo número de parejas se utiliza el más reciente. **Último con datos** usa la fecha más reciente con al menos una pareja.
- El gráfico indica las dos medianas mediante líneas discontinuas. El listado permite llegar a un punto por nombre y evita depender del tamaño o solapamiento de los símbolos.
- El coeficiente de Pearson se calcula con las parejas completas, sin ponderación. Se oculta si hay menos de tres o si un eje permanece constante. Una correlación alta en dos series con tendencia merece especial cautela. No establece una relación causal.
- **Exportar cruce** descarga las dos cifras originales, códigos, periodos, unidades y fuentes, junto a la cobertura y al coeficiente de la muestra completa.

## Conservar la evidencia

**Citar** prepara un texto con las cifras de la vista, el territorio, el periodo, las fuentes y la revisión de GeoMap. En un mapa incluye la cobertura y la mediana de la distribución. En un cruce incluye ambas fuentes, la muestra válida y el coeficiente cuando se puede calcular. Si el navegador impide el acceso automático al portapapeles, queda disponible la selección manual o la descarga TXT.

Para reutilizar los valores sin el redondeo de presentación, descarga la tabla CSV. Las cifras de una pirámide por sexo y edad proceden de su propia fuente demográfica y pueden diferir de las cuentas de población de otros apartados.

## Cobertura del catálogo

Los filtros de frecuencia, tema y búsqueda se pueden combinar con la cobertura del territorio. **Terminan antes** identifica series cuyo último dato local es anterior al último dato de algún otro territorio de su nivel para esa misma serie. Los agregados de países se excluyen de la comparación. Este desfase puede deberse al calendario, a una discontinuidad o a la cobertura del archivo. **Con nota estadística** muestra series cuyo último dato tiene una marca de la fuente o del cálculo de GeoMap. El CSV de la selección contiene todas las filas que cumplen los filtros, incluidas las que todavía no se han desplegado.

### Qué significa la fecha de la edición 6bc5cbde7e40

El archivo del 27 de diciembre de 2026 contiene 385 indicadores. La mediana es de 174 por país o territorio. De los 230 territorios, 164 tienen alguna serie en las doce áreas. La existencia de una serie exige al menos una observación en todo el intervalo. Dos países con la misma serie pueden tener calendarios diferentes.

| Territorio | Series con algún dato | Áreas representadas |
|---|---:|---:|
| España | 366 | 12 |
| Portugal | 208 | 12 |
| Francia | 208 | 12 |
| Alemania | 206 | 12 |
| Estados Unidos | 190 | 12 |
| Chile | 188 | 12 |
| Marruecos | 185 | 12 |
| Japón | 185 | 12 |
| China | 182 | 12 |
| India | 166 | 12 |

En España, 108 series alcanzan algún periodo de 2026, 112 terminan en 2025, 77 en 2024, 50 en 2023 y 19 en años anteriores. La cobertura de los últimos meses del año depende de la fecha de cada publicación. Comprueba en particular estas series históricas.

| Indicador para España | Última observación | Cómo interpretarla |
|---|---:|---|
| Derechos aduaneros · GC.TAX.IMPT.ZS | 1994 | Proporción de la recaudación tributaria. Para la recaudación nacional reciente consulta las series de la AEAT y comprueba su perímetro. |
| Impuestos sobre comercio exterior · GC.TAX.INTT.RV.ZS | 1994 | Proporción de ingresos. Las compras de mercancías de BACI miden valores comerciales, con otro denominador. |
| Producción primaria de gas y petróleo · Our World in Data | 2016 | Últimos datos de producción de esta copia. Los intercambios físicos del atlas y la generación eléctrica son magnitudes diferentes. |
| Exposición a partículas PM₂,₅ · Banco Mundial | 2020 | La última observación de exposición tiene su propia fecha, independiente del inventario de emisiones. |
| Rentas de recursos naturales · Banco Mundial | 2021 | Las rentas en porcentaje del PIB difieren del valor de las exportaciones o las reservas disponibles. |

Un fin de serie no permite deducir que la actividad haya desaparecido. **Dato más antiguo** en Seguimiento compara el último periodo del territorio con el cierre del panel. **Terminan antes** en Catálogo compara la cobertura temporal entre territorios.

## De una serie española a una comparación internacional

Cuando una serie solo cubre España, **Comparar con otros países** permite elegir una alternativa internacional relacionada, si existe. El selector muestra la definición, la unidad, la frecuencia y los territorios de destino. Al aceptar se usa la nueva serie también para España y se busca la última observación simultánea. El dato de la fuente nacional sigue disponible por separado en el catálogo. Las referencias propuestas se pueden quitar o sustituir.
