'use strict';
const SLUG='consignas-walmart-azcapotzalco';
const NOMBRE='Consignas específicas — Walmart Azcapotzalco';
const PREGUNTAS=require('./walmart-azcapotzalco/preguntas.json');
// Clave oficial proporcionada por el responsable: B, B, A, C, B, C, C, B, B, A.
const CLAVE=[1,1,0,2,1,2,2,1,1,0];
function normalizar(valor){return String(valor||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase()}
function servicioPermitido(servicio){return ['WALMART AZCAPOTZALCO','AZCAPOTZALCO'].includes(normalizar(servicio))}
function calificar(respuestas){
 if(!Array.isArray(respuestas)||respuestas.length!==10||respuestas.some(r=>r!==null&&(!Number.isInteger(r)||r<0||r>3))){const e=new Error('Envía diez respuestas con opciones de 0 a 3 o null.');e.codigo=400;throw e}
 const errores=[];
 PREGUNTAS.forEach((p,i)=>{if(respuestas[i]!==CLAVE[i])errores.push({numero:i+1,pregunta:p.q,respuesta_usuario:respuestas[i]===null?'Sin respuesta':p.options[respuestas[i]],respuesta_correcta:p.options[CLAVE[i]]})});
 return {calificacion:(10-errores.length)*10,errores};
}
module.exports={SLUG,NOMBRE,PREGUNTAS,CLAVE,servicioPermitido,calificar};
