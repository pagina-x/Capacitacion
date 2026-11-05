const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
const portal = fs.readFileSync(path.join(__dirname, '..', 'portal.html'), 'utf8');
const context = vm.createContext({});
vm.runInContext(source.slice(source.indexOf('const NET_VET_SLUG'), source.indexOf('const app = express()')) +
  source.slice(source.indexOf('const NOMBRE_CURSO_RESTRINGIDO'), source.indexOf('const ARCHIVO_CATALOGO_CURSOS')) +
  source.slice(source.indexOf('function normalizarNombre('), source.indexOf('function validarTexto(')) +
  `const FELIX={SLUG:'consignas-walmart-felix-cuevas',NOMBRE:'Consignas específicas — Walmart Félix Cuevas',servicioPermitido:()=>false};
   const AZCAPOTZALCO={SLUG:'consignas-walmart-azcapotzalco',NOMBRE:'Consignas específicas — Walmart Azcapotzalco',servicioPermitido:()=>false};
   const AZCAPOTZALCO_PATRULLEROS={SLUG:'consignas-walmart-azcapotzalco-patrulleros',NOMBRE:'Consignas específicas — Patrulleros Walmart Azcapotzalco',servicioPermitido:()=>false};
   const CONTROL_ACCESOS={servicioPermitido:()=>true};`, context);
vm.runInContext(portal.slice(portal.indexOf('    function consignasPermitidasCentral('), portal.indexOf('    function combinarCursos(')), context);
const participant={servicio:'WALMART CENTRAL DOCS'};
const own={slug:'consignas-walmart-central-documentos',nombre:'Consignas específicas — Walmart Central de Documentos'};

test('Central de Documentos rechaza consignas ajenas, incluidas variantes históricas',()=>{
  for(const servicio of ['WALMART CENTRAL DOCS','Walmart Central de Documentos',' CENTRAL DOCS ']){
    for(const nombre of ['Consignas específicas — Walmart Diamante','Consignas Walmart NET y VET','Consignas especificas - Walmart Pericentro','Consignas específicas — Walmart Félix Cuevas','Consignas específicas — Patrulleros Walmart Azcapotzalco','Consignas específicas — Walmart La Naranja']){
      const curso={slug:'registro-historico',nombre};
      assert.equal(context.participantePuedeAccederCurso({servicio},curso),false,nombre);
      assert.equal(context.consignasPermitidasCentral(curso,{servicio}),false,nombre);
    }
  }
});
test('Central conserva sus consignas y los cursos generales',()=>{
  for(const curso of [own,{slug:'atencion-cliente',nombre:'Atención al Cliente'},{slug:'control-accesos-walmart',nombre:'Control de Accesos — Walmart'}]){
    assert.equal(context.participantePuedeAccederCurso(participant,curso),true);
    assert.equal(context.consignasPermitidasCentral(curso,participant),true);
  }
});
test('La restricción existente de armas y de Diamante se conserva',()=>{
  assert.equal(context.participantePuedeAccederCurso(participant,{nombre:'Uso Seguro de Armas de Fuego'}),false);
  assert.equal(context.participantePuedeAccederCurso({servicio:'WALMART DIAMANTE'},{slug:'consignas-walmart-diamante',nombre:'Consignas específicas — Walmart Diamante'}),true);
  assert.equal(context.participantePuedeAccederCurso({servicio:'WALMART DIAMANTE'},own),false);
});
