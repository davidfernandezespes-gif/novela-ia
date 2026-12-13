// src/contrato.js — V541
// David (2026-12-13) pasó un reel de Instagram (@virginiaargumosa)
// y pidió: «utiliza esto en la App de novelas ia». El reel dice que
// en el primer capítulo deben quedar claros 4 elementos: 1) el
// protagonista y su deseo, 2) el tono de la historia, 3) la voz del
// narrador (quién narra, desde dónde, qué voz) y 4) el conflicto
// (qué se opone a que el protagonista consiga su deseo). El primer
// capítulo es un contrato de expectativas con el lector que conviene
// no romper. Piezas puras, sin DOM: el contrato vive en
// bible.contrato {protagonistaDeseo, tono, vozNarrador, conflicto};
// los libros antiguos sin ese campo siguen funcionando (se leen los
// equivalentes que ya hubiera: género → tono, voz/POV/tiempo → voz
// del narrador) y lo que no conste se muestra «sin definir».
export const CONTRATO_VERSION = "V541";

export const CONTRATO_CAMPOS = [
  { id: "protagonistaDeseo", etiqueta: "Protagonista y su deseo",
    ayuda: "quién protagoniza y qué quiere conseguir de verdad" },
  { id: "tono", etiqueta: "Tono de la historia",
    ayuda: "el tono que el lector debe esperar (humor, suspense, ternura…)" },
  { id: "vozNarrador", etiqueta: "Voz del narrador",
    ayuda: "quién narra, desde dónde y con qué voz" },
  { id: "conflicto", etiqueta: "Conflicto central",
    ayuda: "qué se opone a que el protagonista consiga su deseo" },
];

function textoContrato(v) {
  return typeof v === "string" ? v.trim() : "";
}

// Lee el contrato de un libro sin tocarlo. Compatibilidad hacia
// atrás: si bible.contrato no existe (libro antiguo), se aprovechan
// los campos equivalentes que ya tuviera la Biblia y el resto queda
// vacío («sin definir» en la tarjeta), sin inventar nada.
export function contratoDeLibro(book) {
  const b = (book && book.bible) || {};
  const c = (b.contrato && typeof b.contrato === "object") ? b.contrato : {};
  const generos = [...(Array.isArray(b.genero) ? b.genero : []),
    ...(Array.isArray(b.subgenero) ? b.subgenero : [])].filter(Boolean);
  const vozEquivalente = textoContrato(b.voz) ||
    [textoContrato(b.pov), textoContrato(b.tiempo) ? "en " + textoContrato(b.tiempo) : ""]
      .filter(Boolean).join(", ");
  return {
    protagonistaDeseo: textoContrato(c.protagonistaDeseo),
    tono: textoContrato(c.tono) || generos.join(" + "),
    vozNarrador: textoContrato(c.vozNarrador) || vozEquivalente,
    conflicto: textoContrato(c.conflicto),
  };
}

export function contratoCompleto(book) {
  const c = contratoDeLibro(book);
  return CONTRATO_CAMPOS.every(function (campo) { return !!c[campo.id]; });
}

// Instrucción para el prompt que genera la Biblia (manual y lote):
// exige los 4 elementos definidos y el campo JSON "contrato".
export function instruccionContratoBiblia(book) {
  const manuales = CONTRATO_CAMPOS.filter(function (campo) {
    return modoContrato(book, campo.id) === "manual" && contratoDeLibro(book)[campo.id];
  });
  const canonManual = manuales.length
    ? " ELEMENTOS PUESTOS A MANO POR EL AUTOR (canon intocable, cópialos tal cual en el contrato y no los cambies ni los reescribas): " +
      manuales.map(function (campo) {
        return campo.etiqueta + ": «" + contratoDeLibro(book)[campo.id] + "»";
      }).join("; ") + ". Genera automáticamente solo los elementos que no estén en esa lista."
    : "";
  return "CONTRATO DEL PRIMER CAPÍTULO (obligatorio): define explícitamente estos 4 elementos, " +
    "porque el primer capítulo es un contrato de expectativas con el lector y debe dejarlos claros sin romperlos después: " +
    "1) protagonista y su deseo (quién protagoniza y qué quiere conseguir de verdad), " +
    "2) tono de la historia (el que el lector debe esperar), " +
    "3) voz del narrador (quién narra, desde dónde y con qué voz), " +
    "4) conflicto central (qué se opone a que el protagonista consiga su deseo). " +
    "Devuélvelos en el campo \"contrato\" del JSON: " +
    "{\"contrato\":{\"protagonistaDeseo\":\"...\",\"tono\":\"...\",\"vozNarrador\":\"...\",\"conflicto\":\"...\"}}. " +
    "Cada elemento en 1 o 2 frases concretas, coherente con las notas, el género y los personajes; ninguno vacío." + canonManual;
}

// Aplica el contrato que devuelva la IA al extraer la Biblia. Solo
// pisa los elementos que vengan con texto; si la respuesta no trae
// contrato (modelo viejo o respuesta incompleta), el libro queda
// como estaba. Devuelve cuántos elementos se guardaron.
export function aplicarContratoBiblia(book, obj) {
  if (!book || !obj || typeof obj !== "object") return 0;
  const c = (obj.contrato && typeof obj.contrato === "object") ? obj.contrato : null;
  if (!c) return 0;
  if (!book.bible || typeof book.bible !== "object") book.bible = {};
  if (!book.bible.contrato || typeof book.bible.contrato !== "object") book.bible.contrato = {};
  let guardados = 0;
  for (const campo of CONTRATO_CAMPOS) {
    // Lo puesto a mano por David es canon: la IA nunca lo pisa,
    // solo completa los elementos en automático/vacíos (modo mixto).
    if (modoContrato(book, campo.id) === "manual" && textoContrato(book.bible.contrato[campo.id])) continue;
    const v = textoContrato(c[campo.id]);
    if (v) { book.bible.contrato[campo.id] = v; guardados++; }
  }
  return guardados;
}

// Instrucción para redactar el capítulo 1: los 4 elementos quedan
// establecidos en ese capítulo, con los valores de la Biblia, en
// escena (sin convertirlo en una ficha) y sin romper estilo/género.
export function instruccionCapitulo1Contrato(book) {
  const c = contratoDeLibro(book);
  const linea = function (etiqueta, valor) {
    return etiqueta + ": " + (valor || "(sin definir en la Biblia: establécelo tú de forma clara y coherente con la sinopsis)");
  };
  return " CONTRATO DEL PRIMER CAPÍTULO: este capítulo es un contrato de expectativas con el lector; " +
    "antes de que termine deben quedar claros estos 4 elementos, mostrados en escena con acción, diálogo y detalle concreto, " +
    "nunca como una ficha ni como explicación del narrador, y sin romper el estilo ni el género del libro: " +
    "1) " + linea("protagonista y su deseo", c.protagonistaDeseo) + "; " +
    "2) " + linea("tono de la historia", c.tono) + " (que se note desde las primeras páginas y sea el tono que seguirá la novela); " +
    "3) " + linea("voz del narrador", c.vozNarrador) + " (que se reconozca quién narra, desde dónde y con qué voz); " +
    "4) " + linea("conflicto central", c.conflicto) + " (que se vea qué se opone a que el protagonista consiga su deseo). " +
    "No rompas después estas expectativas: lo que prometas aquí es lo que la novela debe cumplir.";
}

// Prompt de la comprobación en la revisión final: solo avisa, no
// reescribe. Pide JSON con claro sí/no y nota breve por elemento.
export function promptComprobacionContrato(book, textoCap1) {
  const c = contratoDeLibro(book);
  const esperado = CONTRATO_CAMPOS.map(function (campo) {
    return "- " + campo.etiqueta + ": " + (c[campo.id] || "(sin definir en la Biblia)");
  }).join("\n");
  return "Eres un lector 0 profesional. Comprueba si el PRIMER CAPÍTULO de esta novela deja claros los 4 elementos del contrato con el lector. " +
    "No reescribas nada: solo juzga si un lector que termina este capítulo ya sabe cada elemento. " +
    "Lo que la Biblia promete:\n" + esperado + "\n" +
    "Devuelve SOLO JSON válido {\"protagonistaDeseo\":{\"claro\":true,\"nota\":\"...\"},\"tono\":{\"claro\":true,\"nota\":\"...\"}," +
    "\"vozNarrador\":{\"claro\":true,\"nota\":\"...\"},\"conflicto\":{\"claro\":true,\"nota\":\"...\"}} " +
    "con claro true/false y una nota breve en español por elemento (qué se ve o qué falta). " +
    "Si un elemento no consta en la Biblia, juzga igualmente si el capítulo lo deja claro.\n" +
    "PRIMER CAPÍTULO:\n" + JSON.stringify(String(textoCap1 || "").slice(0, 12000));
}

// Interpreta la respuesta de la comprobación (objeto ya parseado).
// Lo que no venga o no se entienda cuenta como no claro, con nota.
export function evaluarContratoCap1(obj) {
  const o = (obj && typeof obj === "object") ? obj : {};
  return CONTRATO_CAMPOS.map(function (campo) {
    const r = (o[campo.id] && typeof o[campo.id] === "object") ? o[campo.id] : {};
    const claro = r.claro === true || r.claro === "true" || r.claro === "sí" || r.claro === "si";
    return {
      id: campo.id, etiqueta: campo.etiqueta, claro: claro,
      nota: textoContrato(r.nota) || (claro ? "queda claro en el capítulo 1" : "no consta en la respuesta de la comprobación"),
    };
  });
}

// Texto para el informe/diario de la revisión: ✓/⚠ por elemento.
// Solo aviso: nunca se reescribe el capítulo por esto.
export function textoInformeContrato(resultados) {
  const lista = Array.isArray(resultados) ? resultados : [];
  if (!lista.length) return "Contrato del primer capítulo: ⚠ no se pudo comprobar.";
  const lineas = lista.map(function (r) {
    return (r.claro ? "✓ " : "⚠ ") + r.etiqueta + ": " + r.nota;
  });
  const claros = lista.filter(function (r) { return r.claro; }).length;
  return "Contrato del primer capítulo (" + claros + " de " + lista.length + " claros):\n" +
    lineas.join("\n") +
    (claros < lista.length
      ? "\nSolo es un aviso: no he reescrito el capítulo 1. Si quieres, refuerza a mano el elemento marcado o regenera el capítulo."
      : "");
}

// David (2026-12-13): «Pero que pueda yo poner las ideas o que sean
// automáticas». Cada elemento puede ir a mano (lo escribe él, es
// canon y la IA lo respeta tal cual) o automático (lo genera la IA
// al hacer la Biblia); modo mixto incluido. El modo vive en
// bible.contratoModo {campo: "manual"|"automatico"}; sin marca =
// automático (libros antiguos y lote, que nunca pide nada).
export function modoContrato(book, campoId) {
  const m = book && book.bible && book.bible.contratoModo;
  return (m && m[campoId] === "manual") ? "manual" : "automatico";
}

// Fija un elemento desde la tarjeta de la Biblia. Manual: guarda el
// texto de David como canon. Automático: la IA podrá completarlo
// (si ya había un valor generado, se conserva hasta que la IA lo
// regenere; nunca se borra texto por cambiar el modo).
export function fijarContratoElemento(book, campoId, modo, valor) {
  if (!book || !CONTRATO_CAMPOS.some(function (c) { return c.id === campoId; })) return false;
  if (!book.bible || typeof book.bible !== "object") book.bible = {};
  if (!book.bible.contrato || typeof book.bible.contrato !== "object") book.bible.contrato = {};
  if (!book.bible.contratoModo || typeof book.bible.contratoModo !== "object") book.bible.contratoModo = {};
  if (modo === "manual") {
    book.bible.contratoModo[campoId] = "manual";
    if (typeof valor === "string") book.bible.contrato[campoId] = valor.trim();
  } else {
    book.bible.contratoModo[campoId] = "automatico";
  }
  return true;
}

// Elementos que la IA debe generar: automáticos y aún vacíos.
export function camposContratoPendientes(book) {
  const c = contratoDeLibro(book);
  return CONTRATO_CAMPOS
    .filter(function (campo) { return modoContrato(book, campo.id) !== "manual" && !c[campo.id]; })
    .map(function (campo) { return campo.id; });
}

function escContrato(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Tarjeta «Contrato del primer capítulo» para la ficha/Biblia: los 4
// elementos de un vistazo, «sin definir» si no constan. Si ya se
// comprobó en la revisión, se pinta ✓/⚠ junto a cada elemento.
export function tarjetaContratoHtml(book) {
  const c = contratoDeLibro(book);
  const informe = (book && book.contratoCap1Informe && Array.isArray(book.contratoCap1Informe.resultados))
    ? book.contratoCap1Informe.resultados : [];
  const marca = function (id) {
    const r = informe.find(function (x) { return x && x.id === id; });
    return r ? (r.claro ? " ✓" : " ⚠") : "";
  };
  const filas = CONTRATO_CAMPOS.map(function (campo) {
    const valor = c[campo.id];
    const modo = modoContrato(book, campo.id);
    const manual = modo === "manual";
    return "<div style=\"margin-top:8px\">" +
      "<div class=\"row\" style=\"gap:8px;align-items:center;flex-wrap:wrap\">" +
      "<strong>" + escContrato(campo.etiqueta) + marca(campo.id) + "</strong>" +
      "<select data-contrato-modo=\"" + campo.id + "\" aria-label=\"Modo: " + escContrato(campo.etiqueta) + "\">" +
      "<option value=\"automatico\"" + (manual ? "" : " selected") + ">🤖 Automático (lo pone la IA)</option>" +
      "<option value=\"manual\"" + (manual ? " selected" : "") + ">✏️ Lo pongo yo</option></select>" +
      (manual ? "<span style=\"font-size:.78rem;color:var(--muted)\">canon tuyo: la IA lo respeta tal cual</span>"
              : "<span style=\"font-size:.78rem;color:var(--muted)\">la IA lo completa al generar la Biblia</span>") +
      "</div>" +
      "<textarea rows=\"2\" data-contrato-valor=\"" + campo.id + "\" style=\"width:100%;margin-top:4px\"" +
      (manual ? "" : " disabled") +
      " placeholder=\"" + (manual ? escContrato(campo.ayuda) : (valor ? "" : "sin definir todavía: lo generará la IA")) + "\">" +
      escContrato(valor) + "</textarea></div>";
  }).join("");
  return "<strong>Contrato del primer capítulo</strong>" +
    "<div class=\"desc\" style=\"margin:2px 0 0\">Lo que el capítulo 1 debe dejar claro al lector: protagonista y deseo, tono, voz del narrador y conflicto. Cada elemento lo puedes poner tú a mano o dejarlo automático para que lo genere la IA; puedes mezclar. Lo que escribas tú es canon y la IA solo completa el resto, sin pisarlo. Se comprueba en la revisión final (solo avisa, no reescribe).</div>" +
    filas;
}
