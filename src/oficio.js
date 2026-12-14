// src/oficio.js — V543
// David (2026-12-13) pidió revisar el perfil de Instagram
// @johanna.48 (autora/ilustradora, consejos de escritura en
// carruseles) y aplicar sus ideas a la app. Ideas aplicadas:
// escenas de beso sin anatomía (pulso, nervios, imperfecciones),
// escaleta con puntos clave, personajes con heridas y
// contradicciones que actúan por sí mismos, misterio con pistas
// falsas motivadas y ritmo dos-pasos-adelante-uno-atrás, giro con
// pistas plantadas a plena vista, mundo con reglas/coste,
// cicatrices y entorno que moldea, protagonista memorable
// (deseo, miedo, defectos, manías, evolución), deuteragonista
// espejo/rival, acción con frases cortas y precio corporal,
// tensión romántica por obstáculo sostenido y ritmo equilibrado.
// Piezas puras, sin DOM: vive en bible.oficio {campo: texto} y
// bible.oficioModo {campo: "manual"|"automatico"} como el
// contrato V538. Libros antiguos sin esos campos siguen igual:
// «sin definir», sin inventar ni tocar nada.
export const OFICIO_VERSION = "V543";

// grupo: "siempre" | "mundo" (fantasía/ciencia ficción/distopía…)
// | "misterio" (misterio/thriller/suspense). Solo se piden y se
// muestran los campos que aplican al género del libro.
export const OFICIO_CAMPOS = [
  { id: "huevecillo", grupo: "siempre", etiqueta: "Huevecillo (idea nuclear)",
    ayuda: "el germen de la novela en una frase: la idea que lo sostiene todo" },
  { id: "emocionCentral", grupo: "siempre", etiqueta: "Emoción central y tema que importa",
    ayuda: "qué emoción busca la novela y qué tema que importa o asusta toca" },
  { id: "lectorObjetivo", grupo: "siempre", etiqueta: "Lector objetivo",
    ayuda: "a quién va dirigida y cómo hay que contarle la historia" },
  { id: "mapaRelaciones", grupo: "siempre", etiqueta: "Mapa de relaciones",
    ayuda: "quién es quién para quién: alianzas, deudas, secretos y tensiones" },
  { id: "deseoProfundo", grupo: "siempre", etiqueta: "Deseo profundo del protagonista",
    ayuda: "lo que quiere de verdad, debajo de lo que dice querer" },
  { id: "miedoProfundo", grupo: "siempre", etiqueta: "Miedo profundo del protagonista",
    ayuda: "lo que más teme perder o descubrir de sí mismo" },
  { id: "defectosManias", grupo: "siempre", etiqueta: "Defectos, manías y heridas",
    ayuda: "defectos, manías y la herida que explica cómo actúa" },
  { id: "evolucionProtagonista", grupo: "siempre", etiqueta: "Evolución del protagonista",
    ayuda: "cómo debe cambiar del primer capítulo al último" },
  { id: "deuteragonista", grupo: "siempre", etiqueta: "Deuteragonista (espejo/rival)",
    ayuda: "segundo personaje clave: contraste con el protagonista y qué conflicto cotidiano genera" },
  { id: "reglasMundo", grupo: "mundo", etiqueta: "Reglas del mundo (límites y coste)",
    ayuda: "sistema de reglas del mundo inventado: límites, coste y consecuencias" },
  { id: "cicatricesMundo", grupo: "mundo", etiqueta: "Historia y cicatrices del mundo",
    ayuda: "guerras pasadas, leyendas y conflictos sin resolver que aún pesan" },
  { id: "entornoMoldea", grupo: "mundo", etiqueta: "El entorno moldea a su gente",
    ayuda: "clima, geografía y arquitectura -> cultura, ropa y carácter" },
  { id: "planPistas", grupo: "misterio", etiqueta: "Plan de pistas (misterio)",
    ayuda: "pista clave escondida y pistas falsas con motivo para ocultar" },
  { id: "giroFinal", grupo: "misterio", etiqueta: "Giro final y sus pistas plantadas",
    ayuda: "el giro, por qué duele/importa y qué pistas se siembran desde el principio" },
];

function textoOficio(v) {
  return typeof v === "string" ? v.trim() : "";
}

function generosOficio(book) {
  const b = (book && book.bible) || {};
  return [...(Array.isArray(b.genero) ? b.genero : []),
    ...(Array.isArray(b.subgenero) ? b.subgenero : [])]
    .filter(Boolean).join(" ").toLowerCase();
}

// Sin género marcado se mira la sinopsis/notas como pista débil,
// para que un libro de misterio sin clasificar no pierda el plan.
function textoGeneroOficio(book) {
  const b = (book && book.bible) || {};
  const g = generosOficio(book);
  if (g) return g;
  return (textoOficio(b.sinopsis) + " " + textoOficio(b.braindump)).toLowerCase().slice(0, 600);
}

export function esMundoInventado(book) {
  return /fantas|ciencia ficci|distop|postapocal|cyberpunk|steampunk|space opera|romantasy|realismo mágico|realismo magico|sobrenatural|horror cósmico|horror cosmico/.test(textoGeneroOficio(book));
}

export function esMisterioOficio(book) {
  return /misterio|thriller|suspense|novela negra|policiaca|psicológico|psicologico/.test(textoGeneroOficio(book));
}

export function esRomanceOficio(book) {
  return /romance|romántica|romantica|erótica|erotica|romantasy/.test(textoGeneroOficio(book));
}

export function camposOficioAplicables(book) {
  return OFICIO_CAMPOS.filter(function (campo) {
    if (campo.grupo === "mundo") return esMundoInventado(book);
    if (campo.grupo === "misterio") return esMisterioOficio(book);
    return true;
  });
}

export function oficioDeLibro(book) {
  const b = (book && book.bible) || {};
  const o = (b.oficio && typeof b.oficio === "object") ? b.oficio : {};
  const salida = {};
  for (const campo of OFICIO_CAMPOS) salida[campo.id] = textoOficio(o[campo.id]);
  return salida;
}

export function modoOficio(book, campoId) {
  const m = book && book.bible && book.bible.oficioModo;
  return (m && m[campoId] === "manual") ? "manual" : "automatico";
}

export function fijarOficioElemento(book, campoId, modo, valor) {
  if (!book || !OFICIO_CAMPOS.some(function (c) { return c.id === campoId; })) return false;
  if (!book.bible || typeof book.bible !== "object") book.bible = {};
  if (!book.bible.oficio || typeof book.bible.oficio !== "object") book.bible.oficio = {};
  if (!book.bible.oficioModo || typeof book.bible.oficioModo !== "object") book.bible.oficioModo = {};
  if (modo === "manual") {
    book.bible.oficioModo[campoId] = "manual";
    if (typeof valor === "string") book.bible.oficio[campoId] = valor.trim();
  } else {
    book.bible.oficioModo[campoId] = "automatico";
  }
  return true;
}

// Instrucción para el prompt que genera la Biblia (manual y lote):
// personajes a fondo + campo JSON "oficio" solo con lo que aplica
// al género. Lo manual de David es canon intocable (como V538).
export function instruccionOficioBiblia(book) {
  const aplicables = camposOficioAplicables(book);
  const manuales = aplicables.filter(function (campo) {
    return modoOficio(book, campo.id) === "manual" && oficioDeLibro(book)[campo.id];
  });
  const canonManual = manuales.length
    ? " ELEMENTOS PUESTOS A MANO POR EL AUTOR (canon intocable, cópialos tal cual en \"oficio\" y no los cambies): " +
      manuales.map(function (campo) {
        return campo.etiqueta + ": «" + oficioDeLibro(book)[campo.id] + "»";
      }).join("; ") + ". Genera automáticamente solo los demás."
    : "";
  const lista = aplicables.map(function (campo) {
    return "\"" + campo.id + "\":\"" + campo.ayuda + "\"";
  }).join(",");
  let extra = "";
  if (esMundoInventado(book)) {
    extra += " El mundo inventado necesita reglas con límites, coste y consecuencias (nada de poder gratis), historia con cicatrices (guerras pasadas, leyendas, conflictos sin resolver) y un entorno que moldee a su gente (clima, geografía y arquitectura se notan en la cultura, la ropa y el carácter).";
  }
  if (esMisterioOficio(book)) {
    extra += " Como es misterio/thriller, planifica las pistas: la pista clave escondida a plena vista en un momento cotidiano o de tensión; pistas falsas que sean mala interpretación de un hecho real, con sospechosos inocentes que tengan motivos válidos para ocultar algo; y un giro final que duela e importe, cambie la situación del protagonista y cuyas pistas queden plantadas desde el principio pareciendo detalles mundanos.";
  }
  return "OFICIO DE ESCRITURA (obligatorio): antes de escalar nada, define el huevecillo: la idea nuclear o germen de la novela en una frase, la que lo sostiene todo; todo lo demás crece de ahí. " +
    "Reflexiona la estructura previa: mapa de relaciones entre personajes, puntos de giro, qué se muestra y qué no, y cómo se dosifica la intriga. " +
    "Define el lector objetivo (la forma de contar se adapta a quién va dirigido) y la emoción central: cada novela busca emocionar y tocar un tema que importa o asusta. " +
    "Conoce a los personajes a fondo para que actúen por sí mismos y no como marionetas: en la descripción de cada personaje incluye su herida, sus contradicciones y su motivación. " +
    "El protagonista debe ser memorable y activo, nunca pasivo: deseo y miedo profundos, defectos y manías reconocibles y una evolución obligatoria al final. " +
    "Define también un deuteragonista: segundo personaje clave como espejo, confidente o rival del protagonista, con un contraste de carácter que genere conflicto cotidiano y diálogo natural. " +
    "Devuelve además el campo \"oficio\" del JSON con estos elementos, cada uno en 1 o 2 frases concretas y ninguno vacío: {\"oficio\":{" + lista + "}}." +
    extra + canonManual;
}

// Aplica el oficio que devuelva la IA. Solo pisa campos con texto
// y nunca lo manual de David. Sin campo oficio, el libro queda
// como estaba (compatibilidad con respuestas/modelos viejos).
export function aplicarOficioBiblia(book, obj) {
  if (!book || !obj || typeof obj !== "object") return 0;
  const o = (obj.oficio && typeof obj.oficio === "object") ? obj.oficio : null;
  if (!o) return 0;
  if (!book.bible || typeof book.bible !== "object") book.bible = {};
  if (!book.bible.oficio || typeof book.bible.oficio !== "object") book.bible.oficio = {};
  let guardados = 0;
  for (const campo of OFICIO_CAMPOS) {
    if (modoOficio(book, campo.id) === "manual" && textoOficio(book.bible.oficio[campo.id])) continue;
    const v = textoOficio(o[campo.id]);
    if (v) { book.bible.oficio[campo.id] = v; guardados++; }
  }
  return guardados;
}

// Instrucción para la escaleta: puntos clave por capítulo, ritmo
// equilibrado y, según género, pistas/giro sembrados a tiempo.
export function instruccionOficioEscaleta(book, desde, hasta, total) {
  const o = oficioDeLibro(book);
  let s = " OFICIO DE ESCALETA: respeta el huevecillo de la Biblia" +
    (o.huevecillo ? " («" + o.huevecillo + "»)" : "") +
    " y el mapa de relaciones" + (o.mapaRelaciones ? " (" + o.mapaRelaciones + ")" : "") +
    "; marca los puntos de giro donde la historia cambia de rumbo, decide qué se muestra y qué se guarda, y dosifica la intriga sin soltarlo todo de golpe ni guardarlo todo para el final. " +
    "En el campo \"que\" de cada capítulo deja los puntos clave de la escena (qué cambia, qué se decide, qué queda abierto), no solo un resumen. " +
    "Ritmo equilibrado: ningún capítulo se arrastra sin avance ni acelera todo de golpe; alterna detalle y avance, y cierra cada capítulo con algo que tire del siguiente. " +
    "El deuteragonista debe aparecer con su contraste frente al protagonista generando conflicto cotidiano" +
    (o.deuteragonista ? " (" + o.deuteragonista + ")" : "") + ". " +
    "La evolución del protagonista se reparte por la escaleta: al final no puede ser el mismo que al principio" +
    (o.evolucionProtagonista ? " (" + o.evolucionProtagonista + ")" : "") + ".";
  if (esMisterioOficio(book)) {
    s += " MISTERIO, ritmo dos pasos adelante y uno atrás: cada respuesta abre una pregunta nueva. " +
      "Esconde la pista clave en un momento de tensión o cotidiano, sin señalarla; las pistas falsas nacen de malinterpretar un hecho real y los sospechosos inocentes ocultan algo por motivos válidos." +
      (o.planPistas ? " Plan de pistas de la Biblia: " + o.planPistas + "." : "");
    if (desde <= Math.max(3, Math.ceil((total || hasta) / 3))) {
      s += " Siembra ya en estos capítulos tempranos las pistas del giro final, disfrazadas de detalle mundano" +
        (o.giroFinal ? " (giro: " + o.giroFinal + ")" : "") + "; al releer deben encajar, pero ahora nadie debe notarlas.";
    }
  }
  if (esRomanceOficio(book)) {
    s += " TENSIÓN ROMÁNTICA: nace de querer estar juntos y no poder; mantén un obstáculo sostenido entre ellos y no los declares pronto: que cada acercamiento cueste algo.";
  }
  return s;
}

// Tipo de escena según el plan del capítulo (y el género): las
// reglas de beso/acción/tensión solo entran cuando la escena lo
// pide, para no inflar cada prompt.
export function tipoEscenaOficio(book, planDesc) {
  const t = String(planDesc || "").toLowerCase();
  const tipos = [];
  if (/beso|besa|besan|besarse|labios|primer beso/.test(t)) tipos.push("beso");
  if (/persecuci|pelea|lucha|batalla|huida|huye|escapa|disparo|ataque|combate|golpe|explosi/.test(t)) tipos.push("accion");
  if (esRomanceOficio(book) || /tensión romántica|tension romantica|atracción|atraccion|deseo|enamor/.test(t)) tipos.push("tensionRomantica");
  return tipos;
}

// Instrucción para redactar un capítulo: base breve siempre
// (personajes desde sus heridas + ritmo) y reglas de escena solo
// si el plan las pide.
export function instruccionOficioCapitulo(book, planDesc) {
  const o = oficioDeLibro(book);
  let s = " OFICIO: los personajes actúan desde sus heridas, contradicciones y motivaciones, no como marionetas del argumento" +
    (o.defectosManias ? " (protagonista: " + o.defectosManias + ")" : "") +
    "; el protagonista es activo, decide y paga las consecuencias" +
    (o.miedoProfundo ? ", con su miedo profundo pesando en lo que hace (" + o.miedoProfundo + ")" : "") +
    ". Ritmo equilibrado: ni arrastrarse en detalle sin avance ni acelerar todo; cada escena cambia algo. " +
    "Atmósfera al servicio de la acción y los personajes, nunca se los come: el espacio moldea cómo sienten y actúan, no es decorado. " +
    "Estilo: simplicidad con significado, escribe como hablas, con el ritmo de la puntuación marcando la respiración; claridad sin explicar intenciones fuera del texto: que se entienda por lo que pasa, no por lo que el narrador anuncia." +
    (o.emocionCentral ? " Emoción central que debe latir en la escena: " + o.emocionCentral + "." : "") +
    (o.lectorObjetivo ? " Cuenta pensando en tu lector: " + o.lectorObjetivo + "." : "");
  const tipos = tipoEscenaOficio(book, planDesc);
  if (tipos.includes("beso")) {
    s += " ESCENA DE BESO/ROMANCE: nada de clase de anatomía; transmite pulso y nervios. La tensión empieza antes del contacto (miradas, respiración, la pausa de casi). Imperfecciones reales bienvenidas: narices que chocan, risa nerviosa, manos que tiemblan.";
  }
  if (tipos.includes("accion")) {
    s += " ESCENA DE ACCIÓN: frases cortas para acelerar; usa el entorno a favor y en contra; el cuerpo y las emociones pagan el precio real (cansancio, heridas, miedo); que importe quién gana y quién pierde.";
  }
  if (tipos.includes("tensionRomantica")) {
    s += " TENSIÓN ROMÁNTICA: nace de querer estar juntos y no poder; mantén el obstáculo vivo en la escena y no lo resuelvas con una declaración temprana.";
  }
  if (esMundoInventado(book) && o.reglasMundo) {
    s += " Reglas del mundo con coste, sin excepciones gratis: " + o.reglasMundo + ".";
  }
  return s;
}

// Comprobaciones de la revisión final: solo avisan (✓/⚠), nunca
// reescriben capítulos terminados. Solo las que aplican al género.
export function comprobacionesOficio(book) {
  const lista = [
    { id: "protagonistaActivo", etiqueta: "Protagonista activo con evolución" },
    { id: "deuteragonistaContraste", etiqueta: "Deuteragonista con contraste" },
    { id: "ritmoCapitulos", etiqueta: "Ritmo de los capítulos" },
    { id: "emocionCentralCheck", etiqueta: "Emoción central que emociona" },
  ];
  if (esMisterioOficio(book)) lista.unshift(
    { id: "pistasGiro", etiqueta: "Pistas del giro plantadas desde el principio" });
  if (esMundoInventado(book)) lista.push(
    { id: "reglasCoste", etiqueta: "Reglas del mundo con coste" });
  return lista;
}

export function promptComprobacionOficio(book, material) {
  const o = oficioDeLibro(book);
  const prometido = camposOficioAplicables(book)
    .map(function (campo) { return "- " + campo.etiqueta + ": " + (o[campo.id] || "(sin definir en la Biblia)"); })
    .join("\n");
  const checks = comprobacionesOficio(book);
  const forma = "{" + checks.map(function (c) {
    return "\"" + c.id + "\":{\"claro\":true,\"nota\":\"...\"}";
  }).join(",") + "}";
  return "Eres un lector 0 profesional. Comprueba el oficio de esta novela sin reescribir nada: solo juzga y avisa. " +
    "Lo que la Biblia promete:\n" + prometido + "\n" +
    "Comprueba: " + checks.map(function (c) { return c.etiqueta; }).join("; ") + ". " +
    "Para las pistas del giro, mira si están sembradas en capítulos tempranos pareciendo detalle mundano y si el giro importa y cambia al protagonista. " +
    "Para el ritmo, si algún capítulo se arrastra o acelera todo. " +
    "Para la emoción central, si la novela emociona de verdad y toca su tema, o se queda fría. " +
    "El estilo se perfila revisando: valora también si la prosa es simple con significado y respira bien. " +
    "Devuelve SOLO JSON válido " + forma + " con claro true/false y una nota breve en español por comprobación (qué se ve o qué falta). " +
    "Si algo no consta en la Biblia, juzga igualmente si la novela lo cumple.\n" +
    "MATERIAL (escaleta y extractos):\n" + JSON.stringify(String(material || "").slice(0, 14000));
}

export function evaluarOficio(book, obj) {
  const o = (obj && typeof obj === "object") ? obj : {};
  return comprobacionesOficio(book).map(function (check) {
    const r = (o[check.id] && typeof o[check.id] === "object") ? o[check.id] : {};
    const claro = r.claro === true || r.claro === "true" || r.claro === "sí" || r.claro === "si";
    return {
      id: check.id, etiqueta: check.etiqueta, claro: claro,
      nota: textoOficio(r.nota) || (claro ? "se cumple" : "no consta en la respuesta de la comprobación"),
    };
  });
}

export function textoInformeOficio(resultados) {
  const lista = Array.isArray(resultados) ? resultados : [];
  if (!lista.length) return "Oficio de escritura: ⚠ no se pudo comprobar.";
  const lineas = lista.map(function (r) {
    return (r.claro ? "✓ " : "⚠ ") + r.etiqueta + ": " + r.nota;
  });
  const claros = lista.filter(function (r) { return r.claro; }).length;
  return "Oficio de escritura (" + claros + " de " + lista.length + " bien):\n" +
    lineas.join("\n") +
    (claros < lista.length
      ? "\nSolo es un aviso: no he reescrito ningún capítulo por esto."
      : "");
}

function escOficio(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Tarjeta «Oficio de escritura» en la Biblia: solo los campos que
// aplican al género, manual/automático como el contrato V538.
export function tarjetaOficioHtml(book) {
  const o = oficioDeLibro(book);
  const informe = (book && book.oficioInforme && Array.isArray(book.oficioInforme.resultados))
    ? book.oficioInforme.resultados : [];
  const filas = camposOficioAplicables(book).map(function (campo) {
    const valor = o[campo.id];
    const manual = modoOficio(book, campo.id) === "manual";
    return "<div style=\"margin-top:8px\">" +
      "<div class=\"row\" style=\"gap:8px;align-items:center;flex-wrap:wrap\">" +
      "<strong>" + escOficio(campo.etiqueta) + "</strong>" +
      "<select data-oficio-modo=\"" + campo.id + "\" aria-label=\"Modo: " + escOficio(campo.etiqueta) + "\">" +
      "<option value=\"automatico\"" + (manual ? "" : " selected") + ">🤖 Automático (lo pone la IA)</option>" +
      "<option value=\"manual\"" + (manual ? " selected" : "") + ">✏️ Lo pongo yo</option></select>" +
      (manual ? "<span style=\"font-size:.78rem;color:var(--muted)\">canon tuyo: la IA lo respeta tal cual</span>"
              : "<span style=\"font-size:.78rem;color:var(--muted)\">la IA lo completa al generar la Biblia</span>") +
      "</div>" +
      "<textarea rows=\"2\" data-oficio-valor=\"" + campo.id + "\" style=\"width:100%;margin-top:4px\"" +
      (manual ? "" : " disabled") +
      " placeholder=\"" + (manual ? escOficio(campo.ayuda) : (valor ? "" : "sin definir todavía: lo generará la IA")) + "\">" +
      escOficio(valor) + "</textarea></div>";
  }).join("");
  const checks = informe.length
    ? "<div class=\"desc\" style=\"margin-top:8px\">Última revisión: " +
      informe.map(function (r) { return (r.claro ? "✓ " : "⚠ ") + escOficio(r.etiqueta); }).join(" · ") + "</div>"
    : "";
  return "<strong>Oficio de escritura</strong>" +
    "<div class=\"desc\" style=\"margin:2px 0 0\">Personajes a fondo, deuteragonista con contraste y, según el género, reglas del mundo o plan de pistas y giro. Cada elemento lo puedes poner tú a mano o dejarlo automático; lo tuyo es canon y la IA solo completa el resto. La revisión final lo comprueba con ✓/⚠ y solo avisa, no reescribe.</div>" +
    filas + checks;
}
