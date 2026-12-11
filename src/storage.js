// src/storage.js — V505
// Guardado con debounce y manejo de cuota (puro, sin DOM).
// El guardado en disco NOVELAIA ya tenía debounce (800 ms en
// scheduleDiskSave); aquí se unifica el de localStorage para no
// re-renderizar ni escribir en cada tecla.
export function debounce(fn, ms) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}
// Mensaje claro cuando el guardado falla por cuota/espacio.
export function quotaErrorMessage(error, contexto = "guardar") {
  const msg = String((error && error.message) || error || "");
  const esCuota = /quota|exceed|NS_ERROR_DOM_QUOTA|storage/i.test(msg) || (error && (error.name === "QuotaExceededError" || error.code === 22));
  if (esCuota) {
    return "Sin espacio en el navegador: no se pudo " + contexto +
      ". Haz una copia (.json) desde «Copias de seguridad» y quita o reduce carátulas (ocupan mucho).";
  }
  return "No se pudo " + contexto + ": " + msg.slice(0, 140);
}
// Intenta guardar con una función; si falla por cuota, intenta una
// versión ligera (sin carátula) y dice qué pasó. Devuelve { ok, ligero }.
export function trySaveWithFallback(saveFn, saveLightFn) {
  try { saveFn(); return { ok: true, ligero: false }; }
  catch (e) {
    if (!/quota|exceed|NS_ERROR_DOM_QUOTA/i.test(String((e && e.message) || e))) throw e;
    if (typeof saveLightFn !== "function") return { ok: false, ligero: false, error: e };
    try { saveLightFn(); return { ok: true, ligero: true }; }
    catch (e2) { return { ok: false, ligero: false, error: e2 }; }
  }
}

// V502: el perfil "Ares Iriarte" pasa a llamarse "Iris Alcázar" en pantalla.
// El ID interno "Ares Iriarte" NO se cambia: es la clave de guardado
// (nIA_studio_v5@Ares Iriarte:...) y el dueño de los libros viejos;
// cambiarlo dejaría huérfanos los libros y las copias.
export function nombrePerfilVisible(nombre) {
  return nombre === "Ares Iriarte" ? "Iris Alcázar" : nombre;
}

// V505: al pulsar Guardar, el texto que la IA está escribiendo en
// streaming todavía no vive en el objeto libro. Solo se vuelca a su
// capítulo si este está vacío o si lo recibido ya es más largo que lo
// guardado; así una reescritura a medias no machaca un capítulo completo.
export function debeVolcarStreaming(textoExistente, textoEnStreaming) {
  const actual = typeof textoExistente === "string" ? textoExistente : "";
  const enCurso = typeof textoEnStreaming === "string" ? textoEnStreaming : "";
  if (!enCurso.trim()) return false;
  return !actual.trim() || enCurso.length > actual.length;
}

// V505: títulos únicos de los libros con trabajo en ejecución o en cola.
// Acepta la lista de trabajos ({ bookId }) y también el mapa
// RUNNING_JOBS_BY_BOOK ({ [bookId]: ... }); ignora ids desconocidos.
export function titulosLibrosConTrabajo(libros, jobs) {
  const porId = new Map();
  (Array.isArray(libros) ? libros : []).forEach(function (b) {
    if (b && b.id != null) porId.set(b.id, b);
  });
  const ids = [];
  if (Array.isArray(jobs)) {
    jobs.forEach(function (j) { if (j && j.bookId != null) ids.push(j.bookId); });
  } else if (jobs && typeof jobs === "object") {
    Object.keys(jobs).forEach(function (id) { ids.push(id); });
  }
  const titulos = [];
  ids.forEach(function (id) {
    const libro = porId.get(id);
    if (!libro) return;
    const titulo = String(libro.titulo || "Sin título");
    if (!titulos.includes(titulo)) titulos.push(titulo);
  });
  return titulos;
}
