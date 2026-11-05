const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const path=require('node:path');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'index.js'),'utf8');
function sistema(){
 const rows=[],envios=new Map(),locks=new Map();let next=1;
 const pool={async getConnection(){let unlock,staged=[];return {
  async beginTransaction(){staged=[]},async commit(){staged.forEach(f=>f());staged=[]},async rollback(){staged=[]},release(){},
  async query(sql,args=[]){
   if(sql.includes('GET_LOCK')){const previous=locks.get(args[0])||Promise.resolve();let release;const own=new Promise(r=>release=r);locks.set(args[0],own);await previous;unlock=release;return [[{obtenido:1}]]}
   if(sql.includes('RELEASE_LOCK')){unlock();return [[{released:1}]]}
   if(sql.startsWith('SELECT numero_empleado, curso, huella'))return [envios.has(args[0])?[envios.get(args[0])]:[]];
   if(sql.includes('GREATEST(')){assert.equal(args.length,2);const [numero,curso]=args;return [[{ultimo_intento:rows.filter(r=>r.numero===numero&&r.curso===curso).length}]]}
   if(sql.includes('INSERT INTO resultados_capacitacion')){const id=next++;staged.push(()=>rows.push({id,numero:args[1],curso:args[3],modo:args[4],nota:args[5],intento:args[11]}));return [{insertId:id}]}
   if(sql.startsWith('INSERT INTO envios_elearning')){staged.push(()=>envios.set(args[0],{numero_empleado:args[1],curso:args[2],huella:args[3],resultado:args[4]}));return [{affectedRows:1}]}
   throw Error(sql);
  }
 }}};
 const c=vm.createContext({pool,crypto,CALIFICACION_MAXIMA:100,CALIFICACION_APROBATORIA:80,normalizarCalificacion:(_,v)=>v,normalizarErrores:v=>v});
 vm.runInContext(source.slice(source.indexOf('function crearNombreBloqueo('),source.indexOf('function obtenerEscalaDeEntrada(')),c);
 vm.runInContext(source.slice(source.indexOf('function normalizarModalidad('),source.indexOf('async function corregirModalidadesHistoricas(')),c);
 return {rows,save:(opts={})=>c.guardarResultado({nombre:'Prueba',numeroEmpleado:'6198',servicio:'WALMART NET',curso:'Ingeniería Social (llamada de extorsión)',calificacionRecibida:90,calificacionMaximaRecibida:100,totalPreguntasRecibido:10,erroresRecibidos:[],...opts})};
}
test('rechaza segundo envío en ambos modos y cualquier servicio, aun reprobado',async()=>{
 for(const modalidadRecibida of ['E-LEARNING','PRESENCIAL'])for(const servicio of ['WALMART NET','WALMART DIAMANTE','REUNION']){
  const s=sistema();const first=await s.save({modalidadRecibida,servicio,calificacionRecibida:50});assert.equal(first.intento,1);
  await assert.rejects(s.save({modalidadRecibida,servicio}),e=>e.codigo===409);assert.equal(s.rows.length,1);assert.equal(s.rows[0].nota,50);
 }
});
test('dos envíos simultáneos solo guardan una evaluación',async()=>{
 const s=sistema();const results=await Promise.allSettled([s.save(),s.save()]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.codigo,409);assert.equal(s.rows.length,1);
});
test('reenvío con el mismo identificador devuelve el resultado sin crear otro intento',async()=>{
 const s=sistema(),opts={envioId:crypto.randomUUID(),huellaEnvio:'misma-huella'};const first=await s.save(opts);const again=await s.save(opts);assert.equal(first.id,again.id);assert.equal(again.intento,1);assert.equal(s.rows.length,1);
 await assert.rejects(s.save({...opts,huellaEnvio:'otra-huella'}),e=>e.codigo===409);
});
test('cada persona y curso conserva una evaluación; cambiar de modalidad no habilita reintento',async()=>{
 const s=sistema();await s.save();await s.save({numeroEmpleado:'6200'});await s.save({curso:'Atención al Cliente'});await assert.rejects(s.save({modalidadRecibida:'PRESENCIAL'}),e=>e.codigo===409);assert.equal(s.rows.length,3);assert.ok(s.rows.every(r=>r.intento===1));
});
for(const page of ['admin.html','admin-walmart.html'])test(page+': muestra un solo intento con el último resultado, preservando originales',()=>{
 const html=fs.readFileSync(path.join(root,page),'utf8');for(const [,script]of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(script);
 const c=vm.createContext({obtenerFechaOrden:r=>new Date(r.fecha).getTime()});const start=html.indexOf('    function crearClaveGrupo(');vm.runInContext(html.slice(start,html.indexOf('    function actualizarUltimaActualizacion',start)),c);
 for(const servicio of ['WALMART NET','WALMART DIAMANTE','REUNION']){
  const input=[{id:384,numero_empleado:'6198',nombre:'Evelin',servicio,curso:'Ingeniería Social',modalidad:'PRESENCIAL',calificacion:100,intento:1,fecha:'2026-10-29T13:13:40Z'},{id:385,numero_empleado:'6198',nombre:'Evelin',servicio,curso:'Ingeniería Social',modalidad:'E-LEARNING',calificacion:90,intento:2,fecha:'2026-10-29T13:17:44Z'}];const original=structuredClone(input);const groups=c.crearGrupos(input);assert.equal(groups.length,1);assert.equal(groups[0].historial.length,1);assert.equal(groups[0].ultimo.id,385);assert.equal(groups[0].ultimo.calificacion,90);assert.equal(groups[0].ultimo.intento_visible,1);assert.deepEqual(input,original);
 }
});
