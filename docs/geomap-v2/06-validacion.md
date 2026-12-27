# GeoMap · Guion de validación del piloto

Este guion cubre las pruebas con personas y la revisión independiente del [plan](04-plan.md). Las sesiones y la revisión independiente están **pendientes de ejecución**. Las comprobaciones automatizadas y los tiempos medidos están en el [informe del piloto](05-piloto.md).

## Preparación

1. Ejecuta `node iniciar.mjs` en una copia extraída del ZIP. Comprueba que la dirección es `http://127.0.0.1:4173/` y que la edición de fuentes es `6ebcfb533035`. Usa un perfil nuevo de navegador de escritorio para cada participante. Conserva el mismo perfil entre recargas.
2. Anota navegador y versión, tamaño de pantalla, escala y método de entrada. Ofrece teclado, ratón o panel táctil. Mantén las preferencias habituales de ampliación, movimiento y tecnología de apoyo.
3. Explica que se está evaluando la aplicación, pide permiso para tomar tiempos y registra solo observaciones anónimas. Usa textos de prueba para las notas. Si alguien declina, detén la toma de datos. No copies contenidos personales, vínculos de investigación ni capturas con notas.
4. Abre el [mapa mundial sin selección y con las capas apagadas](http://127.0.0.1:4173/?v=6ebcfb533035&vista=%7B%22focus%22%3Anull%2C%22filters%22%3A%7B%22scope%22%3A%22world%22%2C%22layers%22%3A%5B%5D%7D%7D). Comprueba la vista de partida antes de empezar. La ruta apunta al servidor local estándar. Presenta cada tarea por separado y oculta el resto del guion.

## Tareas para leer en voz alta

### A · La costa portuguesa

> Buscas un puerto llamado Sines y una central cercana. Averigua qué año indicarías como inicio de actividad y qué dudas tendrías al citarlo. Guarda en GeoMap lo necesario para que mañana puedas volver a ese punto. Cambia de pantalla, recarga y recupera lo guardado.

### B · El abastecimiento de España

> En 2023, ¿qué parte del gas importado por España corresponde a Argelia? ¿Cómo cambia la respuesta si te centras en el gas licuado? Una persona afirma que todo ese gas entró por Medgaz. Prepara una nota con dos referencias para responderle. Muestra cómo otra persona podría repetir tu comprobación sin leer tu nota privada.

### C · Prueba abierta

> Elige una de estas preguntas. ¿Cómo cambió la cuota de Rusia en las importaciones exteriores de la UE entre 2021 y 2024? ¿Qué cambia al comparar el cobre que se extrae en Chile y Perú con el que se refina? Explica qué muestran los datos y qué conclusión dejarías pendiente.

Después de cada ejercicio pregunta qué parte le dio más confianza, cuál le hizo dudar y cómo comprobaría su respuesta. Si necesita ayuda, apunta el momento y el tipo de pista. Distingue la finalización con ayuda de la autónoma.

## Registro de observación

| Participante | A · s | A · ayuda | A · recupera | B · s | B · ayuda | B · denominador y límite | C · pregunta | Error grave y paso en que aparece |
|---|---:|---|---|---:|---|---|---|---|
| 01 | | | | | | | | |
| 02 | | | | | | | | |
| 03 | | | | | | | | |
| 04 | | | | | | | | |
| 05 | | | | | | | | |

Inicia el cronómetro cuando se haya entendido el enunciado. En A, detén el tiempo al recuperar la ficha con su fuente. En B, cuando se haya justificado el denominador, guardado la nota y demostrado cómo compartir la consulta. Registra el tiempo real aunque exceda el objetivo. Si la persona abandona, deja la tarea como incompleta.

El [criterio de avance](04-plan.md) es cuatro de cinco participantes de forma autónoma en A en tres minutos y en B en ocho minutos. La muestra sirve para detectar problemas. Una conclusión errónea grave inducida por el producto, una pérdida de notas o la inclusión involuntaria de notas en un enlace requieren corregir el problema y repetir la prueba afectada. La tarea C permite observar la exploración libre.

## Hoja de cotejo para quien revisa los datos

Usa una segunda copia limpia y comprueba el identificador de edición antes de contrastar los resultados. Registra primero tu cálculo a partir de las fuentes mostradas en la ficha. Después abre la misma vista con el enlace, descarga el CSV y revisa el resultado junto con la unidad y el periodo. La edición y la [procedencia](../../data-pipeline/README.md) son parte del resultado.

| Caso | Comprobación esperada | Fallo que debe detectarse |
|---|---|---|
| Sines | `WRI1023227` corresponde a una central de 1.296 MW históricos. WRI recoge 1986 y PyPSA 1985. PyPSA recoge salida en 2021. | Sumar las dos fuentes como dos centrales o presentar la cercanía al puerto como prueba de suministro. |
| Argelia → España | Eurostat anual de 2023 da 10.340,177 / 35.261,253 en millones de m³. La cuota es 29,32 %. La serie mensual de GNL suma 1.983,733 / 24.647,517, un 8,05 %. | Sumar gas natural y GNL, usar el total anual de todo el gas como denominador del GNL o identificar importaciones con tránsito por tubería. |
| Rusia → UE | Con miembros fijos y solo operaciones exteriores, 44,05 % en 2021 y 13,62 % en 2024. Diferencia de −30,44 puntos con la precisión original. | Restar valores redondeados o conservar operaciones entre miembros en uno de los años. |
| Reino Unido | El grupo histórico excluye al socio en 2019. En 2020 es externo. La variación se omite. | Interpretar la exclusión como cuota cero o fabricar una diferencia. |
| Cobre | USGS 2026, estimación de 2025 en miles de toneladas. En Chile y Perú la extracción es de 5.300 y 2.700. El refino es de 1.700 y 340. | Confundir toneladas con miles de toneladas o convertir las cifras nacionales en localizaciones mineras. |

Para la prueba de discrepancia, facilita al revisor una copia de trabajo del CSV sin la hoja de soluciones. En una segunda copia marcada como ejercicio, intercambia los denominadores anual y de GNL. Pide que localice el error y justifique la corrección. Conserva intactos el ZIP, el CSV original y las ediciones del catálogo. No distribuyas la copia de ejercicio como resultado de GeoMap.

## Comprobaciones de escritorio

- Repite A y B con el teclado y el lector de pantalla habitual. Comprueba el nombre de cada control, el anuncio del resultado, los cambios de foco, el regreso al cerrar diálogos y la tabla equivalente al mapa. Registra qué información solo se obtiene con un puntero.
- Prueba la ampliación del navegador al 100 %, 125 % y 200 % sobre una pantalla de 1280 × 720 o mayor. Comprueba fichas, paneles, métricas y exportación. Cambia el tamaño con un separador y restaura la distribución con Intro.
- Abre la misma ficha en dos pestañas del mismo origen. Guarda una nota distinta desde cada una y conserva una copia al recibir el aviso. Elimina una vista, guarda una tercera desde la otra pestaña y pulsa **Deshacer**. Verifica las tres después de recargar.
- Repite el [protocolo de rendimiento](evidencia/README.md) en el equipo de referencia. Separa la percepción de fluidez, los repintados de la capa de símbolos y los fotogramas mostrados por la GPU.
- Revisa las condiciones de uso y la atribución de cada fuente antes de autorizar una publicación. Esta prueba evalúa la versión local.
