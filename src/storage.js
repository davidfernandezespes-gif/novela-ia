// src/storage.js — V508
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


// V508: velocidad real. Ahorro reproduce exactamente el contexto que
// la app ya enviaba; Rápido compacta el contexto para que el primer
// token llegue antes con cualquier motor; Calidad amplía los topes.
// El valor guardado histórico es "equilibrada" (= Ahorro, el defecto).
export function configVelocidad(nombre) {
  const n = String(nombre || "").toLowerCase();
  if (n === "rapida" || n === "rapido" || n === "rápida" || n === "rápido") {
    return {
      nombre: "rapida", refsMax: 6, refChars: 300,
      guiasMax: 1, guiaChars: 600, canonChars: 5000,
      sinopsisChars: 1400, diarioChars: 2600, previoChars: 750,
      refsBibliotecaMax: 1, refBibliotecaChars: 350,
      duplicarCanonEnCapitulo: false, maxTokensFactor: 0.85
    };
  }
  if (n === "calidad") {
    return {
      nombre: "calidad", refsMax: 20, refChars: 900,
      guiasMax: 6, guiaChars: 1800, canonChars: Infinity,
      sinopsisChars: Infinity, diarioChars: 9000, previoChars: 2400,
      refsBibliotecaMax: 3, refBibliotecaChars: 1000,
      duplicarCanonEnCapitulo: true, maxTokensFactor: 1.2
    };
  }
  return {
    nombre: "equilibrada", refsMax: 20, refChars: 600,
    guiasMax: 3, guiaChars: 1200, canonChars: Infinity,
    sinopsisChars: Infinity, diarioChars: 6000, previoChars: 1400,
    refsBibliotecaMax: 3, refBibliotecaChars: 700,
    duplicarCanonEnCapitulo: true, maxTokensFactor: 1
  };
}

// Recorta un contexto largo conservando principio y final (donde suelen
// estar los nombres/hechos clave y lo más reciente). Con max no finito
// o texto corto devuelve el texto tal cual.
export function truncarContexto(texto, max) {
  const t = String(texto || "");
  const limite = Number(max);
  if (!Number.isFinite(limite) || limite <= 0 || t.length <= limite) return t;
  const marca = "\n[…contexto recortado por el modo Rápido…]\n";
  if (limite <= marca.length + 20) return t.slice(0, limite);
  const util = limite - marca.length;
  const cabeza = Math.ceil(util * 0.65);
  const cola = util - cabeza;
  return t.slice(0, cabeza) + marca + t.slice(-cola);
}

// Ajusta un límite de salida explícito según el modo. Sin límite
// explícito no inventa uno: un capítulo nunca se trunca por sorpresa.
export function ajustarMaxTokens(maxTokens, nombreVelocidad) {
  const n = Number(maxTokens);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  const factor = configVelocidad(nombreVelocidad).maxTokensFactor;
  return Math.max(64, Math.round(n * factor));
}

// V508: reintentos cortos escalonados. Motor local: 5 s, 15 s, 30 s
// (antes 15/30/60). Trabajo de cola fallido: 5 s, 15 s, 60 s y después
// la pausa larga de 5 min (antes siempre 5 min).
export function esperaReintentoLocal(intento) {
  const esperas = [5000, 15000, 30000];
  const i = Math.max(0, Math.min(esperas.length - 1, Math.floor(Number(intento) || 0)));
  return esperas[i];
}
export function esperaReintentoTrabajo(reintentos) {
  const r = Math.max(1, Math.floor(Number(reintentos) || 1));
  if (r === 1) return 5000;
  if (r === 2) return 15000;
  if (r === 3) return 60000;
  return 300000;
}

// V508: decisión pura del vigilante de cola. Solo declara parada si de
// verdad no hay progreso: llamada colgada (>10 min, como antes) o
// trabajo en marcha sin llamada y sin actividad durante 75 s. Con la
// cola pausada o programada nunca actúa.
export function colaParada(estado) {
  const e = estado || {};
  const ahora = Number(e.ahora) || Date.now();
  if (e.pausada) return { parada: false, motivo: "pausa" };
  if (e.programadaPara && ahora < Number(e.programadaPara)) return { parada: false, motivo: "programada" };
  if (e.hayTrabajo) {
    if (e.llamadaDesde && ahora - Number(e.llamadaDesde) > 600000) return { parada: true, motivo: "llamada-colgada" };
    const ultima = Number(e.ultimaActividad) || 0;
    const desde = Number(e.trabajoDesde) || 0;
    if (!e.llamadaDesde && ultima && ahora - ultima > 75000 && (!desde || ahora - desde > 75000)) {
      return { parada: true, motivo: "sin-actividad" };
    }
    return { parada: false, motivo: "trabajando" };
  }
  if (Number(e.pendientesLibres) > 0) return { parada: true, motivo: "sin-arrancar" };
  return { parada: false, motivo: "libre" };
}

// V508: un intervalo de pintado solo trabaja si el documento se ve y,
// cuando el panel pertenece a una pestaña, esa pestaña está activa.
export function debePintarIntervalo(oculto, pestanaActiva, requierePestana) {
  if (oculto) return false;
  if (requierePestana && !pestanaActiva) return false;
  return true;
}
