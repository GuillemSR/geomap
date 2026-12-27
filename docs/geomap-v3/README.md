# GeoMap · Relaciones

Guía práctica de la edición `3af5cc1b85d1`. En la aplicación de escritorio pulsa **Relaciones** en la barra superior. El HTML autónomo abre esta sección en una sesión nueva. **Restablecer** recupera los casos iniciales. **Fuentes** permite revisar los cálculos y descargar el manifiesto.

[Instalación](../../README.md) · [Procedencia](../../data-pipeline/README.md#procedencia-y-criterios) · [Contrato](../../contracts/README.md#relaciones)

## ¿Qué peso tiene Argelia en el gas español?

![Valor y cuotas recíprocas del gas de Argelia a España](imagenes/comercio.png)

1. En **Comercio**, conserva gas natural, 2023, importaciones, España y Argelia. Los códigos 271111 y 271121 agrupan el gas licuado y el gaseoso.
2. Pulsa las dos flechas situadas entre los países. La operación sigue siendo la venta de Argelia a España. La clasificación y el índice de concentración pasan de los proveedores de España a los destinos de Argelia.
3. Vuelve a España. Baja al contraste de **Valor** y **Volumen** y abre Eurostat. Elige después GNL para ver los meses empleados en la suma.
4. Abre **Comparar productos**. Prueba los órdenes por valor, cuota recíproca o variación. El cambio está en puntos porcentuales frente al año anterior. Pulsa una partida para abrirla y compara sus socios.

| Pregunta en 2023 | Numerador | Denominador | Cuota |
|---|---:|---:|---:|
| ¿Qué parte del gasto importador español en gas correspondió a Argelia? | 4.617.981.947 USD | 14.090.360.664 USD | 32,77 % |
| ¿Qué parte de las ventas argelinas de gas al exterior fue a España? | 4.617.981.947 USD | 22.967.018.476 USD | 20,11 % |
| ¿Qué parte del volumen importado por España declaró a Argelia como socio? | 10.340,177 millones de m³ | 35.261,253 millones de m³ | 29,32 % |

Los precios, la cobertura y la clasificación pueden cambiar la relación entre valor y volumen. Los socios comerciales proceden de BACI (CEPII V202601). Los volúmenes del ejemplo se obtienen del conjunto anual `nrg_ti_gas` de Eurostat. Las tres cifras usan importaciones o exportaciones como base. Para estudiar el consumo interior harían falta datos adicionales.

**Otro caso.** Pulsa Ctrl K o ⌘ K y escribe «283691». Abre los carbonatos de litio. El buscador elige el par de mayor valor publicado de 2023. Usa el selector de importador para investigar otro mercado. En las combinaciones sin observación positiva se conserva la consulta y se muestra «s/d». El total de mercancías cubre los 5.606 códigos HS22. El detalle individual se limita a cien productos seleccionados de 2022 a 2024. Las dos series históricas HS92, de crudo y GNL, empiezan en 1995. En ambas clasificaciones 2024 es provisional.

## ¿En qué sentido circuló la electricidad?

![Intercambios físicos de electricidad España y Portugal](imagenes/electricidad.png)

1. En **Flujos físicos** abre la interconexión España–Portugal en 2023. En los 365 días con datos se estiman 12.300.914 MWh hacia Portugal y 2.051.040 MWh hacia España. El saldo de salida de España alcanza 10.249.874 MWh.
2. Invierte el sentido. Se intercambian ida y vuelta y cambia el signo del saldo. Vuelve al sentido inicial, elige marzo y pulsa el día 26. Ese día tuvo 23 horas. La media de 1.901 MW hacia Portugal da 43.723 MWh.
3. Cambia a España–Francia, 2025 y año completo. La cobertura es de 363 días sobre 365. En el CSV, una celda vacía conserva la laguna y un cero conserva una medición publicada.

ENTSO-E proporciona medias redondeadas de potencia. Se calcula energía aproximada con las horas del día en horario de Bruselas. Una interconexión corresponde a zonas de intercambio que pueden abarcar parte de un país o más de uno. Consulta **Fuentes** para conocer las zonas.

## ¿Cuánto gas entró por Almería?

![Entrada anual de gas por Almería y conexión de Medgaz](imagenes/entrada.png)

1. En **Flujos físicos → Entradas de gas**, elige Almería y 2022. Se registraron **103.020,759 GWh** en 365 días. Uno de ellos tuvo entrada cero. El crecimiento frente a 2021 fue del **14,57 %**.
2. Pulsa la barra de 2023. La serie suma **21.811,914 GWh** del 1 de enero al 27 de marzo. Las franjas identifican los períodos incompletos. No se calcula una variación anual para esos 86 días. Elige enero para comparar meses completos.
3. En 2022, selecciona **Tarifa**. Hay 354 días con observación, 264 de ellos con cero, y otros 11 sin medida válida. Las entradas a España no permiten calcular las salidas a Marruecos.
4. Abre **Sines**. En marzo de 2023 hay 29 días observados. **Propiedad de la terminal** abre la ficha de GEM. Las llegadas marítimas de esa ficha corresponden a otra fuente y otro concepto.

Source: ENTSOG TP [26-12-2026] https://transparency.entsog.eu/ · Fecha de consulta del archivo de Bruegel. Los resultados son agregados de energía diaria inyectada a la red. La selección de ocho puntos no cubre todas las entradas ibéricas. [Procedencia y límites](../../data-pipeline/README.md#entradas-físicas-de-gas).

## ¿Qué llegadas de GNL se pueden documentar?

![Conexiones entre terminales y confianza del GNL marítimo](imagenes/gnl.png)

En **GNL marítimo** selecciona Argelia, España y 2023. LNG-T3 recoge 26 llegadas internacionales y estima 2.970.475 m³ de GNL líquido. Al subir la confianza mínima a 4 quedan 19 viajes. Selecciona una fila para ver fechas, puntos de carga y descarga e identificador.

Pulsa **Ver el mundo**, elige Portugal como país de descarga y «Sines LNG Terminal» como terminal. Con confianza mínima 1 se observan 55 llegadas en 2023. El volumen estimado es de 8.837.208 m³. Abre **Ver propiedad**. La ficha de la terminal recoge a REN Atlantico y enlaza con la central eléctrica de Sines. La central, el puerto y la terminal son registros diferentes.

Los arcos unen terminales. La posición del buque a lo largo del trayecto no se reconstruye. El volumen de líquido estimado con AIS y el volumen gaseoso de Eurostat requieren unidades y condiciones físicas diferentes. Los viajes cubren una parte del tráfico y carecen de asignación a una unidad concreta.

## ¿Cómo se sigue una participación indirecta?

![Cadena de titularidad de Medgaz a través de Naturgy](imagenes/cadena.png)

Busca «Medgaz» en **Propiedad**. El tramo marino Beni Saf–Almería es `P2055`. Según Global Energy Ownership Tracker, en su corte de marzo de 2026 figuran Sonatrach con el 51 % y Naturgy con el 49 %. Sigue Naturgy → Criteria Caixa. El 26 % de la segunda entidad en la primera permite calcular **49 % × 26 % = 12,74 %** de participación por esa cadena. Elige **Ver activo** para iniciar otra ruta.

La ficha de capacidad de ese tramo se revisó el 11 de julio de 2022. Los 8.000 millones de m³ al año son una característica histórica del registro. Para medir uso, caudal actual o control efectivo hacen falta otras pruebas. Las cuotas imputadas o desconocidas suspenden el producto. En **Activos vinculados** aparece una vía por activo, incluso si hay más caminos posibles.

## ¿Qué ocurriría con una interrupción simultánea?

![Simulación sobre las importaciones de gas de España con dos socios](imagenes/dependencia.png)

1. Pulsa **Restablecer**, elige **Dependencia** y añade Estados Unidos al escenario de España y Argelia.
2. Deja un corte del 50 % y una sustitución del 20 % del valor interrumpido. Los dos proveedores representan el 54,67 % del valor importado. El valor sin cubrir equivale al 21,87 % de todas las compras de gas. La regla es multiplicar 54,67 % por 0,50 y por 0,80, utilizando toda la precisión en el cálculo.
3. Busca el bloque de volumen. Los dos proveedores representan 17.710,110 millones de m³ en Eurostat. Al aplicar los mismos supuestos quedan sin cubrir 7.084,044 millones de m³, el **20,09 % de las importaciones por volumen**. Las dos estimaciones se calculan por separado y requieren observaciones de todos los socios elegidos en su respectiva serie.
4. Cambia solo el porcentaje de sustitución. Examina después otros mercados que compran al socio principal y comprueba su peso en las ventas de este. El HHI de España se calcula sobre todos sus proveedores observados y se mantiene mientras solo cambies el escenario.

Es un ejercicio estático a precios del año seleccionado. No estima el impacto en precios, la posibilidad real de sustituir suministros ni la respuesta de gobiernos o empresas. Un mercado puede tener mucha exposición bilateral con operaciones de tamaño reducido.

## ¿Coinciden los socios comerciales en la Asamblea General?

![Comparación de votos entre socios comerciales en escala logarítmica](imagenes/asamblea.png)

En **Dependencia** pulsa **Votos en la ONU**. La comparación se calcula por separado para cada par, aunque el escenario afecte a varios socios. Cada punto sitúa a un socio según el peso que tiene en el comercio del producto y la proporción de votos iguales con el mercado estudiado. Puedes recorrerlos con las flechas, cambiar a la lista, filtrar por nombre y activar la escala logarítmica para distinguir cuotas pequeñas.

En 2023, España y Argelia registraron 40 síes conjuntos, 24 votos opuestos y 24 casos en que un país se abstuvo. **Con abstenciones**, la coincidencia es de 40 sobre 88 (45,45 %). **Solo sí o no** reduce la base a 64, de modo que la coincidencia asciende al 62,5 %. No cambian los votos ni las compras. Para España y Portugal también hay 11 abstenciones conjuntas, que cuentan como coincidencia solo con el primer criterio. El denominador excluye siempre las votaciones sin posición registrada de cualquiera de los dos.

Se han usado recuentos propios a partir de las 272 resoluciones adoptadas por votación registrada en 2022–2024. Quedan fuera las decisiones por consenso. Los asuntos de cada año cambian y cada resolución tiene el mismo peso. Estos datos describen coincidencias observadas y no acreditan una alianza ni una causa de las relaciones económicas. © Naciones Unidas, Dag Hammarskjöld Library, [United Nations General Assembly Voting Data](https://digitallibrary.un.org/record/4060887), versión 6. Investigación no comercial.

## Diez casos para investigar otros mercados

Descarga el archivo [Cuaderno mundial](cuaderno-mundial.json) e impórtalo desde **Mis vistas → Importar JSON**. Cada ficha conserva el producto, el sentido de la operación, el año y la edición del atlas. Las anotaciones incluidas son textos de ejemplo. Se guardan en los campos de nota y salvedad de las diez vistas. Si quieres incluirlas al volver a exportar el cuaderno, usa la opción que incluye notas y revisa antes las demás fichas que vayas a compartir.

| Folios | Investigación reproducible |
|---|---|
| 1–3 | Carbonatos de litio de Chile a China, cobalto de la República Democrática del Congo a China y baterías chinas en Alemania. Comprueba los dos denominadores y ensaya un corte de suministro. Las partidas no permiten reconstruir la procedencia de los materiales de una batería. |
| 4–6 | Crudo ruso en la UE y en la India. Compara los destinos en 2021 y 2023 con una sola clasificación de productos. Revisa la diferencia entre coincidencia de voto y cuota comercial. |
| 7 | Intercambio eléctrico entre la zona Alemania–Luxemburgo y Francia. Localiza los cinco días sin datos comparables en 2023 y contrasta el signo del saldo con 2022. |
| 8–10 | Comercio de GNL de Australia a Japón, llegadas desde la terminal Pluto y titularidad de su unidad T1. Separa el valor aduanero, el volumen estimado del viaje y la propiedad registrada con posterioridad. |

## Guardar y verificar

Con **Ctrl S** o **⌘ S** guarda una vista. En **Mis vistas** puedes reordenar el análisis, abrir la consulta original y descargar el cuaderno. Busca «Ejemplos» para recorrer catorce consultas sin modificar el trabajo personal. Las notas y salvedades privadas se excluyen por defecto del JSON de intercambio.

**Exportar** permite obtener la tabla del análisis, una imagen del mapa y el informe para impresión. La matriz comercial ofrece su propio CSV. En una tabla por socios, los importes del grupo repetidos en cada fila describen el mismo escenario. Nunca se suman entre filas. Los CSV distinguen los importes en USD, los volúmenes de Eurostat en miles de m³, el GNL líquido en m³ y las entradas de red en kWh y GWh. Las coordenadas y arcos del mapa sirven para investigación y orientación general.
