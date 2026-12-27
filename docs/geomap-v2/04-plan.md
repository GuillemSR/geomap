# GeoMap · Plan de reconstrucción para ordenador

**Objetivo** · Una persona puede investigar un recurso y dos territorios, distinguir activos de intercambios, comprobar las fuentes y reabrir la conclusión con los mismos datos.

**Recomendación ejecutiva** · Aprobar primero un piloto acotado de **4–6 semanas**. Presupuestar la siguiente decisión al demostrarlo. Una primera versión de investigación requiere unas **14–20 semanas acumuladas**, con hipótesis de dos perfiles técnicos a jornada completa y apoyo parcial de diseño e investigación de datos. Son estimaciones de alcance, sin fechas de inicio comprometidas ni esperas de licencias. Un único perfil técnico a tiempo completo debería planificar del orden de **26–38 semanas** para un alcance equivalente y apoyo de revisión. Reestimar al acabar el piloto.

## 1. Qué se entrega y en qué orden

| Fase | Duración | Responsable principal | Depende de | Entregable y condición de salida |
|---|---:|---|---|---|
| A · Alcance y fuentes | 1 semana | Producto + datos | Diagnóstico | Tres preguntas, glosario, derechos y muestra. El núcleo tiene un camino publicable y existen dos proveedores candidatos para comercio. |
| B · Sines, de principio a fin | 3–5 semanas | Interfaz + datos | A | Buscar con las capas apagadas, abrir puerto y central, contrastar fechas, guardar una vista y reabrirla. Superar la prueba de uso antes de escalar. |
| C · Comparación y comercio | 4–5 semanas | Datos + interfaz | B y un extracto autorizado | Comparar España y Portugal. Resolver la relación Argelia–España por mercancía y ejercicio, con denominador verificable, y ver la infraestructura por separado. |
| D · Cobre y cuaderno | 3–5 semanas | Producto + ambos perfiles | Consulta común y procedencia de C | Comparar Chile y Perú con agregados autorizados. Añadir roles de instalaciones solo si están autorizados. Exportar investigación, citas y límites. |
| E · Calidad y transición | 3–4 semanas | Ambos perfiles + revisión independiente | B, C y D | Dos ediciones reconstruibles, pruebas de escritorio y accesibilidad, revisión de permisos, restauración ensayada y decisión de sustituir la interfaz anterior. |

La suma de fases A–E da 14–20 semanas con los perfiles trabajando juntos en cada fase. No incluye una cobertura exhaustiva de todos los países. El objetivo inicial es un fondo mundial y tres investigaciones completas con cobertura declarada. Se mantiene una vía alternativa si faltan licencias. Si no se acredita al menos una relación comercial real, se entrega únicamente la beta de exploración y se reprograma la publicación geopolítica.

## 2. Primeros diez días laborables

| Día | Datos y fuentes | Producto, diseño y desarrollo | Evidencia al cerrar el día |
|---:|---|---|---|
| 1 | Congelar versiones, reproducir [mediciones](evidencia/README.md) y registrar derechos. | Definir tres preguntas y observar cómo las resuelve hoy una persona. | Línea base y lista de afirmaciones permitidas. |
| 2 | Revisar WRI y PyPSA, detectar filas compartidas y discrepancias. | Probar las tres direcciones visuales en tareas. Elegir una jerarquía base y un sistema de color. | Ficha de decisión y guion de Sines. |
| 3 | Verificar puerto, central y definiciones de fecha con terceros. Solicitar o confirmar acceso a comercio por canal autorizado. | Especificar búsqueda global, inspector, estados de error y navegación por teclado. | Contratos de entidad, consulta y evidencia. |
| 4 | Comprobar la muestra comercial con los mismos filtros para socio y mundo. Documentar la alternativa Eurostat. | Medir MapLibre con fondo local, grupos y selección. Revisar 1280 × 720 y 1440 × 1024. | Decisión sobre fuentes, proveedor de base y riesgos. |
| 5 | Cerrar lista de columnas permitidas y prohibidas. | Revisar qué prueba evitaría cada error diagnosticado. Acordar qué queda fuera. | Decisión de paso de A a B. |
| 6 | Preparar importaciones reproducibles y manifiesto de edición. | Crear aplicación TypeScript aislada de la anterior, con formato, tipos, pruebas y compilación en CI. | Una instalación limpia compila sin secretos. |
| 7 | Normalizar IDs de fuente, alias, país y periodo. | Crear espacio de trabajo, búsqueda y primer recorrido solo con teclado. | «Sines» brinda resultados aunque no haya capas activas. |
| 8 | Enlazar la central por identificador. Etiquetar dudas sin forzar una respuesta. | Conectar selección de mapa, tabla y ficha. | El puerto y la central se pueden distinguir. |
| 9 | Ensayar interrupción de una fuente y retorno a edición previa. | Implementar ficha de evidencia y estado de mapa degradado. | Se puede consultar la tabla sin CARTO. |
| 10 | Reconstruir en limpio y revisar permisos de salida. | Demostrar una primera investigación y medir fallos. | Lista de trabajo restante de B y estimación revisada. |

Si no llega una autorización, avanzar con un caso de prueba sintético identificado y separado. No aprobar con datos inventados la tarea real de investigación. El décimo día es una demostración interna, no el cierre garantizado del piloto.

## 3. Lista de trabajo y pruebas de aceptación

### A y B · Lo que debe funcionar antes de añadir más capas

| ID | Entrega | Criterio comprobable |
|---|---|---|
| D01 | Catálogo de ediciones y derechos | La compilación de datos rechaza cualquier activo público sin licencia o autorización registrada. Una capa restringida ausente no impide publicar otras válidas. |
| D02 | Identidad, fechas, métodos y procedencia | Un puerto y una central con el mismo topónimo producen dos fichas. La referencia WRI compartida con PyPSA no duplica los MW. Ambas fechas de inicio se explican con sus campos. |
| D03 | Resolución geográfica y revisión | Sines y Lisboa en Portugal, Barcelona y Bilbao en España. Un punto costero sin evidencia permanece «por revisar». La corrección deja rastro. |
| U01 | Buscador global | Una coincidencia exacta de «Sines» se sitúa por encima de textos como «Business». Distingue lugar, puerto y central. Al abrir un resultado se activa lo necesario y se enfoca la ficha. |
| U02 | Selección y filtros compartidos | Al cambiar de Europa a Países se recalculan ámbitos. Se distinguen «todos», «ninguno» y «sin dato». La selección fuera de filtro se marca o cierra. El contador, tabla, gráfico y exportación concuerdan. |
| U03 | Mapa y tabla equivalentes | La consulta principal se completa sin WebGL. Un grupo de 5 y otro de 29 permiten ver los elementos o ampliar. Los puntos coincidentes siguen siendo seleccionables. |
| U04 | Guardar y restaurar | Tras recargar, se conserva la escena con su edición, consulta y cámara. Una edición distinta no sustituye la original sin avisar. El historial de navegación vuelve a la vista anterior. |
| Q01 | Regresiones del inventario de referencia | Para WRI 1.3.0, inicio 2019 devuelve 585 filas con fecha y 17.489 sin año aparte. Se puede seleccionar 22.500 MW. La prueba de redes identifica 56 líneas y 112 extremos. Recuentos ligados a esta edición, nunca fijados en la interfaz. |

### C y D · Lo que convierte el atlas en herramienta de investigación

| ID | Entrega | Criterio comprobable |
|---|---|---|
| D04 | Importaciones por declarante, socio, producto y periodo | Una muestra autorizada y conciliada con el original. Revisiones de clasificación, centinelas, duplicados y supresión dan resultados explícitos. Se registra la cobertura. |
| D05 | Bloques y territorio comercial | Probar ingreso o salida de un miembro con fechas efectivas. Un agregado externo excluye intercambios internos. El total mundial no entra como un socio adicional. |
| D06 | Gas, redes y series por punto | Separar gas gaseoso y GNL. Distinguir valor, volumen, capacidad y flujo. La vista incluye una ruta documentada o un esquema rotulado. Sin medición verificada no se dibuja movimiento. |
| D07 | Minería por etapas | Comparar producción de cobre en Chile y Perú con una fuente autorizada. En pruebas internas de ICMM, el filtro «incluye mina» devuelve 86 y 31 frente a 95 y 32 registros de cobre principal. Si no hay derechos, omitir esos puntos del producto. |
| U05 | Comparación territorial y temporal | Fechas y unidades idénticas o advertencia de incompatibilidad. Figura con ejes comunes, cifras legibles y tabla equivalente. El filtro por zona visible requiere activación expresa. |
| U06 | Evidencia y metodología | Desde cada indicador se abre el cálculo y la cita en dos acciones. La [prueba de cuotas](03-fuentes.md) da 30 %, y un total cero produce «No calculable». Un cambio de método rompe la serie. |
| U07 | Cuaderno y exportación | Guardar tres escenas, añadir salvedades, reordenarlas con teclado y exportar un informe legible. Verificar atribución, edición y filtros en exportaciones. Ninguna nota privada aparece en enlaces públicos. |
| Q02 | Revisión de resultados | Una segunda persona reproduce los tres hallazgos desde sus referencias, detecta una discrepancia implantada en pruebas y explica por qué proximidad, comercio y flujo son cosas diferentes. |

## 4. Criterios para abrir al público

Estas son metas propuestas, no resultados medidos en la aplicación actual. Para evitar optimizar solo para el equipo del desarrollador, usar un portátil de referencia con 4 núcleos lógicos disponibles, 8 GB de RAM y GPU integrada. Registrar modelo y navegador. Probar Chrome/Edge y Firefox. Incluir Safari en macOS antes de anunciar su compatibilidad.

| Dimensión | Presupuesto o prueba | Cómo comprobarlo |
|---|---|---|
| Primera interacción | Búsqueda y resumen útiles en ≤ 2,5 s en p75. Mapa local operativo en ≤ 4 s en p75. | 30 aperturas en frío por configuración, 20 Mbit/s de bajada y 60 ms de latencia. Medir fondo y aplicación por separado. Sin descargas de todas las capas inactivas. |
| Consulta | Resultados de búsqueda en ≤ 120 ms p95, filtro y recuento en ≤ 200 ms p95. | 100 interacciones sobre la edición local y una muestra de estrés de 100.000 registros. Medir desde la acción hasta el cambio visible. |
| Renderizado | ≥ 45 imágenes/s de mediana durante desplazamiento en la máquina objetivo. Sin crecimiento sostenido de memoria en diez ciclos. | Repetir un recorrido de 30 s, altas y bajas de capas y selección. Medir hardware real. No usar el renderizado por software de la nube para certificarlo. |
| Escritorio | Sin recortes de acciones esenciales en 1280 × 720, 1440 × 900, 1920 × 1080 y 2560 × 1440. | Capturas comparadas al 100 %, 125 % y 200 % de zoom. Recorrer con teclado, ratón y trackpad. |
| Accesibilidad | Objetivo WCAG 2.2 AA. Contraste de texto normal ≥ 4,5:1 y controles ≥ 3:1. | Pruebas automáticas y manuales, lector de pantalla, foco visible, teclado y movimiento reducido. No depender solo de color, hover o canvas. |
| Corrección | Cero discrepancias silenciosas en casos de referencia. Toda cifra publicable tiene periodo, unidad y origen. | Vitest para semántica y contrato, pytest para ingestión, Playwright para las tres sesiones y revisión independiente de muestras. |
| Resiliencia | Un fallo de base conserva tabla, fuentes y trabajo local. Una actualización errónea deja operativa la edición anterior. | Simular 403, 404, espera agotada, descargas parciales, WebGL perdido y versión incompatible. Verificar restauración y al menos dos ediciones consecutivas. |
| Protección | Ningún archivo prohibido en el artefacto final. | Lista de publicación permitida, texto escapado, validación de enlaces, neutralización de fórmulas CSV, sin claves de proveedor en cliente y sin registrar búsquedas o notas privadas. |

### Prueba con personas

Reclutar cinco participantes con interés en energía, materias primas o relaciones internacionales. Registrar errores y tiempo con autorización, sin copiar sus notas. Dos tandas cortas son preferibles a una revisión final.

- **Piloto.** Sin instrucciones, encontrar el puerto y la central de Sines, justificar una fecha y recuperar la vista guardada. Objetivo de avance de cuatro de cinco en tres minutos, con ninguna conclusión grave provocada por la interfaz.
- **Beta.** Identificar el denominador de una cuota, distinguir gas natural gaseoso y licuado, explicar qué falta para demostrar tránsito por un gasoducto y elaborar una nota con dos referencias. Meta de cuatro de cinco en ocho minutos. Si alguien atribuye erróneamente flujo o control a partir de la presentación, revisar y repetir esa prueba.
- **Seguimiento.** Medir la proporción de investigaciones que otra persona logra reproducir con la misma edición. Los cinco participantes sirven para detectar problemas, sin extrapolar tasas a toda la población.

## 5. Migración, coste y riesgos

1. **Conservar la referencia.** Mantener accesible para el equipo la revisión `4ac14e6` y los ejemplos medidos. Registrar la procedencia de los datos. No copiar automáticamente `public/data/raw` a la siguiente distribución.
2. **Trabajar en paralelo.** Cuando se autorice la implementación, separar `apps/atlas`, `data-pipeline`, `contracts` y `fixtures` dentro del mismo repositorio si se mantiene la estructura actual. La primera entrega debe recorrer todas esas piezas con un solo caso. Evitar una plataforma de servicios anticipada.
3. **Comparar semanalmente.** Ejecutar consultas comunes en ambas versiones. Documentar diferencias intencionales de recuento por correcciones, fechas y duplicados. Conservar los identificadores antiguos como alias cuando sea lícito.
4. **Cambiar gradualmente.** Beta privada sobre ediciones fijas. Publicar por separado artefactos de interfaz y manifiestos de datos compatibles. Reversión con la pareja previa y prueba posterior de Sines. Una edición retirada por derechos no es una opción de reversión.
5. **Retirar el visor anterior** solo cuando haya dos actualizaciones satisfactorias, informe de licencias, exportaciones revisadas y recuperación ensayada. Archivar las referencias permitidas y retirar datos que no deban seguir sirviéndose.

**Presupuesto.** En el escenario de dos perfiles, 28–40 semanas-persona técnicas. Añadir diseño, validación de datos, traducción si procede, licencias y revisión jurídica según destino. Estimar infraestructura con sesiones × bytes medios por sesión, almacenamiento de ediciones y peticiones de teselas. Por ejemplo, 10.000 sesiones de 10 MB transferidos equivalen a unos 100 GB de salida decimal. Es una hipótesis para pedir precios, no un coste medido. No contratar flujos AIS comerciales ni infraestructura dedicada antes de conocer su valor.

| Riesgo | Respuesta y decisión |
|---|---|
| Sin permiso para minería o códigos | Congelar la distribución afectada. Probar agregados nacionales o códigos propios respaldados por referencias permitidas. |
| Sin acceso a Comtrade | Ensayar estadísticas oficiales europeas con el mismo grano. Si no se alcanza comparabilidad, aplazar el indicador y mantener explícito el hueco. |
| Confundir número de registros con peso económico | Presentar cobertura y rol. Para producción exigir toneladas y periodo, para energía MW o GWh según pregunta. |
| Crecimiento de costes de mapa y consultas | Limitar ámbito, servir teselas propias y medir. Introducir PostGIS solo al superar los umbrales descritos en la propuesta o por acceso restringido autorizado. |
| El calendario se alarga | Recortar segunda cámara, exportación gráfica avanzada y personalización. Mantener citas, integridad, teclado, recuperación y un caso completo de comercio. |

## 6. Después de la primera versión

Por orden de aprendizaje · series y diferencias entre ediciones, bloques históricos ampliados, portafolios de países y cadenas de valor, propiedad documentada y expedientes compartidos. Cada ampliación debe responder una pregunta nueva con evidencia. Dejar para una decisión posterior datos en directo, seguimiento de buques, escenarios predictivos, instalación nativa e IA. La versión móvil está fuera de alcance.

**Primera tarea al iniciar el desarrollo.** Reproducir la referencia de Sines en limpio, demostrar el enlace de identidades y presentar la ficha con dos definiciones de fecha. Si no se puede entender y verificar esa ficha, ampliar el catálogo solo multiplicará la incertidumbre.

[Análisis](01-analisis.md) · [Diseño y arquitectura](02-propuesta.md) · [Fuentes y método](03-fuentes.md)

