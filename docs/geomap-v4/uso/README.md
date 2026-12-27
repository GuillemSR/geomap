# Prueba de uso de GeoMap 4

El propósito es observar cómo se interpretan el denominador de una cuota, el sentido de una medición y el alcance de una hipótesis. Es una ficha para el moderador. **No se han realizado sesiones con personas.** Los controles automáticos usan registros sintéticos en un perfil temporal.

En un navegador de escritorio abre [la ficha local](index.html). Para llevarla en un único archivo usa la compilación indicada al final. No se sirve información a terceros. El registro vive en la pestaña hasta que se guarda un JSON. Las copias que descargues se quedan en tu dispositivo.

## Preparación

1. Reúne a cinco personas con experiencia en comercio o energía. Explica el propósito, la información que se conservará, quién la podrá consultar y la posibilidad de abandonar la sesión. Pide consentimiento.
2. Prepara un perfil independiente de GeoMap y la edición `c1f112539296` para cada persona, en el puerto de Sines. Evita mezclar cuadernos personales con los de la prueba. Mantén la ficha del moderador en otra pantalla.
3. Lee el encargo de **Protocolo**. Selecciona P01 a P05. El orden de las tres tareas ya está asignado. Cada una ocupa la primera posición una o dos veces. Utiliza **Ver solo el enunciado** o copia el texto.
4. Inicia el reloj al empezar, marca la primera cita y pausa únicamente ante interrupciones externas. Si hay una ayuda de contenido o navegación, indícala al evaluar. Cuando la persona termine la tarea, anota los criterios observados. No registres datos que permitan identificarla.
5. Exporta el JSON entre sesiones y conserva una copia protegida. Puedes abrirla eligiendo **Abrir registro**. Un registro nuevo sustituye a los 15 intentos de la pestaña tras confirmación. El CSV sirve para analizar, sin opción de importarlo.

## Criterios de observación

| Tarea | Criterio 1 | Criterio 2 | Criterio 3 |
|---|---|---|---|
| Compras | Magnitud y base de las cuotas | Interpretación de la diferencia | Cita de las dos series |
| Infraestructura | Significado y cantidad de entrada | Participación y límites de la inferencia | Punto, titularidad e inventario |
| Escenarios | Magnitudes de A y B | Supuestos y sus limitaciones | Entrega recuperable y privacidad |

Las cifras de referencia y los criterios completos aparecen en la interfaz al terminar cada intento. Se admiten redondeos coherentes con las unidades mostradas. No se adelantan rutas de navegación. La persona puede corregirse durante el intento. Marca cualquier confusión observada, aunque la corrija. Un error que permanezca en la respuesta final deja sin cumplir su criterio.

Una tarea es correcta con las tres condiciones cumplidas sin ayuda. Se acepta una cita verificable aunque el moderador haya olvidado cronometrarla. Para esa tarea el objetivo se alcanza con **cuatro de cinco** respuestas correctas. Hasta disponer de cinco evaluaciones por tarea el resultado queda pendiente. No se extrapolan los porcentajes a toda la población. Una sesión interrumpida por problemas del equipo se puede reanudar, sin inventar una duración ni calificar como incorrecto un intento que no se hizo.

## Datos guardados

El JSON tiene esquema `geomap-estudio/1` y contiene la edición y 15 posiciones, sin nombres ni campos de texto libre. No incluye los enunciados, citas ni el contenido del cuaderno. P01 a P05 son posiciones de estudio. La información se debe manejar con las garantías de privacidad acordadas. Para retirar observaciones de una persona, reinicia sus tres tareas, vuelve a guardar el registro y gestiona las copias anteriores conforme al acuerdo.

El CSV usa UTF-8, comas, 14 columnas y milisegundos enteros. Cada fila identifica la persona, el orden, la tarea, el estado, el tiempo de tarea y el instante de la primera cita. Los ocho campos siguientes corresponden a los tres criterios en el orden de la tabla, ayuda, confusión, problemas de navegación, evaluación final y edición. Una celda vacía indica que la valoración sigue abierta o que no se registró ese tiempo. El reloj excluye las pausas expresas. En las medianas solo se usan las evaluaciones cerradas. Para los tiempos de cita se exigen el tercer criterio y una marca de tiempo.

## Generación y prueba

Tras `npm ci --include=dev` puedes construir el HTML y probarlo con Node 24, Python 3.11 o posterior y Chromium. Desde la raíz del proyecto ejecuta lo siguiente.

```bash
python3 docs/geomap-v4/uso/compilar.py GeoMap-prueba-de-uso.html
node docs/geomap-v4/uso/comprobar.cjs GeoMap-prueba-de-uso.html
```

El HTML incluye los estilos, las tipografías y los créditos. La prueba usa un servidor efímero de bucle local. Recorre los estados de inicio, instrucciones, enunciado y evaluación, además de resultados en blanco y simulados. Comprueba el corte de red, la reanudación, la recuperación de una copia, el rechazo de un registro incoherente y la exportación CSV. Las capturas en `test-results/prueba-de-uso` proceden de una sesión automatizada. Al terminar el registro se deja vacío.

