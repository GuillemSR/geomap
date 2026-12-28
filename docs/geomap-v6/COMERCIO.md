# Comercio mundial a seis dígitos

## Qué cubre

GeoMap incluye 33.900.195 registros anuales por producto, origen y destino, valorados en dólares estadounidenses corrientes. Un registro agregado puede resumir muchas operaciones reales. No representa una factura ni un envío individual. Los tres ejercicios siguen la nomenclatura HS22. El año 2024 es provisional.

| Año | Flujos entre mercados con valor publicado, todas las mercancías | Valor en USD |
| --- | ---: | ---: |
| 2022 | 27.594 | 24.238.481.089.816 |
| 2023 | 30.121 | 22.954.965.564.348 |
| 2024 | 28.909 | 22.944.492.970.774 |

Los datos proceden del [CEPII, BACI V202601](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37), actualización del 30 de enero de 2026, licencia abierta Etalab 2.0. Véase Gaulier y Zignago (2010), CEPII WP 2010-23. GeoMap procesa la [copia fijada de Supply Chain Nexus](https://github.com/JerfiW/Supply-Chain-Nexus/tree/bb794a761808d6658dbe725648f6c22d48e94e5f/frontend/public/data) y contrasta sus agregados con los publicados en el atlas de origen.

- El índice contiene 5.609 posiciones. Tres carecen de operaciones en los tres años, 710820, 711890 y 999999. Quedan 5.606 códigos consultables en 1.228 partidas de cuatro dígitos y 96 capítulos.
- Las descripciones en inglés corresponden a BACI. Los títulos de capítulos y partidas son nombres breves en español preparados para esta edición. Las pistas de búsqueda incorporan términos de la séptima enmienda del Sistema Armonizado, a partir de la [LIGIE mexicana](https://www.snice.gob.mx/) y su [transcripción versionada](https://github.com/Leg-ship-it/clasificador-tigie/blob/021e784463474fe4db95f700b8e56536bdbfe63a/data/raw/LIGIE_texto_extraido.txt). Los textos abreviados requieren leer la definición y el código a seis dígitos. No se asignan tarifas ni fracciones aduaneras nacionales.
- Se distinguen 227 mercados. La UE-27 fija es un punto de vista adicional que agrupa a sus miembros y excluye el comercio interno. S19 es el agregado geográfico asiático sin especificar. Los antiguos códigos históricos HS92 mantienen su consulta separada en Relaciones.
- La ausencia de una fila queda como «Sin dato». Un valor monetario depende tanto de precios como de cantidades. El origen estadístico y el destino comercial no identifican una ruta, una instalación, un buque o el consumo final.

## Cómo se calculan las medidas

**Peso en el mercado.** Importe de la subpartida dividido por la suma de las importaciones o exportaciones de todas las mercancías del territorio y año. Filtrar productos mantiene el denominador original.

**Líder.** Socio con el mayor valor publicado para el producto y sentido elegidos. En caso de empate, la tabla utiliza el orden de los identificadores del fichero de referencia. La cuota del líder es el importe con ese socio dividido por el total del producto. La vista bilateral permite comprobar el reparto completo.

**Concentración.** El índice Herfindahl-Hirschman (HHI) suma los cuadrados de las cuotas de todos los socios y multiplica por 10.000. El perfil lo redondea al entero más próximo. Se deja en blanco si el mercado o la distribución incluye S19. Un único registro con ese agregado tampoco acredita un único país de suministro. La concentración de valor declarado es un indicio que conviene contrastar con volúmenes, existencias, sustituibilidad y propiedad.

**Cambio anual.** Compara únicamente el mismo código, mercado y sentido en años consecutivos con datos. Un hueco, incluido el año anterior a 2022, deja la tasa sin calcular.

## Reproducir y auditar

Ejecuta `npm run data:observatory` y después `npm run data:observatory -- --check`. El argumento opcional `--national-only` reconstruye el primer corte del Observatorio sin la ampliación comercial. Las entradas incluyen URL con revisión fija, tamaño y SHA-256 en [inputs.lock.json](../../data-pipeline/observatory/inputs.lock.json). Los datos nacionales y el desglose HS22 se generan localmente. La edición de investigación conserva los créditos y limitaciones de cada proveedor.

El importador verifica la huella del índice, el diccionario y las 1.228 partidas. Rechaza duplicados por socio y producto, bucles, importes no positivos y códigos ajenos al índice. Reconcilia los dólares por pareja y año, y vuelve a cotejar las cien selecciones históricas fila a fila. La verificación posterior reconstruye las sumas por subpartida y año de ambos sentidos, los totales de cada mercado y la consolidación europea. El lector comprueba la huella de cada tabla al cargarla con Web Crypto y vuelve a sumar el desglose seleccionado.

Los paquetes `ob-hs-p-XXXX` conservan la disposición de la fuente por partida, con origen, destino y seis planos de bytes de importe entero en orden de menor a mayor peso. Los perfiles `ob-hs-m-XXX` tienen 16 planos. Cada posición sigue el orden lexicográfico del código de seis cifras, el año y el sentido, primero compras y después ventas. Los planos 0–5 recogen el total, el 6 el principal socio, del 7 al 12 su importe, el 13 el número de socios y 14–15 el HHI. Cero socios marca la falta de operación, 255 la falta de líder y 65.535 la falta de HHI. Los importes se reconstruyen en JavaScript sin operaciones binarias de 32 bits.
