'use strict';
const ARCHIVO=require('./padron/walmart-presencial-jun-ago-2026.json');
function normalizar(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim()}
function identidad(s){return normalizar(s).split(' ').sort().join(' ')}
function resolverPersona(r,personas){
 if(r.identidad_pendiente)return null;
 const candidatas=personas.filter(p=>identidad(p.nombre)===identidad(r.nombre)||identidad(p.nombre)===identidad(r.nombre_origen));
 const ids=[...new Set(candidatas.map(p=>String(p.numero_empleado)))];
 // A verified roster number has priority; otherwise require a unique exact full-name match.
 if(r.numero_empleado){const p=personas.find(p=>String(p.numero_empleado)===r.numero_empleado);if(p&&candidatas.some(c=>String(c.numero_empleado)===r.numero_empleado))return p;}
 return ids.length===1?candidatas[0]:null;
}
function validarArchivo(archivo=ARCHIVO){
 if(!archivo.version||archivo.registros.length!==108)throw Error('El archivo presencial debe contener las 108 asistencias verificadas.');
 const claves=new Set();for(const r of archivo.registros){if(claves.has(r.clave)||!r.nombre||!r.servicio.startsWith('WALMART ')||!/^2026-(06|07|08)-\d{2}$/.test(r.fecha)||r.calificacion!==null&&(!Number.isFinite(r.calificacion)||r.calificacion<0||r.calificacion>100))throw Error('Asistencia presencial inválida.');claves.add(r.clave)}return archivo.registros;
}
async function importar(pool){
 const registros=validarArchivo(),c=await pool.getConnection();let lock=false;
 try{
  const [[l]]=await c.query("SELECT GET_LOCK('walmart_importacion_presencial',30) AS obtenido");if(Number(l.obtenido)!==1)throw Error('No fue posible bloquear la importación presencial.');lock=true;
  await c.query(`CREATE TABLE IF NOT EXISTS asistencias_presenciales_walmart (
   id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, clave VARCHAR(100) NOT NULL UNIQUE,
   version VARCHAR(100) NOT NULL, numero_empleado VARCHAR(50) NULL, nombre VARCHAR(150) NOT NULL,
   servicio VARCHAR(100) NOT NULL, curso VARCHAR(150) NOT NULL, fecha DATE NOT NULL,
   calificacion INT NULL, aprobado TINYINT NULL, documento JSON NOT NULL,
   KEY idx_asistencia_persona (numero_empleado,curso), KEY idx_asistencia_fecha (fecha)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  await c.beginTransaction();
  const [personas]=await c.query('SELECT numero_empleado,nombre FROM participantes');
  // Results can confirm a historical employee identity even if there is no current login account.
  const [historicos]=await c.query('SELECT DISTINCT numero_empleado,nombre FROM resultados_capacitacion');
  const resumen={version:ARCHIVO.version,total:registros.length,con_numero:0,sin_numero:0,identidad_pendiente:0,sin_calificacion:0};
  for(const r of registros){
   const p=resolverPersona(r,personas.concat(historicos));if(p)resumen.con_numero++;else resumen.sin_numero++;if(r.identidad_pendiente)resumen.identidad_pendiente++;if(r.calificacion===null)resumen.sin_calificacion++;
   await c.query(`INSERT INTO asistencias_presenciales_walmart (clave,version,numero_empleado,nombre,servicio,curso,fecha,calificacion,aprobado,documento)
    VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE numero_empleado=VALUES(numero_empleado),nombre=VALUES(nombre),servicio=VALUES(servicio),curso=VALUES(curso),fecha=VALUES(fecha),calificacion=VALUES(calificacion),aprobado=VALUES(aprobado),documento=VALUES(documento),version=VALUES(version)`,
    [r.clave,ARCHIVO.version,p?String(p.numero_empleado):null,p?p.nombre:r.nombre,r.servicio,r.curso,r.fecha,r.calificacion,r.aprobado,JSON.stringify(r)]);
  }
  const [[verificacion]]=await c.query('SELECT COUNT(*) AS total FROM asistencias_presenciales_walmart WHERE version=?',[ARCHIVO.version]);if(Number(verificacion.total)!==registros.length)throw Error('La importación presencial quedó incompleta.');
  await c.commit();return resumen;
 }catch(e){await c.rollback();throw e}finally{if(lock)await c.query("SELECT RELEASE_LOCK('walmart_importacion_presencial')");c.release()}
}
async function listar(pool){
 const [filas]=await pool.query("SELECT id,clave,numero_empleado,nombre,servicio,curso,DATE_FORMAT(fecha,'%Y-%m-%d') AS fecha,calificacion,aprobado,documento FROM asistencias_presenciales_walmart");
 return filas.map(r=>{const doc=typeof r.documento==='string'?JSON.parse(r.documento):r.documento;return {...r,id:-Number(r.id),modalidad:'PRESENCIAL',calificacion_maxima:100,total_preguntas:null,intento:null,origen:'lista-presencial',identidad_presencial:identidad(doc.nombre),numero_empleado:r.numero_empleado||'',fuente:doc.fuente,referencia:doc.referencia,observaciones:doc.observaciones,documento:undefined};});
}
function combinar(resultados,asistencias){
 // Preserve existing evaluations when the same person/course/date already has a presencial result.
 const fecha=r=>String(r.fecha instanceof Date?r.fecha.toISOString():r.fecha).slice(0,10);
 const clave=r=>[r.numero_empleado?String(r.numero_empleado):identidad(r.nombre),normalizar(r.curso),fecha(r)].join('|');
 const existentes=new Set(resultados.filter(r=>r.modalidad==='PRESENCIAL').map(clave));
 return resultados.concat(asistencias.filter(r=>!existentes.has(clave(r)))).sort((a,b)=>new Date(b.fecha)-new Date(a.fecha)||Number(b.id)-Number(a.id));
}
module.exports={importar,listar,combinar,resolverPersona,validarArchivo};
