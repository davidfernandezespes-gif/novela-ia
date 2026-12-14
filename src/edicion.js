// src/edicion.js — V543
// David (2026-12-12, ya en Tenerife): «Quiere en el modo lectura,
// poder editar la novela a mano, para cambiar pequeñas cosas».
// Piezas puras, sin DOM: contar palabras, detectar si la IA está
// trabajando en ese libro (entonces no se edita a mano, para no
// pisarse), aplicar el cambio guardando la versión anterior del
// capítulo en su historial (máx. 5) y preparar la copia previa que
// va a «Exportados». El texto del capítulo es plano (párrafos
// separados por saltos de línea, «§§» para subtítulos): se edita
// tal cual, sin conversión que pierda estructura.
export const EDICION_VERSION = "V543";
export const EDICION_HISTORIAL_MAX = 5;

export function contarPalabrasEdicion(texto) {
  const t = String(texto || "").trim();
  return t ? t.split(/\s+/).length : 0;
}

// Solo se toca lo imprescindible: saltos Windows → Unix y espacios
// al final de cada línea. Los párrafos quedan como los escribió.
export function normalizarTextoEdicion(texto) {
  return String(texto == null ? "" : texto)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(function (l) { return l.replace(/[ \t]+$/, ""); })
    .join("\n")
    .replace(/^\n+/, "")
    .replace(/\n+$/, "");
}

// ¿La IA está generando o reescribiendo ESTE libro ahora mismo o lo
// tiene en cola? Los trabajos no siempre saben el capítulo exacto,
// así que el bloqueo es por libro: editar a mano otro libro mientras
// el lote trabaja no se impide, y el lote sigue con lo suyo.
export function libroOcupadoEdicion(bookId, cola, enMarcha, enMarchaPorLibro) {
  if (!bookId) return { ocupado: false, etiqueta: "" };
  if (enMarcha && enMarcha.bookId === bookId) {
    return { ocupado: true, etiqueta: enMarcha.label || "un trabajo de la IA" };
  }
  const enCola = (Array.isArray(cola) ? cola : []).find(function (j) {
    return j && j.bookId === bookId;
  });
  if (enCola) return { ocupado: true, etiqueta: enCola.label || "un trabajo de la IA en cola" };
  if (enMarchaPorLibro && enMarchaPorLibro[bookId]) {
    const r = enMarchaPorLibro[bookId];
    return { ocupado: true, etiqueta: (r && r.msg) || "un trabajo de la IA" };
  }
  return { ocupado: false, etiqueta: "" };
}

// Aplica la edición manual a UN capítulo. Antes de pisar el texto,
// la versión anterior queda en cap.historialManual (con fecha y
// título, máx. EDICION_HISTORIAL_MAX, las más recientes). Si el
// texto no cambió, no se toca nada ni se gasta historial.
export function aplicarEdicionManual(cap, nuevoTexto, opts) {
  const o = opts || {};
  if (!cap || typeof cap !== "object") return { ok: false, motivo: "sin-capitulo" };
  const antes = String(cap.texto || "");
  const despues = normalizarTextoEdicion(nuevoTexto);
  const tituloAntes = String(cap.titulo || "");
  const tituloDespues = o.nuevoTitulo == null ? tituloAntes : String(o.nuevoTitulo).trim();
  if (normalizarTextoEdicion(antes) === despues && tituloAntes === tituloDespues) {
    return { ok: false, sinCambios: true, palabrasAntes: contarPalabrasEdicion(antes),
      palabrasDespues: contarPalabrasEdicion(despues) };
  }
  const historial = Array.isArray(cap.historialManual) ? cap.historialManual.slice() : [];
  historial.push({
    fecha: o.fecha || new Date().toISOString(),
    titulo: String(cap.titulo || ""),
    texto: antes,
  });
  cap.historialManual = historial.slice(-EDICION_HISTORIAL_MAX);
  cap.texto = despues;
  cap.titulo = tituloDespues;
  cap.resumenLen = -1; // el resumen ya no vale para el texto nuevo
  cap.editadoAMano = o.fecha || new Date().toISOString();
  return { ok: true, antes: antes, despues: despues,
    palabrasAntes: contarPalabrasEdicion(antes),
    palabrasDespues: contarPalabrasEdicion(despues),
    historialGuardado: cap.historialManual.length };
}

function sanearNombreArchivoEdicion(s) {
  return String(s || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "libro";
}

// Copia previa del capítulo tal como estaba, para «Exportados» de
// cada carpeta (disco y nubes), con fecha en el nombre al guardar.
export function nombreCopiaCapituloAntes(tituloLibro, capIdx) {
  return "antes-de-editar-" + sanearNombreArchivoEdicion(tituloLibro) +
    "-capitulo-" + (Number(capIdx) + 1) + ".txt";
}
export function contenidoCopiaCapituloAntes(tituloLibro, capIdx, cap, fecha) {
  const c = cap || {};
  return "Copia del capítulo ANTES de editarlo a mano en el lector (V538)\n" +
    "Libro: " + String(tituloLibro || "Sin título") + "\n" +
    "Capítulo: " + (Number(capIdx) + 1) + (c.titulo ? " — " + c.titulo : "") + "\n" +
    "Fecha: " + String(fecha || new Date().toISOString()) + "\n" +
    "Palabras: " + contarPalabrasEdicion(c.texto) + "\n\n" +
    String(c.texto || "") + "\n";
}

// El guardado verificado vale si al menos un destino (disco u otra
// carpeta/nube) confirma escritura o estar ya al día con el texto
// nuevo. Si ninguno confirma, NO se da por guardado.
export function guardadoEdicionConfirmado(resultados) {
  const lista = Array.isArray(resultados) ? resultados : [];
  const buenos = lista.filter(function (r) {
    return r && (r.ok === true || r.ok === "sin-cambios");
  });
  return { ok: buenos.length > 0, destinosOk: buenos.length, destinosTotal: lista.length };
}
