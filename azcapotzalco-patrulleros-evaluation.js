'use strict';
const SLUG='consignas-walmart-azcapotzalco-patrulleros';
const NOMBRE='Consignas específicas — Patrulleros Walmart Azcapotzalco';
const PREGUNTAS=require('./walmart-azcapotzalco-patrulleros/preguntas.json');
// Clave derivada del examen y de las consignas fuente: C, B, C, C, C, D, C, B, C, B.
const CLAVE=[2,1,2,2,2,3,2,1,2,1];
function normalizar(valor){return String(valor||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase()}
function servicioPermitido(servicio){return ['WALMART AZCAPOTZALCO','AZCAPOTZALCO'].includes(normalizar(servicio))}
function calificar(respuestas){
 if(!Array.isArray(respuestas)||respuestas.length!==10||respuestas.some(r=>r!==null&&(!Number.isInteger(r)||r<0||r>3))){
  const error=new Error('Envía las diez respuestas con opciones de 0 a 3 o null si no se respondió.');error.codigo=400;throw error;
 }
 const errores=[];
 PREGUNTAS.forEach((p,i)=>{if(respuestas[i]!==CLAVE[i])errores.push({numero:i+1,pregunta:p.q,respuesta_usuario:respuestas[i]===null?'Sin respuesta':p.options[respuestas[i]],respuesta_correcta:p.options[CLAVE[i]]})});
 return {calificacion:Math.max(0,100-errores.length*10),errores};
}
module.exports={SLUG,NOMBRE,PREGUNTAS,CLAVE,servicioPermitido,calificar};
