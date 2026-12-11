// src/storage.js — V510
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
// V510: el disco manda. David: «lo que yo quiero es que lo guarde en el
// disco duro ya sea disco duro del ordenador o de la nube... No hace
// falta que lo guarde en el navegador. Pero que lo guarde.» Causa raíz
// del aviso de cuota: los libros y hasta 10 copias completas (con las
// carátulas en base64 repetidas en cada copia) vivían en localStorage,
// cuya cuota por origen ronda los 5 MB. Ahora la carpeta NOVELAIA se
// guarda sola cada minuto si algo cambió y el navegador es solo caché.
export const DISCO_INTERVAL_MS = 60000; // guardado en disco cada minuto
export const CARATULA_MAX_LADO = 800; // px, lado mayor al comprimir
export const CARATULA_MAX_CHARS = 180000; // objetivo tras comprimir (~135 KB)
export const COPIAS_NAVEGADOR_MAX = 3; // copias completas en localStorage
export const COPIAS_NAVEGADOR_MAX_CON_DISCO = 1; // con disco, solo la última

export function esErrorCuota(error) {
  const msg = String((error && error.message) || error || "");
  return /quota|exceed|NS_ERROR_DOM_QUOTA/i.test(msg) ||
    !!(error && (error.name === "QuotaExceededError" || error.code === 22));
}
export function formatearBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return Math.round(n) + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0).replace(".", ",") + " KB";
  return (n / (1024 * 1024)).toFixed(2).replace(".", ",") + " MB";
}
function bytesDeTexto(t) {
  const s = String(t == null ? "" : t);
  try { return new TextEncoder().encode(s).length; } catch (e) { return s.length * 2; }
}
// Uso del navegador por categorías, desde las entradas reales de
// localStorage ([{key, value}] o pares [key, value]). Las carátulas van
// dentro de libros/copias: se estiman aparte con pesoCaratulas().
export function usoNavegadorDesdeEntradas(entradas) {
  const uso = { libros: 0, copias: 0, cola: 0, configuracion: 0, otros: 0, total: 0 };
  (Array.isArray(entradas) ? entradas : []).forEach(function (e) {
    const key = String((e && (e.key != null ? e.key : e[0])) || "");
    const value = e && (e.value != null ? e.value : e[1]);
    const bytes = bytesDeTexto(key) + bytesDeTexto(value);
    uso.total += bytes;
    if (key === "nia_backups_v499") uso.copias += bytes;
    else if (key.indexOf("nIA_studio_v5:b:") === 0 || key === "nIA_studio_v5:idx") uso.libros += bytes;
    else if (/cola|programacion/.test(key)) uso.cola += bytes;
    else if (/nIA_studio_v5:(ai|drive|tokens)|nIA_perfiles/.test(key)) uso.configuracion += bytes;
    else uso.otros += bytes;
  });
  return uso;
}
// Peso de las carátulas (data URL) de los libros y, si se pasan, de las
// copias del navegador (donde se repiten en cada copia completa).
export function pesoCaratulas(libros, copias) {
  let total = 0, cuantas = 0;
  const suma = function (lista) {
    (Array.isArray(lista) ? lista : []).forEach(function (b) {
      if (b && typeof b.caratulaDataUrl === "string" && b.caratulaDataUrl) {
        total += bytesDeTexto(b.caratulaDataUrl); cuantas++;
      }
    });
  };
  suma(libros);
  (Array.isArray(copias) ? copias : []).forEach(function (c) {
    suma(c && c.payload && c.payload.libros);
  });
  return { bytes: total, cuantas: cuantas };
}
export function resumenUsoTexto(uso, caratulas) {
  if (!uso) return "";
  let txt = "Uso del navegador: " + formatearBytes(uso.total) + " en total" +
    " (libros " + formatearBytes(uso.libros) +
    ", copias " + formatearBytes(uso.copias) +
    ", cola " + formatearBytes(uso.cola) +
    ", configuración " + formatearBytes(uso.configuracion) +
    ", otros " + formatearBytes(uso.otros) + ")";
  if (caratulas && caratulas.bytes) {
    txt += "; de eso, carátulas " + formatearBytes(caratulas.bytes) +
      " (" + caratulas.cuantas + " contando las repetidas en las copias)";
  }
  return txt + ".";
}
// Mensaje claro cuando el guardado en el NAVEGADOR falla por cuota.
// opts: { uso, caratulas, discoOk } — si el disco guarda bien, el
// mensaje es tranquilo (la caché no importa); si no, dice cuánto se
// usa, qué lo ocupa y qué hacer.
export function quotaErrorMessage(error, contexto = "guardar", opts = {}) {
  const msg = String((error && error.message) || error || "");
  if (!esErrorCuota(error)) return "No se pudo " + contexto + ": " + msg.slice(0, 140);
  const usoTxt = resumenUsoTexto(opts.uso, opts.caratulas);
  if (opts.discoOk) {
    return "La caché del navegador está llena y no se pudo " + contexto + " ahí, " +
      "pero tu trabajo está guardado en el disco: no tienes que hacer nada. " +
      (usoTxt ? usoTxt + " " : "") +
      "La app poda sola las copias viejas del navegador.";
  }
  return "Sin espacio en el navegador: no se pudo " + contexto + ". " +
    (usoTxt ? usoTxt + " " : "") +
    "Qué hacer: conecta la carpeta de libros (NOVELAIA) o la copia en Drive para que se guarde en disco, " +
    "haz una copia (.json) desde «Copias de seguridad» y quita o reduce carátulas (ocupan mucho).";
}
// Guarda; si salta la cuota, poda (copias viejas del navegador) y
// reintenta UNA vez. Devuelve { ok, podado, error? } sin lanzar.
export function guardarConPodaYReintento(saveFn, pruneFn) {
  try { saveFn(); return { ok: true, podado: false }; }
  catch (e) {
    if (!esErrorCuota(e) || typeof pruneFn !== "function") return { ok: false, podado: false, error: e };
    try { pruneFn(); } catch (e2) { return { ok: false, podado: false, error: e2 }; }
    try { saveFn(); return { ok: true, podado: true }; }
    catch (e3) { return { ok: false, podado: true, error: e3 }; }
  }
}
// Cuántas copias completas se quedan en localStorage: pocas siempre, y
// solo la última si el disco ya guarda (el navegador es caché).
export function maxCopiasNavegador(discoOk) {
  return discoOk ? COPIAS_NAVEGADOR_MAX_CON_DISCO : COPIAS_NAVEGADOR_MAX;
}
// Dimensiones tras reducir una carátula a un lado máximo, sin deformar
// ni ampliar. Pura y testeable; el canvas vive en index.html.
export function reducirDimensionesImagen(ancho, alto, maxLado = CARATULA_MAX_LADO) {
  const w = Math.max(1, Math.round(Number(ancho) || 1));
  const h = Math.max(1, Math.round(Number(alto) || 1));
  const max = Math.max(1, Number(maxLado) || CARATULA_MAX_LADO);
  const k = Math.min(1, max / Math.max(w, h));
  return { ancho: Math.max(1, Math.round(w * k)), alto: Math.max(1, Math.round(h * k)), escala: k };
}
export function caratulaNecesitaCompresion(dataUrl) {
  return typeof dataUrl === "string" && dataUrl.length > CARATULA_MAX_CHARS;
}
// ¿Toca guardar en disco? Solo si el hash cambió (o se fuerza).
export function debeGuardarEnDisco(hashActual, ultimoHash, forzar) {
  if (forzar) return true;
  if (!hashActual) return false;
  return hashActual !== ultimoHash;
}
// Intenta guardar con una función; si falla por cuota, intenta una
// versión ligera (sin carátula) y dice qué pasó. Devuelve { ok, ligero }.
export function trySaveWithFallback(saveFn, saveLightFn) {
  try { saveFn(); return { ok: true, ligero: false }; }
  catch (e) {
    if (!esErrorCuota(e)) throw e;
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

// V510 (urgente, pérdida de datos): nunca sobrescribir lo nuevo con lo
// viejo. Al arrancar se fusiona lo de memoria/navegador con lo del
// disco libro a libro y gana el más nuevo (por fecha de actualización
// y, a igualdad, por más texto). Los libros que solo están en un sitio
// se conservan siempre.
export function contenidoLibro(libro) {
  const caps = libro && Array.isArray(libro.capitulos) ? libro.capitulos : [];
  let palabras = 0, conTexto = 0;
  caps.forEach(function (c) {
    const t = c && typeof c.texto === "string" ? c.texto.trim() : "";
    if (t) { conTexto++; palabras += t.split(/\s+/).length; }
  });
  return { capitulos: caps.length, conTexto: conTexto, palabras: palabras };
}
export function contenidoLibros(libros) {
  const lista = Array.isArray(libros) ? libros : [];
  const total = { libros: lista.length, capitulos: 0, conTexto: 0, palabras: 0 };
  lista.forEach(function (b) {
    const c = contenidoLibro(b);
    total.capitulos += c.capitulos; total.conTexto += c.conTexto; total.palabras += c.palabras;
  });
  return total;
}
// ¿a tiene más contenido que b? (para ofrecer rescate al arrancar)
export function tieneMasContenido(a, b) {
  const ca = contenidoLibros(a), cb = contenidoLibros(b);
  if (ca.libros !== cb.libros) return ca.libros > cb.libros;
  if (ca.palabras !== cb.palabras) return ca.palabras > cb.palabras;
  return ca.conTexto > cb.conTexto;
}
export function elegirLibroMasNuevo(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const ta = Number(a.actualizado) || 0, tb = Number(b.actualizado) || 0;
  if (ta !== tb) return ta > tb ? a : b;
  const pa = contenidoLibro(a).palabras, pb = contenidoLibro(b).palabras;
  if (pa !== pb) return pa > pb ? a : b;
  return a;
}
// Fusiona dos listas de libros (memoria y disco) sin perder ninguno.
// Devuelve { libros, deMemoria: [ids que ganaron desde memoria y hay
// que volcar a disco], deDisco: [ids que ganaron desde disco] }.
export function fusionarLibros(memoria, disco) {
  const porId = new Map();
  const deMemoria = [], deDisco = [];
  (Array.isArray(disco) ? disco : []).forEach(function (b) { if (b && b.id) porId.set(b.id, b); });
  (Array.isArray(memoria) ? memoria : []).forEach(function (b) {
    if (!b || !b.id) return;
    const enDisco = porId.get(b.id);
    if (!enDisco) { porId.set(b.id, b); deMemoria.push(b.id); return; }
    const ganador = elegirLibroMasNuevo(b, enDisco);
    porId.set(b.id, ganador);
    if (ganador === b && b !== enDisco) deMemoria.push(b.id);
    else deDisco.push(b.id);
  });
  return { libros: Array.from(porId.values()), deMemoria: deMemoria, deDisco: deDisco };
}
