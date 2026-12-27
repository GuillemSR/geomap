# GeoMap · Estudio y plan de reconstrucción

Propuesta del 26 de diciembre de 2026 sobre la revisión `4ac14e6` de `GuillemSR/geomap`. El objetivo acordado es investigar recursos, energía, infraestructuras y relaciones geopolíticas desde un ordenador. Los documentos 01 a 04 recogen el diagnóstico y la propuesta inicial. El [estado del piloto](05-piloto.md) describe la aplicación que ya puedes ejecutar, la cobertura de los datos y las pruebas. El visor previo permanece disponible con `npm run dev:legacy`.

## Decisión propuesta

Reconstruir el modelo de evidencia, las consultas y la interfaz de escritorio. Mantener React, Vite y MapLibre con integración tipada. Preparar las ediciones con Python y DuckDB. Empezar por una investigación de Sines en 4–6 semanas antes de ampliar a gas entre Argelia y España y cobre en Chile y Perú. El plan completo se estima en 14–20 semanas con dos perfiles técnicos y apoyo de diseño y datos. El acceso a los datos y sus permisos condicionan la publicación.

| Lectura | Para qué sirve |
|---|---|
| [01 · Análisis del proyecto](01-analisis.md) | Entender el objetivo, los problemas observados, qué conservar y por qué reconstruir. |
| [02 · Producto, escritorio y arquitectura](02-propuesta.md) | Definir la sesión de investigación, los modos, el modelo de datos y la elección de tecnología. |
| [03 · Fuentes, comprobaciones y política de publicación](03-fuentes.md) | Diferenciar material verificado y proveedores candidatos. Reproducir la lógica de los tres casos. |
| [04 · Plan de ejecución](04-plan.md) | Organizar fases, diez primeros días, entregas, aceptación, transición y límites de alcance. |
| [05 · Estado del piloto](05-piloto.md) | Recorrer la implementación y comprobar qué partes del plan se han podido verificar. |
| [06 · Guion de validación](06-validacion.md) | Preparar sesiones de escritorio, revisión independiente y cotejo de fuentes. |
| [Método de medición](evidencia/README.md) y [resultados](evidencia/medidas.json) | Repetir las mediciones y distinguir las capturas reales de los bocetos. |

Los bocetos de escritorio son conceptos de diseño. Su geografía y sus símbolos no constituyen una fuente. Las medidas del visor emplean los archivos de la revisión citada. El proxy impidió verificar el estilo de CARTO y obtener un extracto de UN Comtrade. Se documentan el fondo de prueba y la consulta pendiente.

## Créditos

- **Global Power Plant Database v1.3.0.** © 2018–2021 World Resources Institute y colaboradores. Global Energy Observatory, Google, KTH Royal Institute of Technology in Stockholm, Enipedia, World Resources Institute. [Fuente y metodología](https://github.com/wri/global-power-plant-database) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se han seleccionado, agrupado y visualizado datos históricos.
- **powerplantmatching.** Colaboradores de [PyPSA](https://github.com/PyPSA/powerplantmatching/tree/4832b83fb64b91c29b1ff179c8e6302666721e55). Datos de salida predeterminados bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se han calculado recuentos y contrastado el registro de Sines.
- **Natural Earth.** [Vectores](https://github.com/nvkelso/natural-earth-vector) de dominio público usados en pruebas, contrastes y cubierta del informe. **UNECE UN/LOCODE 2025-1** consultado mediante [copia etiquetada](https://github.com/datasets/un-locode/tree/2025-1) para contrastes. **ICMM** según metadatos de la copia local. No se incluyen tablas externas ni inventarios completos en la documentación.
