const crypto = require("crypto");
const WALMART_PRESENCIAL = require("./walmart-presencial");
const WALMART_PADRON = require("./walmart-padron");
const PADRON_WALMART = require("./padron/walmart-2026-10-28.json");
const CONTROL_ACCESOS = require("./control-accesos-evaluation");
const MONTOCHOQUES_TURMA = require("./montachoques-turma-evaluation");
const CODIGOS_EMERGENCIA = require("./codigos-emergencia-evaluation");
const FELIX = require("./felix-evaluation");
const AZCAPOTZALCO = require("./azcapotzalco-evaluation");
const AZCAPOTZALCO_PATRULLEROS = require("./azcapotzalco-patrulleros-evaluation");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { MemoryStore, rateLimit } = require("express-rate-limit");
const mysql = require("mysql2/promise");


const NET_VET_SLUG = "consignas-walmart-net-vet";
const NET_VET_NOMBRE = "Consignas específicas — Walmart NET y VET";
const NET_VET_URL = "https://pagina-x.github.io/portal-capacitacion-presencial/capacitacion-normal/walmart-net-vet/#portada";
const NET_VET_PREGUNTAS = [{"q": "¿En qué consiste un código rojo?", "options": ["Indica un asalto", "Indica que hay una emergencia por incendio en la unidad", "Indica que hay un asociado o cliente lesionado o existe una emergencia médica.", "Indica que un niño está perdido."], "answer": 1}, {"q": "¿Qué debe hacer el guardia al recibir el turno?", "options": ["Retirarse inmediatamente de su puesto", "Recibir las novedades y el equipo del turno, sin abandonar el puesto sin relevo", "Revisar únicamente el uniforme", "Esperar a que el supervisor le indique qué hacer"], "answer": 1}, {"q": "¿Qué está prohibido hacer con la información y datos personales de la compañía?", "options": ["Protegerlos", "Reportarlos a Seguridad Corporativa", "Tomar fotografías, grabar o difundir contenido en redes sociales sin autorización", "Mantenerlos confidenciales"], "answer": 2}, {"q": "Un asociado se presenta sin gafete. ¿Cuál es el procedimiento correcto?", "options": ["Permitirle el acceso sin identificación", "Prestarle el gafete de otro asociado", "Entregar un gafete provisional con chip contra INE o licencia vigente", "Solicitar únicamente su nombre"], "answer": 2}, {"q": "¿Qué documento NO se acepta para entregar un gafete provisional con chip?", "options": ["INE", "Licencia de conducir vigente", "Pasaporte", "Ninguno de los anteriores"], "answer": 2}, {"q": "¿Qué debe hacer el guardia si encuentra a un visitante sin acompañamiento?", "options": ["Permitirle continuar su recorrido", "Escoltarlo a recepción y notificar al asociado responsable", "Retirarlo inmediatamente del edificio", "Ignorarlo mientras no cometa una falta"], "answer": 1}, {"q": "¿Qué requisito debe cumplirse para el ingreso o salida de equipo o muestras de proveedor?", "options": ["Únicamente presentar identificación", "Contar con correo de autorización formal y orden de salida requisitada", "Tener autorización verbal del proveedor", "Registrar solamente el nombre del guardia"], "answer": 1}, {"q": "¿Cada cuánto tiempo debe realizarse el rondín completo en el interior de las oficinas Toreo?", "options": ["Cada 30 minutos", "Cada 45 minutos", "Cada 60 minutos", "Cada 2 horas"], "answer": 2}, {"q": "En caso de realizar trabajos de soldadura, ¿qué elementos son obligatorios?", "options": ["Casco azul y extintor de polvo químico", "Extintor CO₂ y vigía con casco rojo", "Únicamente guantes de seguridad", "Casco blanco y extintor de agua"], "answer": 1}, {"q": "Ante un siniestro como fuego, amenaza, sismo o intrusión, ¿qué debe hacer el guardia?", "options": ["Esperar a que llegue el supervisor", "Resolver la situación por cuenta propia", "Reportar inmediatamente al Centro de Monitoreo (Zona Cero) y al CAE Emergencias", "Informar únicamente a recepción"], "answer": 2}];
function servicioNetVet(servicio) {
  const valor=String(servicio||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toUpperCase();
  return ["WALMART NET","WALMART VET","NET","VET","WALMART NET Y VET","WALMART VET Y NET"].includes(valor);
}
function calificarNetVet(respuestas) {
  if(!Array.isArray(respuestas)||respuestas.length!==10||respuestas.some(r=>r!==null&&(!Number.isInteger(r)||r<0||r>3))){
    const error=new Error("Envía las diez respuestas con opciones de 0 a 3 o null si no se respondió.");error.codigo=400;throw error;
  }
  const errores=[];
  NET_VET_PREGUNTAS.forEach((p,i)=>{if(respuestas[i]!==p.answer)errores.push({numero:i+1,pregunta:p.q,respuesta_usuario:respuestas[i]===null?"Sin respuesta":p.options[respuestas[i]],respuesta_correcta:p.options[p.answer]})});
  return {calificacion:(10-errores.length)*10,errores};
}


const DIAMANTE_SLUG = "consignas-walmart-diamante";
const DIAMANTE_NOMBRE = "Consignas específicas — Walmart Diamante";
const DIAMANTE_URL = "https://pagina-x.github.io/portal-capacitacion-presencial/capacitacion-normal/walmart-diamante/#portada";
const DIAMANTE_PREGUNTAS = [
  {q:"¿En qué consiste un código blanco?",options:["Indica un asalto","Indica que hay un asociado o cliente lesionado o existe una emergencia médica.","Indica que hay una emergencia por incendio en la unidad","Indica que un niño está perdido."],answer:1},
  {q:"¿Qué debe hacer el guardia si detecta una anomalía o conducta irregular?",options:["Esperar a que termine el turno","Ignorarla si no representa un riesgo inmediato","Reportarla de inmediato a Seguridad Corporativa","Informarla únicamente a sus compañeros"],answer:2},
  {q:"¿Qué personas tienen prohibido el acceso al corporativo?",options:["Asociados con gafete","Proveedores registrados","Vendedores ambulantes, promotores y personas ajenas a la compañía","Visitantes previamente anunciados"],answer:2},
  {q:"¿Qué debe hacer un asociado que no cuenta con gafete?",options:["Ingresar sin identificación","Solicitar un gafete provisional con chip contra identificación oficial vigente","Utilizar el gafete de otro asociado","Esperar hasta el siguiente turno"],answer:1},
  {q:"¿Qué identificación NO es aceptada para proporcionar un gafete provisional?",options:["INE","Licencia de conducir","Pasaporte","Identificación oficial vigente"],answer:2},
  {q:"Cuando un visitante ingresa al edificio, ¿quién es responsable de acompañarlo durante toda su estancia?",options:["El guardia","Recepción","El asociado que recibe al visitante","El proveedor"],answer:2},
  {q:"¿Qué debe hacer el guardia si encuentra a un visitante sin acompañante?",options:["Permitirle continuar","Abordarlo y conducirlo de inmediato a recepción","Solicitarle que abandone el edificio","Esperar a que aparezca el asociado"],answer:1},
  {q:"¿Qué requisito se establece para realizar trabajos de riesgo?",options:["Únicamente presentar una identificación","Contar con EPP y los permisos especiales correspondientes","Realizarlos solamente después de las 18:00 hrs.","No requieren autorización si son trabajos menores"],answer:1},
  {q:"¿Qué debe hacer el guardia ante una emergencia detectada en el edificio?",options:["Resolverla por cuenta propia","Informar inmediatamente al CMNET y al CAE","Esperar instrucciones del siguiente turno","Únicamente llamar a un compañero"],answer:1},
  {q:"Durante una visita de una autoridad, ¿cuál es la conducta correcta del elemento de seguridad?",options:["Negarse a proporcionar cualquier información","Impedir el acceso hasta que termine la visita","Mantener una actitud amable e informar inmediatamente al líder de Seguridad Corporativa","Permitir el acceso sin informar a nadie"],answer:2}
];
function servicioDiamante(servicio) {
  const valor=String(servicio||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toUpperCase();
  return ["WALMART DIAMANTE","DIAMANTE"].includes(valor);
}
function calificarDiamante(respuestas) {
  if(!Array.isArray(respuestas)||respuestas.length!==10||respuestas.some(r=>r!==null&&(!Number.isInteger(r)||r<0||r>3))){
    const error=new Error("Envía las diez respuestas con opciones de 0 a 3 o null si no se respondió.");error.codigo=400;throw error;
  }
  const errores=[];
  DIAMANTE_PREGUNTAS.forEach((p,i)=>{if(respuestas[i]!==p.answer)errores.push({numero:i+1,pregunta:p.q,respuesta_usuario:respuestas[i]===null?"Sin respuesta":p.options[respuestas[i]],respuesta_correcta:p.options[p.answer]})});
  return {calificacion:(10-errores.length)*10,errores};
}

const LA_NARANJA_SLUG = "consignas-walmart-la-naranja";
const LA_NARANJA_NOMBRE = "Consignas específicas — Walmart La Naranja";
const LA_NARANJA_URL = "https://pagina-x.github.io/portal-capacitacion-presencial/capacitacion-normal/walmart-la-naranja/#portada";
const LA_NARANJA_PREGUNTAS = [
  {q:"¿Con cuánto tiempo de anticipación debe presentarse el guardia antes de iniciar su turno?",options:["5 minutos","10 minutos","15 minutos","20 minutos"],answer:1},
  {q:"¿Qué debe realizarse durante la recepción y entrega del servicio?",options:["Únicamente revisar el uniforme","Chequear novedades, bitácoras y equipo","Revisar solamente las llaves","Esperar instrucciones del siguiente turno"],answer:1},
  {q:"De lunes a viernes, ¿a qué hora se debe desalarmar la unidad?",options:["05:30 hrs.","06:00 hrs.","06:30 hrs.","07:00 hrs."],answer:1},
  {q:"¿Qué se debe hacer si CAE o Zona Cero no responden en un lapso de 10 minutos al alarmar o desalarmar?",options:["Retirarse del puesto","Reiniciar el panel","Asentar la incidencia en el libro de novedades","Esperar hasta el siguiente turno"],answer:2},
  {q:"En caso de activación de una alarma de intrusión en el panel Bosch, ¿cuál es una de las primeras acciones?",options:["Desconectar el panel","Ubicar el número de dispositivo o zona activada","Abandonar inmediatamente la unidad","Apagar todas las cámaras"],answer:1},
  {q:"¿Qué aplicación debe utilizarse para tomar evidencia fotográfica de incidencias, paneles y recorridos?",options:["WhatsApp","Google Fotos","Timestamp Camera Free","Cámara del celular sin aplicación"],answer:2},
  {q:"¿Qué gafete corresponde a un proveedor?",options:["Gafete rojo","Gafete azul","Gafete verde","Gafete amarillo"],answer:2},
  {q:"¿Qué debe hacer el guardia al registrar una unidad de carga o descarga?",options:["Registrar únicamente el nombre del proveedor","Registrar unidad, placas y chofer","Retener las llaves del vehículo","Revisar la mercancía de montaje"],answer:1},
  {q:"¿Qué debe hacer el guardia ante la detección de una persona tomando fotografías del montaje (Protocolo X1)?",options:["Ignorar la situación","Tomar evidencia, solicitar el borrado de imágenes y trasladar al infractor al área de espera","Permitir las fotografías si son pocas","Retirar personalmente el teléfono del infractor"],answer:1},
  {q:"¿Qué debe verificarse durante los rondines en las rutas de emergencia?",options:["Que los extintores, hidrantes y salidas estén libres de obstáculos","Que todas las puertas permanezcan abiertas","Que los proveedores estén fuera de la unidad","Que las cámaras estén apagadas"],answer:0}
];
function servicioLaNaranja(servicio) {
  const valor=String(servicio||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toUpperCase();
  return ["WALMART LA NARANJA","LA NARANJA","WALMART NARANJA","WALMART"].includes(valor);
}
function calificarLaNaranja(respuestas) {
  if(!Array.isArray(respuestas)||respuestas.length!==10||respuestas.some(r=>r!==null&&(!Number.isInteger(r)||r<0||r>3))){
    const error=new Error("Envía las diez respuestas con opciones de 0 a 3 o null si no se respondió.");error.codigo=400;throw error;
  }
  const errores=[];
  LA_NARANJA_PREGUNTAS.forEach((p,i)=>{if(respuestas[i]!==p.answer)errores.push({numero:i+1,pregunta:p.q,respuesta_usuario:respuestas[i]===null?"Sin respuesta":p.options[respuestas[i]],respuesta_correcta:p.options[p.answer]})});
  return {calificacion:(10-errores.length)*10,errores};
}

const app = express();
const PORT = process.env.PORT || 3000;

const CALIFICACION_MAXIMA = 100;
const CALIFICACION_APROBATORIA = 80;
const COOKIE_ADMIN = "galeam_admin";
const COOKIE_PARTICIPANTE = "galeam_participante";
const SESION_ADMIN_MINUTOS = Number(process.env.SESSION_MINUTES || 30);
const SESION_PARTICIPANTE_MINUTOS = Number(
  process.env.PARTICIPANT_SESSION_MINUTES || 120
);
const ES_PRODUCCION =
  process.env.NODE_ENV === "production" ||
  Boolean(process.env.RAILWAY_ENVIRONMENT);


const NOMBRE_CURSO_RESTRINGIDO =
  "USO SEGURO DE ARMAS DE FUEGO";
const SERVICIO_CURSO_RESTRINGIDO =
  "REUNION";

const CENTRAL_DOCS_SLUG =
  "consignas-walmart-central-documentos";
const CENTRAL_DOCS_NOMBRE =
  "Consignas específicas — Walmart Central de Documentos";
const CENTRAL_DOCS_SERVICIO =
  "WALMART CENTRAL DOCS";
const CENTRAL_DOCS_URL =
  "https://pagina-x.github.io/portal-capacitacion-presencial/capacitacion-normal/walmart-central-documentos/#portada";

const ARCHIVO_CATALOGO_CURSOS = path.join(
  __dirname,
  "cursos.json"
);
const ARCHIVO_META_CURSO = "curso.json";
const DIRECTORIOS_IGNORADOS = new Set([
  ".git",
  ".github",
  "node_modules",
  "public",
  "dist",
  "build"
]);
const EXTENSIONES_RECURSOS_CURSO = new Set([
  ".webp",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".svg",
  ".avif",
  ".ico",
  ".mp4",
  ".webm",
  ".vtt",
  ".css",
  ".js",
  ".json",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf"
]);

const VARIABLES_OBLIGATORIAS = [
  "DATABASE_URL",
  "ADMIN_USER",
  "ADMIN_PASSWORD_HASH",
  "SESSION_SECRET"
];

const variablesFaltantes = VARIABLES_OBLIGATORIAS.filter(
  nombre => !String(process.env[nombre] || "").trim()
);

if (variablesFaltantes.length) {
  throw new Error(
    `Faltan variables de Railway: ${variablesFaltantes.join(", ")}.`
  );
}

if (String(process.env.SESSION_SECRET).length < 32) {
  throw new Error("SESSION_SECRET debe contener por lo menos 32 caracteres.");
}

for (const [nombre, valor] of [
  ["SESSION_MINUTES", SESION_ADMIN_MINUTOS],
  ["PARTICIPANT_SESSION_MINUTES", SESION_PARTICIPANTE_MINUTOS]
]) {
  if (!Number.isFinite(valor) || valor < 5 || valor > 720) {
    throw new Error(`${nombre} debe ser un número entre 5 y 720.`);
  }
}

app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false
  })
);

app.use(express.json({ limit: "1mb" }));

const origenesPermitidos = new Set(
  String(process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map(origen => origen.trim().replace(
      /^https:\/\/(?:galeam-create|fer-cortes-malagon)\.github\.io$/i,
      "https://pagina-x.github.io"
    ))
    .filter(Boolean)
);

const corsCapacitaciones = cors({
  origin(origen, callback) {
    if (!origen || origenesPermitidos.size === 0) {
      return callback(null, true);
    }

    return callback(null, origenesPermitidos.has(origen));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
  maxAge: 86400
});

app.use(
  "/api/portal",
  corsCapacitaciones
);

const limiteLoginAdmin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    mensaje:
      "Demasiados intentos de acceso. Espera 15 minutos antes de volver a intentarlo."
  }
});

function claveLimiteParticipante(numeroEmpleado) {
  const numero = String(numeroEmpleado || "SIN_NUMERO").trim().toUpperCase();
  return crypto.createHash("sha256").update(`participante:${numero}`).digest("hex");
}

const intentosLoginParticipante = new MemoryStore();

const limiteLoginParticipante = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  store: intentosLoginParticipante,
  keyGenerator: req => claveLimiteParticipante(req.body?.numero_empleado),

  standardHeaders: "draft-8",
  legacyHeaders: false,

  // Los accesos correctos no consumen intentos.
  skipSuccessfulRequests: true,

  message: {
    mensaje:
      "Demasiados intentos incorrectos para este número de empleado. Espera 15 minutos antes de volver a intentarlo."
  }
});

const limiteResultados = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    mensaje:
      "Se recibieron demasiados registros desde esta conexión. Inténtalo más tarde."
  }
});

const pool = mysql.createPool(process.env.DATABASE_URL);

function normalizarNombre(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function esCursoUsoSeguroArmas(curso) {
  const nombreCurso =
    curso && typeof curso === "object"
      ? curso.nombre
      : curso;

  return (
    normalizarNombre(nombreCurso) ===
    NOMBRE_CURSO_RESTRINGIDO
  );
}

function participantePuedeAccederCurso(
  participante,
  curso
) {
  if (curso?.slug === "uso-correcto-extintor" && normalizarNombre(participante?.servicio) === "TURMA") {
    return false;
  }
  if (participante?.solo_consulta === true) return true;
  if (curso?.slug === MONTOCHOQUES_TURMA.SLUG || curso?.nombre === MONTOCHOQUES_TURMA.NOMBRE) {
    return normalizarNombre(participante?.servicio) === "TURMA";
  }

  // Central de Documentos solo recibe sus propias consignas, incluso si
  // un registro histórico usa otro slug o una variante del título.
  const esCentralDocs = [
    CENTRAL_DOCS_SERVICIO, "WALMART CENTRAL DE DOCUMENTOS",
    "WALMART CENTRAL DOCUMENTOS", "CENTRAL DE DOCUMENTOS", "CENTRAL DOCS"
  ].includes(normalizarNombre(participante?.servicio));
  const identidadCurso = normalizarNombre(
    [curso?.slug, curso?.nombre].filter(Boolean).join(" ")
  );
  if (esCentralDocs && /\bCONSIGNAS?\b/.test(identidadCurso)) {
    return curso?.slug === CENTRAL_DOCS_SLUG ||
      normalizarNombre(curso?.nombre) === normalizarNombre(CENTRAL_DOCS_NOMBRE);
  }

  if (
    curso?.slug === CENTRAL_DOCS_SLUG ||
    curso?.nombre === CENTRAL_DOCS_NOMBRE
  ) {
    return (
      normalizarNombre(participante?.servicio) ===
      CENTRAL_DOCS_SERVICIO
    );
  }

  if(curso?.slug==="codigos-emergencia-walmart"||curso?.nombre==="Códigos de emergencia — Walmart")return CONTROL_ACCESOS.servicioPermitido(participante?.servicio);
  if(curso?.slug==="control-accesos-walmart"||curso?.nombre==="Control de Accesos — Walmart")return CONTROL_ACCESOS.servicioPermitido(participante?.servicio);
  if(curso?.slug===NET_VET_SLUG||curso?.nombre===NET_VET_NOMBRE)return servicioNetVet(participante?.servicio);
  if(curso?.slug===FELIX.SLUG||curso?.nombre===FELIX.NOMBRE)return FELIX.servicioPermitido(participante?.servicio);
  if(curso?.slug===AZCAPOTZALCO.SLUG||curso?.nombre===AZCAPOTZALCO.NOMBRE)return AZCAPOTZALCO.servicioPermitido(participante?.servicio);
  if(curso?.slug===AZCAPOTZALCO_PATRULLEROS.SLUG||curso?.nombre===AZCAPOTZALCO_PATRULLEROS.NOMBRE)return AZCAPOTZALCO_PATRULLEROS.servicioPermitido(participante?.servicio);
  if(curso?.slug===DIAMANTE_SLUG||curso?.nombre===DIAMANTE_NOMBRE)return servicioDiamante(participante?.servicio);
  if(curso?.slug===LA_NARANJA_SLUG||curso?.nombre===LA_NARANJA_NOMBRE)return servicioLaNaranja(participante?.servicio);
  if (!esCursoUsoSeguroArmas(curso)) {
    return true;
  }

  return (
    normalizarNombre(
      participante?.servicio
    ) === SERVICIO_CURSO_RESTRINGIDO
  );
}

function validarTexto(valor, nombreCampo, longitudMaxima) {
  const limpio = String(valor || "").trim();

  if (!limpio) {
    const error = new Error(
      `Falta el campo obligatorio: ${nombreCampo}.`
    );
    error.codigo = 400;
    throw error;
  }

  if (limpio.length > longitudMaxima) {
    const error = new Error(
      `El campo ${nombreCampo} excede la longitud permitida.`
    );
    error.codigo = 400;
    throw error;
  }

  return limpio;
}

function compararSeguro(a, b) {
  const bufferA = Buffer.from(String(a || ""));
  const bufferB = Buffer.from(String(b || ""));

  if (bufferA.length !== bufferB.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufferA, bufferB);
}

function codificarBase64Url(valor) {
  return Buffer.from(valor).toString("base64url");
}

function crearTokenSesion(tipo, datos, duracionMinutos) {
  const ahora = Date.now();

  const cuerpoDatos = {
    tipo,
    ...datos,
    emitido: ahora,
    expira: ahora + duracionMinutos * 60 * 1000,
    nonce: crypto.randomBytes(16).toString("hex")
  };

  const cuerpo = codificarBase64Url(
    JSON.stringify(cuerpoDatos)
  );

  const firma = crypto
    .createHmac("sha256", process.env.SESSION_SECRET)
    .update(cuerpo)
    .digest("base64url");

  return `${cuerpo}.${firma}`;
}

function verificarTokenSesion(token, tipoEsperado) {
  try {
    const [cuerpo, firmaRecibida, sobrante] =
      String(token || "").split(".");

    if (!cuerpo || !firmaRecibida || sobrante !== undefined) {
      return null;
    }

    const firmaEsperada = crypto
      .createHmac("sha256", process.env.SESSION_SECRET)
      .update(cuerpo)
      .digest("base64url");

    if (!compararSeguro(firmaRecibida, firmaEsperada)) {
      return null;
    }

    const datos = JSON.parse(
      Buffer.from(cuerpo, "base64url").toString("utf8")
    );

    if (
      datos.tipo !== tipoEsperado ||
      !Number.isFinite(datos.expira) ||
      datos.expira <= Date.now()
    ) {
      return null;
    }

    return datos;
  } catch (error) {
    return null;
  }
}

function obtenerCookies(req) {
  const cookies = {};

  String(req.headers.cookie || "")
    .split(";")
    .forEach(parte => {
      const indice = parte.indexOf("=");

      if (indice < 1) {
        return;
      }

      const nombre = parte.slice(0, indice).trim();
      const valor = parte.slice(indice + 1).trim();

      try {
        cookies[nombre] = decodeURIComponent(valor);
      } catch (error) {
        cookies[nombre] = valor;
      }
    });

  return cookies;
}

function opcionesCookie(duracionMinutos) {
  return {
    httpOnly: true,
    secure: ES_PRODUCCION,
    sameSite:
      origenesPermitidos.size > 0
        ? "none"
        : "strict",
    path: "/",
    maxAge: duracionMinutos * 60 * 1000,
    priority: "high"
  };
}

function limpiarCookie(res, nombre) {
  res.clearCookie(nombre, {
    httpOnly: true,
    secure: ES_PRODUCCION,
    sameSite:
      origenesPermitidos.size > 0
        ? "none"
        : "strict",
    path: "/"
  });
}

async function obtenerAdministradorDesdeSesion(req) {
  const token = obtenerCookies(req)[COOKIE_ADMIN];
  const sesion = verificarTokenSesion(token, "admin");

  if (
    !sesion ||
    !Number.isInteger(Number(sesion.admin_id))
  ) {
    return null;
  }

  const [filas] = await pool.query(
    `SELECT
      id,
      usuario,
      nombre,
      rol,
      alcance,
      activo
     FROM usuarios_admin
     WHERE id = ?
       AND activo = 1
     LIMIT 1`,
    [Number(sesion.admin_id)]
  );

  return filas[0] || null;
}

async function requerirAdministrador(req, res, next) {
  try {
    const administrador =
      await obtenerAdministradorDesdeSesion(req);

    if (!administrador) {
      limpiarCookie(res, COOKIE_ADMIN);

      return res.status(401).json({
        mensaje:
          "Debes iniciar sesión para consultar esta información."
      });
    }

    res.set("Cache-Control", "no-store");
    req.administrador = administrador;
    if (administrador.alcance === "walmart" &&
        (req.method !== "GET" || !/^\/api\/(?:resultados(?:\/\d+\/detalle)?|walmart\/(?:resultados(?:\/\d+\/detalle)?|participantes|seguimiento)|admin\/(?:participantes|walmart\/seguimiento))$/.test(req.path))) {
      return res.status(403).json({mensaje:"Esta cuenta es de consulta exclusiva Walmart."});
    }
    next();
  } catch (error) {
    next(error);
  }
}

function requerirRolAdministrador(req, res, next) {
  if (req.administrador?.rol !== "administrador") {
    return res.status(403).json({
      mensaje:
        "Tu cuenta no tiene permiso para administrar usuarios."
    });
  }

  next();
}

const NOMBRE_CONSULTA_CURSOS = "REVISIÓN DE CURSOS";
const HASH_CONSULTA_CURSOS = process.env.PORTAL_CONSULTA_CLAVE_SHA256 || "";
const CONSULTA_CURSOS_HABILITADA = /^[a-f0-9]{64}$/.test(HASH_CONSULTA_CURSOS);
const VERSION_CONSULTA_CURSOS = crypto.createHash("sha256").update(HASH_CONSULTA_CURSOS).digest("hex");

function perfilConsultaCursos() {
  return {
    nombre: NOMBRE_CONSULTA_CURSOS,
    numero_empleado: "Consulta",
    servicio: "Todos los servicios",
    solo_consulta: true
  };
}

async function obtenerParticipanteDesdeSesion(req) {
  const tokenCookie =
    obtenerCookies(req)[COOKIE_PARTICIPANTE];
  const autorizacion = String(
    req.headers.authorization || ""
  );
  const tokenPortador = autorizacion
    .replace(/^Bearer\s+/i, "")
    .trim();
  const rutaTokenPermitida = [
    "/api/portal/session",
    "/api/portal/diamante/resultados",
    "/api/portal/la-naranja/resultados"
  ].includes(
    String(req.originalUrl || "")
      .split("?")[0]
  );

  const sesionConsulta = CONSULTA_CURSOS_HABILITADA
    ? verificarTokenSesion(tokenCookie, "consulta_cursos")
    : null;
  if (sesionConsulta && compararSeguro(
    sesionConsulta.version,
    VERSION_CONSULTA_CURSOS
  )) {
    return perfilConsultaCursos();
  }

  const sesionCookie = verificarTokenSesion(
    tokenCookie,
    "participante"
  );
  const sesionEvaluacion = verificarTokenSesion(
    rutaTokenPermitida ? tokenPortador : "",
    "evaluacion"
  );
  const sesion = sesionEvaluacion || sesionCookie;

  req.sesionEvaluacion =
    sesionEvaluacion || null;

  if (
    !sesion ||
    !Number.isInteger(Number(sesion.participante_id))
  ) {
    return null;
  }

  const [filas] = await pool.query(
    `SELECT
      id,
      numero_empleado,
      nombre,
      servicio,
      activo
     FROM participantes
     WHERE id = ?
       AND activo = 1
     LIMIT 1`,
    [Number(sesion.participante_id)]
  );

  const participante = filas[0] || null;

  // Normalización inmediata para registros históricos que aún dicen solo "Walmart".
  // Esto actualiza la BD y también la sesión actual, sin obligar al usuario a cerrar sesión.
  if (
    participante &&
    normalizarNombre(participante.servicio) === "WALMART"
  ) {
    await pool.query(
      `UPDATE participantes
       SET servicio = 'WALMART LA NARANJA'
       WHERE id = ?
         AND UPPER(TRIM(servicio)) = 'WALMART'`,
      [participante.id]
    );

    participante.servicio = "WALMART LA NARANJA";
  }

  return participante;
}

async function requerirParticipante(req, res, next) {
  try {
    const participante =
      await obtenerParticipanteDesdeSesion(req);

    if (!participante) {
      limpiarCookie(res, COOKIE_PARTICIPANTE);
      if(req.baseUrl === "/curso" && ["GET", "HEAD"].includes(req.method))return res.redirect(302, "/portal");

      return res.status(401).json({
        mensaje:
          "Debes identificarte para acceder a la capacitación."
      });
    }

    res.set("Cache-Control", "no-store");
    if (participante.solo_consulta && !["GET", "HEAD"].includes(req.method)) {
      return res.status(403).json({
        mensaje: "La cuenta de consulta permite revisar materiales. Usa una cuenta de participante para enviar evaluaciones."
      });
    }

    if (participante.solo_consulta && req.baseUrl !== "/curso" && req.path !== "/api/portal/cursos") {
      return res.status(403).json({ mensaje: "Esta función requiere una cuenta de participante." });
    }

    req.participante = participante;
    next();
  } catch (error) {
    next(error);
  }
}

function inyectarNonce(html, nonce) {
  return html
    .replaceAll("__CSP_NONCE__", nonce)
    .replace(
      /<script(?![^>]*\bnonce=)([^>]*)>/gi,
      `<script nonce="${nonce}"$1>`
    );
}

function enviarHtmlConNonce(res, ruta, tipo = "app") {
  try {
    const nonce = crypto
      .randomBytes(18)
      .toString("base64");

    const html = inyectarNonce(
      fs.readFileSync(ruta, "utf8"),
      nonce
    );

    const politica =
      tipo === "curso"
        ? [
            "default-src 'self'",
            `script-src 'self' 'nonce-${nonce}'`,
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data:",
            "media-src 'self'",
            "connect-src 'self'",
            "font-src 'self'",
            "object-src 'none'",
            "base-uri 'none'",
            "frame-ancestors 'none'",
            "form-action 'self'"
          ]
        : [
            "default-src 'self'",
            `script-src 'self' 'nonce-${nonce}'${tipo === "admin" ? " https://www.youtube.com https://s.ytimg.com" : ""}`,
            ...(tipo === "admin" ? ["frame-src https://www.youtube.com"] : []),
            `style-src 'self' 'nonce-${nonce}'`,
            "img-src 'self' data:",
            "connect-src 'self'",
            "font-src 'self'",
            "object-src 'none'",
            "base-uri 'none'",
            "frame-ancestors 'none'",
            "form-action 'self'"
          ];

    res.set({
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        politica.join("; ")
    });

    res.type("html").send(html);
  } catch (error) {
    console.error(
      `No fue posible cargar ${ruta}:`,
      error
    );

    res
      .status(500)
      .send(
        "No fue posible cargar la página solicitada."
      );
  }
}


function rutaEstaDentro(base, candidata) {
  const relativa = path.relative(
    path.resolve(base),
    path.resolve(candidata)
  );

  return (
    relativa === "" ||
    (
      !relativa.startsWith("..") &&
      !path.isAbsolute(relativa)
    )
  );
}

function limpiarRutaCatalogo(valor) {
  const ruta = String(valor || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .replace(/\/+$/, "");

  if (
    !ruta ||
    ruta.includes("://") ||
    ruta.startsWith("/") ||
    ruta.split("/").includes("..")
  ) {
    return "";
  }

  return ruta;
}

function normalizarSlugCurso(valor) {
  const slug = String(valor || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug;
}

function convertirEnteroEnRango(
  valor,
  predeterminado,
  minimo,
  maximo
) {
  const numero = Number(valor);

  if (
    !Number.isInteger(numero) ||
    numero < minimo ||
    numero > maximo
  ) {
    return predeterminado;
  }

  return numero;
}

function normalizarDefinicionCurso(
  entrada,
  carpetaPredeterminada = ""
) {
  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    return null;
  }

  const slug = normalizarSlugCurso(
    entrada.slug ||
    entrada.id ||
    entrada.curso_slug
  );

  const nombre = String(
    entrada.nombre ||
    entrada.curso ||
    ""
  ).trim();

  if (!slug || !nombre) {
    return null;
  }

  const carpeta =
    limpiarRutaCatalogo(
      entrada.carpeta_assets ||
      entrada.carpeta ||
      entrada.ruta ||
      carpetaPredeterminada ||
      slug
    );

  const archivoHtml =
    limpiarRutaCatalogo(
      entrada.archivo_html ||
      entrada.archivo ||
      "index.html"
    );

  if (!carpeta || !archivoHtml) {
    return null;
  }

  const escalaOrigen =
    Number(
      entrada.calificacion_maxima_origen ??
      entrada.escala_origen ??
      100
    ) === 10
      ? 10
      : 100;

  return {
    nombre: nombre.slice(0, 150),
    slug,
    descripcion: String(
      entrada.descripcion || ""
    ).trim().slice(0, 500) || null,
    archivo_html: archivoHtml,
    carpeta_assets: carpeta,
    activo:
      entrada.activo === undefined
        ? 1
        : entrada.activo
          ? 1
          : 0,
    orden: convertirEnteroEnRango(
      entrada.orden,
      100,
      0,
      100000
    ),
    calificacion_aprobatoria: CALIFICACION_APROBATORIA,
    calificacion_maxima_origen:
      escalaOrigen
  };
}

function leerJsonSeguro(ruta) {
  try {
    return JSON.parse(
      fs.readFileSync(ruta, "utf8")
    );
  } catch (error) {
    console.warn(
      `No fue posible leer ${ruta}:`,
      error.message
    );

    return null;
  }
}

function descubrirCursosDelRepositorio() {
  const encontrados = new Map();

  if (fs.existsSync(ARCHIVO_CATALOGO_CURSOS)) {
    const catalogo =
      leerJsonSeguro(
        ARCHIVO_CATALOGO_CURSOS
      );

    const entradas = Array.isArray(catalogo)
      ? catalogo
      : Array.isArray(catalogo?.cursos)
        ? catalogo.cursos
        : [];

    for (const entrada of entradas) {
      const curso =
        normalizarDefinicionCurso(
          entrada
        );

      if (curso) {
        encontrados.set(
          curso.slug,
          curso
        );
      }
    }
  }

  const elementos = fs.readdirSync(
    __dirname,
    {
      withFileTypes: true
    }
  );

  for (const elemento of elementos) {
    if (
      !elemento.isDirectory() ||
      DIRECTORIOS_IGNORADOS.has(
        elemento.name
      )
    ) {
      continue;
    }

    const rutaMeta = path.join(
      __dirname,
      elemento.name,
      ARCHIVO_META_CURSO
    );

    if (!fs.existsSync(rutaMeta)) {
      continue;
    }

    const entrada =
      leerJsonSeguro(rutaMeta);

    const curso =
      normalizarDefinicionCurso(
        entrada,
        elemento.name
      );

    if (curso) {
      encontrados.set(
        curso.slug,
        curso
      );
    }
  }

  return [...encontrados.values()];
}

async function agregarColumnaSiFalta(
  tabla,
  columna,
  definicion
) {
  const [filas] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [tabla, columna]
  );

  if (
    Number(
      filas[0]?.total || 0
    ) === 0
  ) {
    await pool.query(
      `ALTER TABLE \`${tabla}\`
       ADD COLUMN \`${columna}\`
       ${definicion}`
    );
  }
}

async function sincronizarCursosDesdeRepositorio() {
  const cursos =
    descubrirCursosDelRepositorio();

  for (const curso of cursos) {
    const baseProyecto =
      path.resolve(__dirname);

    const carpetaCurso =
      path.resolve(
        __dirname,
        curso.carpeta_assets
      );

    const archivoCurso =
      path.resolve(
        carpetaCurso,
        curso.archivo_html
      );

    if (
      !rutaEstaDentro(
        baseProyecto,
        carpetaCurso
      ) ||
      !rutaEstaDentro(
        carpetaCurso,
        archivoCurso
      )
    ) {
      console.warn(
        `Se ignoró el curso ${curso.slug}: la ruta no es válida.`
      );
      continue;
    }

    if (
      !fs.existsSync(archivoCurso) ||
      !fs.statSync(
        archivoCurso
      ).isFile()
    ) {
      console.warn(
        `Se ignoró el curso ${curso.slug}: no existe ${curso.carpeta_assets}/${curso.archivo_html}.`
      );
      continue;
    }

    await pool.query(
      `INSERT INTO cursos_capacitacion
        (
          nombre,
          slug,
          descripcion,
          archivo_html,
          carpeta_assets,
          activo,
          orden,
          calificacion_aprobatoria,
          calificacion_maxima_origen
        )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         nombre =
           VALUES(nombre),
         descripcion =
           VALUES(descripcion),
         archivo_html =
           VALUES(archivo_html),
         carpeta_assets =
           VALUES(carpeta_assets),
         activo =
           VALUES(activo),
         orden =
           VALUES(orden),
         calificacion_aprobatoria =
           VALUES(calificacion_aprobatoria),
         calificacion_maxima_origen =
           VALUES(calificacion_maxima_origen)`,
      [
        curso.nombre,
        curso.slug,
        curso.descripcion,
        curso.archivo_html,
        curso.carpeta_assets,
        curso.activo,
        curso.orden,
        curso.calificacion_aprobatoria,
        curso.calificacion_maxima_origen
      ]
    );

    console.log(
      `Curso sincronizado: ${curso.nombre} (${curso.slug}).`
    );
  }
}

function crearNombreBloqueo(numeroEmpleado, curso) {
  const hash = crypto
    .createHash("sha256")
    .update(`${numeroEmpleado}__${curso}`)
    .digest("hex")
    .slice(0, 48);

  return `galeam_intento_${hash}`;
}

function obtenerEscalaDeEntrada(
  curso,
  calificacionMaximaRecibida
) {
  if (
    calificacionMaximaRecibida !== undefined &&
    calificacionMaximaRecibida !== null &&
    calificacionMaximaRecibida !== ""
  ) {
    const escala = Number(
      calificacionMaximaRecibida
    );

    if (escala !== 10 && escala !== 100) {
      const error = new Error(
        "La calificación máxima de origen debe ser 10 o 100."
      );
      error.codigo = 400;
      throw error;
    }

    return escala;
  }

  return String(curso || "")
    .toLowerCase()
    .includes("arma")
    ? 10
    : 100;
}

function normalizarCalificacion(
  curso,
  calificacionRecibida,
  calificacionMaximaRecibida
) {
  const calificacion = Number(
    calificacionRecibida
  );

  const escalaEntrada =
    obtenerEscalaDeEntrada(
      curso,
      calificacionMaximaRecibida
    );

  if (!Number.isInteger(calificacion)) {
    const error = new Error(
      "La calificación debe ser un número entero."
    );
    error.codigo = 400;
    throw error;
  }

  if (
    calificacion < 0 ||
    calificacion > escalaEntrada
  ) {
    const error = new Error(
      `La calificación debe estar entre 0 y ${escalaEntrada}.`
    );
    error.codigo = 400;
    throw error;
  }

  return escalaEntrada === 10
    ? calificacion * 10
    : calificacion;
}

function normalizarErrores(errores) {
  if (
    errores === undefined ||
    errores === null
  ) {
    return null;
  }

  if (!Array.isArray(errores)) {
    const error = new Error(
      "El campo respuestas_incorrectas debe ser un arreglo."
    );
    error.codigo = 400;
    throw error;
  }

  if (errores.length > 100) {
    const error = new Error(
      "Se recibieron demasiadas respuestas incorrectas."
    );
    error.codigo = 400;
    throw error;
  }

  return errores.map((respuesta, indice) => {
    const numero = Number(
      respuesta?.numero ??
        respuesta?.pregunta_numero ??
        indice + 1
    );

    const pregunta = String(
      respuesta?.pregunta ?? ""
    ).trim();

    const respuestaUsuario = String(
      respuesta?.respuesta_usuario ??
        respuesta?.respondio ??
        ""
    ).trim();

    const respuestaCorrecta = String(
      respuesta?.respuesta_correcta ??
        respuesta?.correcta ??
        ""
    ).trim();

    if (
      !Number.isInteger(numero) ||
      numero < 1 ||
      numero > 100
    ) {
      const error = new Error(
        "Cada respuesta incorrecta debe incluir un número de pregunta válido."
      );
      error.codigo = 400;
      throw error;
    }

    if (
      !pregunta ||
      !respuestaUsuario ||
      !respuestaCorrecta
    ) {
      const error = new Error(
        "Cada respuesta incorrecta debe incluir pregunta, respuesta del participante y respuesta correcta."
      );
      error.codigo = 400;
      throw error;
    }

    if (
      pregunta.length > 1200 ||
      respuestaUsuario.length > 300 ||
      respuestaCorrecta.length > 300
    ) {
      const error = new Error(
        "Una de las respuestas enviadas excede la longitud permitida."
      );
      error.codigo = 400;
      throw error;
    }

    return {
      numero,
      pregunta,
      respuesta_usuario: respuestaUsuario,
      respuesta_correcta: respuestaCorrecta
    };
  });
}

function normalizarModalidad(modalidad) {
  const valor = String(
    modalidad || "E-LEARNING"
  ).trim().toUpperCase();

  if (
    valor !== "E-LEARNING" &&
    valor !== "PRESENCIAL"
  ) {
    const error = new Error(
      "La modalidad debe ser E-LEARNING o PRESENCIAL."
    );
    error.codigo = 400;
    throw error;
  }

  return valor;
}

async function guardarResultado({
  nombre,
  numeroEmpleado,
  servicio,
  curso,
  calificacionRecibida,
  calificacionMaximaRecibida,
  totalPreguntasRecibido,
  erroresRecibidos,
  respuestasCompletasRecibidas = null,
  modalidadRecibida = "E-LEARNING",
  envioId = null,
  huellaEnvio = null,
  calificacionAprobatoria =
    CALIFICACION_APROBATORIA
}) {
  let conexion;
  let bloqueoObtenido = false;
  let nombreBloqueo = null;
  let transaccionIniciada = false;

  try {
    const calificacion =
      normalizarCalificacion(
        curso,
        calificacionRecibida,
        calificacionMaximaRecibida
      );

    let totalPreguntas = null;

    if (
      totalPreguntasRecibido !== undefined &&
      totalPreguntasRecibido !== null &&
      totalPreguntasRecibido !== ""
    ) {
      totalPreguntas = Number(
        totalPreguntasRecibido
      );

      if (
        !Number.isInteger(totalPreguntas) ||
        totalPreguntas < 1 ||
        totalPreguntas > 100
      ) {
        const error = new Error(
          "El total de preguntas debe ser un entero entre 1 y 100."
        );
        error.codigo = 400;
        throw error;
      }
    }

    const respuestasIncorrectas =
      normalizarErrores(erroresRecibidos);

    const modalidad =
      normalizarModalidad(modalidadRecibida);

    if (
      totalPreguntas !== null &&
      respuestasIncorrectas !== null &&
      respuestasIncorrectas.length >
        totalPreguntas
    ) {
      const error = new Error(
        "La cantidad de respuestas incorrectas no puede superar el total de preguntas."
      );
      error.codigo = 400;
      throw error;
    }

    const aprobado =
      calificacion >=
      CALIFICACION_APROBATORIA;

    conexion = await pool.getConnection();

    nombreBloqueo = crearNombreBloqueo(
      numeroEmpleado,
      curso
    );

    const [resultadoBloqueo] =
      await conexion.query(
        "SELECT GET_LOCK(?, 10) AS obtenido",
        [nombreBloqueo]
      );

    bloqueoObtenido =
      Number(
        resultadoBloqueo[0].obtenido
      ) === 1;

    if (!bloqueoObtenido) {
      const error = new Error(
        "No fue posible asignar el intento en este momento. Inténtalo nuevamente."
      );
      error.codigo = 503;
      throw error;
    }

    await conexion.beginTransaction();
    transaccionIniciada = true;

    // Bajo el mismo bloqueo y transacción que la calificación: reintentar no duplica intentos.
    if (envioId) {
      const [envios] = await conexion.query('SELECT numero_empleado, curso, huella, resultado FROM envios_elearning WHERE envio_id = ?', [envioId]);
      if (envios.length) {
        const anterior = envios[0];
        if (String(anterior.numero_empleado) !== String(numeroEmpleado) || anterior.curso !== curso || anterior.huella !== huellaEnvio) {
          const error = new Error('El identificador de envío ya corresponde a otro resultado.'); error.codigo = 409; throw error;
        }
        const guardado = typeof anterior.resultado === 'string' ? JSON.parse(anterior.resultado) : anterior.resultado;
        await conexion.commit(); transaccionIniciada = false;
        return { ...guardado, intento: 1 };
      }
    }

    const [filasPrevias] =
      await conexion.query(
        `SELECT
          GREATEST(
            COALESCE(MAX(intento), 0),
            COUNT(*)
          ) AS ultimo_intento
         FROM resultados_capacitacion
         WHERE numero_empleado = ?
           AND curso = ?`,
        [numeroEmpleado, curso]
      );

    // El bloqueo por persona y curso evita dos envíos simultáneos.
    // Un reenvío idéntico ya se resolvió antes mediante envioId.
    if (Number(filasPrevias[0].ultimo_intento) > 0) {
      const error = new Error("Ya realizaste tu único intento de este curso. Consulta tu resultado en el portal.");
      error.codigo = 409;
      throw error;
    }

    const intento = 1;

    const [resultado] =
      await conexion.query(
        `INSERT INTO resultados_capacitacion
          (
            nombre,
            numero_empleado,
            servicio,
            curso,
            modalidad,
            calificacion,
            calificacion_maxima,
            total_preguntas,
            respuestas_incorrectas,
            respuestas_completas,
            aprobado,
            intento
          )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          nombre,
          numeroEmpleado,
          servicio,
          curso,
          modalidad,
          calificacion,
          CALIFICACION_MAXIMA,
          totalPreguntas,
          respuestasIncorrectas === null
            ? null
            : JSON.stringify(
                respuestasIncorrectas
              ),
          respuestasCompletasRecibidas === null
            ? null
            : JSON.stringify(respuestasCompletasRecibidas),
          aprobado,
          intento
        ]
      );

    if (envioId) {
      await conexion.query('INSERT INTO envios_elearning (envio_id, numero_empleado, curso, huella, resultado) VALUES (?, ?, ?, ?, ?)', [envioId, numeroEmpleado, curso, huellaEnvio, JSON.stringify({id:resultado.insertId,intento,calificacion,aprobado,modalidad})]);
    }

    await conexion.commit();
    transaccionIniciada = false;

    return {
      id: resultado.insertId,
      intento,
      calificacion,
      aprobado,
      modalidad
    };
  } catch (error) {
    if (
      conexion &&
      transaccionIniciada
    ) {
      await conexion.rollback();
    }

    throw error;
  } finally {
    if (
      conexion &&
      bloqueoObtenido &&
      nombreBloqueo
    ) {
      try {
        await conexion.query(
          "SELECT RELEASE_LOCK(?)",
          [nombreBloqueo]
        );
      } catch (error) {
        console.error(
          "No fue posible liberar el bloqueo:",
          error
        );
      }
    }

    if (conexion) {
      conexion.release();
    }
  }
}


async function corregirModalidadesHistoricas() {
  // Todo registro genérico "Walmart" corresponde actualmente a Walmart La Naranja.
  const [correccionParticipantesWalmart] = await pool.query(
    `UPDATE participantes
     SET servicio = 'WALMART LA NARANJA'
     WHERE UPPER(TRIM(servicio)) = 'WALMART'`
  );

  const [correccionResultadosWalmart] = await pool.query(
    `UPDATE resultados_capacitacion
     SET servicio = 'WALMART LA NARANJA'
     WHERE UPPER(TRIM(servicio)) = 'WALMART'`
  );

  const [correccionPericentro] = await pool.query(
    `UPDATE resultados_capacitacion
     SET modalidad = 'PRESENCIAL'
     WHERE modalidad <> 'PRESENCIAL'
       AND (
         curso = 'Consignas específicas — Walmart Pericentro'
         OR UPPER(TRIM(servicio)) IN (
           'WALMART PERICENTRO',
           'PERICENTRO'
         )
       )`
  );

  // Félix Cuevas ya tiene ambas modalidades. No reclasificar por servicio al arrancar.
  const correccionFelixCuevas = { affectedRows: 0 };

  const [correccionOmar] = await pool.query(
    `UPDATE resultados_capacitacion
     SET modalidad = 'E-LEARNING'
     WHERE numero_empleado = '5417'
       AND curso = ?
       AND modalidad = 'PRESENCIAL'`,
    [NET_VET_NOMBRE]
  );

  console.log(
    `Servicios Walmart→La Naranja: participantes ${correccionParticipantesWalmart.affectedRows}, resultados ${correccionResultadosWalmart.affectedRows}. Modalidades corregidas: Pericentro ${correccionPericentro.affectedRows}, Félix Cuevas ${correccionFelixCuevas.affectedRows}, Omar 5417 ${correccionOmar.affectedRows}.`
  );
}

async function inicializarBase() {
  const rutaCursoIngenieriaSocial = path.join(
    __dirname,
    "curso-ingenieria-social.html"
  );

  if (!fs.existsSync(rutaCursoIngenieriaSocial)) {
    throw new Error(
      "Falta el archivo curso-ingenieria-social.html en la raíz del proyecto."
    );
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS usuarios_admin (
      id INT NOT NULL AUTO_INCREMENT,
      usuario VARCHAR(100) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      nombre VARCHAR(150) NOT NULL,
      rol ENUM(
        'administrador',
        'consulta'
      ) NOT NULL DEFAULT 'consulta',
      activo TINYINT(1) NOT NULL DEFAULT 1,
      fecha_creacion TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
      ultimo_acceso DATETIME NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uk_usuarios_admin_usuario (
        usuario
      )
    ) ENGINE=InnoDB
      DEFAULT CHARSET=utf8mb4
      COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS participantes (
      id INT NOT NULL AUTO_INCREMENT,
      numero_empleado VARCHAR(50) NOT NULL,
      nombre VARCHAR(150) NOT NULL,
      nombre_normalizado VARCHAR(150) NOT NULL,
      servicio VARCHAR(100) NULL,
      activo TINYINT(1) NOT NULL DEFAULT 1,
      fecha_creacion TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
      ultimo_acceso DATETIME NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uk_participantes_numero (
        numero_empleado
      ),
      KEY idx_participantes_nombre (
        nombre_normalizado
      )
    ) ENGINE=InnoDB
      DEFAULT CHARSET=utf8mb4
      COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cursos_capacitacion (
      id INT NOT NULL AUTO_INCREMENT,
      nombre VARCHAR(150) NOT NULL,
      slug VARCHAR(150) NOT NULL,
      descripcion VARCHAR(500) NULL,
      archivo_html VARCHAR(255) NOT NULL,
      carpeta_assets VARCHAR(255)
        NOT NULL DEFAULT '.',
      activo TINYINT(1) NOT NULL DEFAULT 1,
      orden INT NOT NULL DEFAULT 0,
      calificacion_aprobatoria INT NOT NULL DEFAULT 80,
      calificacion_maxima_origen INT NOT NULL DEFAULT 100,
      fecha_creacion TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_cursos_slug (slug),
      UNIQUE KEY uk_cursos_nombre (nombre)
    ) ENGINE=InnoDB
      DEFAULT CHARSET=utf8mb4
      COLLATE=utf8mb4_unicode_ci
  `);

  await agregarColumnaSiFalta("usuarios_admin", "alcance", "ENUM('todos','walmart') NOT NULL DEFAULT 'todos'");

  await agregarColumnaSiFalta(
    "resultados_capacitacion",
    "respuestas_completas",
    "JSON NULL AFTER `respuestas_incorrectas`"
  );

  await agregarColumnaSiFalta(
    "resultados_capacitacion",
    "modalidad",
    "ENUM('E-LEARNING','PRESENCIAL') NOT NULL DEFAULT 'E-LEARNING' AFTER `curso`"
  );

  await agregarColumnaSiFalta(
    "cursos_capacitacion",
    "calificacion_aprobatoria",
    "INT NOT NULL DEFAULT 80 AFTER `orden`"
  );

  // Criterio global: ningún curso puede conservar un mínimo distinto de 80/100.
  await pool.query(
    "UPDATE cursos_capacitacion SET calificacion_aprobatoria = ?",
    [CALIFICACION_APROBATORIA]
  );

  await agregarColumnaSiFalta(
    "cursos_capacitacion",
    "calificacion_maxima_origen",
    "INT NOT NULL DEFAULT 100 AFTER `calificacion_aprobatoria`"
  );

  await pool.query(
    `INSERT INTO usuarios_admin
      (
        usuario,
        password_hash,
        nombre,
        rol,
        activo
      )
     VALUES (?, ?, ?, 'administrador', 1)
     ON DUPLICATE KEY UPDATE
       password_hash =
         VALUES(password_hash),
       activo = 1`,
    [
      String(process.env.ADMIN_USER).trim(),
      String(
        process.env.ADMIN_PASSWORD_HASH
      ).trim(),
      "Administrador"
    ]
  );

  await pool.query(
    `INSERT INTO cursos_capacitacion
      (
        nombre,
        slug,
        descripcion,
        archivo_html,
        carpeta_assets,
        activo,
        orden,
        calificacion_aprobatoria,
        calificacion_maxima_origen
      )
     VALUES (?, ?, ?, ?, ?, 1, 1, 80, 100)
     ON DUPLICATE KEY UPDATE
       descripcion =
         VALUES(descripcion),
       archivo_html =
         VALUES(archivo_html),
       carpeta_assets =
         VALUES(carpeta_assets),
       activo = 1,
       orden = 1,
       calificacion_aprobatoria = 80,
       calificacion_maxima_origen = 100`,
    [
      "Ingeniería Social (llamada de extorsión)",
      "ingenieria-social",
      "Reconoce técnicas de manipulación, señales de alerta y el protocolo de actuación ante una llamada de extorsión.",
      "curso-ingenieria-social.html",
      "."
    ]
  );

  await pool.query(`CREATE TABLE IF NOT EXISTS envios_elearning (
    envio_id VARCHAR(64) NOT NULL PRIMARY KEY,
    numero_empleado VARCHAR(50) NOT NULL,
    curso VARCHAR(150) NOT NULL,
    huella CHAR(64) NOT NULL,
    resultado JSON NOT NULL,
    creado TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await sincronizarCursosDesdeRepositorio();

  const [resultados] =
    await pool.query(
      `SELECT
        nombre,
        numero_empleado,
        servicio
       FROM resultados_capacitacion
       WHERE numero_empleado IS NOT NULL
         AND TRIM(numero_empleado) <> ''
         AND nombre IS NOT NULL
         AND TRIM(nombre) <> ''
       ORDER BY fecha DESC, id DESC`
    );

  const vistos = new Set();

  for (const fila of resultados) {
    const numero = String(
      fila.numero_empleado || ""
    ).trim();

    if (
      !numero ||
      vistos.has(numero.toLowerCase())
    ) {
      continue;
    }

    vistos.add(numero.toLowerCase());

    const nombre = String(
      fila.nombre || ""
    ).trim();

    await pool.query(
      `INSERT IGNORE INTO participantes
        (
          numero_empleado,
          nombre,
          nombre_normalizado,
          servicio,
          activo
        )
       VALUES (?, ?, ?, ?, 1)`,
      [
        numero,
        nombre,
        normalizarNombre(nombre),
        String(
          fila.servicio || ""
        ).trim() || null
      ]
    );
  }


}

app.get("/", (req, res) => {
  res.send(
    "API de Capacitación funcionando. Portal: /portal · Administración: /admin"
  );
});

app.get("/api/prueba", (req, res) => {
  res.json({
    mensaje:
      "La API está funcionando.",
    sistema:
      "Capacitación",
    portal: "/portal",
    administracion: "/admin"
  });
});

app.get("/media/walmart-login-loop.mp4", (req,res) => {
  res.set("Cache-Control", "public, max-age=86400");
  res.sendFile(path.join(__dirname,"media","walmart-login-loop.mp4"));
});
app.get(["/admin-walmart", "/admin-walmart/"], (req,res) => {
  enviarHtmlConNonce(res, path.join(__dirname,"admin-walmart.html"));
});

app.get("/admin", (req, res) => {
  enviarHtmlConNonce(
    res,
    path.join(__dirname, "admin.html"),
    "admin"
  );
});

app.get(
  "/api/admin/musica/buscar",
  requerirAdministrador,
  rateLimit({ windowMs: 60_000, limit: 10 }),
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    const consulta = String(req.query.q || "").trim();
    if (!consulta || consulta.length > 100) return res.status(400).json({ mensaje: "Escribe una canción o un artista." });
    const clave = process.env.YOUTUBE_DATA_API_KEY;
    if (!clave) return res.json({ disponible: false, resultados: [] });

    try {
      const url = new URL("https://www.googleapis.com/youtube/v3/search");
      url.search = new URLSearchParams({
        key: clave, q: consulta, part: "snippet", type: "video",
        videoEmbeddable: "true", maxResults: "8"
      });
      const respuesta = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!respuesta.ok) return res.status(502).json({ mensaje: "La búsqueda integrada de YouTube no está disponible en este momento." });
      const datos = await respuesta.json();
      res.json({
        disponible: true,
        resultados: (datos.items || []).map(item => ({
          id: item.id.videoId,
          titulo: item.snippet.title,
          canal: item.snippet.channelTitle
        }))
      });
    } catch {
      res.status(502).json({ mensaje: "La búsqueda integrada de YouTube no está disponible en este momento." });
    }
  }
);

app.get("/admin/", (req, res) => {
  res.redirect(302, "/admin");
});

app.get("/admin.html", (req, res) => {
  res.redirect(302, "/admin");
});

app.use("/pwa", express.static(path.join(__dirname, "pwa"), { index: false }));

app.get("/hoplon.gif", (req, res) => {
  res.sendFile(path.join(__dirname, "hoplon.gif"));
});

app.get("/portal", (req, res) => {
  enviarHtmlConNonce(
    res,
    path.join(__dirname, "portal.html")
  );
});

app.get("/portal/", (req, res) => {
  res.redirect(302, "/portal");
});

app.get(
  "/api/admin/session",
  async (req, res) => {
    try {
      const administrador =
        await obtenerAdministradorDesdeSesion(
          req
        );

      res.set(
        "Cache-Control",
        "no-store"
      );

      if (!administrador) {
        return res
          .status(401)
          .json({
            autenticado: false
          });
      }

      res.json({
        autenticado: true,
        usuario: administrador.usuario,
        nombre: administrador.nombre,
        alcance: administrador.alcance,
        rol: administrador.rol
      });
    } catch (error) {
      res.status(500).json({
        mensaje:
          "No fue posible revisar la sesión."
      });
    }
  }
);

app.post(
  "/api/admin/login",
  limiteLoginAdmin,
  async (req, res) => {
    try {
      const usuario = validarTexto(
        req.body.usuario,
        "usuario",
        100
      );

      const clave = validarTexto(
        req.body.clave,
        "contraseña",
        200
      );

      const [filas] =
        await pool.query(
          `SELECT
            id,
            usuario,
            password_hash,
            nombre,
            rol,
            alcance,
            activo
           FROM usuarios_admin
           WHERE usuario = ?
           LIMIT 1`,
          [usuario]
        );

      const administrador = filas[0];

      const hashComparacion =
        administrador?.password_hash ||
        process.env.ADMIN_PASSWORD_HASH;

      const claveValida =
        await bcrypt.compare(
          clave,
          hashComparacion
        );

      if (
        !administrador ||
        !administrador.activo ||
        !claveValida
      ) {
        return res
          .status(401)
          .json({
            mensaje:
              "Usuario o contraseña incorrectos."
          });
      }

      await pool.query(
        `UPDATE usuarios_admin
         SET ultimo_acceso = NOW()
         WHERE id = ?`,
        [administrador.id]
      );

      const token = crearTokenSesion(
        "admin",
        {
          admin_id: administrador.id
        },
        SESION_ADMIN_MINUTOS
      );

      res.cookie(
        COOKIE_ADMIN,
        token,
        opcionesCookie(
          SESION_ADMIN_MINUTOS
        )
      );

      res.set(
        "Cache-Control",
        "no-store"
      );

      res.json({
        mensaje: "Acceso autorizado.",
        usuario: administrador.usuario,
        nombre: administrador.nombre,
        alcance: administrador.alcance,
        rol: administrador.rol
      });
    } catch (error) {
      console.error(
        "Error al iniciar sesión administrativa:",
        error
      );

      res
        .status(error.codigo || 500)
        .json({
          mensaje:
            error.codigo === 400
              ? error.message
              : "No fue posible iniciar sesión."
        });
    }
  }
);

app.post(
  "/api/admin/logout",
  (req, res) => {
    limpiarCookie(
      res,
      COOKIE_ADMIN
    );

    res.set(
      "Cache-Control",
      "no-store"
    );

    res.json({
      mensaje:
        "Sesión cerrada correctamente."
    });
  }
);

app.get(
  "/api/admin/usuarios",
  requerirAdministrador,
  requerirRolAdministrador,
  async (req, res) => {
    const [filas] =
      await pool.query(
        `SELECT
          id,
          usuario,
          nombre,
          rol,
          activo,
          fecha_creacion,
          ultimo_acceso
         FROM usuarios_admin
         ORDER BY activo DESC,
                  usuario ASC`
      );

    res.json(filas);
  }
);

app.post(
  "/api/admin/usuarios",
  requerirAdministrador,
  requerirRolAdministrador,
  async (req, res) => {
    try {
      const usuario = validarTexto(
        req.body.usuario,
        "usuario",
        100
      )
        .toLowerCase()
        .replace(/\s+/g, "_");

      const nombre = validarTexto(
        req.body.nombre,
        "nombre",
        150
      );

      const clave = validarTexto(
        req.body.clave,
        "contraseña",
        200
      );

      const rol =
        req.body.rol ===
        "administrador" && req.body.alcance !== "walmart"
          ? "administrador"
          : "consulta";

      if (
        !/^[a-z0-9._-]{3,100}$/.test(
          usuario
        )
      ) {
        return res
          .status(400)
          .json({
            mensaje:
              "El usuario debe tener al menos 3 caracteres y usar letras, números, punto, guion o guion bajo."
          });
      }

      const alcance = req.body.alcance === "walmart" ? "walmart" : "todos";

      const hash =
        await bcrypt.hash(
          clave,
          12
        );

      const [resultado] =
        await pool.query(
          `INSERT INTO usuarios_admin
            (
              usuario,
              password_hash,
              nombre,
              rol,
              alcance,
              activo
            )
           VALUES (?, ?, ?, ?, ?, 1)`,
          [
            usuario,
            hash,
            nombre,
            rol,
            alcance
          ]
        );

      res.status(201).json({
        mensaje:
          "Usuario administrativo creado.",
        id: resultado.insertId,
        usuario,
        nombre,
        rol
      });
    } catch (error) {
      if (
        error.code ===
        "ER_DUP_ENTRY"
      ) {
        return res
          .status(409)
          .json({
            mensaje:
              "Ese usuario ya existe."
          });
      }

      console.error(
        "Error al crear usuario administrativo:",
        error
      );

      res
        .status(error.codigo || 500)
        .json({
          mensaje:
            error.codigo === 400
              ? error.message
              : "No fue posible crear el usuario."
        });
    }
  }
);

app.patch(
  "/api/admin/usuarios/:id/contrasena",
  requerirAdministrador,
  requerirRolAdministrador,
  async (req, res) => {
    try {
      const id = Number(
        req.params.id
      );

      if (
        !Number.isInteger(id) ||
        id < 1
      ) {
        return res
          .status(400)
          .json({
            mensaje:
              "Usuario no válido."
          });
      }

      const clave = validarTexto(
        req.body.clave,
        "contraseña nueva",
        200
      );

      const confirmacion =
        validarTexto(
          req.body.confirmacion,
          "confirmación de contraseña",
          200
        );

      if (
        clave !== confirmacion
      ) {
        return res
          .status(400)
          .json({
            mensaje:
              "Las contraseñas no coinciden."
          });
      }

      const [usuarios] =
        await pool.query(
          `SELECT
            id,
            usuario,
            nombre
           FROM usuarios_admin
           WHERE id = ?
           LIMIT 1`,
          [id]
        );

      if (!usuarios.length) {
        return res
          .status(404)
          .json({
            mensaje:
              "No se encontró el usuario administrativo."
          });
      }

      const hash =
        await bcrypt.hash(
          clave,
          12
        );

      await pool.query(
        `UPDATE usuarios_admin
         SET password_hash = ?
         WHERE id = ?`,
        [hash, id]
      );

      res.json({
        mensaje:
          `Contraseña actualizada para ${usuarios[0].usuario}.`
      });
    } catch (error) {
      console.error(
        "Error al cambiar contraseña administrativa:",
        error
      );

      res
        .status(error.codigo || 500)
        .json({
          mensaje:
            error.codigo === 400
              ? error.message
              : "No fue posible cambiar la contraseña."
        });
    }
  }
);

app.patch(
  "/api/admin/usuarios/:id/estado",
  requerirAdministrador,
  requerirRolAdministrador,
  async (req, res) => {
    const id = Number(
      req.params.id
    );

    const activo =
      Number(req.body.activo) === 1
        ? 1
        : 0;

    if (
      !Number.isInteger(id) ||
      id < 1
    ) {
      return res
        .status(400)
        .json({
          mensaje:
            "Usuario no válido."
        });
    }

    if (
      id ===
        Number(
          req.administrador.id
        ) &&
      activo === 0
    ) {
      return res
        .status(400)
        .json({
          mensaje:
            "No puedes desactivar la cuenta con la que iniciaste sesión."
        });
    }

    await pool.query(
      `UPDATE usuarios_admin
       SET activo = ?
       WHERE id = ?`,
      [activo, id]
    );

    res.json({
      mensaje: activo
        ? "Usuario activado."
        : "Usuario desactivado."
    });
  }
);

app.get(
  ["/api/admin/participantes", "/api/walmart/participantes"],
  requerirAdministrador,
  async (req, res) => {
    const [filas] =
      await pool.query(
        `SELECT
          id,
          numero_empleado,
          nombre,
          servicio,
          activo,
          fecha_creacion,
          ultimo_acceso
         FROM participantes
         ORDER BY activo DESC,
                  nombre ASC
         `
      );

    res.json((req.administrador.alcance === "walmart" || req.path.startsWith("/api/walmart/")) ? filas.filter(p => CONTROL_ACCESOS.servicioPermitido(p.servicio)) : filas);
  }
);


app.get(["/api/admin/walmart/seguimiento", "/api/walmart/seguimiento"], requerirAdministrador, async (req,res,next)=>{
 try {
  const [personas]=await pool.query('SELECT numero_empleado,nombre,servicio,activo FROM participantes');
  const fechasAlta=new Map(PADRON_WALMART.participantes.map(p=>[String(p.numero_empleado),p.fecha_alta]));
  const plantilla=personas.filter(p=>CONTROL_ACCESOS.servicioPermitido(p.servicio)).map(p=>({...p,fecha_alta:fechasAlta.get(String(p.numero_empleado))||null}));
  const [evaluaciones]=await pool.query('SELECT numero_empleado,curso,modalidad FROM resultados_capacitacion');
  const resultados=WALMART_PRESENCIAL.combinar(evaluaciones,await WALMART_PRESENCIAL.listar(pool));
  const [catalogo]=await pool.query('SELECT nombre,slug FROM cursos_capacitacion WHERE activo=1 ORDER BY orden,nombre');
  for(const c of [{nombre:NET_VET_NOMBRE,slug:NET_VET_SLUG},{nombre:DIAMANTE_NOMBRE,slug:DIAMANTE_SLUG},{nombre:CENTRAL_DOCS_NOMBRE,slug:CENTRAL_DOCS_SLUG},{nombre:LA_NARANJA_NOMBRE,slug:LA_NARANJA_SLUG}])if(!catalogo.some(x=>normalizarNombre(x.nombre)===normalizarNombre(c.nombre)))catalogo.push(c);
  // Cursos presenciales históricos que no se publican en el catálogo e-learning.
  for(const nombre of new Set(resultados.map(r=>r.curso)))if(normalizarNombre(nombre).includes('PERICENTRO')&&!catalogo.some(c=>normalizarNombre(c.nombre)===normalizarNombre(nombre)))catalogo.push({nombre,slug:'historico-pericentro'});
  // Incluir cursos retirados del catálogo cuando hay historial de personal Walmart.
  const numerosWalmart=new Set(plantilla.map(p=>String(p.numero_empleado).trim()));
  for(const r of resultados)if(numerosWalmart.has(String(r.numero_empleado).trim())&&r.curso&&!catalogo.some(c=>normalizarNombre(c.nombre)===normalizarNombre(r.curso)))catalogo.push({nombre:r.curso,slug:'historico-walmart'});
  const permite=(p,c)=>c.slug==='historico-walmart'?false:c.slug==='historico-pericentro'?['WALMART PERICENTRO','PERICENTRO'].includes(normalizarNombre(p.servicio)):participantePuedeAccederCurso(p,c);
  res.json(WALMART_PADRON.construirSeguimiento(plantilla,resultados,catalogo,permite));
 }catch(e){next(e)}
});

app.post(
  "/api/admin/participantes",
  requerirAdministrador,
  requerirRolAdministrador,
  async (req, res) => {
    try {
      const numeroEmpleado =
        validarTexto(
          req.body.numero_empleado,
          "número de empleado",
          50
        );

      const nombre = validarTexto(
        req.body.nombre,
        "nombre",
        150
      );

      const servicio =
        String(
          req.body.servicio || ""
        )
          .trim()
          .slice(0, 100) ||
        null;

      await pool.query(
        `INSERT INTO participantes
          (
            numero_empleado,
            nombre,
            nombre_normalizado,
            servicio,
            activo
          )
         VALUES (?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE
           nombre =
             VALUES(nombre),
           nombre_normalizado =
             VALUES(nombre_normalizado),
           servicio =
             VALUES(servicio),
           activo = 1`,
        [
          numeroEmpleado,
          nombre,
          normalizarNombre(nombre),
          servicio
        ]
      );

      res.status(201).json({
        mensaje:
          "Participante guardado correctamente."
      });
    } catch (error) {
      console.error(
        "Error al guardar participante:",
        error
      );

      res
        .status(error.codigo || 500)
        .json({
          mensaje:
            error.codigo === 400
              ? error.message
              : "No fue posible guardar al participante."
        });
    }
  }
);

app.post(
  "/api/admin/participantes/:id/desbloquear-acceso",
  requerirAdministrador,
  (req, res, next) => {
    if (req.administrador.rol !== "administrador" ||
        req.administrador.usuario.toLowerCase() !== "admin_galeam") {
      return res.status(403).json({ mensaje: "Tu cuenta no tiene permiso para desbloquear accesos." });
    }
    if (!req.is("application/json")) {
      return res.status(415).json({ mensaje: "Solicitud de desbloqueo no válida." });
    }
    next();
  },
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ mensaje: "Participante no válido." });
    }

    const [filas] = await pool.query(
      "SELECT numero_empleado FROM participantes WHERE id = ? AND activo = 1 LIMIT 1",
      [id]
    );
    if (!filas.length) {
      return res.status(404).json({ mensaje: "No se encontró un participante activo." });
    }

    const numero = filas[0].numero_empleado;
    await intentosLoginParticipante.resetKey(claveLimiteParticipante(numero));
    res.json({ mensaje: `Se restablecieron los intentos de acceso del empleado ${numero}.` });
  }
);

app.patch(
  "/api/admin/participantes/:id/estado",
  requerirAdministrador,
  requerirRolAdministrador,
  async (req, res) => {
    const id = Number(
      req.params.id
    );

    const activo =
      Number(req.body.activo) === 1
        ? 1
        : 0;

    if (
      !Number.isInteger(id) ||
      id < 1
    ) {
      return res
        .status(400)
        .json({
          mensaje:
            "Participante no válido."
        });
    }

    await pool.query(
      `UPDATE participantes
       SET activo = ?
       WHERE id = ?`,
      [activo, id]
    );

    res.json({
      mensaje: activo
        ? "Participante activado."
        : "Participante desactivado."
    });
  }
);

app.get(
  "/api/admin/cursos",
  requerirAdministrador,
  async (req, res) => {
    const [filas] =
      await pool.query(
        `SELECT
          id,
          nombre,
          slug,
          descripcion,
          activo,
          orden,
          calificacion_aprobatoria,
          calificacion_maxima_origen,
          fecha_creacion
         FROM cursos_capacitacion
         ORDER BY orden ASC,
                  nombre ASC`
      );

    res.json(filas);
  }
);

app.get(
  "/api/portal/session",
  async (req, res) => {
    try {
      const participante =
        await obtenerParticipanteDesdeSesion(
          req
        );

      res.set(
        "Cache-Control",
        "no-store"
      );

      if (!participante) {
        return res
          .status(401)
          .json({
            autenticado: false
          });
      }

      res.json({
        autenticado: true,
        participante
      });
    } catch (error) {
      res.status(500).json({
        mensaje:
          "No fue posible revisar la sesión."
      });
    }
  }
);

app.post(
  "/api/portal/evaluacion-token",
  requerirParticipante,
  (req, res) => {
    const cursoSlug = String(
      req.body.curso_slug || ""
    ).trim();

    if (![DIAMANTE_SLUG, LA_NARANJA_SLUG].includes(cursoSlug)) {
      return res.status(400).json({
        mensaje: "La evaluación solicitada no es válida."
      });
    }

    if (
      cursoSlug === DIAMANTE_SLUG &&
      !servicioDiamante(req.participante?.servicio)
    ) {
      return res.status(403).json({
        mensaje: "Evaluación disponible únicamente para Walmart Diamante."
      });
    }

    if (
      cursoSlug === LA_NARANJA_SLUG &&
      !servicioLaNaranja(req.participante?.servicio)
    ) {
      return res.status(403).json({
        mensaje: "Evaluación disponible únicamente para Walmart La Naranja."
      });
    }

    const token = crearTokenSesion(
      "evaluacion",
      {
        participante_id:
          req.participante.id,
        curso_slug: cursoSlug
      },
      30
    );

    res.set("Cache-Control", "no-store");
    res.json({ token, expira_en_minutos: 30 });
  }
);

app.post(
  "/api/portal/login",
  limiteLoginParticipante,
  async (req, res) => {
    try {
      const nombre = validarTexto(
        req.body.nombre,
        "nombre completo",
        150
      );

      const numeroEmpleado =
        validarTexto(
          req.body.numero_empleado,
          "número de empleado",
          50
        );

      if (normalizarNombre(nombre) === normalizarNombre(NOMBRE_CONSULTA_CURSOS)) {
        const hash = crypto.createHash("sha256").update(numeroEmpleado).digest("hex");
        if (!CONSULTA_CURSOS_HABILITADA || !compararSeguro(hash, HASH_CONSULTA_CURSOS)) {
          return res.status(401).json({ mensaje: "Credencial de consulta incorrecta." });
        }

        const token = crearTokenSesion("consulta_cursos", {
          version: VERSION_CONSULTA_CURSOS
        }, SESION_PARTICIPANTE_MINUTOS);
        res.cookie(COOKIE_PARTICIPANTE, token, opcionesCookie(SESION_PARTICIPANTE_MINUTOS));
        res.set("Cache-Control", "no-store");
        return res.json({ mensaje: "Acceso autorizado.", participante: perfilConsultaCursos() });
      }

      const [filas] =
        await pool.query(
          `SELECT
            id,
            numero_empleado,
            nombre,
            nombre_normalizado,
            servicio,
            activo
           FROM participantes
           WHERE numero_empleado = ?
           LIMIT 1`,
          [numeroEmpleado]
        );

      const participante =
        filas[0];

      const nombreIngresado = normalizarNombre(nombre);
      const nombreRegistrado = String(participante?.nombre_normalizado || "");
      const coincideNombreAlternativo =
        numeroEmpleado === "6368" &&
        nombreRegistrado === "BONILLA CALLETANO JOSELIN" &&
        compararSeguro(nombreIngresado, "JOSELIN BONILLA CALLETANO");

      const nombreCoincide = participante && (
        compararSeguro(nombreIngresado, nombreRegistrado) ||
        coincideNombreAlternativo
      );

      if (
        !participante ||
        !participante.activo ||
        !nombreCoincide
      ) {
        return res
          .status(401)
          .json({
            mensaje:
              "No encontramos una coincidencia activa con ese nombre y número de empleado."
          });
      }

      const servicioPortal =
        normalizarNombre(participante.servicio) === "WALMART"
          ? "WALMART LA NARANJA"
          : participante.servicio;

      await pool.query(
        `UPDATE participantes
         SET ultimo_acceso = NOW(),
             servicio = ?
         WHERE id = ?`,
        [servicioPortal, participante.id]
      );

      participante.servicio = servicioPortal;

      const token = crearTokenSesion(
        "participante",
        {
          participante_id:
            participante.id
        },
        SESION_PARTICIPANTE_MINUTOS
      );

      res.cookie(
        COOKIE_PARTICIPANTE,
        token,
        opcionesCookie(
          SESION_PARTICIPANTE_MINUTOS
        )
      );

      res.set(
        "Cache-Control",
        "no-store"
      );

      res.json({
        mensaje: "Acceso autorizado.",
        participante: {
          id: participante.id,
          numero_empleado:
            participante.numero_empleado,
          nombre:
            participante.nombre,
          servicio:
            participante.servicio
        }
      });
    } catch (error) {
      console.error(
        "Error al iniciar sesión del participante:",
        error
      );

      res
        .status(error.codigo || 500)
        .json({
          mensaje:
            error.codigo === 400
              ? error.message
              : "No fue posible iniciar sesión."
        });
    }
  }
);

app.post(
  "/api/portal/logout",
  (req, res) => {
    limpiarCookie(
      res,
      COOKIE_PARTICIPANTE
    );

    res.set(
      "Cache-Control",
      "no-store"
    );

    res.json({
      mensaje:
        "Sesión cerrada correctamente."
    });
  }
);

app.get(
  "/api/portal/cursos",
  requerirParticipante,
  async (req, res) => {
    const [cursos] =
      await pool.query(
        `SELECT
          id,
          nombre,
          slug,
          descripcion,
          orden
         FROM cursos_capacitacion
         WHERE activo = 1
         ORDER BY orden ASC,
                  nombre ASC`
      );

    if(!cursos.some(c=>c.slug===NET_VET_SLUG||c.nombre===NET_VET_NOMBRE))cursos.push({id:NET_VET_SLUG,slug:NET_VET_SLUG,nombre:NET_VET_NOMBRE,descripcion:"Consignas operativas para Walmart NET y VET.",orden:70});

    if(!cursos.some(c=>c.slug===DIAMANTE_SLUG||c.nombre===DIAMANTE_NOMBRE))cursos.push({id:DIAMANTE_SLUG,slug:DIAMANTE_SLUG,nombre:DIAMANTE_NOMBRE,descripcion:"Capacitación sobre responsabilidades, controles, emergencias y protocolos de actuación del servicio Walmart Diamante.",orden:60});

    if(!cursos.some(c=>c.slug===CENTRAL_DOCS_SLUG||c.nombre===CENTRAL_DOCS_NOMBRE))cursos.push({
      id:CENTRAL_DOCS_SLUG,
      slug:CENTRAL_DOCS_SLUG,
      nombre:CENTRAL_DOCS_NOMBRE,
      descripcion:"Capacitación sobre responsabilidades, accesos, proveedores, emergencias y protocolos operativos del servicio Walmart Central de Documentos.",
      orden:80
    });

    if(!cursos.some(c=>c.slug===LA_NARANJA_SLUG||c.nombre===LA_NARANJA_NOMBRE))cursos.push({
      id:LA_NARANJA_SLUG,
      slug:LA_NARANJA_SLUG,
      nombre:LA_NARANJA_NOMBRE,
      descripcion:"Capacitación sobre responsabilidades, accesos, alarmas, control vehicular, salidas de mercancía, rondines y protocolos operativos del servicio Walmart La Naranja.",
      orden:90
    });

    const [resultados] =
      req.participante.solo_consulta ? [[]] : await pool.query(
        `SELECT
          id,
          curso,
          calificacion,
          calificacion_maxima,
          aprobado,
          intento,
          fecha
         FROM resultados_capacitacion
         WHERE numero_empleado = ?
         ORDER BY fecha ASC,
                  id ASC`,
        [
          req.participante
            .numero_empleado
        ]
      );

    const porCurso = new Map();

    for (
      const resultado of resultados
    ) {
      const clave = String(
        resultado.curso || ""
      )
        .trim()
        .toLowerCase();

      if (!porCurso.has(clave)) {
        porCurso.set(clave, []);
      }

      porCurso
        .get(clave)
        .push(resultado);
    }

    const cursosPermitidos =
      cursos.filter(curso =>
        participantePuedeAccederCurso(
          req.participante,
          curso
        )
      );

    const respuesta =
      cursosPermitidos.map(curso => {
        const requiereTokenEvaluacion =
          !req.participante.solo_consulta &&
          [DIAMANTE_SLUG, LA_NARANJA_SLUG].includes(curso.slug);

        const tokenEvaluacion =
          requiereTokenEvaluacion
            ? crearTokenSesion(
                "evaluacion",
                {
                  participante_id:
                    req.participante.id,
                  curso_slug: curso.slug
                },
                30
              )
            : null;

        let historial =
          porCurso.get(
            curso.nombre.toLowerCase()
          ) || [];

        // El portal muestra el último resultado como intento único.
        // El historial completo permanece disponible para administración.
        historial = historial.slice(-1);

        const ultimo =
          historial[
            historial.length - 1
          ] || null;

        const mejor =
          historial.length
            ? Math.max(
                ...historial.map(
                  item =>
                    Number(
                      item.calificacion ||
                        0
                    )
                )
              )
            : null;

        return {
          id: curso.id,
          nombre: curso.slug === "uso-correcto-extintor"
            ? "PREVENCIÓN Y COMBATE CONTRA INCENDIOS"
            : curso.nombre,
          slug: curso.slug,
          descripcion: curso.slug === "uso-correcto-extintor"
            ? "Identifica riesgos de incendio durante el rondín, revisa los extintores y practica cómo responder según el plan de emergencia."
            : curso.descripcion,
          url:curso.slug===DIAMANTE_SLUG?(tokenEvaluacion ? `${DIAMANTE_URL.replace("#portada", "")}#token=${encodeURIComponent(tokenEvaluacion)}` : DIAMANTE_URL):curso.slug===LA_NARANJA_SLUG?(tokenEvaluacion ? `${LA_NARANJA_URL.replace("#portada", "")}#token=${encodeURIComponent(tokenEvaluacion)}` : LA_NARANJA_URL):curso.slug===NET_VET_SLUG?NET_VET_URL:curso.slug===CENTRAL_DOCS_SLUG?CENTRAL_DOCS_URL:`/curso/${encodeURIComponent(curso.slug)}/`,
          estado: !ultimo
            ? "no_iniciado"
            : Number(
                  ultimo.aprobado
                ) === 1
              ? "aprobado"
              : "no_aprobado",
          intentos:
            historial.length,
          ultima_calificacion:
            ultimo
              ? Number(
                  ultimo.calificacion
                )
              : null,
          mejor_calificacion:
            mejor,
          calificacion_maxima:
            ultimo
              ? Number(
                  ultimo.calificacion_maxima ||
                    100
                )
              : 100,
          ultima_fecha:
            ultimo?.fecha || null,
          historial:
            historial.map(item => ({
              id: item.id,
              intento:
                1,
              calificacion: Number(
                item.calificacion || 0
              ),
              calificacion_maxima:
                Number(
                  item.calificacion_maxima ||
                    100
                ),
              aprobado:
                Number(
                  item.aprobado
                ) === 1,
              fecha: item.fecha
            }))
        };
      });

    res.json({
      participante:
        req.participante,
      cursos: respuesta
    });
  }
);

app.use(
  "/curso",
  requerirParticipante,
  async (req, res, next) => {
    try {
      if (
        req.method !== "GET" &&
        req.method !== "HEAD"
      ) {
        return next();
      }

      let rutaDecodificada;

      try {
        rutaDecodificada =
          decodeURIComponent(
            String(req.url || "")
              .split("?")[0]
          );
      } catch (error) {
        return res
          .status(400)
          .send(
            "La ruta solicitada no es válida."
          );
      }

      const partes =
        rutaDecodificada
          .replace(/^\/+/, "")
          .split("/")
          .filter(Boolean);

      const slug =
        normalizarSlugCurso(
          partes.shift()
        );

      if (!slug) {
        return next();
      }

      const [filas] =
        await pool.query(
          `SELECT
            id,
            nombre,
            slug,
            archivo_html,
            carpeta_assets
           FROM cursos_capacitacion
           WHERE slug = ?
             AND activo = 1
           LIMIT 1`,
          [slug]
        );

      const curso = filas[0];

      if (!curso) {
        return res
          .status(404)
          .send(
            "Curso no encontrado."
          );
      }

      if (
        !participantePuedeAccederCurso(
          req.participante,
          curso
        )
      ) {
        return res
          .status(403)
          .send(
            "Este curso no está asignado a tu servicio."
          );
      }

      const baseProyecto =
        path.resolve(__dirname);

      const baseCurso =
        path.resolve(
          __dirname,
          curso.carpeta_assets
        );

      if (
        !rutaEstaDentro(
          baseProyecto,
          baseCurso
        )
      ) {
        return res
          .status(400)
          .send(
            "Ruta de curso no válida."
          );
      }

      if (partes.length === 0) {
        if (
          !String(
            req.originalUrl || ""
          )
            .split("?")[0]
            .endsWith("/")
        ) {
          return res.redirect(
            302,
            `/curso/${encodeURIComponent(
              curso.slug
            )}/`
          );
        }

        const rutaHtml =
          path.resolve(
            baseCurso,
            curso.archivo_html
          );

        if (
          !rutaEstaDentro(
            baseCurso,
            rutaHtml
          ) ||
          !fs.existsSync(rutaHtml) ||
          !fs.statSync(
            rutaHtml
          ).isFile()
        ) {
          return res
            .status(404)
            .send(
              "No se encontró el archivo principal del curso."
            );
        }

        return enviarHtmlConNonce(
          res,
          rutaHtml,
          "curso"
        );
      }

      if (
        partes[0] === "archivo"
      ) {
        partes.shift();
      }

      if (partes.length === 0) {
        return res
          .status(404)
          .send(
            "Archivo no encontrado."
          );
      }

      const rutaRelativa =
        partes.join(path.sep);

      const rutaArchivo =
        path.resolve(
          baseCurso,
          rutaRelativa
        );

      if (
        !rutaEstaDentro(
          baseCurso,
          rutaArchivo
        )
      ) {
        return res
          .status(400)
          .send(
            "Ruta de archivo no válida."
          );
      }

      const extension =
        path.extname(
          rutaArchivo
        ).toLowerCase();

      if (
        !EXTENSIONES_RECURSOS_CURSO
          .has(extension)
      ) {
        return res
          .status(403)
          .send(
            "Tipo de archivo no permitido."
          );
      }

      if (
        !fs.existsSync(
          rutaArchivo
        ) ||
        !fs.statSync(
          rutaArchivo
        ).isFile()
      ) {
        return res
          .status(404)
          .send(
            "Archivo no encontrado."
          );
      }

      res.set(
        "Cache-Control",
        curso.slug === MONTOCHOQUES_TURMA.SLUG ? "no-store" : "private, max-age=3600"
      );

      return res.sendFile(
        rutaArchivo
      );
    } catch (error) {
      next(error);
    }
  }
);


// Endpoint autenticado de Walmart Central Docs.
app.post(
  "/api/portal/central-docs/resultados",
  requerirParticipante,
  limiteResultados,
  async (req, res) => {
    try {
      if (
        normalizarNombre(req.participante?.servicio) !==
        CENTRAL_DOCS_SERVICIO
      ) {
        return res.status(403).json({
          mensaje:
            "Evaluación disponible únicamente para Walmart Central Docs."
        });
      }

      const resultado = await guardarResultado({
        nombre: req.participante.nombre,
        numeroEmpleado:
          req.participante.numero_empleado,
        servicio: req.participante.servicio,
        curso: CENTRAL_DOCS_NOMBRE,
        calificacionRecibida:
          req.body.calificacion,
        calificacionMaximaRecibida: 100,
        totalPreguntasRecibido: 10,
        erroresRecibidos:
          req.body.respuestas_incorrectas,
        modalidadRecibida: "E-LEARNING",
        calificacionAprobatoria: 80
      });

      return res.status(201).json({
        mensaje:
          "Calificación guardada correctamente.",
        ...resultado
      });
    } catch (error) {
      console.error(
        "Error al guardar Walmart Central Docs:",
        error
      );

      return res
        .status(error.codigo || 500)
        .json({
          mensaje:
            error.codigo
              ? error.message
              : "No fue posible guardar la calificación."
        });
    }
  }
);

app.get("/api/portal/montachoques-turma/certificado", requerirParticipante, async (req, res) => {
  if (!participantePuedeAccederCurso(req.participante, { slug: MONTOCHOQUES_TURMA.SLUG })) {
    return res.status(403).json({ mensaje: "Certificado disponible únicamente para el servicio TURMA." });
  }

  const [filas] = await pool.query(
    `SELECT nombre, fecha FROM resultados_capacitacion
     WHERE numero_empleado = ? AND curso = ? AND aprobado = 1 AND calificacion >= 80
     ORDER BY fecha DESC, id DESC LIMIT 1`,
    [req.participante.numero_empleado, MONTOCHOQUES_TURMA.NOMBRE]
  );
  if (!filas.length) return res.status(404).json({ mensaje: "Aún no hay un resultado aprobado." });

  const { nombre, fecha } = filas[0];
  return res.json({
    nombre,
    fecha: new Intl.DateTimeFormat("es-MX", {
      dateStyle: "long",
      timeZone: "America/Mexico_City"
    }).format(new Date(fecha))
  });
});

app.post('/api/portal/montachoques-turma/resultados', requerirParticipante, limiteResultados, async (req, res) => {
  try {
    if (req.sesionEvaluacion) return res.status(403).json({ mensaje: 'Ingresa al portal para realizar este curso.' });
    if (!participantePuedeAccederCurso(req.participante, { slug: MONTOCHOQUES_TURMA.SLUG })) return res.status(403).json({ mensaje: 'Curso disponible únicamente para el servicio TURMA.' });
    if (String(req.body.numero_empleado_sesion || '') !== String(req.participante.numero_empleado)) return res.status(409).json({ mensaje: 'Cambió la sesión. Ingresa con la cuenta que inició el examen.' });
    const envioId = String(req.body.envio_id || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envioId)) return res.status(400).json({ mensaje: 'El identificador del intento no es válido.' });
    const nota = MONTOCHOQUES_TURMA.calificar(req.body.respuestas);
    const huellaEnvio = crypto.createHash('sha256').update(JSON.stringify(req.body.respuestas)).digest('hex');
    const resultado = await guardarResultado({
      nombre: req.participante.nombre,
      numeroEmpleado: req.participante.numero_empleado,
      servicio: req.participante.servicio,
      curso: MONTOCHOQUES_TURMA.NOMBRE,
      calificacionRecibida: nota.calificacion,
      calificacionMaximaRecibida: 100,
      totalPreguntasRecibido: MONTOCHOQUES_TURMA.TOTAL_PREGUNTAS,
      erroresRecibidos: nota.errores,
      respuestasCompletasRecibidas: nota.respuestas,
      modalidadRecibida: 'E-LEARNING',
      calificacionAprobatoria: 80,
      envioId,
      huellaEnvio
    });
    return res.status(201).json({ mensaje: 'Calificación guardada correctamente.', ...resultado, respuestas: nota.respuestas });
  } catch (error) {
    console.error('Error al guardar Montachoques:', error);
    return res.status(error.codigo || 500).json({ mensaje: error.codigo ? error.message : 'No fue posible guardar. Conservamos tus respuestas para reintentar.' });
  }
});

// Códigos de emergencia: calificación y respuestas verificadas en el servidor.
app.post('/api/portal/codigos-emergencia/resultados', requerirParticipante, limiteResultados, async (req, res) => {
  try {
    if (req.sesionEvaluacion) return res.status(403).json({ mensaje: 'Ingresa al portal para realizar este curso.' });
    if (!CONTROL_ACCESOS.servicioPermitido(req.participante.servicio)) return res.status(403).json({ mensaje: 'Curso disponible únicamente para servicios Walmart.' });
    if (String(req.body.numero_empleado_sesion || '') !== String(req.participante.numero_empleado)) return res.status(409).json({ mensaje: 'Cambió la sesión. Ingresa con la cuenta que inició el examen.' });
    const envioId = String(req.body.envio_id || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envioId)) return res.status(400).json({ mensaje: 'El identificador del intento no es válido.' });
    const nota = CODIGOS_EMERGENCIA.calificar(req.body.respuestas);
    const huellaEnvio = crypto.createHash('sha256').update(JSON.stringify(req.body.respuestas)).digest('hex');
    const resultado = await guardarResultado({
      nombre: req.participante.nombre,
      numeroEmpleado: req.participante.numero_empleado,
      servicio: req.participante.servicio,
      curso: CODIGOS_EMERGENCIA.NOMBRE,
      calificacionRecibida: nota.calificacion,
      calificacionMaximaRecibida: 100,
      totalPreguntasRecibido: CODIGOS_EMERGENCIA.TOTAL_PREGUNTAS,
      erroresRecibidos: nota.errores,
      respuestasCompletasRecibidas: nota.respuestas,
      modalidadRecibida: 'E-LEARNING',
      calificacionAprobatoria: 80,
      envioId,
      huellaEnvio
    });
    return res.status(201).json({ mensaje: 'Calificación guardada correctamente.', ...resultado });
  } catch (error) {
    console.error('Error al guardar Códigos de emergencia:', error);
    return res.status(error.codigo || 500).json({ mensaje: error.codigo ? error.message : 'No fue posible guardar. Conservamos tus respuestas para reintentar.' });
  }
});

// Evaluación de Control de Accesos para todos los servicios Walmart.
app.post('/api/portal/control-accesos/resultados',requerirParticipante,limiteResultados,async(req,res)=>{
 try{
  if(req.sesionEvaluacion)return res.status(403).json({mensaje:'Ingresa al portal para realizar este curso.'});
  if(!CONTROL_ACCESOS.servicioPermitido(req.participante.servicio))return res.status(403).json({mensaje:'Curso disponible únicamente para servicios Walmart.'});
  if(String(req.body.numero_empleado_sesion||'')!==String(req.participante.numero_empleado))return res.status(409).json({mensaje:'Cambió la sesión. Ingresa con la cuenta que inició el examen.'});
  const envioId=String(req.body.envio_id||'');
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envioId))return res.status(400).json({mensaje:'El identificador del intento no es válido.'});
  const nota=CONTROL_ACCESOS.calificar(req.body.respuestas);
  const huellaEnvio=crypto.createHash('sha256').update(JSON.stringify(req.body.respuestas)).digest('hex');
  const resultado=await guardarResultado({nombre:req.participante.nombre,numeroEmpleado:req.participante.numero_empleado,servicio:req.participante.servicio,curso:CONTROL_ACCESOS.NOMBRE,calificacionRecibida:nota.calificacion,calificacionMaximaRecibida:100,totalPreguntasRecibido:10,erroresRecibidos:nota.errores,respuestasCompletasRecibidas:nota.respuestas,modalidadRecibida:'E-LEARNING',calificacionAprobatoria:80,envioId,huellaEnvio});
  return res.status(201).json({mensaje:'Calificación guardada correctamente.',...resultado});
 }catch(error){console.error('Error al guardar Control de Accesos:',error);return res.status(error.codigo||500).json({mensaje:error.codigo?error.message:'No fue posible guardar. Conservamos tus respuestas para reintentar.'})}
});

// Evaluación e-learning Félix Cuevas: misma sesión y origen que el portal.
app.post('/api/portal/felix-cuevas/resultados', requerirParticipante, limiteResultados, async (req,res)=>{
  try {
    if(!FELIX.servicioPermitido(req.participante.servicio))return res.status(403).json({mensaje:'Evaluación disponible únicamente para Walmart Félix Cuevas.'});
    if(String(req.body.numero_empleado_sesion||'')!==String(req.participante.numero_empleado))return res.status(409).json({mensaje:'Cambió la cuenta del participante. Ingresa con la cuenta que inició el examen.'});
    const envioId=String(req.body.envio_id||'');
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envioId))return res.status(400).json({mensaje:'El identificador del intento no es válido.'});
    const nota=FELIX.calificar(req.body.respuestas);
    const huellaEnvio=crypto.createHash('sha256').update(JSON.stringify(req.body.respuestas)).digest('hex');
    const resultado=await guardarResultado({nombre:req.participante.nombre,numeroEmpleado:req.participante.numero_empleado,servicio:req.participante.servicio,curso:FELIX.NOMBRE,calificacionRecibida:nota.calificacion,calificacionMaximaRecibida:100,totalPreguntasRecibido:10,erroresRecibidos:nota.errores,modalidadRecibida:'E-LEARNING',calificacionAprobatoria:80,envioId,huellaEnvio});
    return res.status(201).json({mensaje:'Calificación guardada correctamente.',...resultado});
  }catch(error){console.error('Error al guardar Félix Cuevas:',error);return res.status(error.codigo||500).json({mensaje:error.codigo?error.message:'No fue posible guardar. Conservamos tus respuestas para reintentar.'})}
});

// Evaluación e-learning Walmart Azcapotzalco: valida sesión, servicio e identidad y califica únicamente en el servidor.
app.post('/api/portal/azcapotzalco/resultados', requerirParticipante, limiteResultados, async (req,res)=>{
  try {
    if(!AZCAPOTZALCO.servicioPermitido(req.participante.servicio))return res.status(403).json({mensaje:'Evaluación disponible únicamente para Walmart Azcapotzalco.'});
    if(String(req.body.numero_empleado_sesion||'')!==String(req.participante.numero_empleado))return res.status(409).json({mensaje:'Cambió la cuenta del participante. Ingresa con la cuenta que inició el examen.'});
    const envioId=String(req.body.envio_id||'');
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envioId))return res.status(400).json({mensaje:'El identificador del intento no es válido.'});
    const nota=AZCAPOTZALCO.calificar(req.body.respuestas);
    const huellaEnvio=crypto.createHash('sha256').update(JSON.stringify(req.body.respuestas)).digest('hex');
    const resultado=await guardarResultado({nombre:req.participante.nombre,numeroEmpleado:req.participante.numero_empleado,servicio:req.participante.servicio,curso:AZCAPOTZALCO.NOMBRE,calificacionRecibida:nota.calificacion,calificacionMaximaRecibida:100,totalPreguntasRecibido:10,erroresRecibidos:nota.errores,modalidadRecibida:'E-LEARNING',calificacionAprobatoria:80,envioId,huellaEnvio});
    return res.status(201).json({mensaje:'Calificación guardada correctamente.',...resultado,intento:1});
  }catch(error){console.error('Error al guardar Walmart Azcapotzalco:',error);return res.status(error.codigo||500).json({mensaje:error.codigo?error.message:'No fue posible guardar. Conservamos tus respuestas para reintentar.'})}
});

// Evaluación e-learning Patrulleros Walmart Azcapotzalco: valida sesión, servicio e identidad y califica únicamente en el servidor.
app.post('/api/portal/azcapotzalco-patrulleros/resultados', requerirParticipante, limiteResultados, async (req,res)=>{
  try {
    if(!AZCAPOTZALCO_PATRULLEROS.servicioPermitido(req.participante.servicio))return res.status(403).json({mensaje:'Evaluación disponible únicamente para Walmart Azcapotzalco.'});
    if(String(req.body.numero_empleado_sesion||'')!==String(req.participante.numero_empleado))return res.status(409).json({mensaje:'Cambió la cuenta del participante. Ingresa con la cuenta que inició el examen.'});
    const envioId=String(req.body.envio_id||'');
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envioId))return res.status(400).json({mensaje:'El identificador del intento no es válido.'});
    const nota=AZCAPOTZALCO_PATRULLEROS.calificar(req.body.respuestas);
    const huellaEnvio=crypto.createHash('sha256').update(JSON.stringify(req.body.respuestas)).digest('hex');
    const resultado=await guardarResultado({nombre:req.participante.nombre,numeroEmpleado:req.participante.numero_empleado,servicio:req.participante.servicio,curso:AZCAPOTZALCO_PATRULLEROS.NOMBRE,calificacionRecibida:nota.calificacion,calificacionMaximaRecibida:100,totalPreguntasRecibido:10,erroresRecibidos:nota.errores,modalidadRecibida:'E-LEARNING',calificacionAprobatoria:80,envioId,huellaEnvio});
    return res.status(201).json({mensaje:'Calificación guardada correctamente.',...resultado,intento:1});
  }catch(error){console.error('Error al guardar Patrulleros Walmart Azcapotzalco:',error);return res.status(error.codigo||500).json({mensaje:error.codigo?error.message:'No fue posible guardar. Conservamos tus respuestas para reintentar.'})}
});

// Endpoint autenticado Walmart Diamante: valida servicio y califica del lado del servidor.
app.post("/api/portal/diamante/resultados",requerirParticipante,limiteResultados,async(req,res)=>{
  try{
    if(req.sesionEvaluacion&&req.sesionEvaluacion.curso_slug!==DIAMANTE_SLUG)return res.status(403).json({mensaje:"El acceso temporal no corresponde a esta evaluación."});
    if(!servicioDiamante(req.participante.servicio))return res.status(403).json({mensaje:"Evaluación disponible únicamente para Walmart Diamante."});
    if(String(req.body.numero_empleado_sesion||"")!==String(req.participante.numero_empleado))return res.status(409).json({mensaje:"Cambió la sesión del participante. Vuelve a ingresar con la cuenta que inició el examen."});
    const modalidad=normalizarModalidad(req.body.modalidad);
    const nota=calificarDiamante(req.body.respuestas);
    const resultado=await guardarResultado({nombre:req.participante.nombre,numeroEmpleado:req.participante.numero_empleado,servicio:req.participante.servicio,curso:DIAMANTE_NOMBRE,calificacionRecibida:nota.calificacion,calificacionMaximaRecibida:100,totalPreguntasRecibido:10,erroresRecibidos:nota.errores,modalidadRecibida:modalidad,calificacionAprobatoria:80});
    return res.status(201).json({mensaje:"Calificación guardada correctamente.",...resultado});
  }catch(error){console.error("Error al guardar Walmart Diamante:",error);return res.status(error.codigo||500).json({mensaje:error.codigo?error.message:"No fue posible guardar la calificación. Intenta nuevamente."})}
});

// Evaluación e-learning Walmart La Naranja: el servidor valida sesión, servicio y respuestas.
app.post("/api/portal/la-naranja/resultados",requerirParticipante,limiteResultados,async(req,res)=>{
  try{
    if(req.sesionEvaluacion&&req.sesionEvaluacion.curso_slug!==LA_NARANJA_SLUG)return res.status(403).json({mensaje:"El acceso temporal no corresponde a esta evaluación."});
    if(!servicioLaNaranja(req.participante.servicio))return res.status(403).json({mensaje:"Evaluación disponible únicamente para Walmart La Naranja."});
    if(String(req.body.numero_empleado_sesion||"")!==String(req.participante.numero_empleado))return res.status(409).json({mensaje:"Cambió la sesión del participante. Vuelve a ingresar con la cuenta que inició el examen."});

    const envioId=String(req.body.envio_id||"").trim();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envioId)){
      return res.status(400).json({mensaje:"El identificador del intento no es válido."});
    }

    const nota=calificarLaNaranja(req.body.respuestas);
    const huellaEnvio=crypto
      .createHash("sha256")
      .update(JSON.stringify(req.body.respuestas))
      .digest("hex");

    const resultado=await guardarResultado({
      nombre:req.participante.nombre,
      numeroEmpleado:req.participante.numero_empleado,
      servicio:req.participante.servicio,
      curso:LA_NARANJA_NOMBRE,
      calificacionRecibida:nota.calificacion,
      calificacionMaximaRecibida:100,
      totalPreguntasRecibido:10,
      erroresRecibidos:nota.errores,
      modalidadRecibida:"E-LEARNING",
      calificacionAprobatoria:80,
      envioId,
      huellaEnvio
    });

    return res.status(201).json({mensaje:"Calificación guardada correctamente.",...resultado});
  }catch(error){
    console.error("Error al guardar Walmart La Naranja:",error);
    return res.status(error.codigo||500).json({
      mensaje:error.codigo?error.message:"No fue posible guardar la calificación. Intenta nuevamente."
    });
  }
});

// Evaluación PRESENCIAL Walmart La Naranja: usa la sesión activa y califica del lado del servidor.
app.post("/api/portal/la-naranja-presencial/resultados",requerirParticipante,limiteResultados,async(req,res)=>{
  try{
    if(!servicioLaNaranja(req.participante.servicio)){
      return res.status(403).json({mensaje:"Evaluación presencial disponible únicamente para Walmart La Naranja."});
    }

    if(String(req.body.numero_empleado_sesion||"")!==String(req.participante.numero_empleado)){
      return res.status(409).json({mensaje:"Cambió la sesión del participante. Vuelve al portal e inicia nuevamente."});
    }

    const envioId=String(req.body.envio_id||"").trim();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envioId)){
      return res.status(400).json({mensaje:"El identificador del intento no es válido."});
    }

    const nota=calificarLaNaranja(req.body.respuestas);
    const huellaEnvio=crypto
      .createHash("sha256")
      .update(JSON.stringify(req.body.respuestas))
      .digest("hex");

    const resultado=await guardarResultado({
      nombre:req.participante.nombre,
      numeroEmpleado:req.participante.numero_empleado,
      servicio:"WALMART LA NARANJA",
      curso:LA_NARANJA_NOMBRE,
      calificacionRecibida:nota.calificacion,
      calificacionMaximaRecibida:100,
      totalPreguntasRecibido:10,
      erroresRecibidos:nota.errores,
      modalidadRecibida:"PRESENCIAL",
      calificacionAprobatoria:80,
      envioId,
      huellaEnvio
    });

    return res.status(201).json({mensaje:"Calificación presencial guardada correctamente.",...resultado});
  }catch(error){
    console.error("Error al guardar presencial Walmart La Naranja:",error);
    return res.status(error.codigo||500).json({
      mensaje:error.codigo?error.message:"No fue posible guardar la calificación presencial. Intenta nuevamente."
    });
  }
});

// Endpoint autenticado: la calificación y los datos personales se resuelven en el servidor.
app.post("/api/portal/net-vet/resultados",requerirParticipante,limiteResultados,async(req,res)=>{
  try{
    if(!servicioNetVet(req.participante.servicio))return res.status(403).json({mensaje:"Evaluación disponible solo para Walmart NET y VET."});
    if(String(req.body.numero_empleado_sesion||"")!==String(req.participante.numero_empleado))return res.status(409).json({mensaje:"Cambió la sesión del participante. Vuelve a ingresar con la cuenta que inició el examen."});
    const modalidad=normalizarModalidad(req.body.modalidad);
    const nota=calificarNetVet(req.body.respuestas);
    const resultado=await guardarResultado({nombre:req.participante.nombre,numeroEmpleado:req.participante.numero_empleado,servicio:req.participante.servicio,curso:NET_VET_NOMBRE,calificacionRecibida:nota.calificacion,calificacionMaximaRecibida:100,totalPreguntasRecibido:10,erroresRecibidos:nota.errores,modalidadRecibida:modalidad,calificacionAprobatoria:80});
    return res.status(201).json({mensaje:"Calificación guardada correctamente.",...resultado});
  }catch(error){console.error("Error al guardar NET y VET:",error);return res.status(error.codigo||500).json({mensaje:error.codigo?error.message:"No fue posible guardar la calificación. Intenta nuevamente."})}
});

app.post(
  "/api/portal/resultados",
  requerirParticipante,
  limiteResultados,
  async (req, res) => {
    try {
      const slug = validarTexto(
        req.body.curso_slug,
        "curso",
        150
      );

      if(slug === MONTOCHOQUES_TURMA.SLUG) return res.status(400).json({mensaje:"Usa el envío de respuestas de Montachoques."});
      if(slug==="codigos-emergencia-walmart")return res.status(400).json({mensaje:"Usa el envío de respuestas de Códigos de emergencia."});
      if(slug===CONTROL_ACCESOS.SLUG)return res.status(400).json({mensaje:"Usa el envío de respuestas de Control de Accesos."});
      if(slug===NET_VET_SLUG)return res.status(400).json({mensaje:"Usa el envío de respuestas de la evaluación NET y VET."});
      if(slug===FELIX.SLUG)return res.status(400).json({mensaje:'Usa el envío de respuestas de la evaluación Félix Cuevas.'});
      if(slug===DIAMANTE_SLUG)return res.status(400).json({mensaje:"Usa el envío de respuestas de la evaluación Walmart Diamante."});
      if(slug===LA_NARANJA_SLUG)return res.status(400).json({mensaje:"Usa el envío de respuestas de la evaluación Walmart La Naranja."});

      const [filas] =
        await pool.query(
          `SELECT
            nombre,
            slug,
            calificacion_aprobatoria,
            calificacion_maxima_origen
           FROM cursos_capacitacion
           WHERE slug = ?
             AND activo = 1
           LIMIT 1`,
          [slug]
        );

      if (!filas.length) {
        return res
          .status(404)
          .json({
            mensaje:
              "El curso no está disponible."
          });
      }

      if (
        !participantePuedeAccederCurso(
          req.participante,
          filas[0]
        )
      ) {
        return res
          .status(403)
          .json({
            mensaje:
              "Este curso está disponible únicamente para el servicio REUNION."
          });
      }

      const resultado =
        await guardarResultado({
          nombre:
            req.participante.nombre,
          numeroEmpleado:
            req.participante
              .numero_empleado,
          servicio:
            req.participante
              .servicio ||
            "Sin servicio asignado",
          curso:
            filas[0].nombre,
          calificacionRecibida:
            req.body.calificacion,
          calificacionMaximaRecibida:
            req.body
              .calificacion_maxima ??
            Number(
              filas[0]
                .calificacion_maxima_origen ||
              100
            ),
          totalPreguntasRecibido:
            req.body
              .total_preguntas,
          erroresRecibidos:
            req.body
              .respuestas_incorrectas,
          modalidadRecibida:
            req.body.modalidad,
          calificacionAprobatoria:
            Number(
              filas[0]
                .calificacion_aprobatoria ||
              CALIFICACION_APROBATORIA
            )
        });

      res.status(201).json({
        mensaje:
          "Resultado guardado correctamente.",
        ...resultado
      });
    } catch (error) {
      console.error(
        "Error al guardar resultado del portal:",
        error
      );

      res
        .status(error.codigo || 500)
        .json({
          mensaje:
            error.codigo &&
            error.codigo < 500
              ? error.message
              : "No fue posible guardar el resultado."
        });
    }
  }
);

app.get(
  "/api/diagnostico-db",
  requerirAdministrador,
  async (req, res) => {
    try {
      const [datosBase] =
        await pool.query(
          "SELECT DATABASE() AS base_actual"
        );

      const [conteo] =
        await pool.query(
          `SELECT COUNT(*) AS registros
           FROM resultados_capacitacion`
        );

      res.json({
        base_actual:
          datosBase[0].base_actual,
        registros:
          conteo[0].registros
      });
    } catch (error) {
      console.error(
        "Error en diagnóstico de base:",
        error
      );

      res.status(500).json({
        mensaje:
          "No fue posible revisar la conexión con la base de datos."
      });
    }
  }
);

app.options(
  "/api/resultados",
  corsCapacitaciones
);

app.post(
  "/api/resultados",
  corsCapacitaciones,
  limiteResultados,
  async (req, res) => {
    try {
      const nombre = validarTexto(
        req.body.nombre,
        "nombre",
        150
      );

      const numeroEmpleado =
        validarTexto(
          req.body.numero_empleado,
          "número de empleado",
          50
        );

      const servicio = validarTexto(
        req.body.servicio,
        "servicio",
        100
      );

      const curso = validarTexto(
        req.body.curso,
        "curso",
        150
      );

      if(curso===FELIX.NOMBRE&&String(req.body.modalidad||'E-LEARNING').trim().toUpperCase()!=='PRESENCIAL')return res.status(401).json({mensaje:'El curso e-learning Félix Cuevas requiere una sesión y el envío de sus respuestas.'});
      if(curso==="Códigos de emergencia — Walmart")return res.status(401).json({mensaje:"Códigos de emergencia requiere una sesión válida y el envío de respuestas."});
      if(curso===CONTROL_ACCESOS.NOMBRE)return res.status(401).json({mensaje:"Control de Accesos requiere una sesión válida y el envío de respuestas."});
      if(curso===AZCAPOTZALCO.NOMBRE)return res.status(401).json({mensaje:'Walmart Azcapotzalco requiere una sesión válida y el envío de respuestas desde su evaluación.'});
      if(curso===NET_VET_NOMBRE)return res.status(401).json({mensaje:"NET y VET requiere una sesión y el envío de respuestas desde su evaluación."});
      if(curso===LA_NARANJA_NOMBRE)return res.status(401).json({mensaje:"Walmart La Naranja requiere una sesión válida y el envío de respuestas desde su evaluación."});

      const [configuracionesCurso] =
        await pool.query(
          `SELECT
            calificacion_aprobatoria,
            calificacion_maxima_origen
           FROM cursos_capacitacion
           WHERE nombre = ?
             AND activo = 1
           LIMIT 1`,
          [curso]
        );

      const configuracionCurso =
        configuracionesCurso[0] || null;

      const resultado =
        await guardarResultado({
          nombre,
          numeroEmpleado,
          servicio,
          curso,
          calificacionRecibida:
            req.body.calificacion,
          calificacionMaximaRecibida:
            req.body
              .calificacion_maxima ??
            configuracionCurso
              ?.calificacion_maxima_origen,
          totalPreguntasRecibido:
            req.body
              .total_preguntas,
          erroresRecibidos:
            req.body
              .respuestas_incorrectas,
          modalidadRecibida:
            req.body.modalidad,
          calificacionAprobatoria:
            Number(
              configuracionCurso
                ?.calificacion_aprobatoria ||
              (curso === CENTRAL_DOCS_NOMBRE
                ? 80
                : CALIFICACION_APROBATORIA)
            )
        });

      res.status(201).json({
        mensaje:
          "Resultado guardado correctamente.",
        ...resultado
      });
    } catch (error) {
      console.error(
        "Error al guardar resultado público temporal:",
        error
      );

      res
        .status(error.codigo || 500)
        .json({
          mensaje:
            error.codigo &&
            error.codigo < 500
              ? error.message
              : "No fue posible guardar el resultado."
        });
    }
  }
);

app.get(
  ["/api/resultados", "/api/walmart/resultados"],
  requerirAdministrador,
  async (req, res) => {
    try {
      const curso = String(
        req.query.curso || ""
      ).trim();

      let consulta = `
        SELECT
          id,
          nombre,
          numero_empleado,
          servicio,
          curso,
          modalidad,
          calificacion,
          calificacion_maxima,
          total_preguntas,
          aprobado,
          intento,
          fecha
        FROM resultados_capacitacion
      `;

      const parametros = [];

      if (curso) {
        consulta +=
          " WHERE curso = ?";
        parametros.push(curso);
      }

      consulta +=
        " ORDER BY fecha DESC, id DESC";

      const [resultados] =
        await pool.query(
          consulta,
          parametros
        );

      const soloWalmart = req.administrador.alcance === "walmart" || req.path.startsWith("/api/walmart/");
      const combinados=WALMART_PRESENCIAL.combinar(resultados,await WALMART_PRESENCIAL.listar(pool)).filter(r=>!curso||r.curso===curso);
      res.json(soloWalmart ? combinados.filter(r => CONTROL_ACCESOS.servicioPermitido(r.servicio)) : combinados);
    } catch (error) {
      console.error(
        "Error al consultar resultados:",
        error
      );

      res.status(500).json({
        mensaje:
          "No fue posible consultar los resultados."
      });
    }
  }
);

app.get(
  ["/api/resultados/:id/detalle", "/api/walmart/resultados/:id/detalle"],
  requerirAdministrador,
  async (req, res) => {
    try {
      const id = Number(
        req.params.id
      );

      if(Number.isInteger(id)&&id<0){
        const registro=(await WALMART_PRESENCIAL.listar(pool)).find(r=>r.id===id);
        if(!registro||((req.administrador.alcance==='walmart'||req.path.startsWith('/api/walmart/'))&&!CONTROL_ACCESOS.servicioPermitido(registro.servicio)))return res.status(404).json({mensaje:'No se encontró la asistencia solicitada.'});
        return res.json({...registro,respuestas_incorrectas:null,respuestas_completas:null});
      }
      if (
        !Number.isInteger(id) ||
        id < 1
      ) {
        return res
          .status(400)
          .json({
            mensaje:
              "El identificador del resultado no es válido."
          });
      }

      const [resultados] =
        await pool.query(
          `SELECT
            id,
            intento,
            total_preguntas,
            respuestas_incorrectas,
            respuestas_completas,
            servicio
           FROM resultados_capacitacion
           WHERE id = ?`,
          [id]
        );

      if (!resultados.length || ((req.administrador.alcance === "walmart" || req.path.startsWith("/api/walmart/")) && !CONTROL_ACCESOS.servicioPermitido(resultados[0].servicio))) {
        return res
          .status(404)
          .json({
            mensaje:
              "No se encontró el resultado solicitado."
          });
      }

      res.json(
        resultados[0]
      );
    } catch (error) {
      console.error(
        "Error al consultar detalle de intento:",
        error
      );

      res.status(500).json({
        mensaje:
          "No fue posible consultar el detalle del intento."
      });
    }
  }
);

app.use(
  (error, req, res, next) => {
    console.error(
      "Error no controlado:",
      error
    );

    if (res.headersSent) {
      return next(error);
    }

    res.status(500).json({
      mensaje:
        "Ocurrió un error interno."
    });
  }
);


async function emitirReportePendientesTemporal(){
  const [personas]=await pool.query('SELECT numero_empleado,nombre,servicio,activo FROM participantes');
  const fechasAlta=new Map(PADRON_WALMART.participantes.map(p=>[String(p.numero_empleado),p.fecha_alta]));
  const plantilla=personas.filter(p=>CONTROL_ACCESOS.servicioPermitido(p.servicio)).map(p=>({...p,fecha_alta:fechasAlta.get(String(p.numero_empleado))||null}));
  const [evaluaciones]=await pool.query('SELECT numero_empleado,curso,modalidad FROM resultados_capacitacion');
  const resultados=WALMART_PRESENCIAL.combinar(evaluaciones,await WALMART_PRESENCIAL.listar(pool));
  const [catalogo]=await pool.query('SELECT nombre,slug FROM cursos_capacitacion WHERE activo=1 ORDER BY orden,nombre');
  for(const c of [{nombre:NET_VET_NOMBRE,slug:NET_VET_SLUG},{nombre:DIAMANTE_NOMBRE,slug:DIAMANTE_SLUG},{nombre:CENTRAL_DOCS_NOMBRE,slug:CENTRAL_DOCS_SLUG},{nombre:LA_NARANJA_NOMBRE,slug:LA_NARANJA_SLUG}])if(!catalogo.some(x=>normalizarNombre(x.nombre)===normalizarNombre(c.nombre)))catalogo.push(c);
  // Cursos presenciales históricos que no se publican en el catálogo e-learning.
  for(const nombre of new Set(resultados.map(r=>r.curso)))if(normalizarNombre(nombre).includes('PERICENTRO')&&!catalogo.some(c=>normalizarNombre(c.nombre)===normalizarNombre(nombre)))catalogo.push({nombre,slug:'historico-pericentro'});
  // Incluir cursos retirados del catálogo cuando hay historial de personal Walmart.
  const numerosWalmart=new Set(plantilla.map(p=>String(p.numero_empleado).trim()));
  for(const r of resultados)if(numerosWalmart.has(String(r.numero_empleado).trim())&&r.curso&&!catalogo.some(c=>normalizarNombre(c.nombre)===normalizarNombre(r.curso)))catalogo.push({nombre:r.curso,slug:'historico-walmart'});
  const permite=(p,c)=>c.slug==='historico-walmart'?false:c.slug==='historico-pericentro'?['WALMART PERICENTRO','PERICENTRO'].includes(normalizarNombre(p.servicio)):participantePuedeAccederCurso(p,c);

 const seguimiento=WALMART_PADRON.construirSeguimiento(plantilla,resultados,catalogo,permite);
 const mapa=new Map(PADRON_WALMART.participantes.map((p,i)=>[String(p.numero_empleado),i]));
 const cursos=[...new Set(seguimiento.servicios.flatMap(s=>s.cursos.map(c=>c.nombre)))].sort();
 const servicios=seguimiento.servicios.map(s=>s.servicio);
 const pendientes=[],sinPadron=[];
 for(const s of seguimiento.servicios){
  for(const c of s.cursos){
   const completados=new Set(c.empleados);
   for(const id of c.asignados){
    if(completados.has(id))continue;
    const indice=mapa.get(String(id));
    if(indice===undefined){sinPadron.push([String(id),c.nombre,s.servicio]);continue;}
    pendientes.push([indice,cursos.indexOf(c.nombre),servicios.indexOf(s.servicio)]);
   }
  }
 }
 console.log('PENDIENTES_WALMART_TEMP_META '+JSON.stringify({version:PADRON_WALMART.version,cursos,servicios,total:pendientes.length,fueraPadron:sinPadron.length,totales:seguimiento.servicios.map(s=>({servicio:s.servicio,cursos:s.cursos.map(c=>({nombre:c.nombre,total:c.total,realizados:c.realizados,pendientes:c.pendientes,excluidos:c.excluidos_nuevo_ingreso.length}))}))}));
 for(let i=0;i<pendientes.length;i+=70)console.log('PENDIENTES_WALMART_TEMP_ROWS '+JSON.stringify({offset:i,rows:pendientes.slice(i,i+70)}));
 if(sinPadron.length)console.log('PENDIENTES_WALMART_TEMP_UNMATCHED '+JSON.stringify(sinPadron));
}

inicializarBase()
  .then(async () => {
    const resumenPadron = await WALMART_PADRON.sincronizarPadron(pool, PADRON_WALMART, CONTROL_ACCESOS.servicioPermitido);
    console.log("Sincronización padrón Walmart:", JSON.stringify(resumenPadron));
    const resumenPresencial=await WALMART_PRESENCIAL.importar(pool);
    console.log("Importación presencial Walmart:",JSON.stringify(resumenPresencial));
    const resumenOctubre=await WALMART_PRESENCIAL.importarOctubre(pool);
    console.log("Importación presencial Control de Accesos octubre:",JSON.stringify(resumenOctubre));
    await emitirReportePendientesTemporal().catch(e=>console.error('Reporte temporal de pendientes falló:',e.message));
    app.listen(PORT, () => {
      console.log(
        `Servidor corriendo en el puerto ${PORT}.`
      );

      console.log(
        "Portal protegido disponible en /portal."
      );

      corregirModalidadesHistoricas()
        .catch(error => {
          console.error(
            "La regularización presencial no pudo completarse:",
            error
          );
        });
    });
  })
  .catch(error => {
    console.error(
      "No fue posible inicializar la plataforma:",
      error
    );

    process.exit(1);
  });
