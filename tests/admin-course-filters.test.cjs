const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const page of ['admin.html', 'admin-walmart.html']) {
  const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
  const central = 'WALMART CENTRAL DOCS';
  const own = 'Consignas específicas — Walmart Central de Documentos';
  const other = 'Consignas específicas — Walmart Diamante';
  function setup() {
    const context = vm.createContext({
      gruposOriginales: [
        {servicio: central, curso: 'Ingeniería Social (llamada de extorsión)'},
        {servicio: central, curso: 'Atención al Cliente'},
        {servicio: 'WALMART DIAMANTE', curso: other}
      ],
      seguimientoWalmart: {servicios: [
        {servicio: central, cursos: [{nombre: own}, {nombre: 'Atención al Cliente'}]},
        {servicio: 'WALMART DIAMANTE', cursos: [{nombre: other}]},
        {servicio: 'WALMART NET', cursos: [{nombre: 'Consignas Walmart NET y VET'}]}
      ]},
      filtroServicio: {value: central, innerHTML: ''},
      filtroCurso: {value: other, innerHTML: ''},
      escaparHtml: value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
    });
    vm.runInContext(html.slice(html.indexOf('    function cursosParaServicio('), html.indexOf('    function actualizarResumen', html.indexOf('    function cursosParaServicio('))), context);
    return context;
  }
  test(page + ': sintaxis de todos los scripts', () => {
    for (const [, script] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(script);
  });
  test(page + ': Central solo incluye asignaciones e historial propios', () => {
    const c = setup(); c.actualizarFiltroCursos();
    assert.ok(c.filtroCurso.innerHTML.includes(own));
    assert.ok(c.filtroCurso.innerHTML.includes('Ingeniería Social'));
    assert.ok(c.filtroCurso.innerHTML.includes('Atención al Cliente'));
    assert.ok(!c.filtroCurso.innerHTML.includes(other));
    assert.ok(!c.filtroCurso.innerHTML.includes('NET y VET'));
    assert.equal(c.filtroCurso.value, '');
  });
  test(page + ': conserva selección válida y restablece catálogo al mostrar todos', () => {
    const c = setup(); c.filtroCurso.value = own; c.actualizarFiltroCursos();
    assert.equal(c.filtroCurso.value, own);
    c.filtroServicio.value = ''; c.actualizarFiltroCursos();
    assert.ok(c.filtroCurso.innerHTML.includes(other));
    assert.ok(c.filtroCurso.innerHTML.includes('NET y VET'));
  });
  test(page + ': aplica también desde botones y después de actualizar datos', () => {
    const c = setup(); c.llenarFiltros();
    assert.equal(c.filtroServicio.value, central);
    assert.ok(!c.filtroCurso.innerHTML.includes(other));
    assert.match(html, /function aplicarFiltros\(\)\s*\{\s*actualizarFiltroCursos\(\);/);
    c.filtroServicio.value = 'WALMART NET'; c.actualizarFiltroCursos();
    assert.ok(c.filtroCurso.innerHTML.includes('NET y VET'));
    assert.ok(!c.filtroCurso.innerHTML.includes(own));
  });
}
