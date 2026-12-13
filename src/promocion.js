// src/promocion.js — V541
// David pidió otra vez analizar el perfil @johanna.48 para la
// app. Su oficio de escritura ya entró en V539 y el mercado/
// venta en V540; no había publicaciones nuevas. Lo que quedaba
// sin aplicar es su forma de PRESENTAR y VENDER sus libros en
// redes, visible en sus carruseles promocionales: tarjetas de
// personaje con 3-4 rasgos con gancho y su conflicto, frase
// gancho de una línea con el tropo claro, «si amas X, este
// libro es para ti» con comparables de vibra/género, etiquetas
// de género/tropos visibles, estética/vibra coherente por libro
// con personajes como reclamo visual y llamada a la acción
// simple (dónde leerlo, link en bio). Aplicado como «Pack de
// promoción» por libro, sin duplicar mercado V540 (nicho,
// sinopsis de venta, códigos de portada y ficha KDP ya viven
// allí y aquí solo se reutilizan como contexto) ni oficio V539.
// Piezas puras, sin DOM: vive en bible.promocion {campo: texto}
// y bible.promocionModo {campo: "manual"|"automatico"} como
// contrato/oficio/mercado. Libros antiguos sin esos campos
// siguen igual: «sin definir», sin inventar ni tocar nada. La
// app prepara textos listos para copiar; nunca publica en
// redes ni inventa enlaces.
export const PROMOCION_VERSION = "V541";

export const PROMOCION_CAMPOS = [
  { id: "fraseGancho", etiqueta: "Frase gancho (una línea)",
    ayuda: "una sola línea con el tropo claro que pare el dedo al hacer scroll, tipo «juraste que solo buscabas una aventura sin ataduras… pero él…»" },
  { id: "tropos", etiqueta: "Etiquetas de género y tropos",
    ayuda: "etiquetas visibles separadas por comas: género exacto y tropos que el lector busca (romance de verano, fecha de caducidad, segundas oportunidades…)" },
  { id: "siAmas", etiqueta: "«Si amas…, este libro es para ti»",
    ayuda: "comparables de vibra/género en genérico (magia elemental, dioses en conflicto, tensión política…), sin copiar títulos ni marcas ajenas" },
  { id: "esteticaVibra", etiqueta: "Estética y vibra del libro",
    ayuda: "paleta, ambiente y reclamo visual coherentes para todas las piezas del libro, personajes incluidos" },
  { id: "tarjetasPersonaje", etiqueta: "Tarjetas de personaje",
    ayuda: "una tarjeta por protagonista, una por línea: nombre, 3-4 rasgos con gancho, su conflicto y una frase suya si consta" },
  { id: "textoPresentacionLibro", etiqueta: "Texto para redes: presentar el libro",
    ayuda: "texto corto listo para copiar: gancho, tropos, «si amas…» y llamada a la acción, sin destripar el final" },
  { id: "textoPresentacionPersonaje", etiqueta: "Texto para redes: presentar un personaje",
    ayuda: "texto corto listo para copiar presentando al protagonista con sus rasgos y su conflicto" },
  { id: "textoGanchoCapitulo", etiqueta: "Texto para redes: gancho de capítulo",
    ayuda: "texto corto listo para copiar con un gancho de capítulo o escena, sin destripar giros" },
  { id: "llamadaAccion", etiqueta: "Llamada a la acción",
    ayuda: "dónde leerlo en una frase simple (link en bio, tienda…); pon aquí tu texto y tu enlace, la app no inventa ninguno" },
];

function textoPromocion(v) {
  return typeof v === "string" ? v.trim() : "";
}

export function promocionDeLibro(book) {
  const b = (book && book.bible) || {};
  const p = (b.promocion && typeof b.promocion === "object") ? b.promocion : {};
  const salida = {};
  for (const campo of PROMOCION_CAMPOS) salida[campo.id] = textoPromocion(p[campo.id]);
  return salida;
}

export function modoPromocion(book, campoId) {
  const m = book && book.bible && book.bible.promocionModo;
  return (m && m[campoId] === "manual") ? "manual" : "automatico";
}

export function fijarPromocionElemento(book, campoId, modo, valor) {
  if (!book || !PROMOCION_CAMPOS.some(function (c) { return c.id === campoId; })) return false;
  if (!book.bible || typeof book.bible !== "object") book.bible = {};
  if (!book.bible.promocion || typeof book.bible.promocion !== "object") book.bible.promocion = {};
  if (!book.bible.promocionModo || typeof book.bible.promocionModo !== "object") book.bible.promocionModo = {};
  if (modo === "manual") {
    book.bible.promocionModo[campoId] = "manual";
    if (typeof valor === "string") book.bible.promocion[campoId] = valor.trim();
  } else {
    book.bible.promocionModo[campoId] = "automatico";
  }
  return true;
}

// Contexto que ya existe (mercado V540 + Biblia): se reutiliza,
// no se duplica. Sin mercado, se trabaja con lo que haya.
function contextoPromocion(book) {
  const b = (book && book.bible) || {};
  const m = (b.mercado && typeof b.mercado === "object") ? b.mercado : {};
  const generos = [
    ...(Array.isArray(b.genero) ? b.genero : []),
    ...(Array.isArray(b.subgenero) ? b.subgenero : []),
  ].filter(Boolean).join(" + ");
  const personajes = (Array.isArray(b.personajes) ? b.personajes : [])
    .filter(function (p) { return p && textoPromocion(p.nombre); })
    .slice(0, 8)
    .map(function (p) {
      return textoPromocion(p.nombre) +
        (textoPromocion(p.descripcion) ? ": " + textoPromocion(p.descripcion).slice(0, 300) : "");
    });
  return {
    titulo: textoPromocion(book && book.titulo),
    generos: generos,
    generoExacto: textoPromocion(m.generoExacto),
    nicho: textoPromocion(m.nicho),
    promesa: textoPromocion(m.promesaComercial),
    sinopsisVenta: textoPromocion(m.sinopsisVenta),
    sinopsis: textoPromocion(b.sinopsis).slice(0, 1200),
    personajes: personajes,
  };
}

function reglasPackPromocion() {
  return "PACK DE PROMOCIÓN para redes (presentar y vender el libro, sin publicar nada): " +
    "frase gancho de UNA línea con el tropo claro que pare el dedo al hacer scroll; " +
    "etiquetas visibles de género exacto y tropos que el lector busca, separadas por comas; " +
    "«si amas X, este libro es para ti» con comparables de vibra/género en genérico (ambientes, temas, tropos), nunca títulos, autores ni marcas ajenas como si fueran propios; " +
    "estética/vibra coherente del libro (paleta, ambiente, reclamo visual con los personajes) para que todas las piezas se reconozcan como del mismo libro; " +
    "tarjetas de personaje, una por protagonista y una por línea: nombre, 3-4 rasgos con gancho, su conflicto y una frase suya solo si consta en la Biblia; " +
    "y tres textos cortos listos para copiar en redes (presentar el libro, presentar un personaje y gancho de capítulo o escena), cada uno con gancho al principio, sin destripar el final ni los giros, y cerrando con la llamada a la acción. " +
    "La llamada a la acción es simple (dónde leerlo, link en bio) y SIN inventar enlaces ni tiendas: si el autor no ha puesto la suya, deja una frase genérica tipo «Link en mi bio para leerlo». " +
    "No repitas la sinopsis de venta ni la ficha KDP: eso ya vive en Mercado y venta; esto es la presentación en redes.";
}

function formaJsonPromocion() {
  const lista = PROMOCION_CAMPOS.map(function (campo) {
    return "\"" + campo.id + "\":\"" + campo.ayuda + "\"";
  }).join(",");
  return "{\"promocion\":{" + lista + "}}";
}

function canonManualPromocion(book) {
  const p = promocionDeLibro(book);
  const manuales = PROMOCION_CAMPOS.filter(function (campo) {
    return modoPromocion(book, campo.id) === "manual" && p[campo.id];
  });
  return manuales.length
    ? " ELEMENTOS DE PROMOCIÓN PUESTOS A MANO POR EL AUTOR (canon intocable, cópialos tal cual en \"promocion\" y no los cambies): " +
      manuales.map(function (campo) {
        return campo.etiqueta + ": «" + p[campo.id] + "»";
      }).join("; ") + ". Genera automáticamente solo los demás."
    : "";
}

// Instrucción para el prompt que genera la Biblia (manual y
// lote): el pack nace con el libro. Lo manual es canon.
export function instruccionPromocionBiblia(book) {
  return reglasPackPromocion() +
    " Devuelve además el campo \"promocion\" del JSON con estos elementos, cada uno concreto y ninguno vacío (la frase gancho en una línea, las tarjetas una por línea, los textos de redes en 3-6 líneas): " +
    formaJsonPromocion() + "." +
    canonManualPromocion(book);
}

// Prompt suelto para generar/refrescar el pack de un libro ya
// hecho (botón en la tarjeta y fase final del lote): usa el
// contexto que ya consta y respeta lo manual.
export function promptPackPromocion(book) {
  const c = contextoPromocion(book);
  const lineas = [
    "Título: " + (c.titulo || "(sin título)"),
    c.generos ? "Géneros: " + c.generos : "",
    c.generoExacto ? "Género exacto de venta: " + c.generoExacto : "",
    c.nicho ? "Nicho: " + c.nicho : "",
    c.promesa ? "Promesa comercial: " + c.promesa : "",
    c.sinopsisVenta ? "Sinopsis de venta (contexto, no la copies): " + c.sinopsisVenta : "",
    c.sinopsis ? "Sinopsis: " + c.sinopsis : "",
    c.personajes.length ? "Personajes:\n- " + c.personajes.join("\n- ") : "",
  ].filter(Boolean).join("\n");
  return "Eres el encargado de presentar y vender esta novela en redes sociales, con textos cortos y gancho. " +
    reglasPackPromocion() +
    " Devuelve SOLO JSON válido " + formaJsonPromocion() +
    " con cada elemento concreto y ninguno vacío (la frase gancho en una línea, las tarjetas una por línea, los textos de redes en 3-6 líneas)." +
    canonManualPromocion(book) +
    "\nLIBRO:\n" + lineas;
}

// Aplica el pack que devuelva la IA. Solo pisa campos con texto
// y nunca lo manual de David. Acepta {promocion:{...}} o el
// objeto de campos directamente. Sin pack, el libro queda como
// estaba (compatibilidad con respuestas viejas).
export function aplicarPromocionBiblia(book, obj) {
  if (!book || !obj || typeof obj !== "object") return 0;
  const p = (obj.promocion && typeof obj.promocion === "object") ? obj.promocion : obj;
  if (!p || typeof p !== "object") return 0;
  if (!book.bible || typeof book.bible !== "object") book.bible = {};
  if (!book.bible.promocion || typeof book.bible.promocion !== "object") book.bible.promocion = {};
  let guardados = 0;
  for (const campo of PROMOCION_CAMPOS) {
    if (modoPromocion(book, campo.id) === "manual" && textoPromocion(book.bible.promocion[campo.id])) continue;
    const v = textoPromocion(p[campo.id]);
    if (v) { book.bible.promocion[campo.id] = v; guardados++; }
  }
  return guardados;
}

// ¿Está el pack completo? Cuenta campos con texto (lo manual
// vacío no bloquea: se puede generar lo automático).
export function estadoPackPromocion(book) {
  const p = promocionDeLibro(book);
  const faltan = PROMOCION_CAMPOS
    .filter(function (campo) { return !p[campo.id]; })
    .map(function (campo) { return campo.id; });
  return {
    completo: faltan.length === 0,
    listos: PROMOCION_CAMPOS.length - faltan.length,
    total: PROMOCION_CAMPOS.length,
    faltan: faltan,
  };
}

// Textos listos para copiar con un toque, en orden de uso. La
// llamada a la acción se pega al final de los textos de redes
// si no la traen ya. Sin pack, lista vacía (nada inventado).
export function textosCopiablesPromocion(book) {
  const p = promocionDeLibro(book);
  const cta = p.llamadaAccion;
  const conCta = function (texto) {
    if (!texto || !cta || texto.includes(cta)) return texto;
    return texto + "\n\n" + cta;
  };
  const piezas = [
    { id: "fraseGancho", etiqueta: "Frase gancho", texto: p.fraseGancho },
    { id: "tropos", etiqueta: "Etiquetas y tropos", texto: p.tropos },
    { id: "siAmas", etiqueta: "Si amas…", texto: p.siAmas },
    { id: "tarjetasPersonaje", etiqueta: "Tarjetas de personaje", texto: p.tarjetasPersonaje },
    { id: "textoPresentacionLibro", etiqueta: "Presentar el libro", texto: conCta(p.textoPresentacionLibro) },
    { id: "textoPresentacionPersonaje", etiqueta: "Presentar un personaje", texto: conCta(p.textoPresentacionPersonaje) },
    { id: "textoGanchoCapitulo", etiqueta: "Gancho de capítulo", texto: conCta(p.textoGanchoCapitulo) },
    { id: "llamadaAccion", etiqueta: "Llamada a la acción", texto: cta },
  ];
  return piezas.filter(function (pieza) { return !!pieza.texto; });
}

// Pack entero en un texto, para copiarlo de una vez o guardarlo
// junto al libro. "" si aún no hay nada (libros antiguos).
export function textoPackPromocion(book) {
  const piezas = textosCopiablesPromocion(book);
  if (!piezas.length) return "";
  const titulo = textoPromocion(book && book.titulo);
  return "Pack de promoción" + (titulo ? " — «" + titulo + "»" : "") + "\n\n" +
    piezas.map(function (pieza) {
      return "## " + pieza.etiqueta + "\n" + pieza.texto;
    }).join("\n\n");
}

function escPromocion(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Tarjeta «Promoción» en la Biblia, tras Mercado y venta:
// campos manual/automático, botón para generar el pack y copiar
// cada texto con un toque. Pantalla limpia: sin pack, solo se
// ve el aviso de sin definir.
export function tarjetaPromocionHtml(book) {
  const p = promocionDeLibro(book);
  const estado = estadoPackPromocion(book);
  const estadoTxt = estado.completo
    ? "Pack completo ✓ (" + estado.listos + " de " + estado.total + " piezas)."
    : estado.listos
      ? "Pack a medias: " + estado.listos + " de " + estado.total + " piezas listas."
      : "Pack sin definir todavía: se genera con la Biblia, con el botón de abajo o al terminar el libro en el lote.";
  const filas = PROMOCION_CAMPOS.map(function (campo) {
    const valor = p[campo.id];
    const manual = modoPromocion(book, campo.id) === "manual";
    const filasTa = campo.id === "fraseGancho" || campo.id === "llamadaAccion" ? 2 : 4;
    return "<div style=\"margin-top:8px\">" +
      "<div class=\"row\" style=\"gap:8px;align-items:center;flex-wrap:wrap\">" +
      "<strong>" + escPromocion(campo.etiqueta) + "</strong>" +
      "<select data-promocion-modo=\"" + campo.id + "\" aria-label=\"Modo: " + escPromocion(campo.etiqueta) + "\">" +
      "<option value=\"automatico\"" + (manual ? "" : " selected") + ">🤖 Automático (lo pone la IA)</option>" +
      "<option value=\"manual\"" + (manual ? " selected" : "") + ">✏️ Lo pongo yo</option></select>" +
      (valor
        ? "<button type=\"button\" data-promocion-copiar=\"" + campo.id + "\">📋 Copiar</button>"
        : "") +
      (manual ? "<span style=\"font-size:.78rem;color:var(--muted)\">canon tuyo: la IA lo respeta tal cual</span>"
              : "<span style=\"font-size:.78rem;color:var(--muted)\">la IA lo completa al generar la Biblia o el pack</span>") +
      "</div>" +
      "<textarea rows=\"" + filasTa + "\" data-promocion-valor=\"" + campo.id + "\" style=\"width:100%;margin-top:4px\"" +
      (manual ? "" : " disabled") +
      " placeholder=\"" + (manual ? escPromocion(campo.ayuda) : (valor ? "" : "sin definir todavía")) + "\">" +
      escPromocion(valor) + "</textarea></div>";
  }).join("");
  return "<strong>Promoción</strong>" +
    "<div class=\"desc\" style=\"margin:2px 0 0\">Pack para presentar y vender el libro en redes: frase gancho de una línea, tropos visibles, «si amas…», tarjetas de personaje, estética coherente y textos cortos listos para copiar. La app prepara los textos; publicar en redes lo haces tú, y no se inventa ningún enlace. Cada campo lo puedes poner tú o dejarlo automático; lo tuyo es canon.</div>" +
    "<div class=\"row\" style=\"margin-top:8px;gap:8px;align-items:center;flex-wrap:wrap\">" +
    "<button type=\"button\" data-promocion-generar=\"1\">✨ Generar pack de promoción</button>" +
    (estado.listos ? "<button type=\"button\" data-promocion-copiar-todo=\"1\">📋 Copiar pack entero</button>" : "") +
    "<span class=\"desc\">" + escPromocion(estadoTxt) + "</span></div>" +
    filas;
}
