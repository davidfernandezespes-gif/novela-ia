// src/ordenes.js — V535
// Recuadro «💬 Dile a la IA qué hacer»: David escribe una orden con
// sus palabras («revísame todos», «continúa con todos los capítulos
// que faltan», «hazme la carátula de todos») y la app la convierte en
// un plan de trabajos de la cola que ya existe. Este módulo es puro:
// catálogo de acciones reales, interpretación por palabras (respaldo
// sin IA), validación del plan JSON que devuelve el motor, paso del
// plan a trabajos y texto del plan en español claro. La parte de
// navegador (recuadro, llamada al motor, confirmación y encolado)
// vive en src/glue.js. Nada se encola sin que David pulse «Hacerlo»,
// y ninguna orden puede borrar libros ni texto.
export const ORDENES_VERSION = "V535";

// Acciones reales de la app a las que puede llevar una orden. btnId es
// el trabajo de la cola existente que la ejecuta sobre cada libro
// (JOB_HANDLERS); «humanizar» usa el manejador local registrado en
// glue y «completar» se expande a los pasos que le falten al libro.
export const ACCIONES_ORDEN = [
  { id: "revisar", btnId: "btnRunAllThreeTotal", etiqueta: "Revisión completa", verbo: "revisar",
    desc: "Revisión automática completa del libro (continuidad entre capítulos, RAE, lector 0 y voz humana). Si al libro le faltan pasos previos (Biblia, escaleta o capítulos), se encolan antes." },
  { id: "continuar", btnId: "btnAutoWriteBook", etiqueta: "Redactar pendientes", verbo: "seguir escribiendo",
    desc: "Escribir los capítulos que faltan del libro. Nunca reescribe un capítulo que ya tiene texto." },
  { id: "caratula", btnId: "btnGenCoverArt", etiqueta: "Carátula", verbo: "hacer la carátula de",
    desc: "Generar la carátula editorial del libro con la generación de carátulas que ya tiene la app." },
  { id: "humanizar", btnId: "niaHumanizarLocal", etiqueta: "Humanizar en local", verbo: "humanizar",
    desc: "Humanizar el texto del libro en local hasta dejar los marcadores de IA a 0 (puntuación suelo 2%), con copia de seguridad previa y sin tocar nombres." },
  { id: "completar", btnId: null, etiqueta: "Completar lo que falte", verbo: "completar",
    desc: "Encolar, en orden, todo lo que le falte al libro: Biblia, escaleta, capítulos pendientes y revisión final." },
  { id: "escaleta", btnId: "btnGenChaptersOutline", etiqueta: "Escaleta", verbo: "hacer la escaleta de",
    desc: "Generar la escaleta (títulos y qué pasa en cada capítulo) del libro." },
  { id: "biblia", btnId: "btnExtractBibleFull", etiqueta: "Biblia", verbo: "hacer la Biblia de",
    desc: "Extraer/generar la Biblia del libro (sinopsis, personajes, mundo y canon)." },
];
export function accionOrden(id) {
  return ACCIONES_ORDEN.find(function (a) { return a.id === id; }) || null;
}

// Pasos previos que la revisión necesita, en orden (mismo orden que
// usa «Revisar libros» / faltasLibro en la app).
export const PASOS_PREVIOS_ORDEN = ["btnExtractBibleFull", "btnGenChaptersOutline", "btnAutoWriteBook"];
export const ETIQUETA_PASO_ORDEN = {
  btnExtractBibleFull: "Biblia",
  btnGenChaptersOutline: "Escaleta",
  btnAutoWriteBook: "Redactar pendientes",
  btnRunAllThreeTotal: "Revisión completa",
  btnGenCoverArt: "Carátula",
  niaHumanizarLocal: "Humanizar en local",
};

export function normalizarOrden(texto) {
  return String(texto || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

// Órdenes destructivas: se rechazan siempre, diga lo que diga el
// motor. El recuadro nunca borra libros ni texto ni rehace capítulos
// terminados; para eso están los botones de siempre, a mano.
const DESTRUCTIVA_RE = /\b(borra|borrar|borrame|elimina|eliminar|eliminame|quita|quitar|suprime|suprimir|destruye|destruir|vacia|vaciar|reinicia|reiniciar|resetea|resetear|rehaz|rehacer|reescribe|reescribir|sobrescribe|sobrescribir|pisa|pisar)\b/;
export function esOrdenDestructiva(texto) {
  const t = normalizarOrden(texto);
  if (!DESTRUCTIVA_RE.test(t)) return false;
  // «quita los marcadores de IA» es humanizar, no borrar.
  if (/\bquita(r|me)?\b[^.]{0,40}\bmarcadores\b/.test(t) && !/\b(libro|libros|capitulo|capitulos|texto|todo)\b[^.]{0,20}\b(borra|elimina)\b/.test(t)) return false;
  return true;
}
export const MENSAJE_DESTRUCTIVA =
  "Eso no lo hago desde este recuadro: aquí nunca se borran libros ni texto, " +
  "ni se rehacen capítulos ya escritos. Lo que sí puedo encolar es revisar, " +
  "seguir escribiendo los capítulos que faltan, hacer carátulas, humanizar " +
  "o completar lo que le falte a un libro o a todos. Si de verdad quieres " +
  "borrar algo, hazlo con los botones de siempre, libro a libro.";

// ---- Alcance -------------------------------------------------------
// libros: [{ id, titulo, capsHechos, capsTotal, tieneCaratula,
//            faltasBtns: [btnId...] }] del perfil activo.
// activoId: libro abierto ahora mismo.
function libroPorTituloEn(textoNorm, libros) {
  let mejor = null;
  (libros || []).forEach(function (b) {
    const tit = normalizarOrden(b && b.titulo);
    if (tit.length >= 4 && textoNorm.indexOf(tit) >= 0) {
      if (!mejor || tit.length > normalizarOrden(mejor.titulo).length) mejor = b;
    }
  });
  return mejor;
}
function alcanceDe(segmento, libros, activoId) {
  const nombrado = libroPorTituloEn(segmento, libros);
  if (nombrado) return { alcance: "libro", libroId: nombrado.id };
  if (/\b(todos|todas|todo el mundo|cada libro|cada uno)\b/.test(segmento)) return { alcance: "todos" };
  if (/\b(este libro|el libro actual|el actual|este|esta novela|esta)\b/.test(segmento)) return { alcance: "este" };
  return { alcance: "este" }; // sin alcance dicho: el libro abierto
}

// ---- Interpretación por palabras (respaldo sin IA) -----------------
// Entiende las órdenes corrientes de David, también combinadas
// («revísame todos y hazme la carátula de todos»). Devuelve un plan
// { acciones: [{ accion, alcance, libroId?, soloSinCaratula }] } o
// null si no entiende nada (nunca adivina).
const PATRONES_ACCION = [
  { id: "caratula", re: /\b(caratula|caratulas|portada|portadas)\b/ },
  { id: "humanizar", re: /\b(humaniza|humanizar|humanizame|marcadores)\b/ },
  { id: "continuar", re: /\b(continua|continuar|continuame|sigue|seguir|termina|terminar|acaba|acabar|escribe|escribir|redacta|redactar|rellena)\b/ },
  { id: "revisar", re: /\b(revisa|revisar|revisame|revision|audita|auditar|auditoria|corrige|corregir|coherencia|rae|lector 0)\b/ },
  { id: "escaleta", re: /\b(escaleta|escaletas)\b/ },
  { id: "biblia", re: /\b(biblia|biblias)\b/ },
  { id: "completar", re: /\b(completa|completar|completame|pon al dia|ponlos al dia|deja listo|dejalos listos|lo que falte|lo que les falte)\b/ },
];
export function interpretarPorPalabras(orden, libros, activoId) {
  const t = normalizarOrden(orden);
  if (!t || esOrdenDestructiva(t)) return null;
  // Segmentos por «y», comas y punto y coma: cada segmento puede
  // llevar su acción y su alcance. Si un segmento no trae acción
  // pero el anterior sí («revisa este y el de las sombras»), se
  // ignora: mejor un plan corto y claro que uno inventado.
  const segmentos = t.split(/\s+y\s+|[,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  const acciones = [];
  const vistas = new Set();
  const anadir = function (accion, seg) {
    const al = alcanceDe(seg, libros, activoId);
    const clave = accion + "|" + al.alcance + "|" + (al.libroId || "");
    if (vistas.has(clave)) return;
    vistas.add(clave);
    const a = { accion: accion, alcance: al.alcance };
    if (al.libroId) a.libroId = al.libroId;
    if (accion === "caratula" && /\b(los que faltan|las que faltan|los que no tienen|las que no tienen|sin caratula|sin portada|que falten|que no tengan)\b/.test(seg)) {
      a.soloSinCaratula = true;
      if (a.alcance === "este") a.alcance = "todos"; // «los que no tienen» = todos los que no tienen
    }
    acciones.push(a);
  };
  segmentos.forEach(function (seg) {
    PATRONES_ACCION.forEach(function (p) {
      if (p.re.test(seg)) anadir(p.id, seg);
    });
  });
  // Si ningún segmento casó (orden sin separadores raros), prueba el
  // texto entero como un solo segmento.
  if (!acciones.length && segmentos.length > 1) {
    PATRONES_ACCION.forEach(function (p) { if (p.re.test(t)) anadir(p.id, t); });
  }
  if (!acciones.length) return null;
  return { acciones: acciones, via: "palabras" };
}

// ---- Plan que devuelve el motor (JSON) -----------------------------
// Formato pedido: {"acciones":[{"accion":"revisar","alcance":"todos"},
// {"accion":"caratula","alcance":"todos","soloSinCaratula":true},
// {"accion":"continuar","alcance":"libro","libro":"Título"}]}
// Se aceptan variantes razonables de claves; lo que no case con el
// catálogo real o con libros del perfil se descarta, y si no queda
// nada válido devuelve null (se pasa al respaldo por palabras).
export function validarPlanIA(obj, libros, activoId) {
  if (!obj || typeof obj !== "object") return null;
  let lista = Array.isArray(obj) ? obj : (obj.acciones || obj.plan || obj.tareas || obj.ordenes);
  if (!Array.isArray(lista) || !lista.length) return null;
  const acciones = [];
  const vistas = new Set();
  lista.forEach(function (item) {
    if (!item || typeof item !== "object") return;
    const idCrudo = normalizarOrden(item.accion || item.tipo || item.tarea || item.id || "");
    const acc = ACCIONES_ORDEN.find(function (a) {
      return a.id === idCrudo || normalizarOrden(a.etiqueta) === idCrudo;
    });
    if (!acc) return; // acción inventada por el motor: fuera
    let alcance = normalizarOrden(item.alcance || item.ambito || item.scope || "");
    let libroId = null;
    const refLibro = item.libroId || item.libro || item.titulo || item.book || "";
    if (refLibro) {
      const porId = (libros || []).find(function (b) { return b.id === refLibro; });
      const porTitulo = porId || libroPorTituloEn(normalizarOrden(refLibro), libros) ||
        (libros || []).find(function (b) { return normalizarOrden(b.titulo) === normalizarOrden(refLibro); });
      if (porTitulo) { libroId = porTitulo.id; alcance = "libro"; }
    }
    if (alcance !== "todos" && alcance !== "libro") alcance = "este";
    if (alcance === "libro" && !libroId) alcance = "este";
    const clave = acc.id + "|" + alcance + "|" + (libroId || "");
    if (vistas.has(clave)) return;
    vistas.add(clave);
    const a = { accion: acc.id, alcance: alcance };
    if (libroId) a.libroId = libroId;
    if (acc.id === "caratula" && (item.soloSinCaratula || item.solo_sin_caratula || item.soloQueFaltan)) {
      a.soloSinCaratula = true;
    }
    acciones.push(a);
  });
  if (!acciones.length) return null;
  return { acciones: acciones, via: "ia" };
}

// Prompt para el motor activo: la orden de David, el catálogo real y
// sus libros del perfil activo. Solo puede responder el JSON del plan.
export function construirPromptOrden(orden, libros, activoId) {
  const catalogo = ACCIONES_ORDEN.map(function (a) {
    return "- \"" + a.id + "\": " + a.desc;
  }).join("\n");
  const lista = (libros || []).map(function (b) {
    return "- «" + (b.titulo || "Sin título") + "»" +
      (b.id === activoId ? " (libro abierto ahora)" : "") +
      ": " + (b.capsHechos || 0) + "/" + (b.capsTotal || 0) + " capítulos escritos, " +
      (b.tieneCaratula ? "con carátula" : "sin carátula") +
      ((b.faltasBtns && b.faltasBtns.length)
        ? ", le falta: " + b.faltasBtns.map(function (x) { return ETIQUETA_PASO_ORDEN[x] || x; }).join(", ")
        : ", completo");
  }).join("\n");
  return "Eres el intérprete de órdenes de una app de escritura de novelas. " +
    "El autor te da una orden con sus palabras y tú la conviertes en un plan de acciones de la app. " +
    "No ejecutas nada: solo devuelves el plan.\n\n" +
    "ACCIONES QUE EXISTEN (usa solo estos ids, ninguno más):\n" + catalogo + "\n\n" +
    "LIBROS DEL AUTOR (solo estos; no inventes títulos):\n" + (lista || "- (ninguno)") + "\n\n" +
    "ORDEN DEL AUTOR: «" + String(orden || "").trim() + "»\n\n" +
    "Responde SOLO con un JSON válido, sin texto antes ni después y sin ```, con esta forma exacta:\n" +
    "{\"acciones\":[{\"accion\":\"revisar\",\"alcance\":\"todos\"},{\"accion\":\"caratula\",\"alcance\":\"todos\",\"soloSinCaratula\":true}]}\n" +
    "Reglas: \"alcance\" es \"todos\" (todos los libros), \"este\" (el libro abierto) o \"libro\" (un libro concreto, añadiendo \"libro\":\"título exacto\"). " +
    "Si la orden no dice alcance, usa \"este\". \"soloSinCaratula\":true solo si pide las carátulas que faltan o de los que no tienen. " +
    "Nunca incluyas acciones de borrar, eliminar o rehacer capítulos: no existen en este recuadro. " +
    "Si la orden no encaja con ninguna acción, responde {\"acciones\":[]}.";
}

// ---- Del plan a trabajos de la cola --------------------------------
// Devuelve [{ accion, btnId, libroId, titulo, etiqueta }] en el orden
// en que se encolarán. Filtros honestos: continuar solo libros con
// capítulos por escribir; carátula con soloSinCaratula solo los que
// no tienen; revisar encola antes los pasos que falten; completar
// encola solo lo que falte. Sin duplicados (mismo trabajo y libro).
export function planATrabajos(plan, libros, activoId) {
  const porId = new Map((libros || []).map(function (b) { return [b.id, b]; }));
  const trabajos = [];
  const vistos = new Set();
  const anadir = function (accion, btnId, libro) {
    if (!btnId || !libro) return;
    const clave = btnId + "|" + libro.id;
    if (vistos.has(clave)) return;
    vistos.add(clave);
    trabajos.push({
      accion: accion, btnId: btnId, libroId: libro.id,
      titulo: libro.titulo || "Sin título",
      etiqueta: (ETIQUETA_PASO_ORDEN[btnId] || accion) + " · " + (libro.titulo || "Sin título"),
    });
  };
  const librosDe = function (a) {
    if (a.alcance === "todos") return (libros || []).slice();
    if (a.alcance === "libro" && porId.has(a.libroId)) return [porId.get(a.libroId)];
    const activo = porId.get(activoId) || (libros || [])[0];
    return activo ? [activo] : [];
  };
  ((plan && plan.acciones) || []).forEach(function (a) {
    const acc = accionOrden(a.accion);
    if (!acc) return;
    librosDe(a).forEach(function (libro) {
      const faltas = Array.isArray(libro.faltasBtns) ? libro.faltasBtns : [];
      if (a.accion === "continuar") {
        const faltanCaps = (libro.capsTotal || 0) > (libro.capsHechos || 0) ||
          faltas.indexOf("btnAutoWriteBook") >= 0;
        if (faltanCaps) anadir(a.accion, acc.btnId, libro);
      } else if (a.accion === "caratula") {
        if (!a.soloSinCaratula || !libro.tieneCaratula) anadir(a.accion, acc.btnId, libro);
      } else if (a.accion === "revisar") {
        PASOS_PREVIOS_ORDEN.forEach(function (btnId) {
          if (faltas.indexOf(btnId) >= 0) anadir(a.accion, btnId, libro);
        });
        anadir(a.accion, acc.btnId, libro);
      } else if (a.accion === "completar") {
        const orden = PASOS_PREVIOS_ORDEN.concat(["btnRunAllThreeTotal"]);
        orden.forEach(function (btnId) {
          if (faltas.indexOf(btnId) >= 0) anadir(a.accion, btnId, libro);
        });
      } else {
        anadir(a.accion, acc.btnId, libro);
      }
    });
  });
  return trabajos;
}

// Texto del plan en español claro, para enseñárselo a David antes de
// encolar nada: qué se hará, sobre qué libros y cuántos trabajos son.
export function textoPlan(plan, trabajos, libros, activoId) {
  const porId = new Map((libros || []).map(function (b) { return [b.id, b]; }));
  const partes = [];
  ((plan && plan.acciones) || []).forEach(function (a) {
    const acc = accionOrden(a.accion);
    if (!acc) return;
    let donde;
    if (a.alcance === "todos") {
      donde = "todos los libros (" + (libros || []).length + ")";
      if (a.accion === "caratula" && a.soloSinCaratula) {
        const sin = (libros || []).filter(function (b) { return !b.tieneCaratula; }).length;
        donde = "los " + sin + " libro(s) que no tienen carátula";
      }
      if (a.accion === "continuar") {
        const conFalta = (libros || []).filter(function (b) {
          return (b.capsTotal || 0) > (b.capsHechos || 0);
        }).length;
        donde = "los " + conFalta + " libro(s) con capítulos por escribir";
      }
    } else if (a.alcance === "libro" && porId.has(a.libroId)) {
      donde = "«" + (porId.get(a.libroId).titulo || "Sin título") + "»";
    } else {
      const activo = porId.get(activoId) || (libros || [])[0];
      donde = activo ? "este libro, «" + (activo.titulo || "Sin título") + "»" : "este libro";
    }
    partes.push(acc.verbo + " " + donde);
  });
  if (!partes.length) return "";
  const n = (trabajos || []).length;
  return "He entendido: " + partes.join(" y ") + ". " +
    (n ? "Son " + n + " trabajo(s) para la cola (📋 Pendientes), en orden y sin borrar nada."
       : "Pero no hay ningún trabajo que encolar: eso ya está hecho o no falta en ningún libro.");
}

// ---- V527: buzón de órdenes desde el móvil (Muse) -----------------
// David quiere controlar Iris Alcázar con Muse desde el móvil para
// crear algún libro y demás mientras viaja. Muse no puede entrar en
// la pestaña de su PC: deja las órdenes en `_ordenes_movil.json`
// dentro de la carpeta «Iris Alcázar» de Google Drive (la que la app
// ya guarda cada minuto como principal o como segunda/espejo) y la
// app las recoge cada minuto. Aquí vive la parte pura: parseo del
// buzón, fusión sin duplicar entre las dos carpetas, «crear libro»
// con título/idea/capítulos y el archivo de estado que la app
// devuelve para que Cuqui pueda contarle qué pasó. La parte de
// navegador (leer carpetas, encolar, pintar) vive en src/glue.js.
// Solo acciones no destructivas del catálogo de arriba + crear un
// libro nuevo; borrar/reescribir se rechaza siempre.
export const ORDENES_MOVIL_FILE = "_ordenes_movil.json";
export const ORDENES_MOVIL_ESTADO_FILE = "_ordenes_movil_estado.json";
export const ORDENES_MOVIL_INTERVAL_MS = 60000; // revisión del buzón cada minuto
export const ORDENES_MOVIL_MAX = 50;            // órdenes por archivo, como mucho
export const ORDENES_MOVIL_MAX_TEXTO = 4000;    // caracteres por orden
export const ORDENES_MOVIL_MAX_BYTES = 262144;  // 256 KB por archivo de buzón
export const ORDENES_MOVIL_ESTADOS_MAX = 200;   // historial de estados que se conserva

// Hash estable y corto (djb2) para dar id a órdenes que no lo traen
// y para registrar una sola vez un buzón mal formado.
export function hashTextoOrden(texto) {
  const s = String(texto || "");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function ordenMovilNormalizada(item) {
  if (typeof item === "string") item = { texto: item };
  if (!item || typeof item !== "object") return null;
  const texto = String(item.texto || item.orden || item.text || "").trim();
  if (!texto || texto.length > ORDENES_MOVIL_MAX_TEXTO) return null;
  let id = String(item.id || "").trim().slice(0, 120);
  if (!id) id = "movil-" + hashTextoOrden(texto + "|" + String(item.creada || item.fecha || ""));
  return {
    id: id,
    creada: String(item.creada || item.fecha || "").slice(0, 40),
    texto: texto,
    origen: String(item.origen || "Muse móvil").slice(0, 60),
  };
}

// Parsea el contenido de `_ordenes_movil.json`. Acepta el formato
// canónico {"version":1,"ordenes":[...]} y variantes razonables
// (array suelto, objeto único, {"orden":"..."}). Si está mal formado
// devuelve { ok:false, error } y no se ejecuta nada: nunca se adivina.
export function parseBuzonMovil(contenido) {
  let obj = contenido;
  if (typeof contenido === "string") {
    if (!contenido.trim()) return { ok: true, ordenes: [], errores: [] };
    try { obj = JSON.parse(contenido); }
    catch (e) { return { ok: false, ordenes: [], errores: [], error: "el archivo de órdenes no es JSON válido" }; }
  }
  let lista = null;
  if (Array.isArray(obj)) lista = obj;
  else if (obj && Array.isArray(obj.ordenes)) lista = obj.ordenes;
  else if (obj && typeof obj === "object" && (obj.texto || obj.orden)) lista = [obj];
  if (!lista) return { ok: false, ordenes: [], errores: [], error: "el archivo de órdenes no tiene la forma esperada" };
  const ordenes = [], errores = [], vistas = new Set();
  lista.slice(0, ORDENES_MOVIL_MAX).forEach(function (item, i) {
    const o = ordenMovilNormalizada(item);
    if (!o) { errores.push("orden " + (i + 1) + " descartada (vacía o demasiado larga)"); return; }
    if (vistas.has(o.id)) return;
    vistas.add(o.id);
    ordenes.push(o);
  });
  if (lista.length > ORDENES_MOVIL_MAX) {
    errores.push("solo se leen las primeras " + ORDENES_MOVIL_MAX + " órdenes del archivo");
  }
  return { ok: true, ordenes: ordenes, errores: errores };
}

// Fusiona los buzones leídos de la carpeta principal y de la segunda
// (la misma orden puede estar en las dos): por id, sin duplicar, en
// orden de creación.
export function fusionarBuzonesMovil(listas) {
  const porId = new Map();
  (Array.isArray(listas) ? listas : []).forEach(function (lista) {
    (Array.isArray(lista) ? lista : []).forEach(function (o) {
      if (o && o.id && !porId.has(o.id)) porId.set(o.id, o);
    });
  });
  return Array.from(porId.values()).sort(function (a, b) {
    return String(a.creada || "").localeCompare(String(b.creada || "")) ||
      String(a.id).localeCompare(String(b.id));
  });
}

// «Crear libro» desde el móvil: «crea un libro nuevo titulado «El
// faro» sobre una farera que... de 24 capítulos y complétalo».
// Devuelve { titulo, idea, numCaps } o null si la orden no pide
// crear un libro. El título conserva mayúsculas y acentos de David.
export function parseCrearLibroMovil(texto) {
  const original = String(texto || "").trim();
  const t = normalizarOrden(original);
  const pideCrear =
    /\b(crea|crear|creame|empieza|empezar|inicia|iniciar)\b[^.]{0,40}\b(libro|novela|historia)\b/.test(t) ||
    /\b(libro|novela)\s+nuevo\b/.test(t) ||
    /\bnuevo\s+(libro|novela)\b/.test(t);
  if (!pideCrear) return null;
  // «crea la carátula/portada...» no es crear un libro.
  if (/\b(crea|crear|creame)\b\s+(la|una|el)?\s*(caratula|portada|escaleta|biblia)\b/.test(t) &&
      !/\b(libro|novela)\s+nuevo\b/.test(t)) return null;

  let titulo = "";
  const entreComillas = original.match(/[«“"]([^»”"]{2,120})[»”"]/);
  const trasTitulado = original.match(/\b(?:titulado|titulada|llamado|llamada|con el t[ií]tulo|de t[ií]tulo)\s+([^,.;]+?)(?=\s+(?:sobre|acerca de|que trata|trata de|de\s+\d+\s+cap[ií]tulos|y\s+(?:compl|escr|rev|haz|pon|d[eé]j))|[,.;]|$)/i);
  if (entreComillas) titulo = entreComillas[1].trim();
  else if (trasTitulado) titulo = trasTitulado[1].trim().replace(/^(?:el|la|un|una)\s+/i, function (m) { return m; });
  titulo = titulo.replace(/\s+/g, " ").slice(0, 120);

  let numCaps = 30;
  const mCaps = t.match(/\b(\d{1,3})\s*capitulos\b/);
  if (mCaps) numCaps = Math.max(1, Math.min(300, parseInt(mCaps[1], 10) || 30));

  let idea = "";
  const mIdea = original.match(/\b(?:sobre|acerca de|que trata de|trata de|con la idea de|idea:)\s+(.+)$/i);
  if (mIdea) {
    idea = mIdea[1].trim()
      .replace(/[,;]?\s+de\s+\d{1,3}\s+cap[ií]tulos\b.*$/i, "")
      .replace(/[,;]?\s+y\s+(?:compl[eé]talo|compl[eé]tala|escr[ií]belo|escr[ií]bela|rev[ií]salo|rev[ií]sala|hazle|ponle|d[eé]jalo listo|d[eé]jala lista|termina|acaba)\b.*$/i, "")
      .replace(/[.]\s*$/, "")
      .trim()
      .slice(0, 2000);
  }
  return { titulo: titulo, idea: idea, numCaps: numCaps };
}

// Trabajos extra que la misma orden pide para el libro recién creado
// («...y complétalo», «...y escríbelo», «...y hazle la carátula»).
// Devuelve ids de acción del catálogo, en orden de ejecución.
export function accionesTrasCrearMovil(texto) {
  const t = normalizarOrden(texto);
  const acciones = [];
  if (/\b(completalo|completala|completarlo|completarla|dejalo listo|dejala lista|entero|entera|todo el libro|hazlo todo)\b/.test(t)) {
    acciones.push("completar");
  } else if (/\b(escribelo|escribela|escribirlo|escribirla|escribe los capitulos|redacta|redactalo|continua|continuarlo)\b/.test(t)) {
    acciones.push("biblia", "escaleta", "continuar");
  } else if (/\b(revisalo|revisala|revisarlo|revision)\b/.test(t)) {
    acciones.push("revisar");
  }
  if (/\b(caratula|portada)\b/.test(t) && acciones.indexOf("completar") < 0) acciones.push("caratula");
  if (/\b(humaniza|humanizalo|humanizarlo|marcadores)\b/.test(t)) acciones.push("humanizar");
  return acciones;
}

// Estado que la app devuelve en `_ordenes_movil_estado.json` para
// que Cuqui lo lea desde Drive: por orden, qué pasó, en claro.
export function estadoMovilPayload(estados, versionApp, fechaISO) {
  const lista = (Array.isArray(estados) ? estados : []).slice(-ORDENES_MOVIL_ESTADOS_MAX);
  return JSON.stringify({
    version: 1,
    app: versionApp || ORDENES_VERSION,
    actualizado: fechaISO || new Date().toISOString(),
    ordenes: lista,
  }, null, 1);
}

// Fusiona historiales de estado (navegador + principal + espejo):
// por id gana el más reciente; se conservan los últimos 200.
export function fusionarEstadosMovil(listas) {
  const porId = new Map();
  (Array.isArray(listas) ? listas : []).forEach(function (lista) {
    (Array.isArray(lista) ? lista : []).forEach(function (e) {
      if (!e || !e.id) return;
      const previo = porId.get(e.id);
      if (!previo || String(e.fecha || "") >= String(previo.fecha || "")) porId.set(e.id, e);
    });
  });
  return Array.from(porId.values())
    .sort(function (a, b) { return String(a.fecha || "").localeCompare(String(b.fecha || "")); })
    .slice(-ORDENES_MOVIL_ESTADOS_MAX);
}

// Lee un `_ordenes_movil_estado.json` (texto u objeto) y devuelve su
// lista de estados; si está mal, lista vacía (no se inventa nada).
export function parseEstadoMovil(contenido) {
  let obj = contenido;
  if (typeof contenido === "string") {
    if (!contenido.trim()) return [];
    try { obj = JSON.parse(contenido); } catch (e) { return []; }
  }
  if (Array.isArray(obj)) return obj.filter(function (e) { return e && e.id; });
  if (obj && Array.isArray(obj.ordenes)) return obj.ordenes.filter(function (e) { return e && e.id; });
  return [];
}
