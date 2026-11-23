"use strict";

const SLUG = "montachoques-turma";
const NOMBRE = "Montachoques — TURMA";
const PREGUNTAS = require("./montachoques-turma/preguntas.json");
const TOTAL_PREGUNTAS = PREGUNTAS.length;
const CLAVE = [1, 0, 2, 0, 1, 2, 0, 1, 2, 0];

function calificar(respuestas) {
  if (!Array.isArray(respuestas) || respuestas.length !== TOTAL_PREGUNTAS ||
      Array.from(respuestas).some(r => r !== null && (!Number.isInteger(r) || r < 0 || r > 2))) {
    const error = new Error("Envía diez respuestas con opciones de 0 a 2 o null.");
    error.codigo = 400;
    throw error;
  }
  const detalle = PREGUNTAS.map(([pregunta, opciones], i) => ({
    numero: i + 1,
    pregunta,
    opciones,
    opcion_elegida: respuestas[i],
    respuesta_usuario: respuestas[i] === null ? "Sin responder" : opciones[respuestas[i]],
    opcion_correcta: CLAVE[i],
    respuesta_correcta: opciones[CLAVE[i]],
    correcta: respuestas[i] === CLAVE[i]
  }));
  const errores = detalle.filter(r => !r.correcta).map(({ numero, pregunta, respuesta_usuario, respuesta_correcta }) => ({
    numero, pregunta, respuesta_usuario, respuesta_correcta
  }));
  return { calificacion: (TOTAL_PREGUNTAS - errores.length) * 10, errores, respuestas: detalle };
}

module.exports = { SLUG, NOMBRE, TOTAL_PREGUNTAS, calificar };
