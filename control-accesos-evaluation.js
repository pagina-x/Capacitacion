'use strict';
const SLUG='control-accesos-walmart';
const NOMBRE='Control de Accesos — Walmart';
const PREGUNTAS=require('./control-accesos-walmart/preguntas.json');
const CLAVE=[0,1,1,2,1,1,1,1,1,2];
function normalizar(valor){return String(valor||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase()}
function servicioPermitido(servicio){const s=normalizar(servicio);return /^WALMART(?:$|[\s/-])/.test(s)||['DIAMANTE','NET','VET','NET/VET','NET / VET','NET Y VET','VET Y NET','PERICENTRO','LA NARANJA','AZCAPOTZALCO','FELIX CUEVAS','CENTRAL DOCS','CENTRAL DE DOCUMENTOS'].includes(s)}
function calificar(respuestas){
 if(!Array.isArray(respuestas)||respuestas.length!==10||Array.from(respuestas).some(r=>r!==null&&(!Number.isInteger(r)||r<0||r>3))){const e=new Error('Envía diez respuestas con opciones de 0 a 3 o null.');e.codigo=400;throw e;}
 const errores=[];
 PREGUNTAS.forEach((p,i)=>{if(respuestas[i]!==CLAVE[i])errores.push({numero:i+1,pregunta:p.q,respuesta_usuario:respuestas[i]===null?'Sin respuesta':p.options[respuestas[i]],respuesta_correcta:p.options[CLAVE[i]]})});
 const detalleRespuestas=PREGUNTAS.map((p,i)=>({numero:i+1,pregunta:p.q,opciones:[...p.options],opcion_elegida:respuestas[i],respuesta_usuario:respuestas[i]===null?'Sin respuesta':p.options[respuestas[i]],opcion_correcta:CLAVE[i],respuesta_correcta:p.options[CLAVE[i]],correcta:respuestas[i]===CLAVE[i]}));
 return {calificacion:100-errores.length*10,errores,respuestas:detalleRespuestas};
}
module.exports={SLUG,NOMBRE,servicioPermitido,calificar};
