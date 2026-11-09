const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
const evaluation = require('../codigos-emergencia-evaluation');
const meta = require('../codigos-emergencia-walmart/curso.json');
const questions = require('../codigos-emergencia-walmart/preguntas.json');
const key = [1, 0, 2, 1, 3, 0, 2, 1, 0, 3];
const person = { id: 999, nombre: 'Prueba aislada', numero_empleado: 'QA-WM', servicio: 'WALMART DIAMANTE' };

function system() {
  const rows = [], submissions = new Map(), locks = new Map();
  let next = 1, failInsert = false, authenticated = person;
  const pool = {
    async query() { return [[{ ...meta, slug: meta.id, carpeta_assets: meta.ruta }]]; },
    async getConnection() {
      let pending = [], release;
      return {
        async beginTransaction() { pending = []; },
        async commit() { pending.forEach(f => f()); pending = []; },
        async rollback() { pending = []; },
        release() {},
        async query(sql, args = []) {
          if (sql.includes('GET_LOCK')) {
            const previous = locks.get(args[0]) || Promise.resolve();
            locks.set(args[0], new Promise(r => { release = r; }));
            await previous;
            return [[{ obtenido: 1 }]];
          }
          if (sql.includes('RELEASE_LOCK')) { release(); return [[{ released: 1 }]]; }
          if (sql.startsWith('SELECT numero_empleado, curso, huella')) return [submissions.has(args[0]) ? [submissions.get(args[0])] : []];
          if (sql.includes('GREATEST(')) return [[{ ultimo_intento: rows.filter(r => r.values[1] === args[0] && r.values[3] === args[1]).length }]];
          if (sql.includes('INSERT INTO resultados_capacitacion')) {
            const id = next++;
            pending.push(() => rows.push({ id, values: args }));
            return [{ insertId: id }];
          }
          if (sql.startsWith('INSERT INTO envios_elearning')) {
            if (failInsert) throw new Error('Simulated database interruption');
            pending.push(() => submissions.set(args[0], { numero_empleado: args[1], curso: args[2], huella: args[3], resultado: args[4] }));
            return [{ affectedRows: 1 }];
          }
          throw new Error('Unexpected SQL: ' + sql);
        }
      };
    }
  };
  const context = vm.createContext({
    console: { log() {}, error() {} }, crypto, fs, path, __dirname: root, pool,
    CONTROL_ACCESOS: require('../control-accesos-evaluation'), CODIGOS_EMERGENCIA: evaluation,
    FELIX: require('../felix-evaluation'), AZCAPOTZALCO: require('../azcapotzalco-evaluation'),
    AZCAPOTZALCO_PATRULLEROS: require('../azcapotzalco-patrulleros-evaluation'),
    CALIFICACION_MAXIMA: 100, CALIFICACION_APROBATORIA: 70,
    COOKIE_PARTICIPANTE: 'test', limpiarCookie() {}, limiteResultados(req, res, next) { next(); },
    obtenerParticipanteDesdeSesion: async () => authenticated,
    enviarHtmlConNonce(res, file) { res.send(fs.readFileSync(file, 'utf8')); },
    rutaEstaDentro(base, file) { return file === base || file.startsWith(base + path.sep); },
    EXTENSIONES_RECURSOS_CURSO: new Set(['.js', '.css', '.png', '.json'])
  });
  vm.runInContext(source.slice(source.indexOf('const NET_VET_SLUG'), source.indexOf('const app = express()')), context);
  vm.runInContext(source.slice(source.indexOf('const NOMBRE_CURSO_RESTRINGIDO'), source.indexOf('const ARCHIVO_CATALOGO_CURSOS')), context);
  vm.runInContext(source.slice(source.indexOf('function normalizarNombre('), source.indexOf('function validarTexto(')), context);
  vm.runInContext(source.slice(source.indexOf('function normalizarSlugCurso('), source.indexOf('function convertirEnteroEnRango(')), context);
  vm.runInContext(source.slice(source.indexOf('function crearNombreBloqueo('), source.indexOf('async function corregirModalidadesHistoricas(')), context);
  vm.runInContext(source.slice(source.indexOf('async function requerirParticipante('), source.indexOf('function inyectarNonce(')), context);
  const routes = new Map();
  context.app = { post(url, ...handlers) { routes.set(url, handlers); }, use(url, ...handlers) { routes.set(url, handlers); } };
  vm.runInContext(source.slice(source.indexOf('// Códigos de emergencia:'), source.indexOf('// Evaluación de Control de Accesos')), context);
  vm.runInContext(source.slice(source.indexOf('app.use(\n  "/curso",'), source.indexOf('// Endpoint autenticado de Walmart Central Docs.')), context);
  const payload = (answers = key) => ({ envio_id: crypto.randomUUID(), numero_empleado_sesion: person.numero_empleado, respuestas: [...answers], calificacion: 100, modalidad: 'PRESENCIAL' });
  async function call(body, participant = person, url = '/api/portal/codigos-emergencia/resultados', options = {}) {
    authenticated = participant;
    const req = { body, method: 'POST', headers: {}, ...options };
    const response = { code: 200, output: null, status(code) { this.code = code; return this; }, set() {}, json(value) { this.output = value; return this; }, send(value) { this.output = value; return this; }, sendFile(value) { this.output = value; return this; }, redirect(code, value) { this.code = code; this.output = value; return this; } };
    const handlers = routes.get(url);
    for (const handler of handlers) {
      let proceed = false;
      await handler(req, response, error => { if (error) throw error; proceed = true; });
      if (!proceed) break;
    }
    return { code: response.code, output: response.output };
  }
  return { context, rows, submissions, payload, call, fail(value) { failInsert = value; } };
}

test('el examen cubre los doce códigos y califica 100, 80, 70 y 0 en el servidor', () => {
  assert.equal(questions.length, 10);
  assert(questions.every(q => q.options.length === 4 && !('answer' in q)));
  assert.equal(evaluation.calificar(key).calificacion, 100);
  const wrong = key.map(n => (n + 1) % 4);
  assert.equal(evaluation.calificar([...wrong.slice(0, 2), ...key.slice(2)]).calificacion, 80);
  assert.equal(evaluation.calificar([...wrong.slice(0, 3), ...key.slice(3)]).calificacion, 70);
  assert.equal(evaluation.calificar(Array(10).fill(null)).calificacion, 0);
  for (const malformed of [null, [], new Array(10), Array(10).fill('1'), Array(10).fill(-1), Array(10).fill(4), Array(10).fill(false)]) assert.throws(() => evaluation.calificar(malformed), e => e.codigo === 400);
});

test('el catálogo y cada recurso se restringen a Walmart, incluidos Central y alias', async () => {
  const s = system();
  for (const servicio of ['WALMART DIAMANTE', 'WALMART NET/VET', 'WALMART CENTRAL DE DOCUMENTOS', 'WALMART NUEVO SERVICIO', 'DIAMANTE', 'NET', 'VET', 'NET/VET', 'PERICENTRO', 'LA NARANJA', 'AZCAPOTZALCO', 'Félix Cuevas', 'CENTRAL DOCS', 'CENTRAL DE DOCUMENTOS']) {
    assert.equal(s.context.participantePuedeAccederCurso({ servicio }, { slug: meta.id }), true, servicio);
    assert.equal(s.context.participantePuedeAccederCurso({ servicio }, { nombre: meta.nombre }), true, servicio);
  }
  for (const servicio of ['REUNION', 'AXA', 'HELLMANN', 'FALSO WALMART', 'WALMARTERO', '', null]) {
    assert.equal(s.context.participantePuedeAccederCurso({ servicio }, { slug: meta.id }), false, servicio);
    for (const suffix of ['', 'curso.js', 'preguntas.json', 'assets/rojo.png']) {
      const r = await s.call(null, { ...person, servicio }, '/curso', { method: 'GET', baseUrl: '/curso', url: '/' + meta.id + '/' + suffix });
      assert.equal(r.code, 403, servicio + ' ' + suffix);
    }
  }
  assert.equal((await s.call(null, person, '/curso', { method: 'GET', baseUrl: '/curso', url: '/' + meta.id + '/', originalUrl: '/curso/' + meta.id + '/' })).code, 200);
});

test('requiere sesión activa, rechaza otra identidad y no acepta una calificación enviada por el cliente', async () => {
  const s = system();
  assert.equal((await s.call(s.payload(), null)).code, 401);
  assert.equal((await s.call(s.payload(), { ...person, servicio: 'AXA' })).code, 403);
  assert.equal((await s.call({ ...s.payload(), numero_empleado_sesion: 'OTRA' })).code, 409);
  assert.equal((await s.call(s.payload(), person, undefined, { sesionEvaluacion: {} })).code, 403);
  for (const body of [{ ...s.payload(), envio_id: 'invalido' }, { ...s.payload(), respuestas: [0] }]) assert.equal((await s.call(body)).code, 400);
  const r = await s.call(s.payload(Array(10).fill(null)));
  assert.equal(r.code, 201);
  assert.equal(r.output.calificacion, 0);
  assert.equal(r.output.aprobado, false);
  assert.equal(r.output.modalidad, 'E-LEARNING');
  assert.equal(s.rows[0].values[3], meta.nombre);
  assert.equal(JSON.parse(s.rows[0].values[9]).length, 10);
});

test('conserva preguntas y respuestas para administración y recupera un envío sin duplicarlo', async () => {
  const s = system(), body = s.payload();
  const first = await s.call(body), retry = await s.call(body);
  assert.equal(first.code, 201);
  assert.deepEqual(first, retry);
  assert.equal(s.rows.length, 1);
  assert.equal(s.rows[0].values[11], 1);
  const answers = JSON.parse(s.rows[0].values[9]);
  assert.equal(answers.length, 10);
  assert(answers.every((a, i) => a.pregunta === questions[i].q && a.opcion_elegida === key[i] && a.correcta));
  assert.equal((await s.call(s.payload())).code, 409);
  assert.equal((await s.call({ ...body, respuestas: Array(10).fill(null) })).code, 409);
});

test('dos envíos simultáneos conservan un solo intento y un error de BD revierte el guardado', async () => {
  const s = system();
  const results = await Promise.all([s.call(s.payload()), s.call(s.payload())]);
  assert.deepEqual(results.map(r => r.code).sort(), [201, 409]);
  assert.equal(s.rows.length, 1);
  const failing = system(), body = failing.payload();
  failing.fail(true);
  assert.equal((await failing.call(body)).code, 500);
  assert.equal(failing.rows.length, 0);
  assert.equal(failing.submissions.size, 0);
  failing.fail(false);
  assert.equal((await failing.call(body)).code, 201);
});

test('los endpoints genéricos no permiten omitir las respuestas del curso', () => {
  assert(source.includes('if(slug==="codigos-emergencia-walmart")return res.status(400)'));
  assert(source.includes('if(curso==="Códigos de emergencia — Walmart")return res.status(401)'));
  const catalog = require('../cursos.json');
  assert.deepEqual(catalog.find(c => c.id === meta.id), meta);
});
