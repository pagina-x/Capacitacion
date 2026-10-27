# Auditoría del curso Control de Accesos — Walmart

## Hallazgo corregido

El resultado guardaba la calificación y las respuestas incorrectas, pero no el conjunto completo de diez respuestas. Se agregó `respuestas_completas` (JSON nullable) a `resultados_capacitacion`. El servidor genera el detalle a partir de las opciones recibidas y de la clave oficial: pregunta, opciones, opción seleccionada, respuesta correcta y coincidencia. El registro completo y la calificación se escriben en la misma transacción. El panel administrativo puede mostrar las diez respuestas; conserva el comportamiento anterior para registros históricos sin este campo. Los otros cursos siguen enviando `null` en el nuevo campo.

La migración agrega una columna; no elimina ni reemplaza resultados existentes. No reconstruye respuestas históricas que no se almacenaron.

## Verificación reproducible

Ejecutar `npm run audit:control-accesos`.

- Clave de las capturas: A B B C B B B B B C. Se prueban las cuarenta opciones individuales, notas de 100/80/70/0 y respuestas vacías o malformadas.
- Se verifica el contenido de los parámetros del INSERT: identidad de la sesión, curso, modalidad E-LEARNING, nota calculada en servidor, diez respuestas, errores, aprobado e intento.
- Reenviar el mismo identificador devuelve el mismo resultado sin duplicarlo; cambiar las respuestas con el mismo identificador devuelve conflicto.
- Se simula un fallo SQL y se comprueba rollback sin resultado parcial.
- Se prueba la recuperación del navegador tras recarga, pérdida de respuesta HTTP, sesión vencida, cambio de cuenta, temporizador agotado y reintento.
- Se verifica la ruta de detalle administrativo, lectura del JSON completo, compatibilidad con registros anteriores y escape HTML.
- Se prueba el enlace del catálogo/portal y los servicios Walmart permitidos, rechazando servicios ajenos.

## Alcance y límites

Las pruebas de escritura y fallos se ejecutan con almacenamiento de prueba en memoria. No son una prueba de escritura y lectura contra el MySQL de producción. La comprobación en producción revisa despliegue, arranque, carga del curso y sus recursos. No se envían exámenes con identidades de empleados reales ni se cambian sus calificaciones.

El temporizador y el avance son controles del navegador, no pruebas de identidad ni controles de tiempo resistentes a manipulación. La calificación se calcula en el servidor. Las pruebas antiguas de Azcapotzalco y La Naranja ya presentaban fallos en sus contextos de simulación antes de este cambio; no se presentan como aprobadas por esta auditoría.
