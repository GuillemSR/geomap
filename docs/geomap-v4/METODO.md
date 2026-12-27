# Cómo se calcula un corte

La pregunta medible es cuánto flujo observado en un punto quedaría sin compensar bajo supuestos concretos. **El resultado no estima cuántos hogares se quedarían sin gas.** El sistema real puede usar rutas ausentes de la muestra. También puede tener restricciones técnicas, comerciales o políticas más estrictas que las elegidas.

[Volver a la guía](README.md) · [Procedencia de cada serie](../../data-pipeline/README.md#corredores-consumo-y-reservas) · [Contrato](../../contracts/README.md) · [Código del modelo](../../apps/atlas/src/corridors/model.ts) · [Pruebas](../../apps/atlas/src/corridors/model.test.ts)

## Qué cuenta como medición

El archivo de ENTSOG TP conservado por Lorenzo Arbolino registra un volumen por código de punto, operador, sentido y fecha inicial del día gasista. El intermediario toma el máximo por combinación. GeoMap identifica la instalación y la red vecina, contrasta el operador con el registro del punto y rechaza duplicados, valores no finitos, negativos y combinaciones imprevistas. El control de identidad se aplica al archivo intermedio. Una revisión de origen anterior al máximo seleccionado podría haber quedado fuera.

| Unidad de análisis | Criterio |
|---|---|
| Día de gas | Un cero medido cuenta como observación. Sin fila, la fecha queda sin medida. El calendario distingue además los meses fuera del archivo. |
| Mes | Suma de GWh medidos, redondeada al MWh. La media divide solo por días con registro. El máximo semanal usa ventanas de siete días consecutivos dentro del mes. En empates antes del redondeo gana el primer intervalo. |
| Año | Suma de los meses con medida. El calendario usa 365 o 366 días. El máximo es el mayor de los máximos mensuales. Una semana que cruce dos meses queda fuera de esta métrica. |
| Entrada neta | Entrada menos salida del mismo punto. Exige las dos series completas. Solo hay cinco puntos con ambos sentidos. |
| Cuota | Volumen del punto entre la suma de los puntos de la muestra con dirección, país, período y cobertura completa coincidentes. Si el punto está incompleto o la base es cero, se omite. |
| Variación | Requiere dos referencias completas y base previa positiva. La tarjeta compara volúmenes del período. El gráfico mensual compara ritmos por día. |

Las observaciones abarcan enero de 2021 a octubre de 2026. El cierre de octubre es parcial y varía entre puntos. En Almería, por ejemplo, faltan los días 24, 25, 29, 30 y 31. Los cuatro días a cero del 18 al 21 de septiembre de 2026 sí tienen registro. La descarga mensual incorpora las fechas exactas y el intervalo del máximo. El archivo de Bruegel de 2016 a marzo de 2023 se consulta y cita por separado. Su último marzo parcial nunca se rellena con el otro archivo.

### Contraste entre archivos

En [el calendario mensual](evidencia/calendario.csv), las columnas con listas separan por `|` los números de día dentro del mes. La columna `diferencia_mwh` resta el total de la copia de Bruegel al total redondeado al MWh de la copia de Lorenzo Arbolino para el mismo identificador, operador, sentido y mes. Ambos archivos proceden de ENTSOG. Este cotejo verifica la transformación y las unidades, sin aportar una medición independiente del flujo.

De enero de 2021 a marzo de 2023, las ocho entradas ibéricas tienen **216 cruces posibles**. Hay 205 con todos los días, tres con el mismo número parcial de días en Tarifa y ocho con distintos días de cobertura en marzo de 2023. En los 208 con igual recuento, la diferencia absoluta no supera 0,5 MWh. Un recuento parcial igual no acredita por sí solo que coincidan las fechas. Se omite la resta si los recuentos difieren.

El archivo de comprobación contiene solo los 70 meses publicados por sentido. El CSV de **Todos los puntos** incluye además las filas de noviembre y diciembre de 2026 cuando se elige ese año. Se identifican como fuera del archivo, con 61 días sin período publicado por serie. No se cuentan entre los meses disponibles ni como ausencias dentro de ellos.

## Cuándo se puede simular

Solo se simulan **entradas con todos los días de la referencia medidos**. Una entrada con flujo cero admite una pérdida de cero. En tal caso no se calcula un porcentaje compensado. Elige un mes completo para analizar un año parcial. El punto puede pertenecer a Bélgica, España, Francia, Italia, Países Bajos o Portugal. Cada combinación de instalación, referencia y sentido se valida antes de calcular.

La hipótesis mantiene constante el caudal medio del período durante 1 a 180 días. Los resultados son escenarios deterministas. No se asignan probabilidades ni se proyecta una curva meteorológica. Un corte en Mazara interrumpe el flujo del punto indicado, independientemente de quién produjo, vendió o compró el gas.

### Sustitución conjunta

1. Conserva los demás puntos de entrada del país que tengan la referencia completa y sigan seleccionados. Su suma de medias diarias es la base `B`.
2. Considera hasta doce meses consecutivos, terminando en el elegido o en diciembre para un año completo. No se admite un mes que falte en cualquiera de las rutas seleccionadas.
3. Para cada mes válido, suma las medias diarias de las rutas de **ese mismo mes**. Llama `H_m` al resultado. El margen histórico conjunto es `M = max(0, max(H_m) − B)`. Está acotado también por la suma de los incrementos positivos individuales. Sin rutas comparables el modelo asigna cero sustitución observada.
4. Si el investigador activa el límite español de regasificación, se calcula `T = capacidad disponible TVB del período / días × fracción de acceso`. Sea `G_m` la parte de `H_m` debida a terminales de GNL y `G_0` su suma de referencia. Para cada mes se resta `max(0, G_m − G_0 − T)` a `H_m − B`. El mayor de estos márgenes, acotado entre cero y `M`, es el límite del sistema. **Todas las terminales comparten un solo tope.**
5. Tras la rampa, la sustitución diaria máxima es el mínimo entre `M × fracción movilizable`, el tope manual y el límite de regasificación. Los límites opcionales solo actúan al activarlos. Un tope de cero es válido.

Un máximo de medias mensuales representa simultaneidad a escala mensual. Puede no ser sostenible durante todo el horizonte. No garantiza suministro, espacio en el gasoducto, presión de red, cargamentos ni derechos de uso. La capacidad contractual firme debe aportarse como hipótesis si se conoce. No se suman capacidades de segmentos en serie ni se derivan de una ficha empresarial.

### Existencias y consumo

Para cada mes, la referencia de existencias es la mediana de los inventarios diarios de GIE AGSI+. En un año se toma la mediana de las doce medianas mensuales. El investigador asigna un porcentaje de esa cantidad. El límite de extracción diaria adicional es el máximo de medias de siete días consecutivos dentro del mismo mes menos la media diaria de extracción del período, truncado en cero. No hay recargas. El inventario distribuido entre operadores puede estar comprometido, ser de acceso restringido o estar lejos de la zona afectada.

La escala de demanda es el consumo interior observado de gas natural de Eurostat (`nrg_cb_gasm`, `IC_OBS`, `G3000`, poder calorífico superior) convertido a GWh. Requiere que todos los meses de la referencia sean positivos. El cero que aparece en España en agosto de 2026 se conserva en la exportación y suspende el cociente. Portugal carece de series de consumo y almacenamiento en este recorte. El escenario señala ambas ausencias y omite sus cocientes. No se inventan existencias portuguesas.

### Balance día a día

Para el día `t`, que empieza en 1, se aplican los siguientes límites en orden. Todos los volúmenes diarios se expresan en GWh.

| Paso | Operación |
|---|---|
| Interrupción `L` | Media diaria del punto por la fracción de corte. |
| Ahorro `A` | Mínimo entre `L`, objetivo diario y consumo diario nacional cuando se conoce. |
| Otras entradas `R` | Mínimo entre `L − A` y el límite de sustitución por `min(1, t / días de rampa)`. Con rampa cero se aplica el límite desde el primer día. |
| Retirada `W` | Mínimo entre `L − A − R`, límite de extracción adicional y existencias asignadas aún disponibles. Estas disminuyen en `W`. |
| Saldo `U` | `max(0, L − A − R − W)`. Se calcula cada día antes de sumar. |

El porcentaje compensado es `1 − suma(U) / suma(L)` si la pérdida es positiva. La razón sobre el consumo es `suma(U) / (consumo diario medio × duración)`. Estos dos porcentajes tienen denominadores distintos. El intervalo semanal repite el cálculo completo al 0 % y al 100 % del margen movilizable, manteniendo el resto de parámetros. La última semana puede ser más corta. Los extremos expresan sensibilidad a un parámetro, sin significado probabilístico.

## Reproducción del ejemplo italiano

Mazara del Vallo (`ITP-00093`), Snam Rete Gas, 2023. La media parte de **243.591,764 GWh en 365 días**. Las otras entradas completas son Cavarzere, Passo Gries, Livorno, Panigaglia y Gela. Piombino y Rávena carecen de un año completo. El punto representa el 48,90 % del volumen de los seis puntos completos. La red vecina es Túnez.

- El máximo conjunto de las otras entradas se observa en febrero. La media base es 697,413 GWh/día y el margen es 179,081 GWh/día.
- La referencia de existencias es 159.366,25 GWh. Usar el 5 % asigna 7.968,3125 GWh.
- El consumo interior anual es 653.139,7 GWh. A la media del año, 90 días equivalen a 161.048,15 GWh.

| Resultado en 90 días | A | B |
|---|---:|---:|
| Fracción del margen y rampa | 35 % y 7 días | 60 % y 4 días |
| Objetivo de ahorro diario | 0 GWh | 50 GWh |
| Pérdida bruta | 60.063,72 GWh | 60.063,72 GWh |
| Ahorro aplicado | 0 GWh | 4.500 GWh |
| Otras entradas | 5.453,01 GWh | 9.509,19 GWh |
| Existencias retiradas | 7.968,31 GWh | 7.968,31 GWh |
| **Saldo sin cubrir** | **46.642,40 GWh** | **38.086,22 GWh** |
| Primer día con saldo positivo | 13 | 16 |
| Saldo / consumo de referencia | 28,96 % | 23,65 % |

Los números se calculan antes de redondear. Por ejemplo, la cifra diaria visible de 667,37 GWh se ha redondeado y no debe usarse para reconstruir el total.

## Qué explica el cambio entre A y B

El [desglose](../../apps/atlas/src/corridors/drivers.ts) exige la misma edición, punto, entrada, período de referencia y duración. Evalúa todas las combinaciones de los supuestos que difieren. Hay hasta ocho factores y 256 combinaciones. El conjunto de rutas excluidas se trata como un solo factor, recalculando el margen conjunto y el límite compartido.

**Solo** aplica el valor de B de un supuesto al estado A y deja los demás como estaban. **Aporte** aplica el valor de Shapley al saldo sin cubrir. Para cada factor se calcula cuánto cambia ese saldo cuando el factor se incorpora a cada conjunto de cambios previos. Con `n` factores y `k` cambios previos, el peso de ese conjunto es `k! × (n − k − 1)! / n!`. Así todos los órdenes de aplicación cuentan por igual.

| Cambio en Mazara | Solo, en GWh | Aporte, en GWh |
|---|---:|---:|
| Ahorro de 0 a 50 GWh/día | −4.500,00 | −4.500,00 |
| Uso del margen del 35 % al 60 % | −3.895,01 | −3.928,59 |
| Rampa de siete a cuatro días | −94,02 | −127,60 |

Los aportes suman **−8.556,18 GWh** antes del redondeo. La suma de la columna «Solo» omite la interacción entre las dos últimas medidas. Se trata de una propiedad del modelo. Los datos no permiten inferir el efecto causal de una política.

## Comprobación en España

Elige Almería, 2025, año completo. ENTSOG muestra 108.662,597 GWh de entrada. La transcripción del boletín de Enagás indica 107.179 GWh de saldo. No se resta una magnitud de otra para evaluar calidad. En la tabla del TVB, 219.750 GWh contratados y 490.175 disponibles suman 709.925 GWh. Son datos transcritos automáticamente, pendientes de cotejo con las páginas originales.

Con las hipótesis de A y sin tope manual, el saldo es 23.093,19 GWh. Si el acceso al incremento de regasificación se fija en cero, el saldo pasa a 25.460,32 GWh. El caso ilustra cómo una restricción de sistema puede afectar a varias terminales al mismo tiempo.

## Comparar dos redes comerciales

La [vista 08 del caso de baterías](baterias.json) mantiene el mismo importador, proveedor de referencia, producto y clasificación. En cada año se consulta la partida 850760. El ejemplo usa 2023 como A y 2024 como B. En el cuaderno, **B − A** respeta siempre el orden elegido, que también puede ser inverso.

**Cuota directa**. Divide las ventas de China a España en dólares corrientes por el total de compras españolas del mismo producto y año. Para la cuota recíproca utiliza como denominador las ventas mundiales de China. El valor observado puede cambiar por composición, cantidades y precios. BACI concilia registros de comercio. No proporciona el recorrido físico de cada unidad.

**Red indirecta**. Para cada intermediario j distinto de España y de los socios afectados, considera dos porcentajes como fracciones entre cero y uno.

- `x` mide la cuota de j en las compras totales de España.
- `y` mide la cuota de China en las compras totales de j.
- `100 × x × y` es el aporte de esa conexión al indicador en puntos porcentuales. La suma incluye solo conexiones publicadas. Una consulta con varios socios conserva una fila por combinación de intermediario y socio del grupo.

La cobertura divide las compras a intermediarios que tienen un total conocido entre todas las compras fuera del grupo de referencia. Puede haber un total sin un par publicado con China. S19 se mantiene en los denominadores y se excluye como intermediario. Si la consulta selecciona S19 como mercado o socio afectado, se omite la red. Una selección con UE-27 consolida primero los flujos externos y elimina los internos. Para las ventas se sigue el sentido de las exportaciones en ambos tramos.

### Descomposición del cambio

Para las conexiones comunes hay dos órdenes de sustitución de las cuotas de A por las de B. El reparto simétrico promedia los dos órdenes. Con cuotas expresadas como fracciones se obtiene lo siguiente en puntos porcentuales.

- El cambio de peso del intermediario aporta `50 × (xB − xA) × (yB + yA)`.
- El cambio de peso del socio dentro del intermediario aporta `50 × (yB − yA) × (xB + xA)`.

Ambos términos suman `100 × (xB × yB − xA × yA)`. Para los pares publicados en un solo año se identifica aparte el efecto contable de incluirlos solo en una de las sumas. Se resta su peso si solo figuran en A y se suma si solo figuran en B. En el [CSV](evidencia/aportes.csv) los campos del año ausente y los dos componentes quedan en blanco. La diferencia se refiere únicamente a las sumas publicadas.

| Componente | Puntos porcentuales |
|---|---:|
| Cuota del intermediario en España · 60 pares comunes | +10,695121 |
| Cuota de China en cada intermediario · 60 pares comunes | +1,261441 |
| Publicados solo en A · 7 pares | −0,046612 |
| Publicados solo en B · 11 pares | +0,000532 |
| **Cambio de peso indirecto** | **+11,910482** |

En las [30 consultas de referencia](evidencia/redes.csv) se pueden contrastar los denominadores de las dos escalas. La cobertura de la consulta española de baterías pasó del 98,61 % al 97,72 %. El mayor aporte de nivel en 2024 fue el de Alemania, con 7,142 puntos. El mayor incremento fue el de Hong Kong, con 5,620 puntos. Esa diferencia entre nivel y cambio es importante para priorizar qué operación revisar. Ninguna de las dos cifras demuestra tránsito, transformación del producto ni origen físico.

El cuaderno exige la misma edición, mercado, producto, sentido, tratamiento del bloque y, para los escenarios, el mismo conjunto de socios. Rechaza restar una exposición directa de un peso indirecto. En una comparación de redes el intermediario destacado puede cambiar. Se informa del cambio individual de ese intermediario en la tabla principal solo si se seleccionó el mismo y hay observaciones en las dos redes. El desglose completo sigue disponible.

La [comprobación en Python](evidencia/redes.py) recorre las tablas de pares en ambas direcciones y contrasta cuotas, reciprocidad, concentración y sumas de conexiones. Recalcula la descomposición sustituyendo las dos cuotas en ambos órdenes. La [comprobación del CSV](evidencia/aportes.py) examina cada numerador y denominador de las dos redes, la ausencia de pares y la suma de cambios sin redondear.

