'use strict';
function normalizar(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9\s]/g,' ').replace(/\s+/g,' ').trim()}
function validarPadron(padron,esWalmart){
 const filas=padron?.participantes;
 if(padron?.ambito!=='WALMART'||!padron.version||!Array.isArray(filas)||filas.length!==70)throw Error('El padrón Walmart debe contener las 70 personas verificadas.');
 const ids=new Set();for(const p of filas){if(!/^\d+$/.test(p.numero_empleado)||!p.nombre?.trim()||p.nombre.length>150||!esWalmart(p.servicio)||ids.has(p.numero_empleado))throw Error('Padrón Walmart inválido o duplicado.');ids.add(p.numero_empleado)}return filas;
}
async function sincronizarPadron(pool,padron,esWalmart){
 const filas=validarPadron(padron,esWalmart),conn=await pool.getConnection();let bloqueo=false;
 try{
  const [[lock]]=await conn.query("SELECT GET_LOCK('galeam_padron_walmart', 30) AS obtenido");if(Number(lock.obtenido)!==1)throw Error('No fue posible bloquear la sincronización Walmart.');bloqueo=true;
  await conn.query('CREATE TABLE IF NOT EXISTS sincronizaciones_padron (version VARCHAR(100) PRIMARY KEY, fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP, resumen JSON NOT NULL) ENGINE=InnoDB');
  await conn.beginTransaction();const [previo]=await conn.query('SELECT version FROM sincronizaciones_padron WHERE version = ?',[padron.version]);if(previo.length){await conn.commit();return {aplicado:false,version:padron.version}}
  const [actuales]=await conn.query('SELECT id,numero_empleado,nombre,servicio,activo FROM participantes FOR UPDATE');const porNumero=new Map(actuales.map(p=>[String(p.numero_empleado),p])),permitidos=new Set(filas.map(p=>p.numero_empleado));
  const resumen={aplicado:true,version:padron.version,total:filas.length,nuevos:0,actualizados:0,desactivados:0};
  for(const p of filas){const anterior=porNumero.get(p.numero_empleado);if(!anterior)resumen.nuevos++;else if(anterior.nombre!==p.nombre||anterior.servicio!==p.servicio||Number(anterior.activo)!==1)resumen.actualizados++;
   await conn.query('INSERT INTO participantes (numero_empleado,nombre,nombre_normalizado,servicio,activo) VALUES (?,?,?,?,1) ON DUPLICATE KEY UPDATE nombre=VALUES(nombre),nombre_normalizado=VALUES(nombre_normalizado),servicio=VALUES(servicio),activo=1',[p.numero_empleado,p.nombre,normalizar(p.nombre),p.servicio]);
  }
  for(const p of actuales){if(esWalmart(p.servicio)&&!permitidos.has(String(p.numero_empleado))&&Number(p.activo)===1){await conn.query('UPDATE participantes SET activo=0 WHERE id=?',[p.id]);resumen.desactivados++}}
  const [verificados]=await conn.query('SELECT numero_empleado,servicio FROM participantes WHERE activo=1');const activos=verificados.filter(p=>esWalmart(p.servicio));if(activos.length!==filas.length||activos.some(p=>!permitidos.has(String(p.numero_empleado))))throw Error('La plantilla Walmart no coincide con el Excel.');
  await conn.query('INSERT INTO sincronizaciones_padron (version,resumen) VALUES (?,?)',[padron.version,JSON.stringify(resumen)]);await conn.commit();return resumen;
 }catch(e){await conn.rollback();throw e}finally{if(bloqueo)await conn.query("SELECT RELEASE_LOCK('galeam_padron_walmart')");conn.release()}
}
function construirSeguimiento(participantes,resultados,cursos,puedeAcceder){
 const plantilla=participantes.filter(p=>Number(p.activo)===1),ids=new Set(plantilla.map(p=>String(p.numero_empleado)));
 const porPersona=new Map();for(const r of resultados){const id=String(r.numero_empleado);if(!ids.has(id))continue;if(!porPersona.has(id))porPersona.set(id,[]);porPersona.get(id).push(r)}
 const nombres=[...new Set(plantilla.map(p=>p.servicio))].sort();
 const servicios=nombres.map(servicio=>{
  const personal=plantilla.filter(p=>p.servicio===servicio),total=personal.length;
  const asignados=cursos.filter(c=>puedeAcceder({servicio},c)).map(c=>{
   const empleados=[],porModalidad={'E-LEARNING':[],'PRESENCIAL':[]};
   for(const p of personal){const rs=(porPersona.get(String(p.numero_empleado))||[]).filter(r=>normalizar(r.curso)===normalizar(c.nombre));if(rs.length)empleados.push(String(p.numero_empleado));for(const modo of Object.keys(porModalidad))if(rs.some(r=>String(r.modalidad||'E-LEARNING').toUpperCase()===modo))porModalidad[modo].push(String(p.numero_empleado))}
   return {nombre:c.nombre,slug:c.slug,total,realizados:empleados.length,pendientes:total-empleados.length,porcentaje:total?Math.round(empleados.length/total*100):0,empleados,por_modalidad:porModalidad};
  });
  const conEvaluacion=new Set(asignados.flatMap(c=>c.empleados));return {servicio,total,realizados:conEvaluacion.size,pendientes:total-conEvaluacion.size,porcentaje:total?Math.round(conEvaluacion.size/total*100):0,cursos:asignados};
 });
 return {criterio:'Personas activas con evaluación registrada, sin exigir aprobación; cada persona se cuenta una vez por curso.',plantilla:plantilla.map(({numero_empleado,nombre,servicio})=>({numero_empleado,nombre,servicio})),servicios,total:plantilla.length};
}
module.exports={validarPadron,sincronizarPadron,construirSeguimiento};
