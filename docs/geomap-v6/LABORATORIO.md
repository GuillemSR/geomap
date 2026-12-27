# Laboratorio de GeoMap

El Laboratorio organiza la investigación internacional en 16 preguntas. Cada una reúne indicadores anuales y permite elegir un país principal, una referencia opcional, un grupo de comparación y un año. España y Portugal son el punto de partida.

## Una investigación en cuatro pasos

1. **Delimita el asunto.** En Energía, elige Dependencia energética. Identifica el año que aparece junto al selector y la fracción de series que coinciden en ambos países.
2. **Contrasta las definiciones.** Abre el libro de la fila Importaciones netas de energía. Revisa la unidad, las notas de calidad, el productor y el archivo de origen. El peso monetario de los combustibles en las compras de mercancías responde a otra pregunta.
3. **Prueba la sensibilidad.** En Simular, elige la parte del flujo interrumpida y cuánto se sustituye. Se aplican supuestos idénticos a los dos países. La matriz inferior permite ensayar distintas combinaciones para el país principal.
4. **Conserva el resultado.** Citar prepara una nota con las fuentes, el año y los supuestos. El CSV separa las observaciones publicadas de las columnas de hipótesis. Si vuelves a la comparativa antes de descargarlo, esas columnas quedan vacías.

## Qué se puede explorar

| Área | Preguntas de investigación |
| --- | --- |
| Energía | Dependencia del exterior, gas y hogares europeos, consumo eléctrico y emisiones, petróleo y gas |
| Recursos | Renta minera y transformación industrial, agua y territorio, alimentos y empleo |
| Comercio | Ventas al exterior, capacidad tecnológica y financiación externa |
| Economía | Refinanciación pública, composición de los tributos, precios y actividad |
| Sociedad | Participación laboral, relevo generacional y vivienda en Europa |

Los indicadores europeos pueden carecer de datos para países ajenos al sistema estadístico europeo. La selección de grupo modifica la distribución de referencia y conserva los dos países de estudio.

### Elegir el año

**Mejor cobertura** maximiza el número de filas con cifras en los dos países. A igualdad de coincidencias, prevalece el año con más observaciones del país principal y después el más reciente. Al retirar la referencia, solo importan el número de observaciones del país principal y la fecha. Las hipótesis priorizan años con dato de partida.

**Último año** toma la fecha más reciente con datos para el país principal. Los huecos en otras filas permanecen vacíos. Al elegir un año concreto se conserva esa fecha al cambiar de país. Elegir otra fila del ranking fija el año mostrado para facilitar la comprobación.

### Distribución y posición

Cada fila incluye exclusivamente países y territorios del grupo con una observación en esa serie y ese año. Se excluyen los agregados. Todos los territorios pesan lo mismo. Los empates comparten posición en orden descendente. Por ejemplo, con 8, 8 y 4 las posiciones son 1, 1 y 3. Una posición alta indica un valor mayor y su interpretación depende de la variable.

La mediana y la banda central requieren cinco valores. Los percentiles 25 y 75 se obtienen ordenando los valores de menor a mayor e interpolando en la posición `(n − 1) × p`, con origen cero. Cada variable tiene su propia escala. Si uno de los dos países cae fuera del intervalo del grupo, se indica con asterisco y se conserva la cifra original.

## Cinco simulaciones

Sea `B` el nivel publicado, expresado en las unidades indicadas en la tabla. Sea `f` la perturbación y `c` la cobertura, ambas convertidas de porcentajes a fracciones salvo la excepción de los puntos básicos.

| Hipótesis | Base de partida | Resultado |
| --- | --- | --- |
| Suministro | Importaciones energéticas netas en porcentaje del uso | `B × f × (1 − c)` del uso anual |
| Combustibles | Cuota de combustibles en compras de mercancías | `B × f × (1 − c)` de la factura inicial |
| Ventas exteriores | Exportaciones de bienes y servicios sobre el PIB | `B × f × (1 − c)` del PIB inicial en ventas expuestas |
| Refinanciación | Deuda pública bruta sobre el PIB | `B × puntos básicos / 10 000 × (1 − c)` del PIB inicial por año |
| Remesas | Remesas recibidas sobre el PIB | `B × f × (1 − c)` del PIB inicial en transferencias sin compensar |

Una economía hipotética con el 60 % del uso energético cubierto por importaciones netas, una interrupción del 30 % y una sustitución del 50 % tendría un 9 % del uso inicial sin cubrir. Cambiar solo el porcentaje de sustitución al 100 % deja un saldo cero. Las cifras de este ejemplo son ilustrativas.

Las hipótesis aíslan una relación aritmética. Mantienen fijos los demás factores y excluyen cambios de comportamiento, variaciones de producción, efectos indirectos y respuestas de política económica. Un saldo exportador neto de energía o una dependencia superior al 100 % quedan fuera del cálculo de suministro. Las exportaciones brutas y la deuda pública pueden superar el PIB.

## Balance eléctrico

Las ediciones con series de Our World in Data ofrecen una vista eléctrica separada, expresada en TWh por año. La generación más el saldo importador debe aproximarse a la demanda. Un saldo negativo se resta como exportación neta. Para comprobar la identidad se admite el mayor entre 0,016 TWh y una millonésima de la demanda. La ficha mantiene cualquier diferencia visible y respeta los datos publicados.

La barra de generación agrupa fósiles, nuclear y renovables cuando las tres magnitudes permiten comprobar la suma, con un margen de 0,021 TWh o una millonésima de la producción. La eólica, la hidráulica y la solar son desgloses de renovables. Sumarlas otra vez duplicaría energía. La tabla incluye el detalle por fuente y la intensidad de emisiones.

El saldo eléctrico anual puede ocultar intercambios en ambos sentidos durante el día. Para localizar un corredor es necesario consultar los flujos y las infraestructuras del atlas. Un porcentaje de importación nacional por sí solo resulta insuficiente para atribuir dependencia a un proveedor concreto.

## Alcance de la reconstrucción

Esta implementación del Laboratorio se desarrolló junto al Observatorio nacional a partir de la edición 4.0 disponible en GitHub. La copia de trabajo anterior de la 5.0 no estuvo disponible para cotejar su código, sus archivos de datos ni sus revisiones. Las cifras de cobertura deben obtenerse de la edición que se esté consultando.
