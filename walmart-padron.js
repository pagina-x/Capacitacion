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
// Fechas de referencia para medir la participación histórica. No son fechas de caducidad
// ni bloquean el acceso a los cursos: solo excluyen del denominador a quien ingresó
// después y nunca tomó el curso. Los participantes posteriores sí se conservan.
// Junio–agosto: cierres documentados de las campañas originales.
// Extintor: última evaluación de agosto conservada en Control-capacitacion-walmart_CURSOS_FECHA_HORA.xlsx.
// Consignas Félix Cuevas: resultados presenciales/e-learning del 17 y 18 de septiembre (exportación histórica).
// Control de Accesos: últimas listas presenciales firmadas el 27 de octubre.
const CORTES_CAPACITACION={
 'INGENIERIA SOCIAL LLAMADA DE EXTORSION':'2026-06-26',
 'ATENCION AL CLIENTE':'2026-07-28',
 'MANEJO DE CONFLICTOS Y COMUNICACION ASERTIVA':'2026-08-27',
 'USO CORRECTO DEL EXTINTOR':'2026-08-21',
 'CONSIGNAS ESPECIFICAS WALMART FELIX CUEVAS':'2026-09-18',
 'CONTROL DE ACCESOS WALMART':'2026-10-27'
};
const FECHAS_DE_CIERRE_CONFIRMADAS=new Set([
 'INGENIERIA SOCIAL LLAMADA DE EXTORSION',
 'ATENCION AL CLIENTE',
 'MANEJO DE CONFLICTOS Y COMUNICACION ASERTIVA'
]);
function fechaCorte(c){return CORTES_CAPACITACION[normalizar(c.nombre)]||null}
function tipoFechaReferencia(c){return fechaCorte(c)?(FECHAS_DE_CIERRE_CONFIRMADAS.has(normalizar(c.nombre))?'cierre_documentado':'ultima_evidencia_documentada'):null}
function esPosterior(p,c){const corte=fechaCorte(c);return Boolean(corte&&/^\d{4}-\d{2}-\d{2}$/.test(p.fecha_alta||'')&&p.fecha_alta>corte)}
function construirSeguimiento(participantes,resultados,cursos,puedeAcceder){
 const idPersona=p=>String(p.numero_empleado).trim();
 const personas=[...new Map(participantes.map(p=>[idPersona(p),p])).values()];
 const porPersona=new Map();
 for(const r of resultados){
  const id=idPersona(r);
  if(!porPersona.has(id))porPersona.set(id,[]);
  porPersona.get(id).push(r);
 }
 const tieneCurso=(p,c)=>(porPersona.get(idPersona(p))||[]).some(r=>normalizar(r.curso)===normalizar(c.nombre));
 // El acceso depende de activo; el historial de capacitación se conserva en el seguimiento.
 const plantilla=personas.filter(p=>Number(p.activo)===1||cursos.some(c=>tieneCurso(p,c)));
 const nombres=[...new Set(plantilla.map(p=>p.servicio))].sort();
 const servicios=nombres.map(servicio=>{
  const personal=plantilla.filter(p=>p.servicio===servicio);
  // Las consignas pertenecen a su servicio. El historial de una persona
  // trasladada no convierte las consignas anteriores en una asignación actual.
  const asignados=cursos.filter(c=>puedeAcceder({servicio},c)||(!/\bCONSIGNAS?\b/.test(normalizar(c.nombre+' '+(c.slug||'')))&&personal.some(p=>tieneCurso(p,c)))).map(c=>{
   // Una baja solo participa en la base de los cursos que realmente realizó.
   const excluidos=personal.filter(p=>Number(p.activo)===1&&puedeAcceder(p,c)&&esPosterior(p,c)&&!tieneCurso(p,c));
   const base=personal.filter(p=>(Number(p.activo)===1&&puedeAcceder(p,c)&&!esPosterior(p,c))||tieneCurso(p,c));
   const empleados=[],porModalidad={'E-LEARNING':[],'PRESENCIAL':[]};
   for(const p of base){
    const rs=(porPersona.get(idPersona(p))||[]).filter(r=>normalizar(r.curso)===normalizar(c.nombre));
    if(rs.length)empleados.push(idPersona(p));
    for(const modo of Object.keys(porModalidad))if(rs.some(r=>String(r.modalidad||'E-LEARNING').toUpperCase()===modo))porModalidad[modo].push(idPersona(p));
   }
   const total=base.length;
   return {nombre:c.nombre,slug:c.slug,fecha_corte:fechaCorte(c),tipo_fecha_referencia:tipoFechaReferencia(c),excluidos_nuevo_ingreso:excluidos.map(idPersona),total,asignados:base.map(idPersona),realizados:empleados.length,pendientes:total-empleados.length,porcentaje:total?Math.round(empleados.length/total*100):0,empleados,por_modalidad:porModalidad};
  });
  const conEvaluacion=new Set(asignados.flatMap(c=>c.empleados));
  const base=new Set(asignados.flatMap(c=>c.asignados));
  const activos=personal.filter(p=>Number(p.activo)===1).length;
  return {servicio,total:base.size,activos,historicos:personal.length-activos,realizados:conEvaluacion.size,pendientes:base.size-conEvaluacion.size,porcentaje:base.size?Math.round(conEvaluacion.size/base.size*100):0,cursos:asignados};
 });
 const activos=plantilla.filter(p=>Number(p.activo)===1).length;
 return {criterio:'Cada curso excluye del porcentaje a quienes ingresaron después de su fecha histórica de referencia y aún no lo realizaron. Algunas fechas son cierres de campaña confirmados y otras corresponden a la última evidencia documentada disponible. Se conserva a quienes sí realizaron el curso, incluidas las bajas sin acceso. Sin fecha o alta confirmada no se excluye personal.',plantilla:plantilla.map(({numero_empleado,nombre,servicio,activo,fecha_alta})=>({numero_empleado,nombre,servicio,activo:Number(activo),fecha_alta:fecha_alta||null})),servicios,total:plantilla.length,activos,historicos:plantilla.length-activos};
}
module.exports={validarPadron,sincronizarPadron,construirSeguimiento};


