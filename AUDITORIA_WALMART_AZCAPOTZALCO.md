# Auditoría de integración — Walmart Azcapotzalco

Fecha: 21 de septiembre de 2026

## Resultado

La integración cumple los controles funcionales y de persistencia previstos para el portal e-learning.

## Verificaciones aprobadas

- El catálogo contiene una sola entrada activa con el identificador `consignas-walmart-azcapotzalco`.
- El curso se limita a los servicios `WALMART AZCAPOTZALCO` y `AZCAPOTZALCO`.
- La ruta interna abre `walmart-azcapotzalco/index.html` desde la sesión del portal.
- El participante debe revisar las 12 páginas antes de iniciar la evaluación.
- La evaluación contiene 10 preguntas y cuatro opciones por pregunta.
- La clave oficial aplicada en el servidor es B, C, C, C, A, C, B, B, C, B.
- La calificación se calcula exclusivamente en el servidor; el cliente no puede imponer una nota.
- La modalidad se fuerza a `E-LEARNING`.
- El servidor valida la sesión, el servicio y el número de empleado antes de guardar.
- Cada envío requiere un UUID y una huella de respuestas.
- La repetición del mismo envío es idempotente y no crea resultados duplicados.
- Un intento de reutilizar el UUID con respuestas diferentes se rechaza.
- Ante una falla de almacenamiento, la transacción se revierte y el navegador conserva las respuestas para reintentar.
- El resultado confirmado incluye calificación, estado de aprobación, modalidad e intento.
- El historial del portal puede recuperar el resultado por el nombre exacto del curso.

## Pruebas ejecutadas

- Estado del cliente: portada, bloqueo por avance, inicio, recarga, vencimiento de sesión, cambio de cuenta, reintento y tiempo agotado.
- Servidor: notas 100, 80, 70 y 0; respuestas inválidas; restricciones por servicio; identidad; UUID; idempotencia y reversión.
- Regresión: suites de Félix Cuevas y Walmart La Naranja.
- Estructura: sintaxis de JavaScript, JSON válido, 12 páginas, 10 preguntas y controles HTML requeridos.

## Conclusión

La página está lista para publicarse. El guardado real depende de que Railway despliegue el commit y conserve disponible la base `resultados_capacitacion`, igual que los cursos existentes.
