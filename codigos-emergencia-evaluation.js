'use strict';

const SLUG = 'codigos-emergencia-walmart';
const NOMBRE = 'Códigos de emergencia — Walmart';
const PREGUNTAS = require('./codigos-emergencia-walmart/preguntas.json');
const CLAVE = [1, 0, 2, 1, 3, 0, 2, 1, 0, 3];
const TOTAL_PREGUNTAS = PREGUNTAS.length;

function calificar(respuestas) {
  if (!Array.isArray(respuestas) || respuestas.length !== TOTAL_PREGUNTAS ||
      Array.from(respuestas).some(r => r !== null && (!Number.isInteger(r) || r < 0 || r > 3))) {
    const error = new Error('Envía diez respuestas con opciones de 0 a 3 o null.');
    error.codigo = 400;
    throw error;
  }
  const detalle = PREGUNTAS.map((p, i) => ({
    numero: i + 1,
    pregunta: p.q,
    opciones: [...p.options],
    opcion_elegida: respuestas[i],
    respuesta_usuario: respuestas[i] === null ? 'Sin respuesta' : p.options[respuestas[i]],
    opcion_correcta: CLAVE[i],
    respuesta_correcta: p.options[CLAVE[i]],
    correcta: respuestas[i] === CLAVE[i]
  }));
  const errores = detalle.filter(r => !r.correcta).map(({ numero, pregunta, respuesta_usuario, respuesta_correcta }) => ({ numero, pregunta, respuesta_usuario, respuesta_correcta }));
  return { calificacion: (TOTAL_PREGUNTAS - errores.length) * 10, errores, respuestas: detalle };
}

module.exports = { SLUG, NOMBRE, TOTAL_PREGUNTAS, calificar };
