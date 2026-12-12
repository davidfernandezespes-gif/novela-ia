// src/lote.js — V535
// David (2026-12-12): lote de libros automatizado. Él elige el
// número de libros («diez, veinte, cien, mil, diez mil, los que
// sea»), el trabajo se titula «Lote de libros automatizado» (nunca
// un «Libro 32» opaco) y cada libro se hace entero solo: idea →
// libro independiente → Biblia y personajes → escaleta → escribir
// → revisión → carátula. Piezas puras, sin DOM: el orquestador que
// crea y encola vive en el script principal y guarda el estado del
// lote en el libro de control, así sobrevive a recargas y a la
// actualización automática sin duplicar libros ni capítulos.
export const LOTE_VERSION = "V535";
export const LOTE_TITULO = "Lote de libros automatizado";
// A partir de aquí el lote es «grande»: confirmación extra con el
// número exacto, para que un cero de más no lance miles sin querer.
export const LOTE_GRANDE = 100;

// Fases de cada libro del lote, en orden. La Biblia incluye los
// personajes (sinopsis + personajes es lo que exige faltasLibro).
export const LOTE_FASES = [
  { id: "idea", label: "Idea", btn: null },
  { id: "biblia", label: "Biblia y personajes", btn: "btnExtractBibleFull" },
  { id: "escaleta", label: "Escaleta", btn: "btnGenChaptersOutline" },
  { id: "escribir", label: "Escribiendo capítulos", btn: "btnAutoWriteBook" },
  { id: "revision", label: "Revisión", btn: "btnRunAllThreeTotal" },
  { id: "caratula", label: "Carátula", btn: "btnGenCoverArt" },
];

export function faseDeBtnLote(btnId) {
  const f = LOTE_FASES.find(function (x) { return x.btn === btnId; });
  return f ? f.label : "";
}

// Título del libro de control del lote: exactamente «Lote de libros
// automatizado»; si ya existe otro, «… 2», «… 3», etc.
export function nombreLoteAutomatizado(titulosExistentes) {
  const usados = new Set((Array.isArray(titulosExistentes) ? titulosExistentes : [])
    .map(function (t) { return String(t || "").trim().toLowerCase(); }));
  if (!usados.has(LOTE_TITULO.toLowerCase())) return LOTE_TITULO;
  let n = 2;
  while (usados.has((LOTE_TITULO + " " + n).toLowerCase())) n++;
  return LOTE_TITULO + " " + n;
}

// Número libre de libros: sin tope artificial. Solo se exige un
// entero positivo; los lotes grandes piden confirmación extra.
export function validarNumeroLote(valor) {
  const total = Math.floor(Number(valor));
  if (!isFinite(total) || total < 1) {
    return { ok: false, total: 0, grande: false, error: "Escribe cuántos libros quieres hacer: 10, 20, 100, 1000… los que sea." };
  }
  return { ok: true, total: total, grande: total >= LOTE_GRANDE, error: "" };
}

// Estimación honesta antes de empezar: cada libro entero (idea,
// Biblia, escaleta, 30 capítulos, revisión y carátula con el motor
// local) lleva horas, no minutos, y ocupa su espacio en el disco.
export function estimacionLote(total) {
  const n = Math.max(0, Math.floor(Number(total) || 0));
  const horasMin = n * 1.5, horasMax = n * 4;
  const mbMin = n * 1, mbMax = n * 5;
  function tiempo(h) {
    if (h < 48) return Math.round(h) + " horas";
    if (h < 24 * 60) return Math.round(h / 24) + " días";
    if (h < 24 * 365) return Math.round(h / (24 * 30)) + " meses";
    return (h / (24 * 365)).toFixed(1).replace(".", ",") + " años";
  }
  function espacio(mb) {
    if (mb < 1024) return Math.round(mb) + " MB";
    return (mb / 1024).toFixed(1).replace(".", ",") + " GB";
  }
  return {
    total: n,
    texto: n + " libro(s): con el motor local cada uno lleva horas, así que el lote entero puede tardar entre " +
      tiempo(horasMin) + " y " + tiempo(horasMax) + " de ordenador encendido, y ocupar entre " +
      espacio(mbMin) + " y " + espacio(mbMax) + " en tus carpetas. Se hacen uno detrás de otro: los primeros salen terminados antes y puedes pausar o cancelar el lote cuando quieras.",
  };
}

const LOTE_ORIENT = ["Heterosexual", "Heterosexual", "Heterosexual", "Heterosexual", "Heterosexual", "Heterosexual", "Heterosexual", "Gay (M/M)", "Lesbiana / Sáfica (F/F)", "Bisexual / Pansexual"];
const LOTE_FORMATOS = ["novela", "novela", "novela", "relatos", "micronovela"];
const LOTE_INTENS = ["sutil", "moderada", "moderada", "apasionada"];
const LOTE_POV = ["tercera limitada", "primera", "tercera omnisciente"];

// Especificación del libro número `indice` (0-based) de un lote de
// `total`, sin construir la lista entera: con 10000 libros no se
// crea nada de golpe, cada libro nace cuando le toca. ~15 % de los
// libros van en trilogías de 3, como ya hacía el lote.
export function specLoteEn(indice, total, generos) {
  const i = Math.max(0, Math.floor(Number(indice) || 0));
  const n = Math.max(1, Math.floor(Number(total) || 1));
  const gens = Array.isArray(generos) && generos.length ? generos : ["Ficción"];
  const nTril = Math.round(n * 0.15 / 3);
  const enTrilogia = i < nTril * 3;
  const grupo = enTrilogia ? "T" + (Math.floor(i / 3) + 1) : null;
  const parte = enTrilogia ? (i % 3) + 1 : 0;
  // Género rotando por libro (las 3 partes de una trilogía comparten)
  const gIdx = enTrilogia ? Math.floor(i / 3) : nTril + (i - nTril * 3);
  return {
    indice: i,
    gen: gens[gIdx % gens.length],
    grupo: grupo,
    parte: parte,
    orient: LOTE_ORIENT[i % LOTE_ORIENT.length],
    formato: LOTE_FORMATOS[i % LOTE_FORMATOS.length],
    intens: LOTE_INTENS[i % LOTE_INTENS.length],
    pov: LOTE_POV[i % LOTE_POV.length],
  };
}

// Título sin repetir contra la biblioteca y dentro del lote
// (comparando sin acentos ni mayúsculas). Si choca, «Título (2)».
export function tituloUnicoLote(titulo, existentes) {
  const base = String(titulo || "").trim() || "Libro sin título";
  const clave = function (t) {
    return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  };
  const usados = new Set((Array.isArray(existentes) ? existentes : []).map(clave));
  if (!usados.has(clave(base))) return base;
  let n = 2;
  while (usados.has(clave(base + " (" + n + ")"))) n++;
  return base + " (" + n + ")";
}

// Estado del lote, guardable tal cual en el libro de control.
// `siguiente` es el próximo índice por crear; `actual` el libro en
// curso (si se recarga a mitad, se continúa ese, no se crea otro).
export function estadoLote(entrada) {
  const e = entrada && typeof entrada === "object" ? entrada : {};
  const total = Math.max(0, Math.floor(Number(e.total) || 0));
  const creados = (Array.isArray(e.creados) ? e.creados : [])
    .filter(function (c) { return c && c.id; })
    .map(function (c) { return { id: String(c.id), titulo: String(c.titulo || "") }; });
  const completados = Math.min(total, Math.max(0, Math.floor(Number(e.completados) || 0)));
  const actual = e.actual && e.actual.bookId
    ? {
        indice: Math.max(0, Math.floor(Number(e.actual.indice) || 0)),
        bookId: String(e.actual.bookId),
        titulo: String(e.actual.titulo || ""),
        fase: String(e.actual.fase || ""),
      }
    : null;
  return {
    total: total,
    siguiente: Math.min(total, Math.max(creados.length, Math.floor(Number(e.siguiente) || 0))),
    completados: completados,
    fallos: Math.max(0, Math.floor(Number(e.fallos) || 0)),
    pausado: !!e.pausado,
    cancelado: !!e.cancelado,
    terminado: total > 0 && completados + Math.max(0, Math.floor(Number(e.fallos) || 0)) + (e.reintentoFinal ? (Array.isArray(e.saltados) ? e.saltados.length : 0) : 0) >= total,
    actual: actual,
    creados: creados,
    saga: e.saga && typeof e.saga === "object" ? e.saga : {},
    // Modo desatendido: diario de a bordo, libros saltados por
    // resistentes, intentos por libro y fecha de vuelta de David.
    diario: (Array.isArray(e.diario) ? e.diario : []).slice(-200)
      .map(function (x) { return { hora: Number(x && x.hora) || 0, texto: String((x && x.texto) || "").slice(0, 300) }; })
      .filter(function (x) { return x.texto; }),
    saltados: (Array.isArray(e.saltados) ? e.saltados : [])
      .filter(function (x) { return x && x.id; })
      .map(function (x) { return { id: String(x.id), titulo: String(x.titulo || ""), motivo: String(x.motivo || "").slice(0, 200) }; }),
    intentos: e.intentos && typeof e.intentos === "object" ? e.intentos : {},
    desatendido: e.desatendido !== false,
    reintentoFinal: !!e.reintentoFinal,
    fechaVuelta: Number(e.fechaVuelta) || 0,
    creadoEl: Number(e.creadoEl) || 0,
    actualizado: Number(e.actualizado) || 0,
  };
}

// Texto de estado siempre visible en la tarjeta del lote.
export function textoEstadoLote(entrada) {
  const s = estadoLote(entrada);
  if (!s.total) return LOTE_TITULO + ": todavía no hay ningún lote en marcha.";
  if (s.cancelado) {
    return LOTE_TITULO + ": cancelado. Terminados " + s.completados + " de " + s.total +
      " libro(s); los creados quedan en tu biblioteca.";
  }
  if (s.terminado) {
    return LOTE_TITULO + ": terminado ✓ " + s.completados + " de " + s.total + " libro(s)" +
      (s.fallos ? " (" + s.fallos + " idea(s) fallaron y se saltaron)" : "") + ".";
  }
  const enCurso = s.actual
    ? " · libro " + (s.actual.indice + 1) + " de " + s.total + " «" + s.actual.titulo + "»" +
      (s.actual.fase ? " — " + s.actual.fase : "")
    : " · libro " + Math.min(s.total, s.siguiente + 1) + " de " + s.total;
  return LOTE_TITULO + (s.pausado ? " (en pausa)" : "") + ": " + s.completados + " de " + s.total +
    " libro(s) terminados" + enCurso + ".";
}

// ---------- Modo desatendido (V535) ----------
// David se va de viaje y deja el ordenador trabajando: la app hace
// todo sola, sin pedirle ayuda a mitad, y al volver no debe
// encontrarse todo lleno de fallos. Cadena de guardado de reserva,
// decisiones seguras registradas en un diario de a bordo, libros
// resistentes que se saltan y se reintentan al final, y parada de
// generación solo si NINGÚN destino puede guardar.

// Orden de la cadena de reserva: disco principal → demás carpetas
// (segunda, OneDrive/Drive, extras) → nubes OAuth → «Exportados»
// de cualquier carpeta que responda → correo listo en Drive (Cuqui
// lo manda cada 15 min) → descarga automática del navegador.
export const CADENA_RESERVA_GUARDADO = [
  "disco principal",
  "demás carpetas de copia (segunda, OneDrive, Drive, extras)",
  "nubes conectadas en la app (Drive/OneDrive)",
  "copia en «Exportados» de cualquier carpeta que responda",
  "archivo listo en Drive para el correo automático de Cuqui",
  "descarga automática del navegador",
];

// Con los resultados por destino decide: ¿hay dónde guardar? Un
// destino que falla no para el lote; solo se para de generar si
// ninguno puede guardar (no escribir en el vacío).
export function cadenaReservaDestinos(resultados) {
  const lista = Array.isArray(resultados) ? resultados : [];
  const okEn = lista.filter(function (r) { return r && (r.ok === true || r.ok === "sin-cambios"); })
    .map(function (r) { return r.etiqueta || r.id; });
  const fallidos = lista.filter(function (r) { return r && r.ok !== true && r.ok !== "sin-cambios"; })
    .map(function (r) { return { id: r.id, etiqueta: r.etiqueta || r.id, motivo: String(r.motivo || "falló") }; });
  return {
    hayDondeGuardar: okEn.length > 0,
    okEn: okEn,
    fallidos: fallidos,
    pararGeneracion: okEn.length === 0,
  };
}

// Espera creciente para reintentar un destino caído: 1, 2, 5, 15,
// 30 y 60 minutos como máximo. Sin bucles quemando días.
export function esperaReintentoDestino(intentos) {
  const pasos = [1, 2, 5, 15, 30, 60];
  const i = Math.max(0, Math.floor(Number(intentos) || 0));
  return pasos[Math.min(i, pasos.length - 1)] * 60000;
}

// Diario de a bordo del lote: qué hizo, qué falló y qué decidió
// sin David delante. Se guarda en el libro de control (ordenador)
// y se le enseña al volver. Tope de entradas para no crecer sin fin.
export function anotarDiarioLote(diario, texto, ahora) {
  const lista = Array.isArray(diario) ? diario.slice() : [];
  const t = String(texto || "").trim().slice(0, 300);
  if (t) lista.push({ hora: Number(ahora) || Date.now(), texto: t });
  return lista.slice(-200);
}

export function textoDiarioLote(diario, maximo) {
  const lista = Array.isArray(diario) ? diario : [];
  const n = Math.max(1, Math.floor(Number(maximo) || 12));
  return lista.slice(-n).map(function (e) {
    const f = new Date(Number(e.hora) || 0);
    const hh = String(f.getHours()).padStart(2, "0") + ":" + String(f.getMinutes()).padStart(2, "0");
    return hh + " · " + e.texto;
  }).join("\n");
}

// Decisión segura por defecto en desatendido: nada bloqueante
// espera un clic. Lo destructivo simplemente no se hace; lo demás
// sigue por el camino seguro y queda anotado en el diario.
export function decisionDesatendido(situacion) {
  const s = String(situacion || "");
  if (/borrar|eliminar|sustituir|sobrescribir/i.test(s)) {
    return { accion: "no-hacer", texto: "En desatendido no hago acciones destructivas: «" + s + "» queda sin hacer y anotado." };
  }
  if (/confirm|diálogo|dialogo|pregunta/i.test(s)) {
    return { accion: "seguir-seguro", texto: "Sin David delante no espero confirmación: sigo por el camino seguro y lo anoto en el diario." };
  }
  return { accion: "seguir", texto: "Sigo trabajando y lo anoto en el diario de a bordo." };
}

// Libro resistente: tras varios fallos seguidos se salta, se anota
// y se sigue con el siguiente; se reintenta al final del lote.
export const LOTE_MAX_FALLOS_LIBRO = 3;
export function registrarFalloLibroLote(estado, bookId, titulo, motivo) {
  const s = estadoLote(estado);
  const intentos = Object.assign({}, s.intentos || {});
  intentos[bookId] = (Number(intentos[bookId]) || 0) + 1;
  const saltar = intentos[bookId] >= LOTE_MAX_FALLOS_LIBRO;
  const saltados = (s.saltados || []).slice();
  if (saltar && !saltados.some(function (x) { return x.id === bookId; })) {
    saltados.push({ id: String(bookId), titulo: String(titulo || ""), motivo: String(motivo || "falló varias veces").slice(0, 200) });
  }
  return {
    estado: Object.assign({}, s, { intentos: intentos, saltados: saltados }),
    intentos: intentos[bookId],
    saltar: saltar,
  };
}

// Ritmo real y estimación honesta: libros/día desde que empezó y,
// si David puso fecha de vuelta, cuántos llevará para entonces.
export function ritmoLote(entrada, ahora, fechaVuelta) {
  const s = estadoLote(entrada);
  const t = Number(ahora) || Date.now();
  const desde = s.creadoEl || t;
  const dias = Math.max(1 / 24, (t - desde) / 86400000);
  const porDia = s.completados / dias;
  let alVolver = null;
  const fv = Number(fechaVuelta) || 0;
  if (fv > t && porDia > 0) {
    alVolver = Math.min(s.total, s.completados + Math.floor(porDia * ((fv - t) / 86400000)));
  }
  return {
    librosPorDia: Math.round(porDia * 10) / 10,
    alVolver: alVolver,
    texto: s.completados
      ? "Ritmo real: " + (Math.round(porDia * 10) / 10) + " libro(s)/día" +
        (alVolver !== null ? " · a este ritmo, al volver llevará unos " + alVolver + " de " + s.total + "." : ".")
      : "Ritmo real: aún sin libros terminados para calcularlo.",
  };
}
