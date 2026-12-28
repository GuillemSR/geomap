# Comparador nacional en un archivo

Elige dos economías y un año de cierre. La tabla abre España y Portugal con la categoría **En común** y el crecimiento real del PIB. Puedes descargar el resultado en CSV. La ficha de la derecha permite inspeccionar la serie original, recorrer las fechas desde el teclado, consultar fuentes e imprimir la selección.

## Para empezar

1. Guarda y abre `Comparador.html` en un navegador de ordenador con JavaScript. Cuando el visor de una plataforma bloquea código integrado, descarga primero el archivo.
2. Pulsa una categoría de cobertura para ver sus indicadores. Si ya está activa, púlsala de nuevo para reunir todas las categorías. Las cifras de las cinco categorías se recalculan con la búsqueda, el área y la frecuencia.
3. Prueba **Solo España** y busca `IPC290750` para ver el IPC nacional del INE. En la edición `6bc5cbde7e40`, la última observación es noviembre de 2026. Elige un cierre en 2019 y la ficha volverá al dato de diciembre de 2019.
4. Selecciona la fecha con las flechas de la ficha, el gráfico o el control deslizante. **Inicio** y **Fin** permiten saltar a los extremos con el control enfocado. **Último común** vuelve al periodo que figura en la tabla. El gráfico conserva los periodos posteriores que tienen un solo dato.

La consulta se resuelve en el propio documento. Los enlaces a los proveedores y a las copias de origen sí necesitan Internet. No se guarda la selección al cerrar. Recuerda los [límites de uso de las fuentes](../METODO.md) antes de compartir cualquier dato.

## Interpretar los resultados

Se incluyen 1.077.919 observaciones de 370 series con presencia nacional, correspondientes a 230 países y territorios. Las otras 15 series del Observatorio se refieren exclusivamente a territorios subnacionales. Las cifras excluyen agregados, valores vacíos y desgloses geográficos de un mismo país.

A cierre de 2026, España y Portugal tienen 208 series con al menos un periodo común, de las que 202 son anuales, cuatro trimestrales y dos mensuales. Hay otras 158 series con datos solamente de España y cuatro sin observaciones de ninguno de los dos. La cobertura es distinta para cada pareja y fecha elegidas.

La ficha calcula la diferencia entre el territorio principal y la referencia antes de redondear. Cuando las cifras son porcentajes, la resta se expresa en puntos porcentuales. Por ejemplo, el crecimiento real del PIB del Banco Mundial en 2024 fue del 3,46 % en España y el 2,14 % en Portugal. La diferencia es de 1,32 puntos porcentuales. Las series en moneda local o los índices relativos a una base propia omiten la resta. Los resultados con cambios de definición o rupturas deben interpretarse con sus notas.

| Categoría | Qué aparece en la tabla |
|---|---|
| En común | El último periodo de la misma serie con observación para ambos |
| Solo un territorio | El último dato dentro del corte para ese territorio y un hueco para el otro |
| Sin cruce | Dos huecos. Cada territorio aporta datos en fechas disjuntas, disponibles en la ficha |
| Sin dato | Dos huecos. No se encontró un dato para ninguno hasta el cierre elegido |

El año de cierre limita los periodos que se pueden ver. La edición de los datos sigue siendo la misma. Por ejemplo, una revisión publicada en 2025 de los datos de 2019 sigue formando parte del dato de 2019. Según el proveedor, un mismo concepto puede tener varias series. Consulta el código y la definición de cada una. Los gráficos interrumpen el trazado en los huecos y las rupturas declaradas. Los datos en moneda local se mantienen en su propia unidad y se omite el gráfico conjunto cuando ambos países tienen datos. Dos índices con base 100 permiten estudiar las variaciones de cada país respecto a su propia base.

**CSV de selección** contiene una fila por indicador visible, con el periodo elegido por la regla de la tabla. **CSV de la serie** conserva los periodos del par de territorios desde el primer dato hasta el último dentro del corte, incluidos los huecos intermedios. En ambos ficheros, UTF-8 con BOM, separador `;` y coma decimal, se mantienen los valores almacenados, las marcas de calidad, el productor, su edición, la definición y la huella SHA-256 de la tabla completa. Un hueco permanece vacío y un cero se representa con `0`. El redondeo de pantalla puede diferir del CSV.

## Reproducir la entrega

Desde la raíz del proyecto con Node.js 24, las dependencias de desarrollo y la [edición nacional completa activada](../RECUPERACION.md), ejecuta

```sh
node docs/geomap-v6/comparador/generar.mjs
node docs/geomap-v6/comparador/prueba.mjs
```

El primer comando comprueba el manifiesto y la huella de cada tabla leída. Genera `dist-desktop/Comparador.html` con fuentes tipográficas integradas y una política de seguridad que solo permite el script incluido. El segundo requiere Chromium de Playwright o un ejecutable indicado en `CHROMIUM_PATH`. Genera la ficha inicial en `dist-desktop/Comparador.pdf`. Las pruebas comparan las celdas y las marcas con las tablas binarias, verifican las descargas, ejercitan los controles con el navegador desconectado y aplican verificaciones automáticas de accesibilidad en la vista inicial y el diálogo.

## Carpeta de consulta

Con el comparador verificado, el libro de cálculo y la guía de esta misma edición, se puede reunir todo en un archivo para trabajar sin servidor. Requiere el entorno de Python empleado al [preparar el libro](../LIBRO.md) y el mismo navegador de las pruebas.

```sh
npm run data:workbook
npm run build
npm run documents:research
node docs/geomap-v6/comparador/paquete.mjs
node docs/geomap-v6/comparador/prueba-paquete.mjs
```

Al extraer `dist-desktop/GeoMap-consulta.zip`, abre **INICIO.html**. La portada da acceso a los documentos, los inventarios y los siete casos, cada uno en HTML para lectura y JSON para importar en el atlas. Las huellas en `SHA256SUMS.txt` permiten verificar cada archivo de la carpeta. La memoria del Cuaderno del navegador y los apuntes privados quedan fuera de esta entrega.
