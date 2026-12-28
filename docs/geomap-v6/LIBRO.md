# Libro de datos del Observatorio

El archivo `GeoMap-datos.xlsx` permite filtrar las cifras fuera de la aplicación. Incluye una comparación internacional editable y diez hojas de datos, orientación y fuentes. Los valores se leen de la edición activa. El libro funciona sin macros ni conexiones a tablas externas.

## Comparar sin mezclar periodos

1. Abre **Comparar** y pulsa las celdas doradas. En C5 se elige un año entre 1990 y 2025. En D5 y E5 se eligen el territorio principal y su referencia.
2. Lee el recuento de filas con cifras en los dos territorios. España y Portugal tienen doce de doce en 2022. Para Japón y Chile en 2024 hay nueve. En ese caso quedan vacías la recaudación tributaria, la esperanza de vida y la dependencia energética.
3. Pulsa el título de un indicador para consultar su definición, el productor, la edición de la fuente y el número de territorios con datos. Un enlace al proveedor necesita conexión.

La columna de diferencia calcula **A menos B** en el ejercicio elegido. Los porcentajes se restan en puntos porcentuales. La población y otras magnitudes conservan su unidad. Las fórmulas operan con la precisión de origen. Puede haber diferencias de redondeo respecto de restar dos cifras visibles. Si falta un dato, la comparación permanece vacía. Con un valor de cero la resta es válida.

Al cambiar la selección, la hoja localiza la fila del país y el año en **Anual** y comprueba la ausencia de cada dato antes de utilizarlo. Una vista previa de archivos sin motor de cálculo muestra el ejemplo inicial. Abre el libro en un editor de escritorio con cálculo automático para modificarlo.

## Qué contiene cada hoja

| Hoja | Uso en la edición `6bc5cbde7e40` |
|---|---|
| Comparar | Doce series anuales, una por área, para dos economías |
| Cobertura | Índice y recuentos nacionales y mundiales |
| España | Última observación de 366 indicadores nacionales, con su cambio anual cuando es calculable |
| Histórico ES | 27.455 observaciones españolas con periodo, unidad y estado |
| Países | Cobertura por frecuencia y área para 230 países y territorios |
| Internacional | 36.215 últimos valores de países y agregados, con su periodo efectivo |
| Territorios | 37.304 últimos valores subnacionales con su clave geográfica |
| Municipios | 8.135 filas con código INE, provincia, autonomía y parejas de valor y periodo. Incluye cuatro indicadores específicos de Cataluña |
| Diccionario | Las 385 series con definición, unidad, proveedor, código y alcance |
| Anual | 8.280 combinaciones de país y año que alimentan **Comparar**. Se conservan las celdas sin dato |
| Fuentes | Créditos, copias utilizadas y huellas SHA-256. Una misma entrada puede contribuir a varias tablas |

Estas hojas ofrecen lecturas complementarias. Una observación española puede aparecer a la vez en **España**, **Histórico ES** e **Internacional**. Para contar datos consulta **Cobertura**. El total de 1.621.291 corresponde al Observatorio completo. Para las series históricas de otros territorios, las pirámides de edad, la cartografía o la matriz de comercio utiliza la aplicación.

Los filtros se aplican desde las cabeceras. Los nombres de los municipios homónimos se interpretan con la provincia y el código INE. La impresión predeterminada incluye las dos primeras hojas y una muestra de cada tabla extensa. Para imprimir un resultado diferente, selecciona el intervalo después de filtrar.

## Generar y comprobar el libro

Con el Observatorio activo, en un entorno de Python 3.12 con las dependencias opcionales del libro, ejecuta desde la raíz del proyecto

```sh
python3 -m pip install XlsxWriter==3.2.9 python-calamine==0.11.0
npm run data:workbook
```

El programa comprueba los identificadores y las huellas antes de generar `dist-desktop/GeoMap-datos.xlsx`. Después, un segundo lector contrasta las celdas con la edición activa. Para repetir solo el contraste utiliza `python3 data-pipeline/observatory/check_workbook.py`. Tras generar también el paquete de escritorio, `npm run backup:research -- --workbook` incluye el libro verificado en el respaldo local.

Consulta [Método](METODO.md) para interpretar niveles y cambios. Se mantienen los créditos y las condiciones de cada proveedor. El material se ha preparado para investigación local no comercial.
