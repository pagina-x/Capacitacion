const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {construirSeguimiento}=require('../walmart-padron');
const curso={nombre:'Atención al Cliente'};
const persona=(id,fecha,activo=1)=>({numero_empleado:id,nombre:id,servicio:'WALMART NET',activo,fecha_alta:fecha});
test('excluye altas posteriores; incluye el mismo día y fechas desconocidas',()=>{
 const p=[persona('1','2026-07-27'),persona('2','2026-07-28'),persona('3','2026-07-29'),persona('4',null)];
 const s=construirSeguimiento(p,[{numero_empleado:'1',curso:curso.nombre}],[curso],()=>true).servicios[0];
 assert.equal(s.cursos[0].fecha_corte,'2026-07-28');assert.equal(s.cursos[0].total,3);assert.equal(s.cursos[0].porcentaje,33);assert.deepEqual(s.cursos[0].excluidos_nuevo_ingreso,['3']);assert.equal(s.total,3);
});
test('una persona posterior que realizó el curso y una baja capacitada conservan participación',()=>{
 const p=[persona('1','2026-10-01'),persona('2','2026-04-01',0)];
 const resultados=p.flatMap(p=>['PRESENCIAL','E-LEARNING'].map(modalidad=>({numero_empleado:p.numero_empleado,curso:curso.nombre,modalidad,aprobado:0})));
 const s=construirSeguimiento(p,resultados,[curso],()=>true).servicios[0];assert.equal(s.total,2);assert.equal(s.realizados,2);assert.equal(s.porcentaje,100);assert.equal(s.cursos[0].excluidos_nuevo_ingreso.length,0);assert.equal(p[1].activo,0);
});
test('sin fecha confirmada no se inventa un corte ni se excluye personal',()=>{
 const s=construirSeguimiento([persona('1','2026-10-27')],[],[{nombre:'Consignas'}],()=>true).servicios[0];assert.equal(s.total,1);assert.equal(s.cursos[0].fecha_corte,null);assert.deepEqual(s.cursos[0].excluidos_nuevo_ingreso,[]);
});
test('padrón conserva sus 70 fechas reales y la versión no reactiva accesos',()=>{
 const p=require('../padron/walmart-2026-10-28.json');assert.equal(p.version,'walmart-2026-10-28-35c7a6ffe871');assert.equal(p.participantes.length,70);assert.ok(p.participantes.every(p=>/^\d{4}-\d{2}-\d{2}$/.test(p.fecha_alta)));assert.equal(p.participantes.find(p=>p.numero_empleado==='6348').fecha_alta,'2026-10-27');
});
test('ambos paneles tienen JavaScript válido y el explorador conserva excluidos visibles',()=>{
 for(const name of ['admin.html','admin-walmart.html']){const html=fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8');for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);if(name==='admin-walmart.html'){assert.ok(html.includes('NUEVO INGRESO · FUERA DEL PORCENTAJE'));assert.ok(html.includes('basePorcentaje'));assert.ok(html.includes('...excluidosCurso'));}}
});

test('referencias históricas para Félix Cuevas, extintor y Control de Accesos',()=>{
 const base=[persona('1','2026-04-01'),persona('2','2026-10-09'),persona('3','2026-10-27')];
 const cases=[
  ['Consignas específicas — Walmart Félix Cuevas','2026-09-18',['2','3']],
  ['Uso correcto del extintor','2026-08-21',['2','3']],
  ['Control de Accesos — Walmart','2026-10-27',[]]
 ];
 for(const [nombre,fecha,excluidos] of cases){
  const data=construirSeguimiento(base,[{numero_empleado:'1',curso:nombre}], [{nombre}],()=>true).servicios[0].cursos[0];
  assert.equal(data.fecha_corte,fecha);
  assert.deepEqual(data.excluidos_nuevo_ingreso,excluidos);
  assert.equal(data.realizados,1);
  assert.equal(data.total,base.length-excluidos.length);
  assert.equal(data.porcentaje,Math.round(100/data.total));
  assert.equal(data.tipo_fecha_referencia,'ultima_evidencia_documentada');
 }
});
test('el ingreso posterior capacitado cuenta, pero el pendiente posterior no; no altera acceso',()=>{
 const nombre='Consignas específicas — Walmart Félix Cuevas';
 const input=[persona('1','2026-04-01'),persona('2','2026-10-09'),persona('3','2026-10-23'),persona('4','2026-10-27')];
 const history=[{numero_empleado:'1',curso:nombre,modalidad:'PRESENCIAL'},{numero_empleado:'2',curso:nombre,modalidad:'E-LEARNING'}];
 const before=input.map(p=>({id:p.numero_empleado,activo:p.activo}));
 const data=construirSeguimiento(input,history,[{nombre}],()=>true).servicios[0].cursos[0];
 assert.equal(data.realizados,2);assert.equal(data.total,2);assert.equal(data.porcentaje,100);
 assert.deepEqual(data.excluidos_nuevo_ingreso,['3','4']);
 assert.deepEqual(input.map(p=>({id:p.numero_empleado,activo:p.activo})),before);
});
