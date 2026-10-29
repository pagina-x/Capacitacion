'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const m=require('../walmart-presencial');
const archivo=require('../padron/walmart-presencial-jun-ago-2026.json');
const filas=archivo.registros;
test('108 asistencias exclusivamente presenciales, con fecha y trazabilidad',()=>{
 assert.equal(m.validarArchivo().length,108);
 assert.deepEqual(['06','07','08'].map(mes=>filas.filter(r=>r.fecha.slice(5,7)===mes).length),[43,32,33]);
 assert.equal(filas.filter(r=>r.calificacion===null).length,2);
 assert.ok(filas.every(r=>r.fuente&&r.referencia&&!r.observaciones.includes('Curso en e-learning')));
 assert.equal(filas.find(r=>r.clave==='walmart-2026-07-17-p3-r12').calificacion,90);
 assert.ok(filas.filter(r=>r.fecha.startsWith('2026-06')).every(r=>r.aprobado===null));
 assert.ok(filas.filter(r=>r.fecha.startsWith('2026-08')&&r.calificacion===70).every(r=>r.aprobado===true&&r.observaciones.includes('S/A')));
});
test('solo vincula nombres completos exactos y únicos, respeta identidad pendiente',()=>{
 const r={nombre:'JOSÉ LUIS DE LA CRUZ SÁNCHEZ',nombre_origen:'DE LA CRUZ SANCHEZ JOSE LUIS'};
 const p={numero_empleado:'5632',nombre:'JOSE LUIS DE LA CRUZ SANCHEZ'};
 assert.equal(m.resolverPersona(r,[p]),p);
 assert.equal(m.resolverPersona(r,[p,{...p,numero_empleado:'9999'}]),null);
 assert.equal(m.resolverPersona({...r,nombre:'JOSE CRUZ',nombre_origen:'JOSE CRUZ'},[p]),null);
 assert.equal(m.resolverPersona({...r,identidad_pendiente:true},[p]),null);
});
test('no duplica la misma asistencia ya evaluada; conserva otras fechas y e-learning',()=>{
 const a={numero_empleado:'1',nombre:'ANA PEREZ',curso:'Atención al Cliente',fecha:'2026-07-10',modalidad:'PRESENCIAL'};
 assert.equal(m.combinar([a],[a]).length,1);
 assert.equal(m.combinar([{...a,modalidad:'E-LEARNING'}],[a]).length,2);
 assert.equal(m.combinar([a],[{...a,fecha:'2026-07-17'}]).length,2);
 assert.equal(m.combinar([{...a,numero_empleado:''}],[{...a,numero_empleado:'',nombre:'LUISA PEREZ'}]).length,2);
});
function fake(falla=false){const rows=new Map(),queries=[];let tx;
 const c={async query(sql,params=[]){queries.push(sql);if(sql.includes('GET_LOCK'))return [[{obtenido:1}]];if(sql.startsWith('SELECT numero_empleado')||sql.startsWith('SELECT DISTINCT'))return [[]];if(sql.startsWith('INSERT INTO asistencias')){if(falla&&rows.size===3)throw Error('simulado');rows.set(params[0],params);return [{}]};if(sql.includes('COUNT(*)'))return [[{total:rows.size}]];return [[]]},async beginTransaction(){tx=new Map(rows)},async commit(){},async rollback(){rows.clear();for(const [k,v]of tx||[])rows.set(k,v)},release(){}};return {rows,queries,getConnection:async()=>c};}
test('importación transaccional idempotente sin modificar cuentas ni resultados originales',async()=>{
 const db=fake();assert.equal((await m.importar(db)).total,108);await m.importar(db);assert.equal(db.rows.size,108);
 assert.ok(db.queries.every(s=>!/^\s*(INSERT INTO participantes|UPDATE participantes|INSERT INTO resultados|UPDATE resultados)/i.test(s)));
});
test('rollback completo ante una importación incompleta',async()=>{const db=fake(true);await assert.rejects(m.importar(db),/simulado/);assert.equal(db.rows.size,0)});
function funcion(html,name){const inicio=html.indexOf('    function '+name+'(');assert.ok(inicio>=0,name);const end=html.indexOf('\n    }',inicio)+6;return html.slice(inicio,end)}
for(const page of ['admin.html','admin-walmart.html'])test(page+': scripts válidos, sin ceros ficticios ni mezcla de personas sin número',()=>{
 const html=fs.readFileSync(require('node:path').join(__dirname,'..',page),'utf8');for(const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
 const ctx={};vm.createContext(ctx);for(const f of ['crearClaveGrupo','formatearCalificacion','obtenerEtiquetaEstado'])vm.runInContext(funcion(html,f),ctx);
 const r={numero_empleado:'',curso:'Atención',modalidad:'PRESENCIAL',nombre:'ANA',identidad_presencial:'ANA',origen:'lista-presencial',calificacion:null,aprobado:null};
 assert.notEqual(ctx.crearClaveGrupo(r),ctx.crearClaveGrupo({...r,nombre:'LUCIA',identidad_presencial:'LUCIA'}));
 assert.equal(ctx.formatearCalificacion(r),'Sin calificación registrada');assert.match(ctx.obtenerEtiquetaEstado(false,r),/ASISTENCIA REGISTRADA/);
});
