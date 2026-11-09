"use strict";
const $ = (s) => document.querySelector(s),
  lessons = [...document.querySelectorAll(".lesson")];
const COURSE_SLUG = "codigos-emergencia-walmart", LESSON_COUNT = lessons.length;
let person = null,
  state = null,
  storageKey = "",
  current = 0,
  questions = [],
  busy = false,
  timer = null;
function attemptID() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return (
    h.slice(0, 8) +
    "-" +
    h.slice(8, 12) +
    "-" +
    h.slice(12, 16) +
    "-" +
    h.slice(16, 20) +
    "-" +
    h.slice(20)
  );
}
const normalize = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
const allowed = (p) => {
  const s = normalize(p?.servicio);
  return (
    /^WALMART(?:$|[\s/-])/.test(s) ||
    [
      "DIAMANTE",
      "NET",
      "VET",
      "NET/VET",
      "NET / VET",
      "NET Y VET",
      "VET Y NET",
      "PERICENTRO",
      "LA NARANJA",
      "AZCAPOTZALCO",
      "FELIX CUEVAS",
      "CENTRAL DOCS",
      "CENTRAL DE DOCUMENTOS",
    ].includes(s)
  );
};
const escapeHTML = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
function status(text) {
  $("#status").textContent = text;
}
function persist() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    status(
      "El navegador no permite conservar el avance. Mantén esta pestaña abierta hasta terminar.",
    );
  }
}
function showAuth(text) {
  $("#auth").hidden = false;
  $("#auth-message").textContent =
    text ||
    "Tu sesión terminó. Tus respuestas se conservan en esta pestaña. Ingresa al portal y vuelve aquí para continuar.";
}
async function request(url, options = {}) {
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch(url, {
      ...options,
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(
        d.mensaje || "No fue posible conectar. Intenta nuevamente.",
      );
      e.status = r.status;
      throw e;
    }
    return d;
  } catch (e) {
    if (e.name === "AbortError")
      throw new Error(
        "La conexión tardó demasiado. Reintenta cuando tengas conexión.",
      );
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}
async function session() {
  const d = await request("/api/portal/session");
  if (!d.autenticado || !d.participante) {
    const e = new Error("Ingresa al portal para continuar.");
    e.status = 401;
    throw e;
  }
  if (!allowed(d.participante))
    throw new Error("Este curso está disponible para los servicios Walmart.");
  if (
    person &&
    String(person.numero_empleado) !== String(d.participante.numero_empleado)
  ) {
    const e = new Error(
      "Cambió la cuenta. Ingresa al portal con la cuenta que inició esta evaluación para recuperar sus respuestas.",
    );
    e.status = 409;
    e.accountMismatch = true;
    throw e;
  }
  person = d.participante;
  $("#auth").hidden = true;
  $("#participant").textContent =
    person.nombre + " · " + person.numero_empleado;
  return person;
}
function fail(e) {
  status(e.message);
  if (e.status === 401 || e.accountMismatch)
    showAuth(e.message + " Tus respuestas se conservan en esta pestaña.");
}

const PRACTICE = [
  {answer:1, correct:"Correcto. Código Blanco: persona lesionada o emergencia médica. La atiende la brigada de primeros auxilios con botiquín, guantes de látex, radio y chaleco.", wrong:["Rojo corresponde a incendio en la unidad.", "", "Gris corresponde a asalto en el interior de la unidad."]},
  {answer:1, correct:"Correcto. Código Naranja: derrame de un producto químico peligroso. Prepara material de absorción o contención, conos, barricadas temporales, cinta y areneros.", wrong:["Rojo corresponde a incendio. En este caso no hay fuego.", "", "Negro corresponde a un desastre natural."]},
  {answer:0, correct:"Correcto. El Código Blanco utiliza botiquín, guantes de látex, radio y chaleco para una persona lesionada o una emergencia médica.", wrong:["", "Ese equipo corresponde al Código Rojo.", "Ese material corresponde al Código Naranja."]},
  {answer:0, correct:"Correcto. Código Azul: amenaza de bomba por bolsa, caja o maleta sospechosa. Sigue las indicaciones de Gerencia y participa en la coordinación de la evaluación de la unidad.", wrong:["", "Negro es desastre natural. Mover un objeto sospechoso es peligroso.", "Gris es asalto. Abrir un objeto sospechoso es peligroso."]}
];
function ready() { return state?.seen.length === LESSON_COUNT && state.practice.length === 4; }
function practiceFeedback(block, answer) {
  const n = Number(block.dataset.practice), entry = PRACTICE[n];
  if (!entry || !Number.isInteger(answer) || answer < 0 || answer > 2) return;
  const correct = answer === entry.answer, feedback = block.querySelector('.feedback');
  feedback.hidden = false;
  feedback.classList.toggle('correct', correct);
  feedback.textContent = correct ? entry.correct : entry.wrong[answer] + ' Inténtalo nuevamente.';
  block.querySelectorAll('[data-answer]').forEach(button => {
    const selected = Number(button.dataset.answer) === answer;
    button.setAttribute('aria-pressed', String(selected));
    button.dataset.correct = String(correct && selected);
  });
  if (correct && !state.practice.includes(n)) {
    state.practice.push(n); persist(); renderProgress();
  }
}
function restorePractice() {
  document.querySelectorAll('[data-practice]').forEach(block => {
    const n = Number(block.dataset.practice);
    if (state.practice.includes(n)) practiceFeedback(block, PRACTICE[n].answer);
  });
}
async function loadSavedResult() {
  const data = await request('/api/portal/cursos');
  if (String(data.participante?.numero_empleado) !== String(person.numero_empleado)) {
    const e = new Error('Cambió la cuenta. Ingresa con la cuenta que inició la evaluación.');
    e.status = 409; e.accountMismatch = true; throw e;
  }
  const course = data.cursos?.find(c => c.slug === COURSE_SLUG);
  if (!course) throw new Error('Este curso no está disponible para tu servicio.');
  const record = course.historial?.at(-1);
  if (!record) return false;
  const result = { ...record, modalidad: 'E-LEARNING', aprobado: record.aprobado === true || Number(record.aprobado) === 1 };
  state.seen = Array.from({ length: LESSON_COUNT }, (_, i) => i);
  state.practice = [0, 1, 2, 3];
  state.attempt = { ...(state.attempt || {}), graded: true, result };
  persist();
  return true;
}

function renderProgress() {
  $("#progress").value = state.seen.length;
  $("#progress-count").textContent =
    Math.round((state.seen.length / LESSON_COUNT) * 100) + " %";
  $("#progress-label").textContent =
    state.seen.length + " de " + LESSON_COUNT + " temas revisados";
  $("#practice-progress").textContent = state.practice.length + " de 4 ejercicios completados";
  $("#exam-nav").disabled = !ready() && !state.attempt?.result;
}
function page(n, focus = true) {
  if (!state) return;
  if (n === LESSON_COUNT && !ready() && !state.attempt?.result) {
    status("Revisa todos los temas y completa los cuatro ejercicios antes de iniciar la evaluación.");
    return;
  }
  current = Math.max(0, Math.min(LESSON_COUNT, n));
  lessons.forEach((p, i) => (p.hidden = i !== current));
  $("#exam").hidden = current !== LESSON_COUNT;
  $("#navigation").hidden = current === LESSON_COUNT;
  $("#prev").disabled = current === 0;
  $("#page-label").textContent = "Página " + (current + 1) + " de " + LESSON_COUNT;
  $("#next").textContent = current === LESSON_COUNT - 1 ? "Ir a evaluación →" : "Siguiente →";
  document
    .querySelectorAll("[data-page]")
    .forEach((b) =>
      b.setAttribute(
        "aria-current",
        Number(b.dataset.page) === current ? "page" : "false",
      ),
    );
  if (current < LESSON_COUNT && !state.seen.includes(current)) {
    state.seen.push(current);
    persist();
  }
  renderProgress();
  history.replaceState(
    null,
    "",
    current === 0
      ? "#portada"
      : current === LESSON_COUNT
        ? "#evaluacion"
        : "#pagina-" + (current + 1),
  );
  if (innerWidth <= 900) $("#contents").open = false;
  if (focus) {
    (current === LESSON_COUNT
      ? $("#exam h1")
      : lessons[current].querySelector("h1")
    ).focus();
    $("#main").scrollIntoView({ block: "start" });
  }
}
function renderExam() {
  const attempt = state.attempt;
  $("#begin").hidden = !!attempt;
  $("#exam-form").hidden = !attempt || !!attempt.result;
  $("#timer").hidden = !attempt || attempt.graded;
  $("#result").hidden = !attempt?.result;
  $("#retry").hidden = !attempt?.graded || !!attempt.result;
  if (!attempt) return;
  $("#questions").innerHTML = attempt.result ? "" : questions
    .map(
      (q, i) =>
        `<fieldset><legend>${i + 1}. ${escapeHTML(q.q)}</legend>${q.options.map((o, j) => `<label><input type="radio" name="q${i}" value="${j}" ${attempt.answers[i] === j ? "checked" : ""} ${attempt.graded ? "disabled" : ""}><span>${"ABCD"[j]}) ${escapeHTML(o)}</span></label>`).join("")}</fieldset>`,
    )
    .join("");
  $("#submit").disabled = attempt.graded;
  if (attempt.result) {
    const r = attempt.result;
    $("#result").innerHTML =
      `<strong>${Number(r.calificacion)} / 100 · ${r.aprobado ? "Aprobado" : "No aprobado"}</strong><p>Calificación guardada en tu historial. Intento único. Modalidad: E‑LEARNING.</p><a href="/portal">Consultar mi historial</a>`;
  }
  clearInterval(timer);
  if (!attempt.graded) {
    tick();
    timer = setInterval(tick, 1000);
  }
}
function tick() {
  const a = state?.attempt;
  if (!a || a.graded) return;
  const seconds = Math.max(0, Math.ceil((a.deadline - Date.now()) / 1000));
  $("#timer").textContent =
    String(Math.floor(seconds / 60)).padStart(2, "0") +
    ":" +
    String(seconds % 60).padStart(2, "0");
  if (seconds === 0) finish(true);
}
async function save() {
  const a = state?.attempt;
  if (busy || !a?.graded || a.result) return;
  busy = true;
  $("#retry").disabled = true;
  status("Guardando calificación…");
  try {
    const r = await request("/api/portal/codigos-emergencia/resultados", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        respuestas: a.answers,
        numero_empleado_sesion: person.numero_empleado,
        envio_id: a.id,
      }),
    });
    if (
      !Number.isFinite(r.calificacion) ||
      !r.id ||
      r.modalidad !== "E-LEARNING"
    )
      throw new Error(
        "No recibimos la confirmación completa. Reintenta el guardado.",
      );
    a.result = r;
    persist();
    renderExam();
    status("Tu resultado quedó guardado correctamente.");
    $("#result").focus();
  } catch (e) {
    if (e.status === 409) {
      try {
        await session();
        if (await loadSavedResult()) {
          renderExam();
          status("Tu único intento ya está guardado en el portal.");
          return;
        }
      } catch (sessionError) { e = sessionError; }
    }
    fail(e);
    $("#retry").hidden = false;
  } finally {
    busy = false;
    $("#retry").disabled = false;
  }
}
function finish(timedOut = false) {
  const a = state?.attempt;
  if (!a || a.graded) return;
  if (!timedOut && a.answers.includes(null)) {
    status("Responde las diez preguntas antes de finalizar.");
    const missing = a.answers.indexOf(null);
    document.querySelector(`input[name="q${missing}"]`)?.focus();
    return;
  }
  a.graded = true;
  clearInterval(timer);
  persist();
  renderExam();
  page(LESSON_COUNT);
  save();
}
async function initialize() {
  try {
    await session();
    questions = await request("preguntas.json?v=1");
    if (!Array.isArray(questions) || questions.length !== 10)
      throw new Error(
        "No fue posible cargar las preguntas. Recarga la página.",
      );
    storageKey = "hoplon:codigos-emergencia-walmart:v1:" + person.numero_empleado;
    try {
      state = JSON.parse(sessionStorage.getItem(storageKey));
    } catch {}
    if (!state || state.owner !== String(person.numero_empleado))
      state = {
        owner: String(person.numero_empleado),
        seen: [],
        practice: [],
        attempt: null,
      };
    state.seen = [
      ...new Set(
        (Array.isArray(state.seen) ? state.seen : []).filter(
          (n) => Number.isInteger(n) && n >= 0 && n < LESSON_COUNT,
        ),
      ),
    ];
    state.practice = [...new Set((Array.isArray(state.practice) ? state.practice : []).filter(n => Number.isInteger(n) && n >= 0 && n < 4))];
    await loadSavedResult();
    restorePractice();
    $("#contents").open = innerWidth > 900;
    status("");
    page(state.attempt ? LESSON_COUNT : 0, false);
    renderExam();
    if (state.attempt?.graded && !state.attempt.result) save();
  } catch (e) {
    fail(e);
    showAuth(e.message);
  }
}
$("#begin").addEventListener("click", async () => {
  if (busy || state?.attempt) return;
  $("#begin").disabled = true;
  try {
    await session();
    if (await loadSavedResult()) {
      renderExam();
      status("Ya realizaste tu único intento. Consulta tu resultado en el portal.");
      return;
    }
    if (!ready())
      throw new Error("Revisa todos los temas y completa los cuatro ejercicios antes de iniciar.");
    state.attempt = {
      id: attemptID(),
      deadline: Date.now() + 15 * 60 * 1000,
      answers: Array(10).fill(null),
      graded: false,
      result: null,
    };
    persist();
    status("");
    renderExam();
  } catch (e) {
    fail(e);
  } finally {
    $("#begin").disabled = false;
  }
});
$("#exam-form").addEventListener("change", (e) => {
  if (!state?.attempt || state.attempt.graded) return;
  if (Date.now() >= state.attempt.deadline) {
    finish(true);
    return;
  }
  const match = /^q(\d+)$/.exec(e.target.name);
  if (match) {
    state.attempt.answers[Number(match[1])] = Number(e.target.value);
    persist();
  }
});
$("#exam-form").addEventListener("submit", (e) => {
  e.preventDefault();
  finish(Date.now() >= state.attempt.deadline);
});
$("#retry").addEventListener("click", save);
$("#check-session").addEventListener("click", async () => {
  if (!state) {
    await initialize();
    return;
  }
  try {
    await session();
    status("Sesión recuperada.");
    if (state.attempt?.graded) save();
  } catch (e) {
    fail(e);
  }
});
$("#review-exam").addEventListener("click", () => page(LESSON_COUNT));
document.querySelectorAll("[data-jump]").forEach(button => button.addEventListener("click", e => {
  e.preventDefault(); page(Number(button.dataset.jump));
}));
document.querySelectorAll("[data-practice]").forEach(block => block.querySelectorAll("[data-answer]").forEach(button => button.addEventListener("click", () => {
  if (state) practiceFeedback(block, Number(button.dataset.answer));
})));
$("#prev").addEventListener("click", () => page(current - 1));
$("#next").addEventListener("click", () => page(current + 1));
$("#exam-nav").addEventListener("click", () => page(LESSON_COUNT));
document
  .querySelectorAll("[data-page]")
  .forEach((b) =>
    b.addEventListener("click", () => page(Number(b.dataset.page))),
  );
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) tick();
});
let touch = null;
$("#main").addEventListener(
  "touchstart",
  (e) => {
    if (current < LESSON_COUNT && !e.target.closest("button,a,input"))
      touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    else touch = null;
  },
  { passive: true },
);
$("#main").addEventListener(
  "touchend",
  (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x,
      dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 85 && Math.abs(dx) > Math.abs(dy) * 1.5)
      page(current + (dx < 0 ? 1 : -1));
  },
  { passive: true },
);
initialize();

