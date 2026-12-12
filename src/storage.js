// src/storage.js — V534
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
// V530: el disco sí o sí (David, 2026-12-12: «que sí o sí se haga
// copia al disco duro» y «poder crear varias carpetas en disco y en
// OneDrive por si acaso»). La carpeta principal es el destino
// prioritario: se escribe primero y se verifica releyendo antes de
// darla por buena; si falta carpeta/permiso o la verificación
// falla, aviso grande persistente con botón directo y reintento
// cada minuto, nunca «guardado» si solo quedó en el navegador.
export function estadoDiscoPrioritario(e) {
  const d = e || {};
  const libros = Math.max(0, Number(d.libros) || 0);
  const palabras = Math.max(0, Number(d.palabras) || 0);
  const recuento = "(" + libros + " libros, " + palabras.toLocaleString("es-ES") + " palabras)";
  const limiteNavegador = "La app no puede escribir en tu disco sin que elijas la carpeta y des permiso: es un límite del navegador, no de Iris.";
  if (!d.soportado) {
    return { nivel: "error", persistente: true, boton: "",
      texto: "💾 Disco ✗ NO guardado: este navegador no permite guardar en carpeta. Abre la app con Chrome o Edge. " +
        limiteNavegador + " Mientras tanto NO doy tus libros por guardados en el disco." };
  }
  if (!d.carpeta) {
    return { nivel: "aviso", persistente: true, boton: "💾 Elegir carpeta de libros",
      texto: "💾 Disco ✗ sin carpeta elegida: tus libros NO se están guardando en el disco duro. " +
        limiteNavegador + " Pulsa el botón, elige tu carpeta (NOVELAIA, o una dentro de OneDrive/Drive) y desde ahí se guarda sola cada minuto." };
  }
  if (d.permiso && d.permiso !== "granted") {
    return { nivel: "aviso", persistente: true, boton: "💾 Reconectar carpeta",
      texto: "💾 Disco ✗ la carpeta «" + d.carpeta + "» perdió el permiso: NO se está guardando en el disco. " +
        limiteNavegador + " Pulsa «Reconectar carpeta» y concede el permiso; se reintenta solo cada minuto." +
        (d.hora ? " Último guardado bueno en disco: " + d.hora + " " + recuento + "." : "") };
  }
  // V533: libros verificados y solo la cola un ciclo por detrás
  // (cambió mientras se guardaba) no es «NO guardado» en rojo: es
  // ámbar claro, con libros ✓ y hora, y la cola se guarda en el
  // siguiente ciclo de un minuto.
  if (d.librosVerificados && d.colaDesfasada) {
    return { nivel: "aviso", persistente: false, boton: "",
      texto: "💾 Disco ✓ libros guardados y verificados a las " + (d.hora || "") +
        " " + recuento + " en «" + d.carpeta + "». ⚠ La cola cambió mientras se " +
        "guardaba y va un ciclo por detrás: se guarda sola en el siguiente minuto. " +
        "Permiso de carpeta ✓. No hace falta reconectar nada." };
  }
  if (d.ultimoError) {
    return { nivel: "error", persistente: true, boton: "💾 Reconectar carpeta",
      texto: "💾 Disco ✗ NO guardado en «" + d.carpeta + "»: " + d.ultimoError +
        ". Se reintenta solo cada minuto; no cierres la pestaña hasta ver el ✓." +
        (d.hora ? " Último guardado bueno en disco: " + d.hora + " " + recuento + "." : "") };
  }
  if (d.hora) {
    return { nivel: "ok", persistente: false, boton: "",
      texto: "💾 Disco ✓ guardado a las " + d.hora + " " + recuento +
        " en «" + d.carpeta + "»" + (d.verificada ? ", verificado releyendo la carpeta" : "") +
        ". Se revisa cada minuto y solo escribe si algo cambió." };
  }
  return { nivel: "aviso", persistente: false, boton: "",
    texto: "💾 Disco: carpeta «" + d.carpeta + "» conectada; primer guardado verificado en camino (cada minuto si algo cambió)." };
}
// V533 (fallo real 2026-12-12 10:20): aviso rojo «NO guardado:
// verificación del disco: no se pudo comprobar la cola guardada»
// con los libros bien guardados y 15 trabajos encolados. Causa: la
// cola se escribe en _estado.json como objeto { jobs, startAt }
// (construirPayloadDrive) y la verificación de V530 exigía un array,
// así que fallaba siempre que el guardado escribía de verdad. La
// cola puede además cambiar legítimamente mientras se escribe
// (trabajos en curso, autopilot): eso no es fallo de disco.
// Verificación contra la FOTO exacta escrita en ese guardado
// (foto.colaJobs), distinguiendo libros/cola/permiso: libros mal =
// fallo; libros bien + cola desfasada o ilegible = ámbar, se guarda
// la nueva foto en el siguiente ciclo.
export function colaGuardadaJobs(estado) {
  if (!estado) return null;
  if (Array.isArray(estado.cola)) return estado.cola; // formato antiguo
  if (estado.cola && Array.isArray(estado.cola.jobs)) return estado.cola.jobs;
  return null;
}
export function verificarIndiceEstadoDisco(indice, estado, idsEsperados, foto) {
  const orden = indice && Array.isArray(indice.orden) ? indice.orden.slice().sort() : null;
  const esperados = (Array.isArray(idsEsperados) ? idsEsperados : []).slice().sort();
  const librosOk = !!orden && JSON.stringify(orden) === JSON.stringify(esperados);
  if (!librosOk) {
    return { ok: false, librosOk: false, colaOk: false, colaDesfasada: false,
      motivo: "al releer la carpeta el índice no coincide con tus libros" };
  }
  const jobs = colaGuardadaJobs(estado);
  if (!jobs) {
    return { ok: false, librosOk: true, colaOk: false, colaDesfasada: true,
      motivo: "libros verificados; la cola guardada no se pudo releer y se reintenta en el siguiente minuto" };
  }
  const fotoJobs = foto && Array.isArray(foto.colaJobs) ? foto.colaJobs : null;
  if (fotoJobs) {
    const clave = function (j) {
      return [(j && j.label) || "", (j && j.bookId) || "", (j && j.btnId) || ""].join("|");
    };
    const escrita = fotoJobs.map(clave).sort();
    const releida = jobs.map(clave).sort();
    if (JSON.stringify(escrita) !== JSON.stringify(releida)) {
      // La foto escrita no es la releída: o la carpeta (OneDrive/
      // Drive sincronizando) aún refleja el ciclo anterior, o la
      // cola cambió durante el guardado. Libros ✓, cola un ciclo
      // por detrás: ámbar, no rojo.
      return { ok: false, librosOk: true, colaOk: false, colaDesfasada: true,
        motivo: "libros verificados; la cola va un ciclo por detrás y se guarda en el siguiente minuto" };
    }
  }
  return { ok: true, librosOk: true, colaOk: true, colaDesfasada: false, motivo: "" };
}
// Lista de carpetas de copia en orden de escritura: principal del
// disco primero, segunda y extras después (disco, OneDrive o Drive,
// las que David añada). Migración sin pérdida: principal y segunda
// actuales entran solas tal cual.
export function listaCarpetasCopia(e) {
  const d = e || {};
  const lista = [];
  const principal = d.principal || {};
  lista.push({
    id: "principal", rol: "principal",
    etiqueta: principal.nombre ? "💾 Disco (principal): " + principal.nombre : "💾 Disco (principal): sin carpeta elegida",
    nombre: principal.nombre || "", disponible: !!principal.nombre && principal.permiso === "granted",
    motivo: !principal.nombre ? "sin carpeta elegida" : (principal.permiso !== "granted" ? "pendiente de permiso" : ""),
    hora: principal.hora || "", error: principal.error || "",
  });
  const segunda = d.segunda || {};
  if (segunda.nombre) {
    lista.push({
      id: "segunda", rol: "segunda",
      etiqueta: "☁☁ Segunda carpeta: " + segunda.nombre,
      nombre: segunda.nombre, disponible: segunda.permiso === "granted",
      motivo: segunda.permiso !== "granted" ? "pendiente de permiso" : "",
      hora: segunda.hora || "", error: segunda.error || "",
    });
  }
  (Array.isArray(d.extras) ? d.extras : []).forEach(function (x) {
    if (!x || !x.id) return;
    lista.push({
      id: x.id, rol: "extra",
      etiqueta: "📁 Carpeta de copia: " + (x.etiqueta || x.nombre || "sin nombre"),
      nombre: x.nombre || "", disponible: x.permiso === "granted",
      motivo: x.permiso !== "granted" ? "pendiente de permiso" : "",
      hora: x.hora || "", error: x.error || "",
    });
  });
  return lista;
}
// Quitar una carpeta de la lista SOLO deja de escribir ahí: no borra
// ni toca su contenido (queda como copia congelada, por si acaso).
export function quitarCarpetaCopia(lista, id) {
  return (Array.isArray(lista) ? lista : []).filter(function (c) { return c && c.id !== id; });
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
// V513: resumen legible de una recarga desde la carpeta: qué libros
// entraron nuevos y cuáles se actualizaron desde el disco. Lo que solo
// estaba en memoria y era más nuevo se conserva (fusionarLibros).
export function resumenRecargaCarpeta(antes, despues, idsDeDisco) {
  const antesPorId = new Map((Array.isArray(antes) ? antes : []).filter(b => b && b.id).map(b => [b.id, b]));
  const lista = Array.isArray(despues) ? despues : [];
  const deDisco = new Set(Array.isArray(idsDeDisco) ? idsDeDisco : []);
  const titulo = b => (b && b.titulo) || "Sin título";
  return {
    total: lista.length,
    nuevos: lista.filter(b => b && b.id && !antesPorId.has(b.id)).map(titulo),
    actualizados: lista.filter(b => b && b.id && antesPorId.has(b.id) && deDisco.has(b.id)).map(titulo),
  };
}

// ===== V512: perfiles aislados y revisión al arrancar sin falsos avisos =====
// David creó un perfil nuevo («que no debería haber nada») y le salió
// «Revisión al arrancar» con «El susurro del espejo» y «Nueva novela»:
// «Tiene 1 capítulos en la lista, pero se han pedido 30». Causa doble:
// (1) loadStore sembraba esos dos libros por defecto en CUALQUIER
// perfil sin libros guardados, también en uno recién creado vacío
// (esPerfilVacio existía pero no se usaba en ningún sitio), y
// (2) el diagnóstico trataba como error un libro en curso (1 capítulo
// en la lista de 30 pedidos), que es lo normal al empezar. Además,
// «Ahora no» no se recordaba y el aviso volvía en cada arranque.
// Dueño de un libro: el perfil que lo creó. Los libros sin dueño (los
// anteriores a los perfiles) son del id «Ares Iriarte», que se conserva
// a propósito desde V502 para no huérfanos libros ni copias.
export const PERFIL_DUENO_LEGADO = "Ares Iriarte";
// V523 (fallo real de David, 2026-12-12): el banner de rescate salía
// «todo el rato» y pulsar «Ir a mi perfil con mis libros» no cargaba
// los libros. El perfil histórico se renombró a «Iris Alcázar» en
// V502 conservando el id «Ares Iriarte», pero algunos libros quedaron
// con dueño «Iris Alcázar» (el nombre visible) y otros con el id: son
// el mismo perfil y deben contar como uno solo, o el botón abre un
// perfil y la carpeta filtra por el otro, en bucle.
export function normalizarIdPerfil(id) {
  return id === "Iris Alcázar" ? PERFIL_DUENO_LEGADO : (id || "Principal");
}
export function duenoLibro(libro) {
  return normalizarIdPerfil((libro && libro.perfil) || PERFIL_DUENO_LEGADO);
}
export function librosDelPerfil(libros, perfil) {
  const yo = normalizarIdPerfil(perfil || "Principal");
  return (Array.isArray(libros) ? libros : []).filter(function (b) { return b && duenoLibro(b) === yo; });
}
// Perfiles creados con «Crear vacío» (id np_…): empiezan sin libros,
// sin cola y sin avisos de otros perfiles. Los perfiles antiguos con
// nombre siguen viendo lo suyo (sus libros llevan su id de dueño).
// V524 (David, 2026-12-12): «dejame un solo perfil, yo me apaño,
// pero quiero todos los libros que se hayan guardado, que revise cual
// es la mejor version, mas terminada y los junte todos, no quiero que
// se borren». Se juntan los libros de TODOS los perfiles en una sola
// lista: si el mismo libro (mismo título) está guardado en varios
// perfiles, se enseña la versión más terminada (más capítulos con
// texto, más palabras, revisión hecha, más reciente) y las demás
// quedan en la carpeta tal cual, sin borrarse ni tocarse: solo no se
// enseñan duplicadas. Nada se elimina en la fusión.
export function claveTituloLibro(titulo) {
  return String(titulo || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
export function puntuacionVersionLibro(libro) {
  const c = contenidoLibro(libro);
  const revisado = (libro && (libro.revisionFirma ||
    (libro.pipelineJob && libro.pipelineJob.status === "completed"))) ? 1 : 0;
  const escenas = libro && Array.isArray(libro.escenas) ? libro.escenas.length : 0;
  return [c.conTexto, c.palabras, revisado, escenas,
    Number(libro && libro.actualizado) || 0];
}
export function esMejorVersionLibro(a, b) {
  const pa = puntuacionVersionLibro(a), pb = puntuacionVersionLibro(b);
  for (let i = 0; i < pa.length; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i];
  }
  return false;
}
export function fusionarTodosLosPerfiles(libros) {
  const lista = (Array.isArray(libros) ? libros : []).filter(Boolean);
  const porTitulo = new Map();
  const sinTitulo = [];
  lista.forEach(function (b) {
    const clave = claveTituloLibro(b.titulo);
    if (!clave) { sinTitulo.push(b); return; }
    if (!porTitulo.has(clave)) porTitulo.set(clave, []);
    porTitulo.get(clave).push(b);
  });
  const elegidos = [], duplicados = [];
  porTitulo.forEach(function (versiones) {
    let mejor = versiones[0];
    versiones.forEach(function (b) { if (esMejorVersionLibro(b, mejor)) mejor = b; });
    elegidos.push(mejor);
    if (versiones.length > 1) {
      duplicados.push({
        titulo: mejor.titulo || "",
        elegidoId: mejor.id || "",
        elegidoPerfil: duenoLibro(mejor),
        palabras: contenidoLibro(mejor).palabras,
        descartados: versiones.filter(function (b) { return b !== mejor; })
          .map(function (b) {
            return { id: b.id || "", perfil: duenoLibro(b),
              palabras: contenidoLibro(b).palabras };
          }),
      });
    }
  });
  return {
    libros: elegidos.concat(sinTitulo),
    duplicados: duplicados,
    totalGuardados: lista.length,
    perfiles: resumenLibrosPorPerfil(lista).map(function (r) { return r.perfil; }),
  };
}
export function esPerfilNuevoVacio(perfil) {
  return typeof perfil === "string" && perfil.indexOf("np_") === 0;
}
// Solo el perfil histórico siembra los libros de ejemplo la primera
// vez. Un perfil nuevo (o cualquier otro) sin libros empieza vacío.
export function debeSembrarLibrosEjemplo(perfil) {
  return !perfil || perfil === "Principal" || perfil === PERFIL_DUENO_LEGADO;
}
// Archivos de estado en la carpeta compartida: cada perfil tiene los
// suyos para no pisarse el índice ni la cola/configuración. El perfil
// histórico conserva los nombres de siempre (_indice.json,
// _estado.json) para no huérfanos nada de David.
export function nombreArchivoPerfil(base, perfil) {
  // V516: «Principal» ya NO comparte _indice.json/_estado.json con el
  // perfil histórico. Compartirlos hacía que un arranque en el perfil
  // vacío (los 2 libros de ejemplo) sobrescribiera cada minuto el
  // índice y el estado del perfil con los libros de verdad. Solo el
  // perfil histórico conserva los nombres de siempre.
  if (!perfil || perfil === PERFIL_DUENO_LEGADO) return base;
  return base.replace(/\.json$/, "") + "_" + String(perfil).replace(/[^A-Za-z0-9_-]/g, "_") + ".json";
}
// Clave del historial de copias: la histórica no se renombra (las
// copias de David viven ahí); cada perfil nuevo tiene la suya, así
// ningún perfil ve ni restaura las copias de otro.
export function claveCopiasPerfil(perfil) {
  // V516: igual que los archivos de la carpeta, «Principal» tiene su
  // propio historial y no comparte el del perfil histórico.
  if (!perfil || perfil === PERFIL_DUENO_LEGADO) return "nia_backups_v499";
  return "nia_backups_v499@" + perfil;
}
export function textoCapitulos(n) {
  return n + (n === 1 ? " capítulo" : " capítulos");
}
function capituloConContenido(c) {
  return !!(c && typeof c === "object" &&
    ((typeof c.texto === "string" && c.texto.trim()) || (typeof c.titulo === "string" && c.titulo.trim())));
}
// Diagnóstico de coherencia al arrancar (puro): solo inconsistencias
// reales. Un libro en curso (menos capítulos en la lista que los
// pedidos, escaleta más corta que el objetivo) NO es un error y no
// avisa. Cada aviso lleva clave + firma: si David pulsa «Ahora no» se
// recuerda esa firma y no se repite; si la situación cambia, la firma
// cambia y vuelve a avisar. fix = tipo de corrección automática o
// null si hay que revisarlo a mano (aviso explica qué hacer).
export function diagnosticarCoherencia(libros, perfil) {
  const out = [];
  librosDelPerfil(libros, perfil).forEach(function (b) {
    const capsEsLista = Array.isArray(b.capitulos);
    const caps = capsEsLista ? b.capitulos : [];
    const n = +b.numCaps || 0;
    const escenas = Array.isArray(b.escenas) ? b.escenas : [];
    const base = { libroId: b.id, titulo: b.titulo || "Sin título" };
    const push = function (tipo, texto, fix, aviso, firmaExtra) {
      out.push(Object.assign({}, base, {
        tipo: tipo, texto: texto, fix: fix || null, aviso: aviso || "",
        clave: b.id + ":" + tipo,
        firma: [caps.length, n, escenas.length, firmaExtra || ""].join("/"),
      }));
    };
    // Datos dañados: lista de capítulos que no es lista, entradas que
    // no son capítulos o número pedido inválido habiendo capítulos.
    const entradasDanadas = caps.filter(function (c) { return !c || typeof c !== "object"; }).length;
    if (!capsEsLista || entradasDanadas > 0 || (n < 1 && caps.length > 0)) {
      push("datos-danados",
        "Sus datos de capítulos están dañados (" +
          (!capsEsLista ? "la lista de capítulos no es una lista" :
            entradasDanadas > 0 ? entradasDanadas + " entrada(s) de capítulo no válidas" :
            "el número de capítulos pedidos no es válido") +
          "). Corrección: dejar la lista limpia y el número pedido en " +
          textoCapitulos(Math.max(1, caps.length)) + ", sin borrar texto.",
        "reparar-datos", "", entradasDanadas);
    }
    // Sobran capítulos CON contenido por encima de los pedidos: eso sí
    // no cuadra. Corrección: subir el número pedido, nunca borrar texto.
    if (n >= 1 && caps.length > n && caps.slice(n).some(capituloConContenido)) {
      push("sobran-con-texto",
        "Tiene " + textoCapitulos(caps.length) + " en la lista con contenido, pero se han pedido " + n +
          ". Corrección: subir el número pedido a " + caps.length + " (no se borra ningún texto).",
        "subir-numcaps", "", caps.slice(n).filter(capituloConContenido).length);
    }
    // Huecos en medio: capítulo vacío con capítulos escritos después.
    let ultimoEscrito = -1;
    caps.forEach(function (c, i) { if (c && typeof c.texto === "string" && c.texto.trim()) ultimoEscrito = i; });
    const huecos = [];
    for (let i = 0; i < ultimoEscrito; i++) {
      const c = caps[i];
      if (!c || typeof c.texto !== "string" || !c.texto.trim()) huecos.push(i + 1);
    }
    if (huecos.length) {
      push("hueco-en-medio",
        "El capítulo " + huecos.join(", ") + " está vacío y hay capítulos escritos después. " +
          "Eso suele ser una generación que falló a medias.",
        null, "Escríbelo o genéralo desde Capítulos; no se rellena solo para no inventar texto.",
        huecos.join(",") + "@" + ultimoEscrito);
    }
    // Capítulos duplicados: mismo texto largo repetido tal cual.
    const vistos = new Map(), duplicados = [];
    caps.forEach(function (c, i) {
      const t = c && typeof c.texto === "string" ? c.texto.trim().replace(/\s+/g, " ") : "";
      if (t.length < 200) return;
      if (vistos.has(t)) duplicados.push((vistos.get(t) + 1) + " y " + (i + 1));
      else vistos.set(t, i);
    });
    if (duplicados.length) {
      push("capitulos-duplicados",
        "Los capítulos " + duplicados.join("; ") + " tienen exactamente el mismo texto.",
        null, "Revisa cuál sobra y bórralo a mano; no se borra solo para no perder texto.",
        duplicados.join(";"));
    }
    // Escaleta más larga que el libro pedido: no cuadra. Más corta es
    // normal (se está planificando) y no avisa.
    if (n >= 1 && escenas.length > n) {
      push("escaleta-mas-larga",
        "La escaleta tiene " + escenas.length + " escenas y el libro pide " + textoCapitulos(n) +
          ". Corrección: subir el número pedido a " + escenas.length + " para que quepa la escaleta entera.",
        "subir-numcaps-escaleta", "");
    }
    if (b.pipelineJob && b.pipelineJob.status === "running") {
      push("revision-en-marcha",
        "La revisión automática quedó marcada como «en marcha» de una sesión anterior. " +
          "Corrección: dejarla en pausa para poder continuarla cuando quieras.",
        "pausar-revision", "", b.pipelineJob.stage || "");
    }
  });
  return out;
}
// Aplica la corrección automática de un aviso sobre el libro (mutación
// pura, sin DOM ni guardado: guardar es cosa de la app). Devuelve true
// si cambió algo. Nunca borra texto.
export function aplicarCorreccionCoherencia(libro, tipo) {
  if (!libro || !tipo) return false;
  if (tipo === "subir-numcaps") {
    const total = Array.isArray(libro.capitulos) ? libro.capitulos.length : 0;
    if (total > (+libro.numCaps || 0)) { libro.numCaps = total; return true; }
    return false;
  }
  if (tipo === "subir-numcaps-escaleta") {
    const total = Array.isArray(libro.escenas) ? libro.escenas.length : 0;
    if (total > (+libro.numCaps || 0)) { libro.numCaps = total; return true; }
    return false;
  }
  if (tipo === "reparar-datos") {
    let cambio = false;
    if (!Array.isArray(libro.capitulos)) { libro.capitulos = []; cambio = true; }
    libro.capitulos = libro.capitulos.map(function (c) {
      if (c && typeof c === "object") return c;
      cambio = true;
      return { titulo: "", texto: "", resumen: "", resumenLen: -1 };
    });
    if (!(+libro.numCaps >= 1)) { libro.numCaps = Math.max(1, libro.capitulos.length); cambio = true; }
    return cambio;
  }
  if (tipo === "pausar-revision") {
    if (libro.pipelineJob && libro.pipelineJob.status === "running") {
      libro.pipelineJob.status = "paused";
      return true;
    }
    return false;
  }
  return false;
}
// «Ahora no» recordado: ignorados = { clave: firma }. Un aviso se
// oculta solo si su firma sigue siendo la misma que cuando se ignoró.
export function filtrarAvisosIgnorados(avisos, ignorados) {
  const ig = ignorados && typeof ignorados === "object" ? ignorados : {};
  return (Array.isArray(avisos) ? avisos : []).filter(function (a) { return ig[a.clave] !== a.firma; });
}
export function registrarAvisosIgnorados(ignorados, avisos) {
  const ig = Object.assign({}, ignorados && typeof ignorados === "object" ? ignorados : {});
  (Array.isArray(avisos) ? avisos : []).forEach(function (a) { ig[a.clave] = a.firma; });
  return ig;
}

// ===== V516: rescate al arrancar (nunca 2 libros vacíos sin explicación) =====
// Fallo real de David (2026-12-11 19:52): reinicia y solo ve «Nueva
// novela 0/30 · 0 pal.» y «El susurro del espejo 0/30 · 0 pal.», con
// la carpeta NOVELAIA conectada y guardando cada minuto. Caminos que
// llevan ahí: (1) abre un perfil que no es el suyo (la PWA instalada
// y la pestaña del navegador no comparten almacenamiento, así que el
// perfil recordado y el permiso de carpeta de una no valen en la
// otra) y ese perfil siembra los 2 libros de ejemplo; (2) la carpeta
// sí se lee, pero sus libros reales son de otro perfil/dueño y la
// fusión de este perfil encuentra «sin libros nuevos»; el aviso de
// rescate de V512 era un banner de error cerrable, fácil de no ver o
// de que otro aviso lo pisara; (3) el permiso de carpeta pide
// reconcederse y la fusión nunca corre. Decisión pura de rescate:
// si el perfil activo no tiene ni una palabra y en la carpeta (o en
// otro perfil) hay libros con texto, hay que decirlo en grande y
// ofrecer ir a ese perfil de un clic. Y un perfil vacío jamás debe
// escribir su índice/estado encima del perfil con libros reales.
export function hayLibrosReales(libros) {
  return (Array.isArray(libros) ? libros : []).some(function (b) {
    return b && contenidoLibro(b).palabras > 0;
  });
}
// Solo se siembran los libros de ejemplo en un primer uso de verdad:
// si ya existe algún libro con texto en cualquier perfil o en la
// carpeta, sembrarlos solo tapa la lista de David con libros vacíos.
export function debeSembrarAhora(perfil, hayRealesEnAlgunSitio) {
  return debeSembrarLibrosEjemplo(perfil) && !hayRealesEnAlgunSitio;
}
export function resumenLibrosPorPerfil(libros) {
  const porPerfil = new Map();
  (Array.isArray(libros) ? libros : []).forEach(function (b) {
    if (!b) return;
    const dueno = duenoLibro(b);
    if (!porPerfil.has(dueno)) porPerfil.set(dueno, { perfil: dueno, libros: 0, palabras: 0, titulos: [] });
    const r = porPerfil.get(dueno);
    r.libros++;
    r.palabras += contenidoLibro(b).palabras;
    if (b.titulo) r.titulos.push(b.titulo);
  });
  return Array.from(porPerfil.values()).sort(function (a, b) { return b.palabras - a.palabras; });
}
// o: { perfilActivo, librosActivos, librosCarpeta (todos los de la
// carpeta, de cualquier perfil), permiso: "granted"|"prompt"|
// "sin-carpeta"|"desconocido" }
export function decisionRescateArranque(o) {
  const d = o || {};
  const activo = normalizarIdPerfil(d.perfilActivo || "Principal");
  const palabrasActivas = contenidoLibros(d.librosActivos || []).palabras;
  if (palabrasActivas > 0) return { mostrar: false, motivo: "perfil-con-texto" };
  const otros = resumenLibrosPorPerfil(d.librosCarpeta || [])
    .filter(function (r) { return r.perfil !== activo && r.palabras > 0; });
  if (otros.length) {
    return { mostrar: true, tipo: "otro-perfil", destino: otros[0], otros: otros,
             bloquearEscrituraDisco: true };
  }
  if (d.permiso === "prompt") {
    return { mostrar: true, tipo: "permiso", bloquearEscrituraDisco: true };
  }
  if (d.permiso === "sin-carpeta") {
    return { mostrar: true, tipo: "sin-carpeta", bloquearEscrituraDisco: false };
  }
  return { mostrar: false, motivo: "sin-libros-en-ningun-sitio" };
}

// ===== V520: lo primero, configurar el guardado (David, 2026-12-12) =====
// «Lo primero que tiene que hacer es configurar para guardar los
// datos, tengo muchos libros no los quiero perder.» Captura suya: en
// el perfil «Principal» solo se veía 1 libro y el aviso de los otros
// 31 libros con texto (1.441.297 palabras) del perfil «Iris Alcázar»
// en la carpeta NOVELAIA quedaba en una línea pequeña del menú, porque
// el rescate V516 solo saltaba si el perfil activo tenía CERO
// palabras. Decisión pura de arranque, antes de escribir nada:
// (1) si en la carpeta hay libros con texto de otro perfil que pesan
// más que todo lo visible aquí, decirlo en grande con botón de un
// clic para ir a ese perfil (sin bloquear el guardado de este perfil,
// que ya escribe en sus propios archivos); (2) si no hay carpeta de
// disco ni nube conectadas, pedir configurar el guardado primero;
// (3) si la carpeta está pendiente de permiso y no hay nube, pedir el
// clic de permiso. La firma permite «Seguir así» sin repetir el aviso
// hasta que la situación cambie (otros libros/palabras).
// o: { perfilActivo, librosActivos, librosCarpeta, permiso:
// "granted"|"prompt"|"sin-carpeta", nubeConectada: bool }
export function decisionGuardadoArranque(o) {
  const d = o || {};
  const activo = normalizarIdPerfil(d.perfilActivo || "Principal");
  const resumenActivo = contenidoLibros(d.librosActivos || []);
  const otros = resumenLibrosPorPerfil(d.librosCarpeta || [])
    .filter(function (r) { return r.perfil !== activo && r.palabras > 0; });
  const base = {
    perfilActivo: activo,
    activos: { libros: resumenActivo.libros, palabras: resumenActivo.palabras },
    otros: otros,
    nubeConectada: !!d.nubeConectada,
    discoConectado: d.permiso === "granted",
  };
  if (otros.length && otros[0].palabras > resumenActivo.palabras) {
    return Object.assign(base, {
      mostrar: true, tipo: "perfil-con-libros-ocultos", destino: otros[0],
      firma: "perfil|" + activo + "|" + otros[0].perfil + "|" +
        otros[0].libros + "|" + otros[0].palabras,
    });
  }
  if (d.permiso === "sin-carpeta" && !d.nubeConectada) {
    return Object.assign(base, {
      mostrar: true, tipo: "configurar-guardado",
      firma: "configurar|" + activo,
    });
  }
  if (d.permiso === "prompt" && !d.nubeConectada && resumenActivo.palabras > 0) {
    return Object.assign(base, {
      mostrar: true, tipo: "permiso-guardado",
      firma: "permiso|" + activo,
    });
  }
  return Object.assign(base, {
    mostrar: false,
    motivo: base.discoConectado || base.nubeConectada
      ? "guardado-configurado" : "sin-riesgo",
  });
}

// ===== V532: rescate por historial (arranque vacío otra vez) =====
// Fallo real de David (2026-12-12 10:15, captura): la app arrancó
// con 2 libros vacíos (0 palabras) y el único aviso era el rojo de
// V510 «ve a Manual → Copias y restaura esa copia (dos clics)», sin
// botón y sin bloquear el guardado: el historial de copias (en
// IndexedDB) no se consultaba al sembrar los libros de ejemplo ni
// al decidir el rescate, y ese aviso no marcaba rescate pendiente,
// así que el guardado de cada minuto podía pisar disco/nubes con el
// estado vacío. Decisión pura: si lo cargado tiene 0 palabras y la
// mejor copia del historial tiene texto, hay rescate bloqueante con
// botón «Recuperar mis N libros» y prohibido guardar el vacío encima
// de nada hasta recuperar o cargar la carpeta.
export function decisionRescateHistorial(o) {
  const d = o || {};
  const cargado = contenidoLibros(d.librosCargados || []);
  const copia = contenidoLibros(d.librosCopia || []);
  if (cargado.palabras > 0) return { mostrar: false, motivo: "cargado-con-texto" };
  if (!copia.palabras) return { mostrar: false, motivo: "copia-sin-texto" };
  return {
    mostrar: true, tipo: "historial", bloquearEscrituraDisco: true,
    copiaId: d.copiaId || null, copiaFecha: d.copiaFecha || "",
    copiaMotivo: d.copiaMotivo || "",
    libros: copia.libros, palabras: copia.palabras,
    cargados: cargado,
  };
}
// Mientras haya rescate pendiente (carpeta, permiso o historial), el
// estado vacío no se guarda encima del disco ni de las nubes: ni el
// guardado de cada minuto, ni Drive/OneDrive OAuth, ni los botones
// de copia. Solo se desbloquea al recuperar los libros o al cargar
// la carpeta con texto.
export function debeBloquearGuardadoPorRescate(rescate, librosCargados) {
  if (!rescate || !rescate.bloquearEscrituraDisco) return false;
  return contenidoLibros(librosCargados || []).palabras === 0;
}

// ===== V526: tokens guardados para siempre, entre versiones =====
// David (2026-12-12, captura «Tokens usados» de hoy): «esto estaría
// bien que se guardaran en versión para continuar, para ver cuánto
// gasto realmente con la app siempre». El historial vivía solo en el
// navegador, por perfil y con tope de 3.000 llamadas que borraba las
// antiguas. Ahora cada llamada lleva id y versión de la app, el
// historial se guarda también en la carpeta (_tokens.json, y por
// tanto en OneDrive y Drive con el espejo) y se fusiona sin duplicar
// al abrir: el gasto total continúa entre versiones y ordenadores.
export function claveLlamadaTokens(x) {
  if (!x) return "";
  if (x.id) return "id:" + x.id;
  return ["legado", x.f || "", x.h || "", x.p || "", x.m || "",
    x.e || 0, x.s || 0].join("|");
}
export function fusionarTokens(a, b) {
  const porClave = new Map();
  (Array.isArray(a) ? a : []).concat(Array.isArray(b) ? b : []).forEach(function (x) {
    if (!x) return;
    const clave = claveLlamadaTokens(x);
    if (!porClave.has(clave)) porClave.set(clave, x);
  });
  return Array.from(porClave.values()).sort(function (x, y) {
    return String(x.f || "").localeCompare(String(y.f || "")) ||
      String(x.h || "").localeCompare(String(y.h || ""));
  });
}
export function resumenTokens(lista) {
  const filas = Array.isArray(lista) ? lista : [];
  const total = { llamadas: filas.length, entrada: 0, salida: 0, total: 0,
    desde: "", hasta: "", porModelo: {}, porVersion: {}, porDia: {} };
  filas.forEach(function (x) {
    const e = Number(x.e) || 0, s = Number(x.s) || 0;
    total.entrada += e; total.salida += s; total.total += e + s;
    if (x.f && (!total.desde || x.f < total.desde)) total.desde = x.f;
    if (x.f && x.f > total.hasta) total.hasta = x.f;
    const modelo = (x.p || "?") + " · " + (x.m || "?");
    const pm = total.porModelo[modelo] || (total.porModelo[modelo] = { llamadas: 0, entrada: 0, salida: 0, total: 0 });
    pm.llamadas++; pm.entrada += e; pm.salida += s; pm.total += e + s;
    const version = x.v || "antes de V526";
    const pv = total.porVersion[version] || (total.porVersion[version] = { llamadas: 0, entrada: 0, salida: 0, total: 0 });
    pv.llamadas++; pv.entrada += e; pv.salida += s; pv.total += e + s;
    if (x.f) {
      const pd = total.porDia[x.f] || (total.porDia[x.f] = { llamadas: 0, entrada: 0, salida: 0, total: 0 });
      pd.llamadas++; pd.entrada += e; pd.salida += s; pd.total += e + s;
    }
  });
  return total;
}
