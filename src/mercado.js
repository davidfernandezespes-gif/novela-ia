// src/mercado.js — V540
// David (2026-12-13) pegó un texto de estrategia comercial para
// vender novelas: nicho hambriento antes de escribir, serie o
// universo que multiplica el retorno, portada y sinopsis que
// hacen el 90 % de la venta en 3 segundos de miniatura, edición
// profesional con lectores cero sin piedad, lista de correo
// propia desde el primer día, números básicos de Amazon KDP y
// cuota diaria de palabras. Datos KDP verificados 2026-12-13:
// en Amazon.es la banda del 70 % es 2,69–12,99 € (el tope subió
// en julio de 2026); Kindle Unlimited se renombró Kindle+ en
// octubre de 2026; KDP Select es exclusividad digital de 90
// días renovables con cobro por página leída (KENP) y hasta 5
// días gratis por periodo; y KDP exige declarar el contenido
// generado por IA (texto y portada). Nada se publica solo: la
// cuenta, los datos fiscales/bancarios y el botón Publicar son
// de David. Aplicado con
// criterio y sin prometer ventas: la app prepara el libro como
// producto (nicho, serie, sinopsis de venta, códigos de
// portada, página final y ficha de lanzamiento orientativa),
// pero no publica en Amazon ni conecta cuentas. Piezas puras,
// sin DOM: vive en bible.mercado {campo: texto} y
// bible.mercadoModo {campo: "manual"|"automatico"} como el
// contrato V538 y el oficio V539. Libros antiguos sin esos
// campos siguen igual: «sin definir», sin inventar ni tocar nada.
export const MERCADO_VERSION = "V540";

export const MERCADO_CAMPOS = [
  { id: "nicho", etiqueta: "Nicho hambriento",
    ayuda: "nicho concreto y hambriento al que va el libro, nada de «para todo el mundo»" },
  { id: "lectorVoraz", etiqueta: "Lector voraz objetivo",
    ayuda: "quién devora este género (varios libros a la semana) y qué busca exactamente" },
  { id: "generoExacto", etiqueta: "Género exacto de venta",
    ayuda: "el género/subgénero exacto que la portada y la ficha deben gritar" },
  { id: "promesaComercial", etiqueta: "Promesa comercial",
    ayuda: "qué promete el libro al lector en una frase, y que la novela debe cumplir" },
  { id: "planSerie", etiqueta: "Plan de serie / universo",
    ayuda: "mismos personajes o mismo universo: libros siguientes previstos y cómo se enlazan" },
  { id: "ganchoContinuidad", etiqueta: "Gancho de continuidad",
    ayuda: "hilo abierto al final de este libro que tira del siguiente sin dejar el final cojo" },
  { id: "sinopsisVenta", etiqueta: "Sinopsis de venta",
    ayuda: "gancho en 3 segundos, género claro, conflicto y promesa, sin destripar el final" },
  { id: "codigosPortada", etiqueta: "Códigos visuales de portada",
    ayuda: "códigos del nicho (colores, tipografía, imagen) como los más vendidos de la categoría, sin copiar ninguna portada" },
  { id: "paginaFinal", etiqueta: "Página final (lista de correo)",
    ayuda: "invitación a tu lista de correo a cambio de un relato o el capítulo siguiente; pon aquí tu texto y tu enlace" },
  { id: "precioKdp", etiqueta: "Precio digital sugerido (KDP)",
    ayuda: "entre 2,69 y 12,99 € en Amazon.es para el 70 % de regalías en digital" },
  { id: "kindleUnlimited", etiqueta: "Kindle+ / KDP Select",
    ayuda: "si conviene KDP Select (Kindle+, antes Kindle Unlimited): cobro por página leída KENP, pero exclusividad digital de 90 días renovables y hasta 5 días gratis por periodo" },
  { id: "declaracionIA", etiqueta: "Declaración de contenido IA (KDP)",
    ayuda: "qué declarar en KDP sobre el contenido generado por IA: texto, portada y traducción si la hubiera" },
  { id: "categoriasKdp", etiqueta: "Categorías KDP sugeridas",
    ayuda: "categorías de tienda acordes al nicho exacto" },
  { id: "palabrasClaveKdp", etiqueta: "Palabras clave KDP",
    ayuda: "7 frases de búsqueda que usaría el lector voraz de este nicho" },
];

function textoMercado(v) {
  return typeof v === "string" ? v.trim() : "";
}

function textoGeneroMercado(book) {
  const b = (book && book.bible) || {};
  const m = (b.mercado && typeof b.mercado === "object") ? b.mercado : {};
  const partes = [
    ...(Array.isArray(b.genero) ? b.genero : []),
    ...(Array.isArray(b.subgenero) ? b.subgenero : []),
    textoMercado(m.generoExacto), textoMercado(m.nicho),
  ].filter(Boolean).join(" ").toLowerCase();
  if (partes) return partes;
  return (textoMercado(b.sinopsis) + " " + textoMercado(b.braindump)).toLowerCase().slice(0, 600);
}

// Géneros de consumo rápido: lectores voraces y tarifa plana.
export function esConsumoRapido(book) {
  return /romance oscuro|dark romance|fantasía urbana|fantasia urbana|thriller|doméstico|domestico|sátira|satira|erótica|erotica|romantasy|romance|misterio|novela negra|suspense/.test(textoGeneroMercado(book));
}

export function mercadoDeLibro(book) {
  const b = (book && book.bible) || {};
  const m = (b.mercado && typeof b.mercado === "object") ? b.mercado : {};
  const salida = {};
  for (const campo of MERCADO_CAMPOS) salida[campo.id] = textoMercado(m[campo.id]);
  return salida;
}

export function modoMercado(book, campoId) {
  const m = book && book.bible && book.bible.mercadoModo;
  return (m && m[campoId] === "manual") ? "manual" : "automatico";
}

export function fijarMercadoElemento(book, campoId, modo, valor) {
  if (!book || !MERCADO_CAMPOS.some(function (c) { return c.id === campoId; })) return false;
  if (!book.bible || typeof book.bible !== "object") book.bible = {};
  if (!book.bible.mercado || typeof book.bible.mercado !== "object") book.bible.mercado = {};
  if (!book.bible.mercadoModo || typeof book.bible.mercadoModo !== "object") book.bible.mercadoModo = {};
  if (modo === "manual") {
    book.bible.mercadoModo[campoId] = "manual";
    if (typeof valor === "string") book.bible.mercado[campoId] = valor.trim();
  } else {
    book.bible.mercadoModo[campoId] = "automatico";
  }
  return true;
}

// ¿Entra la página final en las exportaciones? Por defecto sí;
// David puede apagarla en la tarjeta sin borrar su texto.
export function incluirPaginaFinal(book) {
  const b = (book && book.bible) || {};
  return b.mercadoIncluirPaginaFinal !== false;
}

export function fijarIncluirPaginaFinal(book, incluir) {
  if (!book) return false;
  if (!book.bible || typeof book.bible !== "object") book.bible = {};
  book.bible.mercadoIncluirPaginaFinal = incluir !== false;
  return true;
}

// Instrucción para el prompt que genera la Biblia (manual y
// lote): nicho antes de escribir y campo JSON "mercado". Lo
// manual de David es canon intocable (como V538/V539).
export function instruccionMercadoBiblia(book) {
  const m = mercadoDeLibro(book);
  const manuales = MERCADO_CAMPOS.filter(function (campo) {
    return modoMercado(book, campo.id) === "manual" && m[campo.id];
  });
  const canonManual = manuales.length
    ? " ELEMENTOS DE MERCADO PUESTOS A MANO POR EL AUTOR (canon intocable, cópialos tal cual en \"mercado\" y no los cambies): " +
      manuales.map(function (campo) {
        return campo.etiqueta + ": «" + m[campo.id] + "»";
      }).join("; ") + ". Genera automáticamente solo los demás."
    : "";
  const lista = MERCADO_CAMPOS.map(function (campo) {
    return "\"" + campo.id + "\":\"" + campo.ayuda + "\"";
  }).join(",");
  const trilogia = book && book.bible && book.bible.trilogia;
  return "MERCADO Y VENTA (obligatorio, sin prometer ventas): trata el libro como un producto para un nicho hambriento concreto, definido antes de escribir la primera línea: si escribes para todo el mundo, no le vendes a nadie. " +
    "Detecta el nicho exacto y su lector voraz (el que devora varios libros a la semana de este género); géneros de consumo rápido como el romance oscuro, la fantasía urbana, el thriller doméstico o la sátira directa solo si encajan con esta historia, nunca forzados. " +
    "Piensa en serie o universo: mismos personajes o mismo mundo con libros siguientes previstos, porque el lector que entra por el primero devora los siguientes; deja un gancho de continuidad al final que tire del siguiente libro sin dejar este final cojo" +
    (trilogia ? " (este libro es la parte " + trilogia.parte + " de " + trilogia.total + " de su trilogía: el plan de serie debe enlazar con las otras partes)" : "") + ". " +
    "La portada y la sinopsis hacen casi toda la venta: el lector decide en 3 segundos mirando una miniatura en el móvil. Escribe una sinopsis de venta con gancho inmediato, género claro, conflicto y promesa, sin destripar el final; y define los códigos visuales de portada del nicho como los de los libros más vendidos de la categoría (colores, tipografía, tipo de imagen), sin copiar ninguna portada concreta ni marcas. " +
    "Prepara la página final del libro: invitación a la lista de correo del autor a cambio de un relato corto o el primer capítulo del siguiente libro, sin inventar direcciones ni enlaces. " +
    "Ficha de lanzamiento orientativa tipo Amazon KDP (datos verificados en diciembre de 2026): precio digital entre 2,69 y 12,99 € en Amazon.es (70 % de regalías; el tope subió en julio de 2026, ya no es 9,99), si conviene KDP Select para entrar en Kindle+ (antes Kindle Unlimited, renombrado en octubre de 2026: cobro por página leída KENP, sobre todo en géneros de consumo rápido, a cambio de exclusividad digital de 90 días renovables y con hasta 5 días gratis por periodo), categorías y 7 palabras clave acordes al nicho, y la declaración obligatoria en KDP del contenido generado por IA (texto y portada). Es solo una ficha dentro de la app: no se publica nada, la cuenta y el botón Publicar son del autor. " +
    "Devuelve además el campo \"mercado\" del JSON con estos elementos, cada uno concreto y ninguno vacío (la sinopsis de venta en 4-6 frases, el resto en 1-2 frases): {\"mercado\":{" + lista + "}}." +
    canonManual;
}

// Aplica el mercado que devuelva la IA. Solo pisa campos con
// texto y nunca lo manual de David. Sin campo mercado, el libro
// queda como estaba (compatibilidad con respuestas viejas).
export function aplicarMercadoBiblia(book, obj) {
  if (!book || !obj || typeof obj !== "object") return 0;
  const m = (obj.mercado && typeof obj.mercado === "object") ? obj.mercado : null;
  if (!m) return 0;
  if (!book.bible || typeof book.bible !== "object") book.bible = {};
  if (!book.bible.mercado || typeof book.bible.mercado !== "object") book.bible.mercado = {};
  let guardados = 0;
  for (const campo of MERCADO_CAMPOS) {
    if (modoMercado(book, campo.id) === "manual" && textoMercado(book.bible.mercado[campo.id])) continue;
    const v = textoMercado(m[campo.id]);
    if (v) { book.bible.mercado[campo.id] = v; guardados++; }
  }
  return guardados;
}

// Instrucción para la idea del lote: cada libro nace con nicho
// definido; las trilogías comparten nicho, serie y universo.
export function instruccionMercadoIdea(spec) {
  const s = spec && typeof spec === "object" ? spec : {};
  let txt = " MERCADO: la idea nace para un nicho hambriento concreto dentro del género " +
    (s.gen || "elegido") + ", pensado para su lector voraz (devora varios libros a la semana); nada de «para todo el mundo». " +
    "En la premisa deja claro el género exacto de venta y la promesa comercial en una frase.";
  if (s.parte === 1) {
    txt += " Es la parte 1 de una trilogía: piensa ya la serie (mismos personajes o mismo universo, libros siguientes previstos) y un gancho de continuidad al final que tire de la parte 2.";
  } else if (s.parte > 1) {
    txt += " Es la parte " + s.parte + " de 3: mismo nicho, mismos personajes/universo y misma promesa que la parte 1, subiendo la apuesta; gancho de continuidad hacia la siguiente parte.";
  } else {
    txt += " Aunque sea libro suelto, deja puerta a serie: universo o personajes con recorrido para libros siguientes.";
  }
  return txt;
}

// Instrucción para la escaleta: retención de lector voraz y
// gancho de continuidad en el último capítulo.
export function instruccionMercadoEscaleta(book, desde, hasta, total) {
  const m = mercadoDeLibro(book);
  let s = " MERCADO Y RETENCIÓN: escribe para el lector voraz del nicho" +
    (m.nicho ? " («" + m.nicho + "»)" : "") +
    (m.promesaComercial ? " cumpliendo la promesa comercial («" + m.promesaComercial + "»)" : "") +
    "; cada capítulo cierra con algo que tire del siguiente y ninguno se arrastra: el lector de este género abandona en cuanto se aburre.";
  const totalCaps = total || hasta;
  if (hasta >= totalCaps) {
    s += " En el último capítulo cierra la historia de este libro y deja el gancho de continuidad hacia el siguiente" +
      (m.ganchoContinuidad ? " («" + m.ganchoContinuidad + "»)" : "") +
      (m.planSerie ? " dentro del plan de serie («" + m.planSerie + "»)" : "") +
      ": final satisfactorio y a la vez puerta abierta, sin dejar el libro cojo.";
  }
  return s;
}

// Códigos visuales por género: lo que la miniatura debe gritar.
// Referencia de códigos del nicho, nunca copia de una portada.
const CODIGOS_PORTADA_GENERO = [
  [/romance oscuro|dark romance/, "romance oscuro: fondo negro o muy oscuro, tipografía elegante con serif, un solo elemento simbólico (rosa, corona, máscara), contraste alto y aire peligroso"],
  [/fantasía urbana|fantasia urbana/, "fantasía urbana: ciudad nocturna con un elemento mágico luminoso, protagonista de espaldas o en silueta, colores fríos con un acento neón"],
  [/thriller doméstico|thriller domestico|doméstico|domestico/, "thriller doméstico: casa o ventana aparentemente normal con algo inquietante, paleta apagada con un acento rojo, tipografía sans grande y seca"],
  [/sátira|satira|comedia|humor/, "sátira/comedia: colores vivos y planos, ilustración con gesto exagerado, tipografía grande y juguetona, un solo chiste visual claro"],
  [/romantasy|fantasía|fantasia/, "fantasía: elemento mágico central luminoso, paleta rica y oscura, tipografía con serif decorativa, sensación de mundo grande"],
  [/ciencia ficción|ciencia ficcion|distop/, "ciencia ficción: un solo objeto o silueta icónica, paleta fría metálica, tipografía futurista limpia y mucho contraste"],
  [/thriller|misterio|suspense|novela negra|policiaca/, "thriller/misterio: imagen inquietante y simple, sombras duras, un acento de color de alarma, tipografía sans contundente"],
  [/romance|romántica|romantica|erótica|erotica/, "romance: pareja o gesto íntimo en primer plano, luz cálida, tipografía elegante y grande, colores que prometen emoción"],
  [/terror|horror/, "terror: oscuridad dominante, un detalle perturbador en el centro, tipografía erosionada pero legible, contraste extremo"],
  [/histórica|historica|histórico|historico/, "novela histórica: textura de época, paleta terrosa o dorada, tipografía clásica con serif, un símbolo del periodo"],
  [/juvenil|young adult/, "juvenil: ilustración vibrante, protagonista joven en acción, colores saturados, tipografía grande y moderna"],
  [/infantil|cuento/, "infantil: ilustración amable y colorida, personaje grande y expresivo, tipografía redondeada y muy legible"],
];

export function codigosGeneroPortada(book) {
  const t = textoGeneroMercado(book);
  for (const [re, codigo] of CODIGOS_PORTADA_GENERO) {
    if (re.test(t)) return codigo;
  }
  return "género claro a primera vista: un solo elemento visual fuerte, paleta acorde al tono y tipografía que grite el género exacto";
}

// Bloque para el prompt de portada: miniatura de móvil, género
// gritado y códigos del nicho sin copiar portadas ni marcas.
export function instruccionPortadaMercado(book) {
  const m = mercadoDeLibro(book);
  const genero = m.generoExacto || codigosGeneroPortada(book).split(":")[0];
  return "VENTA EN MINIATURA: la portada se decide en 3 segundos en la pantalla de un móvil, así que debe gritar el género exacto (" +
    genero + ") sin leer nada más. Códigos visuales del nicho: " +
    (m.codigosPortada || codigosGeneroPortada(book)) +
    ". Título enorme y con contraste brutal sobre el fondo, legible en miniatura; pocos elementos (uno fuerte basta), nada de collage recargado ni aspecto casero. " +
    "Replica los códigos visuales de los libros más vendidos de la categoría, pero no copies ninguna portada concreta, ni marcas, ni personajes ajenos.";
}

// Palabras escritas del libro (capítulos con texto).
export function palabrasMercado(book) {
  const caps = book && Array.isArray(book.capitulos) ? book.capitulos : [];
  let palabras = 0;
  caps.forEach(function (c) {
    const t = c && typeof c.texto === "string" ? c.texto.trim() : "";
    if (t) palabras += t.split(/\s+/).length;
  });
  return palabras;
}

// Precio digital sugerido dentro de la banda 2,69–12,99 € de
// Amazon.es (70 % de regalías en KDP, verificado 2026-12-13),
// según extensión del libro.
export function precioSugeridoKdp(book) {
  const p = palabrasMercado(book);
  if (p < 30000) return "2,99 €";
  if (p < 60000) return "3,99 €";
  if (p < 90000) return "4,99 €";
  if (p < 130000) return "5,99 €";
  return "6,99 €";
}

function precioManualValido(texto) {
  const m = String(texto || "").replace(",", ".").match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return isFinite(n) ? n : null;
}

// Paquete de publicación listo para que David lo suba a KDP a
// mano: qué piezas están y cuáles faltan. La app prepara el
// paquete; la cuenta, los datos fiscales/bancarios y el botón
// Publicar son de David, nunca automáticos.
export function paquetePublicacion(book) {
  const m = mercadoDeLibro(book);
  const caps = book && Array.isArray(book.capitulos) ? book.capitulos : [];
  const conTexto = caps.filter(function (c) { return c && typeof c.texto === "string" && c.texto.trim(); }).length;
  const piezas = [
    { id: "epub", etiqueta: "EPUB del libro (botón Descargar .epub)",
      listo: conTexto > 0,
      nota: conTexto > 0 ? conTexto + " capítulo(s) con texto" : "aún sin capítulos escritos" },
    { id: "portada", etiqueta: "Portada (imagen con título y autor impresos)",
      listo: !!(book && book.caratulaDataUrl),
      nota: (book && book.caratulaDataUrl) ? "portada en la ficha del libro" : "sin portada todavía: genérala o usa el prompt de portada" },
    { id: "sinopsis", etiqueta: "Sinopsis de venta para la ficha de la tienda",
      listo: !!m.sinopsisVenta,
      nota: m.sinopsisVenta ? "lista en Mercado y venta" : "sin definir: se genera con la Biblia o se escribe a mano" },
    { id: "categorias", etiqueta: "Categorías KDP",
      listo: !!m.categoriasKdp,
      nota: m.categoriasKdp || "sin definir" },
    { id: "palabrasClave", etiqueta: "7 palabras clave KDP",
      listo: !!m.palabrasClaveKdp,
      nota: m.palabrasClaveKdp || "sin definir" },
    { id: "precio", etiqueta: "Precio digital (banda 2,69–12,99 € = 70 %)",
      listo: true,
      nota: m.precioKdp || precioSugeridoKdp(book) + " (sugerido por extensión)" },
    { id: "declaracionIA", etiqueta: "Declaración de contenido generado por IA (texto/portada)",
      listo: true,
      nota: m.declaracionIA || "preparada en la ficha: hay que marcarla en KDP al publicar" },
  ];
  const listas = piezas.filter(function (p) { return p.listo; }).length;
  return {
    piezas: piezas,
    listas: listas,
    total: piezas.length,
    completo: listas === piezas.length,
    texto: "Paquete de publicación (" + listas + " de " + piezas.length + " piezas listas):\n" +
      piezas.map(function (p) {
        return (p.listo ? "✓ " : "○ ") + p.etiqueta + " — " + p.nota;
      }).join("\n") +
      "\nSubirlo a KDP lo haces tú: tu cuenta, tus datos fiscales y bancarios y tu botón Publicar. La app no publica nada por su cuenta.",
  };
}

// Ficha de lanzamiento orientativa: lo manual de David manda;
// si falta, se sugiere desde el nicho/extensión. Solo dentro de
// la app: no publica en Amazon ni promete ventas.
export function fichaLanzamiento(book) {
  const m = mercadoDeLibro(book);
  const precioManual = precioManualValido(m.precioKdp);
  const precio = m.precioKdp || precioSugeridoKdp(book);
  const avisoPrecio = precioManual !== null && (precioManual < 2.69 || precioManual > 12.99)
    ? "⚠ Fuera de la banda 2,69–12,99 € de Amazon.es: en KDP perderías el 70 % de regalías en digital."
    : "Dentro de la banda 2,69–12,99 € de Amazon.es: 70 % de regalías en digital en KDP.";
  const ku = m.kindleUnlimited || (esConsumoRapido(book)
    ? "Sí, recomendado: género de consumo rápido; en Kindle+ (antes Kindle Unlimited) los lectores de tarifa plana devoran series y se cobra por página leída (KENP)."
    : "Opcional: este género no es de consumo rápido; valora si tu lector usa Kindle+ (tarifa plana) o prefiere comprar.");
  const declaracionIA = m.declaracionIA ||
    "Declarar en KDP el contenido generado por IA: texto generado con ayuda de IA" +
    ((book && book.caratulaDataUrl) ? " y portada generada con IA" : " y portada si se genera con IA") +
    ". KDP lo exige al publicar; no declararlo puede costar la cuenta.";
  return {
    nicho: m.nicho || "(sin definir: genera la Biblia o ponlo a mano)",
    lectorVoraz: m.lectorVoraz || "(sin definir)",
    generoExacto: m.generoExacto || "(sin definir)",
    promesaComercial: m.promesaComercial || "(sin definir)",
    planSerie: m.planSerie || "(sin definir)",
    sinopsisVenta: m.sinopsisVenta || "(sin definir: la sinopsis de venta se genera con la Biblia o se escribe a mano)",
    precio: precio,
    avisoPrecio: avisoPrecio,
    kindleUnlimited: ku,
    categorias: m.categoriasKdp || "(sin definir)",
    palabrasClave: m.palabrasClaveKdp || "(sin definir)",
    declaracionIA: declaracionIA,
    avisoExclusividad: "⚠ KDP Select = exclusividad digital: durante cada periodo de 90 días (renovable) el ebook solo puede estar en Amazon, nada de venderlo en otras tiendas ni regalarlo en tu web. A cambio entras en Kindle+ (cobro por página leída KENP) y puedes ponerlo gratis hasta 5 días por periodo. Si quieres vender en más sitios, no te apuntes a Select.",
    paquetePublicacion: paquetePublicacion(book),
    palabras: palabrasMercado(book),
  };
}

export function textoFichaLanzamiento(book) {
  const f = fichaLanzamiento(book);
  return "Ficha de lanzamiento (orientativa, no publica nada ni promete ventas):\n" +
    "· Nicho: " + f.nicho + "\n" +
    "· Lector voraz: " + f.lectorVoraz + "\n" +
    "· Género exacto: " + f.generoExacto + "\n" +
    "· Promesa: " + f.promesaComercial + "\n" +
    "· Serie/universo: " + f.planSerie + "\n" +
    "· Precio digital sugerido: " + f.precio + " (" + f.avisoPrecio + ")\n" +
    "· Kindle+ / KDP Select: " + f.kindleUnlimited + "\n" +
    "· " + f.avisoExclusividad + "\n" +
    "· Categorías: " + f.categorias + "\n" +
    "· Palabras clave: " + f.palabrasClave + "\n" +
    "· Declaración IA: " + f.declaracionIA + "\n" +
    f.paquetePublicacion.texto;
}

// Página final del libro (back matter): lista de correo propia.
// Lo manual de David es su texto y su enlace; si no pone nada,
// texto genérico sin inventar direcciones. "" si está apagada.
export function paginaFinalTexto(book) {
  if (!incluirPaginaFinal(book)) return "";
  const m = mercadoDeLibro(book);
  if (m.paginaFinal) return m.paginaFinal;
  const titulo = textoMercado(book && book.titulo) || "esta novela";
  let s = "Gracias por leer «" + titulo + "».\n\n" +
    "Si te ha gustado, únete a mi lista de correo: es la forma directa de enterarte de mis próximos libros sin depender de las redes sociales. " +
    "Al apuntarte te regalo un relato corto inédito o el primer capítulo del siguiente libro, para que sigas leyendo sin esperar.";
  if (m.planSerie) {
    s += "\n\nLa historia continúa: " + m.planSerie + ".";
  }
  s += "\n\nY si te apetece, deja una reseña donde compraste el libro: ayuda muchísimo a que otros lectores lo descubran.";
  return s;
}

// Lector cero sin piedad: dónde se aburrió, ritmo caído,
// promesa de venta cumplida y gancho de continuidad. Solo
// avisa (✓/⚠), nunca reescribe capítulos terminados.
export function comprobacionesMercado() {
  return [
    { id: "puntosAburrimiento", etiqueta: "Sin puntos de aburrimiento" },
    { id: "ritmoSinCaida", etiqueta: "Ritmo sin caídas" },
    { id: "promesaCumplida", etiqueta: "Promesa de venta cumplida" },
    { id: "ganchoSiguiente", etiqueta: "Gancho hacia el siguiente libro" },
  ];
}

export function promptLectorCeroMercado(book, material) {
  const m = mercadoDeLibro(book);
  const checks = comprobacionesMercado();
  const forma = "{" + checks.map(function (c) {
    return "\"" + c.id + "\":{\"claro\":true,\"nota\":\"...\"}";
  }).join(",") + "}";
  return "Eres un lector cero sin piedad y un corrector de estilo profesional. No reescribas nada: di dónde te aburriste y qué falla, con capítulos concretos si puedes. " +
    "Nicho: " + (m.nicho || "(sin definir)") + ". Promesa comercial: " + (m.promesaComercial || "(sin definir)") +
    ". Sinopsis de venta: " + (m.sinopsisVenta || "(sin definir)") +
    ". Plan de serie: " + (m.planSerie || "(sin definir)") + ".\n" +
    "Comprueba: " + checks.map(function (c) { return c.etiqueta; }).join("; ") + ". " +
    "En puntos de aburrimiento nombra los capítulos o tramos donde un lector voraz abandonaría. " +
    "En ritmo, dónde se cae o se arrastra. " +
    "En promesa cumplida, si el libro entrega lo que la sinopsis de venta promete a su nicho. " +
    "En gancho, si el final cierra bien y a la vez tira del siguiente libro de la serie. " +
    "Devuelve SOLO JSON válido " + forma + " con claro true/false y una nota breve y cruel en español por comprobación. " +
    "Si algo no consta en la Biblia, júzgalo igualmente por el material.\n" +
    "MATERIAL (escaleta y extractos):\n" + JSON.stringify(String(material || "").slice(0, 14000));
}

export function evaluarMercado(obj) {
  const o = (obj && typeof obj === "object") ? obj : {};
  return comprobacionesMercado().map(function (check) {
    const r = (o[check.id] && typeof o[check.id] === "object") ? o[check.id] : {};
    const claro = r.claro === true || r.claro === "true" || r.claro === "sí" || r.claro === "si";
    return {
      id: check.id, etiqueta: check.etiqueta, claro: claro,
      nota: textoMercado(r.nota) || (claro ? "se cumple" : "no consta en la respuesta del lector cero"),
    };
  });
}

export function textoInformeMercado(resultados) {
  const lista = Array.isArray(resultados) ? resultados : [];
  if (!lista.length) return "Lector cero (mercado): ⚠ no se pudo comprobar.";
  const lineas = lista.map(function (r) {
    return (r.claro ? "✓ " : "⚠ ") + r.etiqueta + ": " + r.nota;
  });
  const claros = lista.filter(function (r) { return r.claro; }).length;
  return "Lector cero sin piedad (" + claros + " de " + lista.length + " bien):\n" +
    lineas.join("\n") +
    (claros < lista.length
      ? "\nSolo es un aviso: no he reescrito ningún capítulo por esto."
      : "");
}

// Cuota diaria sin presión: meta orientativa de palabras/día
// (1.000/día = borrador de 70.000 en unos 2 meses). Solo un
// contador amable donde ya hay datos de palabras de hoy.
export const META_PALABRAS_DIA = 1000;

// Miles con punto, sin depender del ICU del navegador/Node.
function fmtNumMercado(n) {
  return String(Math.max(0, Math.floor(Number(n) || 0)))
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function textoCuotaDiaria(palabrasHoy, meta) {
  const m = Math.max(1, Math.floor(Number(meta) || META_PALABRAS_DIA));
  const hoy = Math.max(0, Math.floor(Number(palabrasHoy) || 0));
  const pct = Math.min(100, Math.round((hoy / m) * 100));
  return "Cuota del día: " + fmtNumMercado(hoy) + " de " +
    fmtNumMercado(m) + " palabras (" + pct + " %)" +
    (hoy >= m ? " ✓ meta cumplida" : "") +
    " · a " + fmtNumMercado(m) + "/día, un borrador de 70.000 palabras sale en unos 2 meses.";
}

function escMercado(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Tarjeta «Mercado y venta» en la Biblia: campos manual/
// automático como contrato/oficio, ficha de lanzamiento visible
// y cuota orientativa. Sin saturar: la ficha va resumida.
export function tarjetaMercadoHtml(book) {
  const m = mercadoDeLibro(book);
  const informe = (book && book.mercadoInforme && Array.isArray(book.mercadoInforme.resultados))
    ? book.mercadoInforme.resultados : [];
  const filas = MERCADO_CAMPOS.map(function (campo) {
    const valor = m[campo.id];
    const manual = modoMercado(book, campo.id) === "manual";
    const filasTa = campo.id === "sinopsisVenta" || campo.id === "paginaFinal" ? 4 : 2;
    return "<div style=\"margin-top:8px\">" +
      "<div class=\"row\" style=\"gap:8px;align-items:center;flex-wrap:wrap\">" +
      "<strong>" + escMercado(campo.etiqueta) + "</strong>" +
      "<select data-mercado-modo=\"" + campo.id + "\" aria-label=\"Modo: " + escMercado(campo.etiqueta) + "\">" +
      "<option value=\"automatico\"" + (manual ? "" : " selected") + ">🤖 Automático (lo pone la IA)</option>" +
      "<option value=\"manual\"" + (manual ? " selected" : "") + ">✏️ Lo pongo yo</option></select>" +
      (manual ? "<span style=\"font-size:.78rem;color:var(--muted)\">canon tuyo: la IA lo respeta tal cual</span>"
              : "<span style=\"font-size:.78rem;color:var(--muted)\">la IA lo completa al generar la Biblia</span>") +
      "</div>" +
      "<textarea rows=\"" + filasTa + "\" data-mercado-valor=\"" + campo.id + "\" style=\"width:100%;margin-top:4px\"" +
      (manual ? "" : " disabled") +
      " placeholder=\"" + (manual ? escMercado(campo.ayuda) : (valor ? "" : "sin definir todavía: lo generará la IA")) + "\">" +
      escMercado(valor) + "</textarea></div>";
  }).join("");
  const checks = informe.length
    ? "<div class=\"desc\" style=\"margin-top:8px\">Último lector cero: " +
      informe.map(function (r) { return (r.claro ? "✓ " : "⚠ ") + escMercado(r.etiqueta); }).join(" · ") + "</div>"
    : "";
  const palabras = palabrasMercado(book);
  const dias70k = Math.ceil(Math.max(0, 70000 - palabras) / META_PALABRAS_DIA);
  return "<strong>Mercado y venta</strong>" +
    "<div class=\"desc\" style=\"margin:2px 0 0\">Cada libro como producto: nicho hambriento antes de escribir, serie o universo, sinopsis y portada que venden en 3 segundos de miniatura, página final con tu lista de correo y ficha de lanzamiento tipo KDP. Orientativo y sin promesas de ventas: la app no publica en Amazon ni conecta cuentas. Cada campo lo puedes poner tú o dejarlo automático; lo tuyo es canon.</div>" +
    filas +
    "<div class=\"row\" style=\"margin-top:10px;gap:8px;align-items:center;flex-wrap:wrap\">" +
    "<label style=\"display:flex;gap:6px;align-items:center\"><input type=\"checkbox\" data-mercado-pagina-final=\"1\"" +
    (incluirPaginaFinal(book) ? " checked" : "") +
    "> Incluir la página final (lista de correo) al exportar EPUB/DOCX/PDF</label></div>" +
    "<div class=\"desc\" style=\"margin-top:8px;white-space:pre-line\">" +
    escMercado(textoFichaLanzamiento(book)) + "</div>" +
    "<div class=\"desc\" style=\"margin-top:8px\">📝 Este libro lleva " +
    fmtNumMercado(palabras) + " palabras. " +
    (palabras >= 70000
      ? "Ya pasa de las 70.000 de un borrador completo."
      : "A " + fmtNumMercado(META_PALABRAS_DIA) + " palabras/día te faltan unos " + dias70k + " días para las 70.000 de un borrador completo (meta orientativa, sin presión).") +
    "</div>" + checks;
}
