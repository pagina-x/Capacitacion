const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const evaluation = require('../codigos-emergencia-evaluation');
const questions = require('../codigos-emergencia-walmart/preguntas.json');
const code = fs.readFileSync(path.join(__dirname, '../codigos-emergencia-walmart/curso.js'), 'utf8');
const key = [1, 0, 2, 1, 3, 0, 2, 1, 0, 3];

test('recupera avances, ejercicios, sesión, respuestas y un resultado guardado sin habilitar otro intento', async () => {
  const storage = new Map(), saved = new Map(), records = new Map();
  let auth = true, other = false, loseResponse = false, number = 'QA-WM', now = Date.now(), recordCount = 0;
  class Element {
    constructor() { this.hidden = true; this.disabled = false; this.textContent = ''; this.value = ''; this.innerHTML = ''; this.events = {}; this.dataset = {}; this.classList = { toggle() {} }; }
    addEventListener(event, cb) { this.events[event] = cb; }
    setAttribute() {} focus() {} scrollIntoView() {}
    querySelector() { return new Element(); }
    querySelectorAll() { return []; }
  }
  function boot() {
    const elements = new Map(), lessons = Array.from({ length: 14 }, () => new Element());
    const get = selector => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector); };
    const practices = Array.from({ length: 4 }, (_, n) => {
      const block = new Element(), feedback = new Element(); block.dataset.practice = String(n);
      const buttons = Array.from({ length: 3 }, (_, a) => { const b = new Element(); b.dataset.answer = String(a); return b; });
      block.querySelector = () => feedback; block.querySelectorAll = () => buttons; return block;
    });
    const context = vm.createContext({
      console, crypto, innerWidth: 390, location: {}, history: { replaceState() {} }, AbortController,
      Date: { now: () => now }, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {},
      sessionStorage: { getItem: k => storage.get(k) || null, setItem: (k, v) => storage.set(k, v) },
      document: { querySelector: get, querySelectorAll: s => s === '.lesson' ? lessons : s === '[data-practice]' ? practices : [], addEventListener() {} },
      fetch: async (url, options = {}) => {
        let status = 200, data = {};
        const participant = { nombre: 'Prueba', numero_empleado: other ? 'OTRA' : number, servicio: 'WALMART DIAMANTE' };
        if (url.includes('/session')) { status = auth ? 200 : 401; data = { autenticado: auth, participante: participant }; }
        else if (url.includes('preguntas')) data = questions;
        else if (url.includes('/cursos')) { status = auth ? 200 : 401; data = { participante: participant, cursos: [{ slug: evaluation.SLUG, historial: records.has(number) ? [records.get(number)] : [] }] }; }
        else if (url.includes('/resultados')) {
          const body = JSON.parse(options.body);
          if (!auth) { status = 401; data = { mensaje: 'Sesión vencida' }; }
          else if (other) { status = 409; data = { mensaje: 'Cambió la cuenta' }; }
          else {
            if (!saved.has(body.envio_id)) {
              assert.equal(records.has(number), false, 'El cliente no debe iniciar otro intento.');
              const grade = evaluation.calificar(body.respuestas);
              const record = { id: ++recordCount, intento: 1, calificacion: grade.calificacion, aprobado: grade.calificacion >= 80, modalidad: 'E-LEARNING' };
              saved.set(body.envio_id, record); records.set(number, record);
            }
            data = saved.get(body.envio_id);
            if (loseResponse) { loseResponse = false; throw new Error('Simulated lost response'); }
          }
        }
        return { ok: status < 400, status, json: async () => data };
      }
    });
    vm.runInContext(code, context);
    return { get, practices, read: expression => vm.runInContext(expression, context), fire: async (selector, event, value = {}) => get(selector).events[event]({ preventDefault() {}, ...value }) };
  }
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
  const complete = async t => {
    for (let n = 0; n < 14; n++) t.read(`page(${n},false)`);
    for (let n = 0; n < 4; n++) await t.practices[n].querySelectorAll()[[1, 1, 0, 0][n]].events.click();
    await t.fire('#exam-nav', 'click');
  };
  let t = boot(); await settle();
  assert(t.read('state'), t.get('#status').textContent);
  assert.equal(t.read('current'), 0);
  t.read('page(14)'); assert.equal(t.read('current'), 0);
  await t.practices[0].querySelectorAll()[0].events.click();
  assert.equal(t.read('state.practice.length'), 0);
  await complete(t); assert.equal(t.read('current'), 14);
  await t.fire('#begin', 'click');
  await t.fire('#exam-form', 'change', { target: { name: 'q0', value: '1' } });
  const deadline = t.read('state.attempt.deadline');
  t = boot(); await settle();
  assert.equal(t.read('state.practice.length'), 4);
  assert.equal(t.read('state.attempt.answers[0]'), 1);
  assert.equal(t.read('state.attempt.deadline'), deadline);
  assert.equal(t.read('current'), 14);
  await t.fire('#exam-form', 'submit');
  assert.equal(t.read('state.attempt.graded'), false);
  for (let i = 0; i < 10; i++) await t.fire('#exam-form', 'change', { target: { name: 'q' + i, value: String(key[i]) } });
  auth = false; await t.fire('#exam-form', 'submit'); await settle();
  assert.equal(t.get('#auth').hidden, false);
  assert.equal(recordCount, 0);
  auth = true; other = true; await t.fire('#check-session', 'click'); await settle();
  assert.equal(recordCount, 0);
  assert.equal(t.get('#auth').hidden, false);
  other = false; loseResponse = true; await t.fire('#check-session', 'click'); await settle();
  assert.equal(recordCount, 1);
  assert.equal(t.read('state.attempt.result'), null);
  await t.fire('#retry', 'click');
  assert.equal(recordCount, 1);
  assert.equal(t.read('state.attempt.result.calificacion'), 100);
  assert.equal(t.get('#begin').hidden, true);
  storage.clear(); t = boot(); await settle();
  assert.equal(t.read('state.attempt.result.calificacion'), 100);
  assert.equal(t.get('#begin').hidden, true);
  assert.equal(t.read('current'), 14);
  number = 'QA-TIMEOUT'; storage.clear(); t = boot(); await settle(); await complete(t);
  await t.fire('#begin', 'click'); now += 16 * 60 * 1000; t.read('tick()'); await settle();
  assert.equal(t.read('state.attempt.result.calificacion'), 0);
  assert.equal(recordCount, 2);
});
