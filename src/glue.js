// src/glue.js — V538 (solo navegador, lo inyecta build.mjs en index.html)
// Une los módulos puros (humanizador, backup, storage) con la app:
// botones, paneles, copias antes de borrar y verificación de arranque.
// No se importa en Node: usa $, esc, CUR_BOOK, DB_BOOKS, saveStore,
// renderMsPage, renderAll, pasadaEstilo, bloqueoIncompletos, idbSet/idbGet.

// V500: la clave NO se renombra a v500 a propósito: las copias de la
// V499 viven bajo esta clave y renombrarla las dejaría huérfanas.
// La versión de cada copia va dentro del snapshot (BACKUP_VERSION).
// V512: cada perfil nuevo tiene su propio historial de copias; el
// perfil histórico conserva la clave de siempre (claveCopiasPerfil).
const NIA_BACKUP_LS_KEY = claveCopiasPerfil(typeof window !== "undefined" ? window.NIA_PERFIL : "");
const niaGuardarDebounced = debounce(function () { try { saveStore(); } catch (e) { showBannerError(quotaErrorMessage(e, "guardar")); } }, 400);

// ---------- Puntuación / Humanizador (Trabajo 1) ----------
function niaTextoLibro() {
  if (!CUR_BOOK) return "";
  return (CUR_BOOK.capitulos || []).map(function (c) { return c && c.texto ? c.texto : ""; }).join("\n\n");
}
function niaNombresProtegidos() {
  if (!CUR_BOOK || !CUR_BOOK.bible) return [];
  const out = [];
  (CUR_BOOK.bible.personajes || []).forEach(function (p) { if (p && p.nombre) out.push(p.nombre); });
  if (CUR_BOOK.titulo) out.push(CUR_BOOK.titulo);
  return out;
}
function niaRenderScore(antesTxt, despuesTxt) {
  const panel = $("#niaScorePanel"); if (!panel) return;
  const empty = $("#niaScoreEmpty"), content = $("#niaScoreContent");
  const antes = computeIaScore(antesTxt || "");
  const despues = computeIaScore(despuesTxt == null ? antesTxt : despuesTxt);
  if (!antes.scorable) {
    if (empty) { empty.style.display = ""; empty.textContent = "No se puede puntuar este texto: no contiene texto calificado. " + qualifiedLabel(antes.info) + ". Solo puntúan las frases en prosa de 10 o más palabras."; }
    if (content) content.style.display = "none";
    return;
  }
  if (empty) empty.style.display = "none";
  if (content) content.style.display = "";
  const set = function (id, v) { const el = $(id); if (el) el.textContent = v; };
  set("#niaScoreBefore", formatIa(antes.ia));
  set("#niaScoreBeforeHum", antes.humano + "%");
  set("#niaScoreAfter", formatIa(despues.ia));
  set("#niaScoreAfterHum", despues.humano + "%");
  set("#niaQualified", qualifiedLabel(despues.info) + ".");
  const ast = $("#niaAsterisk"); if (ast) ast.style.display = (iaHasAsterisk(antes.ia) || iaHasAsterisk(despues.ia)) ? "" : "none";
  // Barra por frases (estilo Turnitin): un segmento por frase.
  const bar = $("#niaSentenceBar");
  if (bar) {
    const frases = sentenceScores(despuesTxt == null ? antesTxt : despuesTxt);
    bar.innerHTML = "";
    frases.forEach(function (f, i) {
      const seg = document.createElement("span");
      const intensidad = f.markers === 0 ? 0.08 : Math.min(1, 0.25 + f.density * 4);
      seg.style.cssText = "flex:1;min-width:2px;height:14px;border-radius:2px;background:rgba(29,94,255," + intensidad.toFixed(2) + ");";
      seg.title = "Frase " + (i + 1) + " (" + f.words + " palabras, " + f.markers + " marcador(es)): " + f.text.slice(0, 120);
      seg.onclick = function () {
        const info = $("#niaSentenceInfo"); if (info) info.textContent = "Frase " + (i + 1) + ": «" + f.text + "»";
        try { const ta = $("#msTextArea"); if (ta && ta.value.indexOf(f.text.slice(0, 40)) >= 0) { ta.focus(); ta.setSelectionRange(ta.value.indexOf(f.text.slice(0, 40)), ta.value.indexOf(f.text.slice(0, 40)) + f.text.length); } } catch (e) {}
      };
      bar.appendChild(seg);
    });
  }
}
async function niaHumanizarLibroLocal() {
  if (!CUR_BOOK) return null;
  const libro = CUR_BOOK;
  niaCrearCopia("Antes de humanizar en local");
  const nombres = niaNombresProtegidos();
  const antesTxt = niaTextoLibro();
  const log = [];
  let totalCambios = 0, totalPasadas = 0;
  // V531: poco a poco, capítulo a capítulo, guardando cada parte en
  // el ordenador antes de seguir y cediendo el hilo entre capítulos.
  const claves = (libro.capitulos || [])
    .map(function (cap, i) { return cap && cap.texto && cap.texto.trim() ? "cap-" + (i + 1) : null; })
    .filter(Boolean);
  const resultado = await ejecutarPorPartes(claves, {
    tipo: "humanizar",
    etiqueta: "Humanizar «" + (libro.titulo || "libro") + "»",
    ceder: niaCederFrame,
    alProgreso: function (texto) { mostrarEnBarra(texto); },
    hacer: function (clave) {
      const i = Number(clave.slice(4)) - 1;
      const cap = (libro.capitulos || [])[i];
      if (!cap || !cap.texto || !cap.texto.trim()) return;
      const res = repeatUntilZero(cap.texto);
      // Nunca tocar nombres: si un nombre de la Biblia desaparece, se revierte el capítulo.
      if (!nombresProtegidosOk(cap.texto, res.text, nombres)) { log.push("Cap. " + (i + 1) + ": revertido (un nombre de la Biblia habría cambiado)."); return; }
      cap.texto = res.text; cap.resumenLen = -1;
      totalCambios += res.changesTotal; totalPasadas += res.passes;
      log.push("Cap. " + (i + 1) + ": " + res.changesTotal + " cambio(s) en " + res.passes + " pasada(s) interna(s) · marcadores " + totalMarkers(cap.texto) + " · IA " + formatIa(res.after.ia));
    },
    guardar: async function (estado) {
      libro.trabajoPartesHumanizar = estado;
      saveStore();
      try { scheduleDiskSave([libro.id]); } catch (e) {}
      try { if (typeof niaDiscoGuardar === "function") await niaDiscoGuardar({}); } catch (e) {}
    },
  });
  if (!resultado.ok) {
    mostrarEnBarra("⚠ Humanizar parado en la parte " + (resultado.estado.hechas.length + 1) +
      " de " + resultado.estado.total + ": lo ya hecho quedó guardado en tu ordenador y se continúa desde ahí.");
  }
  saveStore(); renderMsPage();
  const despuesTxt = niaTextoLibro();
  niaRenderScore(antesTxt, despuesTxt);
  const logEl = $("#niaHumanizeLog");
  if (logEl) logEl.innerHTML = "<div style=\"font-weight:700\">✓ Humanizado en local: " + totalCambios + " cambio(s) en total.</div>" + log.map(function (x) { return "<div style=\"margin-top:3px\">• " + esc(x) + "</div>"; }).join("");
  return { antesTxt: antesTxt, despuesTxt: despuesTxt, log: log };
}
async function niaPasadaEstiloConHumanizador() {
  const antesTxt = niaTextoLibro();
  niaRenderScore(antesTxt, antesTxt);
  await pasadaEstilo(); // pasada con IA (LM Studio), como antes
  const res = await niaHumanizarLibroLocal(); // y remate local hasta 2%, por partes
  if (res) niaRenderScore(res.antesTxt, res.despuesTxt);
}
// V522: puente entre Iris Alcázar y el Humanizador completo incrustado
// al final de Escribir (humanizador.html, tal cual, con cambio de
// nombres). Cargar capítulo/libro en su cuadro de texto y aplicar su
// resultado de vuelta, siempre con copia de seguridad antes y sin
// aplicar nada si el reparto por capítulos no cuadra.
let NIA_HUM_ORIGEN = null;
function niaHumDoc() {
  const frame = document.getElementById("niaHumanizadorFrame");
  try { return frame && frame.contentDocument ? frame.contentDocument : null; }
  catch (e) { return null; }
}
function niaHumEstado(msg) {
  const el = document.getElementById("niaHumanizadorStatus");
  if (el) el.textContent = msg;
}
function niaHumPalabras(texto) {
  const t = String(texto || "").trim();
  return t ? t.split(/\s+/).length : 0;
}
function niaHumCargar(texto, origen, descripcion) {
  const doc = niaHumDoc();
  const entrada = doc && doc.getElementById("input");
  if (!entrada) {
    niaHumEstado("⚠ El Humanizador aún se está cargando; espera un segundo y vuelve a pulsar.");
    return false;
  }
  entrada.value = texto;
  entrada.dispatchEvent(new Event("input", { bubbles: true }));
  const salida = doc.getElementById("output");
  if (salida) { salida.value = ""; salida.dispatchEvent(new Event("input", { bubbles: true })); }
  const detectar = doc.getElementById("btn-detect-names");
  if (detectar) detectar.click();
  NIA_HUM_ORIGEN = origen;
  niaHumEstado("✓ " + descripcion + " (" + niaHumPalabras(texto).toLocaleString("es-ES") +
    " palabras) cargado en el Humanizador. Humaniza o cambia los nombres abajo y luego aplica el resultado con los botones de arriba.");
  const frame = document.getElementById("niaHumanizadorFrame");
  if (frame) frame.scrollIntoView({ behavior: "smooth", block: "start" });
  return true;
}
function niaHumResultado() {
  const doc = niaHumDoc();
  const salida = doc && doc.getElementById("output");
  return salida ? salida.value : "";
}
function niaHumCapituloActual() {
  const sel = document.getElementById("msChapterSel");
  const idx = sel ? (Number(sel.value) || 1) - 1 : 0;
  return Math.max(0, Math.min(idx, ((CUR_BOOK && CUR_BOOK.capitulos) || []).length - 1));
}
if (typeof document !== "undefined") {
  const bCargarCap = document.getElementById("btnHumCargarCapitulo");
  if (bCargarCap) bCargarCap.onclick = function () {
    if (!CUR_BOOK) return;
    const idx = niaHumCapituloActual();
    const cap = (CUR_BOOK.capitulos || [])[idx] || {};
    niaHumCargar(cap.texto || "",
      { tipo: "capitulo", bookId: CUR_BOOK.id, capIdx: idx },
      "Capítulo " + (idx + 1) + (cap.titulo ? " «" + cap.titulo + "»" : "") + " de «" + (CUR_BOOK.titulo || "Sin título") + "»");
  };
  const bCargarLibro = document.getElementById("btnHumCargarLibro");
  if (bCargarLibro) bCargarLibro.onclick = function () {
    if (!CUR_BOOK) return;
    niaHumCargar(unirLibroParaHumanizar(CUR_BOOK.capitulos || []),
      { tipo: "libro", bookId: CUR_BOOK.id, totalCapitulos: (CUR_BOOK.capitulos || []).length },
      "Libro completo «" + (CUR_BOOK.titulo || "Sin título") + "» (" +
        (CUR_BOOK.capitulos || []).length + " capítulos, con cabecera por capítulo)");
  };
  const bAplicarCap = document.getElementById("btnHumAplicarCapitulo");
  if (bAplicarCap) bAplicarCap.onclick = function () {
    if (!CUR_BOOK) return;
    const resultado = niaHumResultado();
    if (!resultado.trim()) {
      niaHumEstado("⚠ Todavía no hay resultado en el Humanizador: carga el capítulo, pulsa «Humanizar» abajo y luego aplica.");
      return;
    }
    const idx = NIA_HUM_ORIGEN && NIA_HUM_ORIGEN.tipo === "capitulo" &&
      NIA_HUM_ORIGEN.bookId === CUR_BOOK.id ? NIA_HUM_ORIGEN.capIdx : niaHumCapituloActual();
    const cap = (CUR_BOOK.capitulos || [])[idx];
    if (!cap) return;
    const antes = niaHumPalabras(cap.texto), despues = niaHumPalabras(resultado);
    if (!confirm("Aplicar el resultado del Humanizador al capítulo " + (idx + 1) +
        " de «" + (CUR_BOOK.titulo || "Sin título") + "»?\n\nPalabras: " +
        antes.toLocaleString("es-ES") + " → " + despues.toLocaleString("es-ES") +
        ".\nSe hace copia de seguridad del libro antes de aplicar.")) return;
    niaCrearCopia("Antes de aplicar el Humanizador al capítulo " + (idx + 1));
    cap.texto = resultado; cap.resumenLen = -1;
    saveStore(); renderMsPage();
    const msg = "✓ Resultado aplicado al capítulo " + (idx + 1) + ": " +
      antes.toLocaleString("es-ES") + " → " + despues.toLocaleString("es-ES") +
      " palabras. Copia previa guardada; el guardado en disco/nube sigue su ritmo de cada minuto.";
    niaHumEstado(msg); mostrarEnBarra(msg);
  };
  const bAplicarLibro = document.getElementById("btnHumAplicarLibro");
  if (bAplicarLibro) bAplicarLibro.onclick = function () {
    if (!CUR_BOOK) return;
    const resultado = niaHumResultado();
    if (!resultado.trim()) {
      niaHumEstado("⚠ Todavía no hay resultado en el Humanizador: carga el libro completo, pulsa «Humanizar» abajo y luego aplica.");
      return;
    }
    const total = (CUR_BOOK.capitulos || []).length;
    const reparto = partirLibroHumanizado(resultado, total);
    if (!reparto.ok) {
      niaHumEstado("⚠ No se ha aplicado nada: el resultado no trae las " + total +
        " cabeceras «# Capítulo N» en orden (encontradas: " + reparto.encontradas +
        "). Carga el libro completo con el botón de arriba, humaniza sin borrar las cabeceras y vuelve a aplicar.");
      return;
    }
    const antes = niaHumPalabras(niaTextoLibro());
    const despues = reparto.capitulos.reduce(function (s, t) { return s + niaHumPalabras(t); }, 0);
    if (!confirm("Aplicar el resultado del Humanizador a TODO el libro «" +
        (CUR_BOOK.titulo || "Sin título") + "» (" + total + " capítulos)?\n\nPalabras: " +
        antes.toLocaleString("es-ES") + " → " + despues.toLocaleString("es-ES") +
        ".\nSe hace copia de seguridad del libro antes de aplicar.")) return;
    niaCrearCopia("Antes de aplicar el Humanizador a todo el libro");
    reparto.capitulos.forEach(function (texto, i) {
      CUR_BOOK.capitulos[i].texto = texto;
      CUR_BOOK.capitulos[i].resumenLen = -1;
    });
    saveStore(); renderMsPage();
    const msg = "✓ Resultado aplicado a todo el libro (" + total + " capítulos): " +
      antes.toLocaleString("es-ES") + " → " + despues.toLocaleString("es-ES") +
      " palabras. Copia previa guardada; el guardado en disco/nube sigue su ritmo de cada minuto.";
    niaHumEstado(msg); mostrarEnBarra(msg);
  };
}
// ---------- Copias de seguridad (Trabajo 2; V510: disco manda) ----------
// V510: el historial de copias (10) vive en IndexedDB y, sobre todo, el
// trabajo se guarda en disco (NOVELAIA) y en Drive cada minuto. En
// localStorage solo queda una caché mínima (1 copia si el disco guarda,
// 3 si no): 10 copias completas con carátulas llenaban su cuota (~5 MB)
// y saltaba «Sin espacio en el navegador». Si esa caché falla por cuota
// pero el disco guarda, no se alarma a David: se poda y se reintenta.
let niaBackupsCache = null; // historial completo en memoria (IndexedDB)
let niaBackupsIdbOk = null; // null = aún no se sabe
function niaDiscoOk() {
  try { return typeof DIR_HANDLE !== "undefined" && !!DIR_HANDLE && !FILE_PENDING; }
  catch (e) { return false; } // DIR_HANDLE aún no declarado en el arranque
}
function niaUsoNavegador() {
  const entradas = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      entradas.push({ key: k, value: localStorage.getItem(k) || "" });
    }
  } catch (e) {}
  return usoNavegadorDesdeEntradas(entradas);
}
function niaPintarUsoNavegador() {
  const el = document.getElementById("niaUsoNavegador");
  if (!el) return;
  const copias = niaBackupsCache || [];
  el.textContent = resumenUsoTexto(niaUsoNavegador(),
    pesoCaratulas((typeof DB_BOOKS !== "undefined" && DB_BOOKS && DB_BOOKS.libros) || [], copias)) +
    " El navegador es solo caché: el guardado de verdad va a la carpeta del disco y a Drive, cada minuto si algo cambió.";
}
function niaBackupsLoadSync() {
  if (niaBackupsCache) return niaBackupsCache.slice();
  try { const raw = localStorage.getItem(NIA_BACKUP_LS_KEY); const arr = raw ? JSON.parse(raw) : []; niaBackupsCache = Array.isArray(arr) ? arr : []; }
  catch (e) { niaBackupsCache = []; }
  return niaBackupsCache.slice();
}
// Poda la caché de copias en localStorage a las N últimas (o a ninguna
// si ni una cabe). Nunca toca IndexedDB ni el disco.
function niaPodarCopiasNavegadorLS(max) {
  const list = niaBackupsLoadSync();
  const quedan = max > 0 ? list.slice(-max) : [];
  try { localStorage.setItem(NIA_BACKUP_LS_KEY, JSON.stringify(quedan)); return { ok: true, quedan: quedan.length }; }
  catch (e) {
    try { localStorage.removeItem(NIA_BACKUP_LS_KEY); return { ok: true, quedan: 0 }; }
    catch (e2) { return { ok: false, quedan: list.length, error: e2 }; }
  }
}
function niaBackupsSaveSync(list) {
  const historial = pruneSnapshots(Array.isArray(list) ? list : [], BACKUP_MAX).keep;
  niaBackupsCache = historial;
  // Historial completo a IndexedDB (cuota mucho mayor), sin bloquear.
  try {
    Promise.resolve(idbSet(NIA_BACKUP_LS_KEY, historial)).then(
      function () { niaBackupsIdbOk = true; },
      function () { niaBackupsIdbOk = false; });
  } catch (e) { niaBackupsIdbOk = false; }
  // Caché mínima en localStorage, con poda y reintento ante cuota.
  // V528: si la copia no cabe ni de lejos en localStorage (~5 MB;
  // la de David ronda 80 MB con carátulas), ni se intenta:
  // serializarla entera para que falle por cuota congelaba la
  // pestaña al pulsar los botones de copia. El historial completo
  // ya va a IndexedDB y el guardado de verdad, a disco/nubes.
  let max = maxCopiasNavegador(niaDiscoOk());
  const bytesCache = historial.slice(-Math.max(1, max))
    .reduce(function (s, x) { return s + (Number(x && x.bytes) || 0); }, 0);
  if (bytesCache > 4 * 1024 * 1024) max = 0;
  const res = guardarConPodaYReintento(
    function () { localStorage.setItem(NIA_BACKUP_LS_KEY, JSON.stringify(max > 0 ? historial.slice(-max) : [])); },
    function () { max = max > 1 ? 1 : 0; }
  );
  niaPintarUsoNavegador();
  if (!res.ok && !niaDiscoOk() && niaBackupsIdbOk === false) {
    // Solo se alarma si no hay ni disco ni IndexedDB donde guardar.
    showBannerError(quotaErrorMessage(res.error, "guardar la copia de seguridad", {
      uso: niaUsoNavegador(),
      caratulas: pesoCaratulas((typeof DB_BOOKS !== "undefined" && DB_BOOKS && DB_BOOKS.libros) || [], historial),
      discoOk: false,
    }));
  }
  return { ok: res.ok || niaDiscoOk(), podado: res.podado, error: res.error };
}
// Migración V510 al arrancar: fusiona lo que hubiera en localStorage
// (hasta 10 copias) con IndexedDB, guarda el historial completo en
// IndexedDB y SOLO DESPUÉS poda la caché de localStorage. Si se cierra
// a mitad, lo antiguo sigue donde estaba: no se pierde ninguna copia.
async function niaBackupsMigrarIdb() {
  // V532: esperar a que los libros estén cargados (loadStore) antes
  // de decidir el rescate: si no, se compararía contra una lista
  // aún vacía y saltaría un rescate falso en cada arranque.
  for (let i = 0; i < 40 && typeof window !== "undefined" &&
       !window.NIA_LIBROS_CARGADOS; i++) {
    await new Promise(function (r) { setTimeout(r, 250); });
  }
  const deLs = niaBackupsLoadSync();
  let deIdb = [];
  try { const v = await idbGet(NIA_BACKUP_LS_KEY); if (Array.isArray(v)) deIdb = v; niaBackupsIdbOk = true; }
  catch (e) { niaBackupsIdbOk = false; }
  const porId = new Map();
  deIdb.concat(deLs).forEach(function (s) { if (s && s.id) porId.set(s.id, s); });
  const historial = pruneSnapshots(Array.from(porId.values()), BACKUP_MAX).keep;
  niaBackupsCache = historial;
  if (niaBackupsIdbOk) {
    try { await idbSet(NIA_BACKUP_LS_KEY, historial); }
    catch (e) { niaBackupsIdbOk = false; }
  }
  if (niaBackupsIdbOk || niaDiscoOk()) niaPodarCopiasNavegadorLS(maxCopiasNavegador(niaDiscoOk()));
  niaRenderBackups();
  niaPintarUsoNavegador();
  // V532 (fallo real 2026-12-12 10:15): arranque con 2 libros
  // vacíos y la copia buena en el historial. Antes esto era solo un
  // aviso rojo «ve a Manual y restaura (dos clics)», sin botón y sin
  // bloquear el guardado. Ahora: si lo cargado tiene 0 palabras y la
  // mejor copia tiene texto, rescate bloqueante con botón
  // «Recuperar mis N libros» y prohibido guardar el vacío encima del
  // disco/nubes. Si la carpeta carga con texto, el rescate se
  // retira solo (niaOcultarRescate al fusionar).
  try {
    const buenas = historial.filter(function (x) { return validateSnapshot(x).ok; });
    const mejor = buenas.slice().sort(function (a, b) {
      return contenidoLibros(b.payload.libros).palabras -
        contenidoLibros(a.payload.libros).palabras;
    })[0];
    const cargados = (typeof DB_BOOKS !== "undefined" && DB_BOOKS && DB_BOOKS.libros) || [];
    const decision = mejor && decisionRescateHistorial({
      librosCargados: cargados, librosCopia: mejor.payload.libros,
      copiaId: mejor.id, copiaFecha: fechaLegible(mejor.fecha),
      copiaMotivo: mejor.motivo,
    });
    if (decision && decision.mostrar) {
      niaMostrarRescate(decision, {});
    } else if (mejor && tieneMasContenido(mejor.payload.libros, cargados) &&
        contenidoLibros(cargados).palabras > 0) {
      const cCopia = contenidoLibros(mejor.payload.libros);
      const cCargado = contenidoLibros(cargados);
      showBannerError("⚠ La copia del " + fechaLegible(mejor.fecha) + " (" + mejor.motivo + ") tiene más contenido (" +
        cCopia.libros + " libro(s), " + cCopia.palabras.toLocaleString("es-ES") + " palabras) que lo cargado ahora (" +
        cCargado.libros + " libro(s), " + cCargado.palabras.toLocaleString("es-ES") + " palabras). " +
        "Si falta trabajo, restaúrala en Manual → Copias de seguridad. No se ha borrado nada.");
    }
  } catch (e) {}
  return historial;
}
let niaUltimoTextoCopia = null; // { id, texto } de la última copia, para no reserializarla
function niaCrearCopia(motivo, opts) {
  opts = opts || {};
  if (!DB_BOOKS) return null;
  // V532: en rescate con 0 palabras no se crea copia del vacío: solo
  // ocuparía sitio en el historial y podría podar la copia buena.
  if (!opts.keepId && typeof window !== "undefined" &&
      debeBloquearGuardadoPorRescate(window.NIA_RESCATE_PENDIENTE, DB_BOOKS.libros)) {
    return null;
  }
  try {
    // V528: el payload se serializa UNA vez y ese texto se reutiliza
    // para la copia profunda, el crc, el tamaño, la descarga y el
    // correo. Antes eran tres serializaciones completas (~80 MB con
    // carátulas) más la descarga con sangría: la pestaña parecía
    // muerta al pulsar «Hacer copia ahora».
    const payloadJson = JSON.stringify({ libros: DB_BOOKS.libros, activo: DB_BOOKS.activo });
    const payload = JSON.parse(payloadJson);
    const snap = makeSnapshot(motivo, payload, {
      libro: CUR_BOOK && CUR_BOOK.titulo, libroId: CUR_BOOK && CUR_BOOK.id,
      payloadJson: payloadJson, crc32: crc32Text(payloadJson),
    });
    niaUltimoTextoCopia = { id: snap.id, texto: textoSnapshot(snap, payloadJson) };
    let list = niaBackupsLoadSync();
    list.push(snap);
    // V500: opts.keepId protege de la poda la copia que se va a
    // restaurar/importar (si es la más antigua, la poda la borraría).
    const pruned = pruneSnapshots(list, BACKUP_MAX, opts.keepId ? [opts.keepId] : (opts.keepIds || []));
    list = pruned.keep;
    niaBackupsSaveSync(list); // historial a IndexedDB; caché mínima en localStorage (V510)
    if (opts.descargar) {
      niaDescargarArchivoCopia("iris-alcazar-copia-" + snap.id + ".json",
        niaUltimoTextoCopia.texto, "application/json");
    }
    niaRenderBackups();
    if (!opts.silencioso) {
      const st = $("#niaBackupStatus");
      if (st) st.textContent = "✓ Última copia: " + fechaLegible(snap.fecha) + " · " + snap.motivo + " (" + niaBackupsLoadSync().length + " en el historial, máx. 10; en el navegador solo queda una caché mínima).";
    }
    return snap;
  } catch (e) {
    showBannerError("No se pudo hacer la copia de seguridad: " + String(e && e.message || e).slice(0, 140));
    return null;
  }
}
// ---------- V527/V528: copia en los tres sitios + por correo ----------
// David (2026-12-12): «cuando le dé a estos botones [«Hacer copia
// ahora» y «Exportar todo (.json)»], que haga copia en los tres
// sitios», la copia por correo a una dirección ya puesta y el
// compresor automático. V528 arregla su «algo falla, no reacciona»
// al pulsarlos: con ~77 MB en carátulas el trabajo era enorme,
// repetido y en silencio (el informe solo se pintaba al final, los
// errores async no se pintaban, y Gmail/compartir se abrían tras
// esperas largas y el navegador los bloqueaba). Ahora: reacción
// visible inmediata con el paso actual, errores siempre pintados,
// timeout por destino, sin reescribir destinos que ya están al día
// y correo en dos pasos (preparar+descargar, luego enlace real a
// Gmail / botón Compartir que nacen del clic de David).
// La copia de CORREO va sin carátulas (David: «en las copias por
// correo no me pongas las carátulas, ponlas en las carpetas locales
// o nubes»); disco, OneDrive, Drive e historial local siguen
// completos, con carátulas.
const NIA_CORREO_COPIA_KEY = "nIA_studio_v5:correoCopia";
const NIA_CORREO_CONFIRMADO_KEY = "nIA_studio_v5:correoCopiaConfirmado";
function niaCorreoConfirmadoGuardado() {
  try { return String(localStorage.getItem(NIA_CORREO_CONFIRMADO_KEY) || "").trim(); }
  catch (e) { return ""; }
}
function niaPintarConfirmacionCorreo() {
  const inp = document.getElementById("inpNiaCorreoCopia");
  const chk = document.getElementById("chkNiaCorreoConfirmado");
  const estado = document.getElementById("niaCorreoConfirmadoEstado");
  const res = estadoConfirmacionCorreo(inp && inp.value, niaCorreoConfirmadoGuardado());
  if (chk) chk.checked = res.confirmado;
  if (estado) estado.textContent = res.texto;
  return res;
}
const NIA_TIMEOUT_DESTINO_MS = 180000; // V529: incluye esperar a que acabe un guardado en curso
const NIA_ESPERA_EN_CURSO_MS = 90000; // V529: espera máxima a que un destino quede libre
let niaCopiaTresEnCurso = false;
let niaCorreoArchivoListo = null; // { file, correo, informe } para el botón Compartir
function niaCederFrame() {
  return new Promise(function (resolve) {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () { setTimeout(resolve, 0); });
    } else setTimeout(resolve, 0);
  });
}
// V531 (David: «que se guarde en el ordenador, no en la memoria del
// explorador»): los ajustes que aún vivían solo en el navegador
// (correo confirmado, historial de órdenes, Client ID de
// Drive/OneDrive, aviso ignorado, perfil) se guardan también en
// `_ajustes.json` dentro de las carpetas del ordenador, en el mismo
// guardado de cada minuto. Sin claves ni tokens. El navegador queda
// como caché temporal; al conectar la carpeta, sus ajustes mandan
// si son más recientes y se vuelcan a la caché.
let niaAjustesActualizado = 0;
let niaAjustesTimer = null;
function niaAjustesLocales() {
  const leer = function (k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const leerJson = function (k) { try { return JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (e) { return {}; } };
  return sanitizarAjustes({
    actualizado: niaAjustesActualizado,
    correoCopia: leer(NIA_CORREO_COPIA_KEY),
    correoConfirmado: leer(NIA_CORREO_CONFIRMADO_KEY),
    driveClientId: leerJson("nIA_studio_v5:drive").clientId || "",
    oneDriveClientId: leerJson("nIA_studio_v5:onedrive").clientId || "",
    guardadoIgnoradoFirma: leer("nIA_studio_v5:guardadoArranqueIgnorado"),
    perfilActivo: leer("nIA_perfil_activo") || (typeof window !== "undefined" ? window.NIA_PERFIL || "" : ""),
    ordenesHistorial: (function () {
      try { return JSON.parse(localStorage.getItem("nIA_studio_v5:ordenes_ia") || "[]") || []; }
      catch (e) { return []; }
    })(),
  });
}
function niaTextoAjustesCarpeta() {
  return payloadAjustes(niaAjustesLocales(), niaAjustesActualizado || Date.now());
}
// Aplica los ajustes leídos de la carpeta a la caché del navegador
// (fusionados, sin perder nada) y repinta lo que se ve.
function niaAplicarAjustesCarpeta(doc) {
  const deCarpeta = parseAjustes(doc);
  if (!deCarpeta) return null;
  const fusion = fusionarAjustes(niaAjustesLocales(), deCarpeta);
  niaAjustesActualizado = fusion.actualizado || Date.now();
  const poner = function (k, v) {
    try { if (v) localStorage.setItem(k, v); } catch (e) {}
  };
  poner(NIA_CORREO_COPIA_KEY, fusion.correoCopia);
  poner(NIA_CORREO_CONFIRMADO_KEY, fusion.correoConfirmado);
  poner("nIA_studio_v5:guardadoArranqueIgnorado", fusion.guardadoIgnoradoFirma);
  if (fusion.ordenesHistorial && fusion.ordenesHistorial.length) {
    try { localStorage.setItem("nIA_studio_v5:ordenes_ia", JSON.stringify(fusion.ordenesHistorial)); } catch (e) {}
  }
  const ponerClientId = function (k, v) {
    if (!v) return;
    try {
      const st = JSON.parse(localStorage.getItem(k) || "{}") || {};
      if (!st.clientId) { st.clientId = v; localStorage.setItem(k, JSON.stringify(st)); }
    } catch (e) {}
  };
  ponerClientId("nIA_studio_v5:drive", fusion.driveClientId);
  ponerClientId("nIA_studio_v5:onedrive", fusion.oneDriveClientId);
  const inp = document.getElementById("inpNiaCorreoCopia");
  if (inp && fusion.correoConfirmado) inp.value = fusion.correoConfirmado;
  try { niaPintarConfirmacionCorreo(); } catch (e) {}
  try { if (typeof niaOrdenesPintarHistorial === "function") niaOrdenesPintarHistorial(); } catch (e) {}
  try { if (typeof niaDrivePintar === "function") niaDrivePintar(); } catch (e) {}
  try { if (typeof niaOneDrivePintar === "function") niaOneDrivePintar(); } catch (e) {}
  return fusion;
}
// Un ajuste cambió: se marca la hora y se pide el guardado en el
// ordenador (disco primero). Si no hay carpeta, queda en caché y el
// aviso persistente de siempre lo dice; nada se pierde en silencio.
function niaGuardarAjustesEnOrdenador() {
  niaAjustesActualizado = Date.now();
  if (niaAjustesTimer) clearTimeout(niaAjustesTimer);
  niaAjustesTimer = setTimeout(function () {
    niaAjustesTimer = null;
    try { if (typeof niaDiscoGuardar === "function") niaDiscoGuardar({}); } catch (e) {}
  }, 1500);
}
function niaPintarEstadoCopia(texto) {
  const st = document.getElementById("niaBackupStatus");
  if (st) st.textContent = texto;
  mostrarEnBarra(texto);
}
function niaPintarErrorCopia(paso, error, guardado) {
  const texto = mensajeErrorCopia(paso, error, guardado);
  niaPintarEstadoCopia(texto);
  return texto;
}
function niaLimpiarAccionesCorreo() {
  niaCorreoArchivoListo = null;
  const box = document.getElementById("niaCorreoAcciones");
  if (box) box.innerHTML = "";
}
// Deshabilita los tres botones y pone la etiqueta de trabajo en el
// pulsado. Devuelve la función que los restaura (siempre, finally).
function niaBloquearBotonesCopia(botonId, etiquetaTrabajando) {
  const botones = ["btnNiaBackupNow", "btnNiaExportAll", "btnNiaCorreoCopia"]
    .map(function (id) { return document.getElementById(id); }).filter(Boolean);
  const originales = botones.map(function (b) { return b.textContent; });
  botones.forEach(function (b) { b.disabled = true; });
  const pulsado = botonId && document.getElementById(botonId);
  if (pulsado && etiquetaTrabajando) pulsado.textContent = etiquetaTrabajando;
  return function (etiquetaNueva) {
    if (pulsado && etiquetaNueva) pulsado.textContent = etiquetaNueva;
    return function () {
      botones.forEach(function (b, i) { b.disabled = false; b.textContent = originales[i]; });
    };
  };
}
function niaEstadoDestinosCopia() {
  let principal = {}, segunda = {}, principalEsNube = false, extras = [];
  try {
    if (typeof DIR_HANDLE !== "undefined" && DIR_HANDLE) {
      principal = { nombre: DIR_HANDLE.name, permiso: FILE_PENDING ? "prompt" : "granted" };
    }
    if (typeof DIR_HANDLE_2 !== "undefined" && DIR_HANDLE_2) {
      segunda = { nombre: DIR_HANDLE_2.name, permiso: ESPEJO_OK ? "granted" : "prompt" };
    }
    principalEsNube = typeof niaCarpetaEsNubeSincronizada === "function" && niaCarpetaEsNubeSincronizada();
    // V530: carpetas de copia extra (disco/OneDrive/Drive por si acaso).
    if (typeof CARPETAS_EXTRA !== "undefined" && Array.isArray(CARPETAS_EXTRA)) {
      extras = CARPETAS_EXTRA.map(function (x) {
        return { id: x.id, nombre: x.nombre, etiqueta: x.etiqueta || x.nombre,
          permiso: x.permiso === "granted" ? "granted" : "prompt" };
      });
    }
  } catch (e) { /* carpetas aún no declaradas en el arranque */ }
  return {
    rescate: !!(typeof window !== "undefined" && window.NIA_RESCATE_PENDIENTE),
    principal: principal, segunda: segunda, principalEsNube: principalEsNube, extras: extras,
    driveOAuth: { conectado: typeof niaDriveEstado === "function" && !!(niaDriveEstado().connected && niaDriveEstado().clientId) },
    oneDriveOAuth: { conectado: typeof niaOneDriveEstado === "function" && !!(niaOneDriveEstado().connected && niaOneDriveEstado().clientId) },
  };
}
function niaMotivoDiscoCopia(resultado) {
  if (!resultado) return "no se pudo guardar en la carpeta";
  if (resultado.motivo === "sin-carpeta") return "carpeta del disco no elegida todavía";
  if (resultado.motivo === "pendiente-permiso") return "carpeta pendiente de permiso";
  if (resultado.motivo === "cargando-carpeta") return "la carpeta aún se está cargando; inténtalo en un momento";
  if (resultado.motivo === "rescate-perfil-vacio") return "perfil en rescate: no piso copias buenas";
  if (resultado.error) return String(resultado.error.message || resultado.error).slice(0, 160);
  return "no se pudo guardar en la carpeta";
}
// V529: guarda en un destino esperando a que termine el guardado
// de cada minuto si justo estaba en curso (David vio «⏳ Disco: ya
// hay una copia en curso» como resultado final). Pinta la espera,
// reintenta al quedar libre —entonces guarda o confirma al día— y
// si la espera vence devuelve motivo "en-curso" con el texto en
// claro para el informe final ✗, sin fingir éxito.
async function niaGuardarEsperandoLibre(etiqueta, guardar, paso) {
  let avisado = false;
  const r = await esperarDestinoLibreCopia(guardar, {
    timeoutMs: NIA_ESPERA_EN_CURSO_MS,
    intervaloMs: 1000,
    alEsperar: function () {
      if (!avisado) {
        avisado = true;
        paso("⏳ esperando a que termine el guardado en curso en " + etiqueta + "…");
      }
    },
  });
  if (r.timeoutEspera) {
    return { ok: false, motivo: "en-curso",
      motivoTexto: "seguía habiendo un guardado en curso tras esperar " +
        Math.round(NIA_ESPERA_EN_CURSO_MS / 1000) +
        " s; no lo doy por guardado en este intento (el guardado de cada minuto lo recogerá)" };
  }
  return r.resultado;
}
// Guarda en cada destino disponible con timeout y progreso visible.
// Sin forzar reescritura: si el destino ya está al día (guardado de
// hace un minuto), se dice «ya estaba al día» en vez de reescribir
// decenas de MB idénticos; si algo cambió o el último guardado
// falló, se escribe/suben solo los cambios. Un destino que tarda
// demasiado no bloquea a los demás ni al correo.
async function niaGuardarDestinosCopia(plan, alPaso) {
  const porId = {};
  plan.forEach(function (d) { porId[d.id] = d; });
  const resultados = [];
  // V530: carpetas extra del plan, en su orden tras la segunda.
  const extrasPlan = plan.filter(function (d) {
    return d.id !== "principal" && d.id !== "segunda" &&
      d.id !== "driveOAuth" && d.id !== "oneDriveOAuth";
  });
  const pushExtras = function (fn) {
    extrasPlan.forEach(function (d) { resultados.push(fn(d)); });
  };
  const paso = typeof alPaso === "function" ? alPaso : function () {};
  // V535 cadena de reserva: principal → segunda → extras, cada
  // una por su lado. Si la principal no responde se guarda en las
  // demás; solo se da por fallido si ninguna carpeta puede guardar.
  const carpetasPlan = [porId.principal, porId.segunda, ...extrasPlan];
  if (!carpetasPlan.some(function (d) { return d.disponible; })) {
    carpetasPlan.forEach(function (d) {
      resultados.push({ id: d.id, etiqueta: d.etiqueta, ok: false, motivo: d.motivo });
    });
  } else {
    paso("⏳ Guardando en tus carpetas (disco primero, y si un destino falla, el siguiente)…");
    await niaCederFrame();
    const r = await conTimeoutCopia(
      niaGuardarEsperandoLibre("tus carpetas",
        function () { return niaDiscoGuardar({ forzar: false }); }, paso),
      NIA_TIMEOUT_DESTINO_MS);
    if (r.timeout) {
      carpetasPlan.forEach(function (d) {
        resultados.push(d.disponible
          ? { id: d.id, etiqueta: d.etiqueta, ok: "timeout", motivo: r.motivo }
          : { id: d.id, etiqueta: d.etiqueta, ok: false, motivo: d.motivo });
      });
    } else {
      const disco = r.ok ? r.valor : { ok: false, error: r.error };
      if (disco && disco.ok) {
        const estado = disco.sinCambios ? "sin-cambios" : true;
        const porDestino = { principal: disco.principal, segunda: disco.segunda };
        (Array.isArray(disco.extras) ? disco.extras : []).forEach(function (x) { porDestino[x.id] = x; });
        carpetasPlan.forEach(function (d) {
          if (!d.disponible) {
            resultados.push({ id: d.id, etiqueta: d.etiqueta, ok: false, motivo: d.motivo });
            return;
          }
          const x = porDestino[d.id];
          resultados.push(x && !x.ok
            ? { id: d.id, etiqueta: d.etiqueta, ok: false, motivo: x.error || "no se pudo escribir en esta carpeta; se guardó en otra de la cadena" }
            : { id: d.id, etiqueta: d.etiqueta, ok: estado });
        });
      } else if (disco && disco.motivo === "en-curso") {
        carpetasPlan.forEach(function (d) {
          resultados.push(d.disponible
            ? { id: d.id, etiqueta: d.etiqueta, ok: "en-curso", motivo: disco.motivoTexto }
            : { id: d.id, etiqueta: d.etiqueta, ok: false, motivo: d.motivo });
        });
      } else {
        carpetasPlan.forEach(function (d) {
          resultados.push({ id: d.id, etiqueta: d.etiqueta, ok: false,
            motivo: d.disponible ? niaMotivoDiscoCopia(disco) : d.motivo });
        });
      }
    }
  }
  // Nubes OAuth: cada una por su lado, con su timeout; el fallo o la
  // tardanza de una no impide la otra ni bloquea el correo.
  const nubes = [
    { id: "driveOAuth", copiar: function () { return niaDriveCopiar({ forzar: false, interactivo: false }); },
      error: function () { return typeof niaDriveUltimoError !== "undefined" ? niaDriveUltimoError : ""; } },
    { id: "oneDriveOAuth", copiar: function () { return niaOneDriveCopiar({ forzar: false, interactivo: false }); },
      error: function () { return typeof niaOneDriveUltimoError !== "undefined" ? niaOneDriveUltimoError : ""; } },
  ]; // V529: cada nube también espera a que su guardado en curso termine (abajo)
  for (const nube of nubes) {
    const destino = porId[nube.id];
    if (!destino.disponible) {
      resultados.push({ id: nube.id, etiqueta: destino.etiqueta, ok: false, motivo: destino.motivo });
      continue;
    }
    paso("⏳ Guardando en " + destino.etiqueta + "…");
    await niaCederFrame();
    const r = await conTimeoutCopia(
      niaGuardarEsperandoLibre(destino.etiqueta, nube.copiar, paso),
      NIA_TIMEOUT_DESTINO_MS);
    if (r.timeout) {
      resultados.push({ id: nube.id, etiqueta: destino.etiqueta, ok: "timeout", motivo: r.motivo });
      continue;
    }
    if (!r.ok) {
      resultados.push({ id: nube.id, etiqueta: destino.etiqueta, ok: false,
        motivo: nube.error() || String(r.error && r.error.message || r.error).slice(0, 160) });
      continue;
    }
    const res = r.valor;
    if (res && res.ok) {
      resultados.push({ id: nube.id, etiqueta: destino.etiqueta, ok: res.sinCambios ? "sin-cambios" : true });
    } else if (res && res.motivo === "en-curso") {
      resultados.push({ id: nube.id, etiqueta: destino.etiqueta, ok: "en-curso", motivo: res.motivoTexto });
    } else {
      resultados.push({ id: nube.id, etiqueta: destino.etiqueta, ok: false,
        motivo: nube.error() || (res && res.motivo === "sin-conectar" ? "cuenta no conectada en la app" : "no se pudo subir la copia") });
    }
  }
  return resultados;
}
function niaPintarInformeCopia(texto) {
  niaPintarEstadoCopia(texto);
}
// Copia manual completa: snapshot local completo, con carátulas
// (+ descarga si se pide) y guardado en los tres sitios, con
// reacción inmediata, progreso por paso e informe por destino.
// opts.yaBloqueado: el flujo de correo ya tiene los botones y el
// candado; aquí no se vuelven a tocar.
async function niaCopiaEnTresSitios(opts) {
  opts = opts || {};
  if (niaCopiaTresEnCurso && !opts.yaBloqueado) {
    niaPintarEstadoCopia("⏳ Ya hay una copia manual en curso; espera a que termine y mira aquí el resultado.");
    return null;
  }
  const plan = planDestinosCopia(niaEstadoDestinosCopia());
  if (plan.every(function (d) { return !d.disponible; }) &&
      typeof window !== "undefined" && window.NIA_RESCATE_PENDIENTE) {
    const resultados = plan.map(function (d) {
      return { id: d.id, etiqueta: d.etiqueta, ok: false, motivo: d.motivo };
    });
    const informe = "⚠ No he hecho la copia: " + informeDestinosCopia(resultados) + ".";
    niaPintarInformeCopia(informe);
    return { snap: null, resultados: resultados, informe: informe };
  }
  let restaurarBotones = null;
  if (!opts.yaBloqueado) {
    niaCopiaTresEnCurso = true;
    niaLimpiarAccionesCorreo();
    const cambiarEtiqueta = niaBloquearBotonesCopia(
      opts.botonId || (opts.descargar ? "btnNiaExportAll" : "btnNiaBackupNow"),
      opts.descargar ? "⏳ Exportando…" : "⏳ Haciendo copia…");
    restaurarBotones = cambiarEtiqueta();
  }
  let pasoActual = "preparando la copia";
  let snap = null;
  try {
    niaPintarEstadoCopia("⏳ Preparando la copia completa, con carátulas… " +
      "con muchas carátulas puede tardar un poco; no cierres la pestaña.");
    await niaCederFrame();
    snap = niaCrearCopia(opts.motivo || "Copia manual",
      { descargar: !!opts.descargar, silencioso: true });
    pasoActual = "guardando en los tres sitios";
    niaPintarEstadoCopia((snap
      ? "⏳ Copia preparada (" + formatearTamanoCopia(snap.bytes) + "). "
      : "⚠ La copia local falló; sigo con los destinos. ") +
      "Guardando en los tres sitios…");
    await niaCederFrame();
    const resultados = await niaGuardarDestinosCopia(plan, function (texto) {
      niaPintarEstadoCopia(texto);
    });
    const informe = (snap ? "✓ Copia hecha (" + fechaLegible(snap.fecha) + ", " +
        formatearTamanoCopia(snap.bytes) + ", con carátulas)" : "⚠ La copia local falló") +
      (opts.descargar && snap ? " y descargada como iris-alcazar-copia-" + snap.id + ".json" : "") +
      ". Guardado en los tres sitios: " + informeDestinosCopia(resultados) + ".";
    if (!opts.yaBloqueado) niaPintarInformeCopia(informe);
    return {
      snap: snap, resultados: resultados, informe: informe,
      texto: snap && niaUltimoTextoCopia && niaUltimoTextoCopia.id === snap.id
        ? niaUltimoTextoCopia.texto : null,
    };
  } catch (e) {
    const informe = niaPintarErrorCopia(pasoActual, e, snap
      ? "La copia local sí quedó hecha (" + fechaLegible(snap.fecha) + "); revisa el informe de destinos al reintentarlo."
      : "No se ha borrado nada; tus libros siguen como estaban.");
    return { snap: snap, resultados: [], informe: informe, error: e };
  } finally {
    if (!opts.yaBloqueado) {
      niaCopiaTresEnCurso = false;
      if (restaurarBotones) restaurarBotones();
    }
  }
}
function niaDescargarArchivoCopia(nombre, contenido, tipo) {
  const blob = new Blob([contenido], { type: tipo || "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  // V532: la copia descargada (.json/.zip) se guarda además en
  // «Exportados» de cada carpeta (disco y nubes), sin bloquear.
  if (typeof niaGuardarExportado === "function") {
    niaGuardarExportado(nombre, blob, { estadoId: "niaBackupStatus" })
      .catch(function () {});
  }
}
// Segundo paso del correo: acciones grandes que nacen del clic de
// David (enlace real a Gmail con target _blank y, si el navegador
// acepta compartir archivos, botón Compartir). Nada de abrir
// ventanas tras esperas largas: el navegador las bloqueaba y el
// informe decía «abrí Gmail» sin haber abierto nada.
function niaPintarAccionesCorreo(correo, puedeCompartir) {
  let box = document.getElementById("niaCorreoAcciones");
  if (!box) {
    box = document.createElement("div");
    box.id = "niaCorreoAcciones";
    const st = document.getElementById("niaBackupStatus");
    if (st && st.parentNode) st.parentNode.insertBefore(box, st.nextSibling);
    else document.body.appendChild(box);
  }
  box.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center";
  box.innerHTML =
    "<a class=\"btn primary\" id=\"lnkNiaAbrirGmail\" target=\"_blank\" rel=\"noopener\" " +
      "style=\"padding:12px 18px;font-size:1rem;font-weight:800;text-decoration:none\">" +
      "✉ Abrir Gmail con destinatario y asunto puestos</a>" +
    (puedeCompartir
      ? "<button type=\"button\" class=\"btn\" id=\"btnNiaCompartirCopia\" " +
        "style=\"padding:12px 18px;font-size:1rem;font-weight:700\">Compartir el archivo</button>"
      : "") +
    "<a id=\"lnkNiaCorreoMailto2\" style=\"font-size:0.9rem\">Abrir en mi programa de correo</a>";
  const lnkGmail = document.getElementById("lnkNiaAbrirGmail");
  if (lnkGmail) lnkGmail.href = correo.gmailUrl;
  const lnkMailto = document.getElementById("lnkNiaCorreoMailto2");
  if (lnkMailto) lnkMailto.href = correo.mailtoUrl;
  const lnkViejo = document.getElementById("lnkNiaCorreoMailto");
  if (lnkViejo) lnkViejo.href = correo.mailtoUrl;
  const btnCompartir = document.getElementById("btnNiaCompartirCopia");
  if (btnCompartir) {
    btnCompartir.onclick = async function () {
      const listo = niaCorreoArchivoListo;
      if (!listo) {
        niaPintarEstadoCopia("⚠ La copia preparada ya no está en memoria; pulsa otra vez «Enviarme la copia por correo».");
        return;
      }
      try {
        await navigator.share({ files: [listo.file], title: listo.correo.asunto, text: listo.correo.cuerpo });
        niaPintarEstadoCopia(listo.informe + " Se abrió el panel de compartir con la copia adjunta: " +
          "elige tu correo, pon " + listo.correo.destinatario + " y pulsa Enviar.");
      } catch (e) {
        if (e && e.name === "AbortError") {
          niaPintarEstadoCopia(listo.informe + " Panel de compartir cancelado: no se ha enviado nada. " +
            "La copia sí quedó descargada y guardada en los destinos marcados ✓.");
        } else {
          niaPintarErrorCopia("abriendo el panel de compartir", e,
            "La copia sí quedó descargada («" + listo.correo.archivo + "»): usa el botón «Abrir Gmail» y adjúntala a mano.");
        }
      }
    };
  }
}
// «✉ Enviarme la copia por correo» en dos pasos fiables. Primer
// clic: guarda la copia COMPLETA en los tres sitios y prepara la
// copia de correo SIN carátulas, comprimida a .zip y descargada.
// Después quedan visibles el enlace a Gmail y el botón Compartir
// para su clic. La app no puede enviarlo sola (web estática sin
// servicio detrás, y su copia no debe pasar por un tercero
// desconocido): adjuntar y Enviar es su único toque manual.
async function niaEnviarCopiaPorCorreo() {
  if (niaCopiaTresEnCurso) {
    niaPintarEstadoCopia("⏳ Ya hay una copia manual en curso; espera a que termine y mira aquí el resultado.");
    return;
  }
  const inp = document.getElementById("inpNiaCorreoCopia");
  const chk = document.getElementById("chkNiaCorreoConfirmado");
  const destinatario = niaCorreoConfirmadoGuardado();
  const campo = String((inp && inp.value) || "").trim();
  // V528: solo se envía a un correo confirmado con la casilla y
  // guardado en memoria. Sin confirmar (o inválido) no se prepara
  // nada y se dice en el estado, con el foco en la casilla.
  if (!chk || !chk.checked || campo !== destinatario || !esCorreoCopiaValido(destinatario)) {
    niaPintarConfirmacionCorreo();
    niaPintarEstadoCopia(campo && !esCorreoCopiaValido(campo)
      ? "⚠ Ese correo no parece válido; corrígelo y marca la casilla de confirmación para guardarlo en memoria. No he preparado ningún envío."
      : "⚠ Marca primero la casilla de confirmación para guardar el correo en memoria. No he preparado ningún envío a una dirección sin confirmar.");
    if (chk) chk.focus();
    return;
  }
  niaCopiaTresEnCurso = true;
  niaLimpiarAccionesCorreo();
  const cambiarEtiqueta = niaBloquearBotonesCopia("btnNiaCorreoCopia",
    "⏳ Preparando la copia para el correo…");
  let restaurarBotones = cambiarEtiqueta();
  let pasoActual = "guardando la copia completa en los tres sitios";
  let guardadoTexto = "No se ha borrado nada; tus libros siguen como estaban.";
  try {
    niaPintarEstadoCopia("⏳ Preparando tu copia para el correo: primero guardo la copia completa, " +
      "con carátulas, en los tres sitios…");
    await niaCederFrame();
    const r = await niaCopiaEnTresSitios({
      motivo: "Copia para enviar por correo", descargar: false, yaBloqueado: true,
    });
    if (!r || !r.snap) return; // rescate o copia en curso: ya se informó
    guardadoTexto = "La copia completa sí quedó guardada en los destinos marcados ✓ de este informe: " + r.informe;
    // Copia de correo sin carátulas, construida sin duplicarlas.
    pasoActual = "preparando la copia de correo sin carátulas";
    cambiarEtiqueta("⏳ Comprimiendo…");
    niaPintarEstadoCopia("⏳ Copia completa guardada. Ahora preparo la de correo sin carátulas " +
      "(las carátulas quedan en tu carpeta local y en OneDrive/Drive) y la comprimo…");
    await niaCederFrame();
    const sinCar = payloadCopiaCorreo(r.snap.payload);
    const payloadCorreoJson = JSON.stringify(sinCar.payload);
    const snapCorreo = makeSnapshot("Copia para enviar por correo (sin carátulas)",
      sinCar.payload, {
        libro: CUR_BOOK && CUR_BOOK.titulo, libroId: CUR_BOOK && CUR_BOOK.id,
        payloadJson: payloadCorreoJson, crc32: crc32Text(payloadCorreoJson),
      });
    snapCorreo.sinCaratulas = true;
    const contenido = textoSnapshot(snapCorreo, payloadCorreoJson);
    const archivoJson = "iris-alcazar-copia-" + snapCorreo.id + ".json";
    const zip = await comprimirCopiaZip(archivoJson, contenido);
    const archivo = zip.ok ? zip.nombreZip : archivoJson;
    const datosArchivo = zip.ok ? zip.datos : contenido;
    const tipoArchivo = zip.ok ? "application/zip" : "application/json";
    pasoActual = "descargando la copia de correo";
    niaDescargarArchivoCopia(archivo, datosArchivo, tipoArchivo);
    const resumen = typeof contenidoLibros === "function"
      ? contenidoLibros(sinCar.payload.libros || [])
      : { libros: (sinCar.payload.libros || []).length, palabras: 0 };
    const correo = construirCorreoCopia({
      destinatario: destinatario,
      fechaTexto: fechaLegible(snapCorreo.fecha),
      archivo: archivo,
      libros: resumen.libros, palabras: resumen.palabras,
      bytes: zip.ok ? zip.bytesZip : zip.bytesOriginal,
      bytesOriginal: zip.bytesOriginal,
      sinCaratulas: true,
    });
    let canShareFiles = false, file = null;
    try {
      file = new File([datosArchivo], archivo, { type: tipoArchivo });
      canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share);
    } catch (e) { canShareFiles = false; }
    const informeZip = zip.ok
      ? " " + informeCompresionCopia(zip.bytesOriginal, zip.bytesZip) + "."
      : " " + zip.motivo + ".";
    const informe = r.informe + " Copia de correo sin carátulas" +
      (sinCar.caratulasQuitadas
        ? " (fuera " + sinCar.caratulasQuitadas + " carátula(s), " +
          formatearTamanoCopia(sinCar.bytesCaratulas) + "; quedan en tu carpeta local y en OneDrive/Drive)"
        : "") + ":" + informeZip +
      " Descargué «" + archivo + "». Ahora pulsa «Abrir Gmail con destinatario y asunto puestos»" +
      (canShareFiles ? " o «Compartir el archivo»" : "") +
      ", adjunta ese archivo y pulsa Enviar." +
      (correo.avisoTamano ? " " + correo.avisoTamano : "");
    niaCorreoArchivoListo = { file: file, correo: correo, informe: informe };
    niaPintarInformeCopia(informe);
    niaPintarAccionesCorreo(correo, canShareFiles);
  } catch (e) {
    niaPintarErrorCopia(pasoActual, e, guardadoTexto);
  } finally {
    niaCopiaTresEnCurso = false;
    if (restaurarBotones) restaurarBotones();
  }
}

// V503: Restaurar se confirma en dos clics dentro de la app (ver
// crearArmadorRestaurar en src/backup.js), sin window.confirm: en la
// prueba de navegador del 2026-12-11 el diálogo nativo se descartaba
// solo y Restaurar no hacía nada, sin ningún mensaje. El armador y su
// temporizador viven aquí; niaRenderBackups pinta el botón armado.
const niaArmadorRestaurar = crearArmadorRestaurar();
let niaArmadoTimer = null;
function niaDesarmarRestaurar(id) {
  niaArmadorRestaurar.desarmar(id);
  if (niaArmadoTimer) { clearTimeout(niaArmadoTimer); niaArmadoTimer = null; }
}
function niaRestaurarCopia(id, opts) {
  opts = opts || {};
  const list = niaBackupsLoadSync();
  const snap = list.find(function (x) { return x.id === id; });
  if (!snap) { showBannerError("No encuentro esa copia."); return false; }
  const v = validateSnapshot(snap);
  if (!v.ok) { showBannerError("Esa copia está corrupta (" + v.error + "). Prueba con otra."); return false; }
  // Sin confirmación previa (segundo clic del botón armado, que pasa
  // skipConfirm) NO se restaura: se avisa de forma visible, nunca en
  // silencio. Las llamadas programáticas usan { skipConfirm: true }.
  if (!opts.skipConfirm) {
    mostrarEnBarra("Para restaurar la copia del " + fechaLegible(snap.fecha) + " (" + snap.motivo + "), pulsa «Restaurar» en esa copia y luego otra vez para confirmar. Antes se hará una copia del estado actual.");
    return false;
  }
  // V500: la copia previa no puede podar la que se va a restaurar.
  // V532: si lo cargado está vacío (rescate), no hay nada que guardar
  // antes: la copia previa del vacío solo estorbaría en el historial.
  if (contenidoLibros(DB_BOOKS.libros || []).palabras > 0) {
    niaCrearCopia("Antes de restaurar copia del " + fechaLegible(snap.fecha), { keepId: snap.id });
  }
  const payload = snap.payload;
  // V500: validateSnapshot ya lo comprueba, pero se verifica otra vez
  // antes de asignar: sin libros (array) la app se rompería.
  if (!Array.isArray(payload.libros)) { showBannerError("Esa copia no trae libros válidos; no se ha restaurado nada."); return false; }
  // V512: ningún perfil ve ni toca los libros de otro. Si la copia es
  // de este perfil se restauran los suyos; si no trae ninguno de este
  // perfil (copia importada a mano), al restaurarla aquí pasan a ser
  // de este perfil, que es lo que David está pidiendo al pulsar.
  const yoPerfil = (typeof window !== "undefined" && window.NIA_PERFIL) || "Principal";
  const propios = librosDelPerfil(payload.libros, yoPerfil);
  const entrantes = propios.length ? propios : payload.libros.map(function (b) { return Object.assign({}, b, { perfil: yoPerfil }); });
  // V528: restaurar la copia de correo (sin carátulas) no borra las
  // carátulas que ya están en la app: se conservan por id.
  const conCaratulas = conservarCaratulasAlRestaurar(entrantes, DB_BOOKS.libros);
  DB_BOOKS.libros = conCaratulas.libros;
  DB_BOOKS.activo = payload.activo;
  CUR_BOOK = DB_BOOKS.libros.find(function (x) { return x.id === DB_BOOKS.activo; }) || DB_BOOKS.libros[0];
  if (!CUR_BOOK) { showBannerError("La copia se restauró pero no trae ningún libro; revisa la lista de copias."); niaRenderBackups(); return false; }
  saveStore(); renderAll(); niaRenderBackups();
  mostrarEnBarra("✓ Copia restaurada: " + (CUR_BOOK.titulo || "sin título") + " · " + fechaLegible(snap.fecha) + " (" + snap.motivo + ")." +
    informeCaratulasRestauradas(conCaratulas, !!(snap.sinCaratulas || payload.sinCaratulas)));
  return true;
}
function niaRenderBackups() {
  niaPintarUsoNavegador();
  const box = $("#niaBackupList"); if (!box) return;
  const list = niaBackupsLoadSync().slice().reverse();
  if (!list.length) { box.innerHTML = "<span style=\"color:var(--muted)\">Aún no hay copias. Se crea una automáticamente antes de borrar, rehacer, vaciar o regenerar.</span>"; return; }
  const idArmado = niaArmadorRestaurar.idArmado();
  box.innerHTML = list.map(function (s) {
    const armado = s.id === idArmado;
    return "<div style=\"display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-top:1px solid var(--line)\"><span>" + esc(fechaLegible(s.fecha)) + " · " + esc(s.motivo) + " · " + esc(s.version) + "</span><button type=\"button\" class=\"btn sm\" data-nia-restore=\"" + esc(s.id) + "\">" + (armado ? "¿Seguro? Pulsa otra vez para restaurar" : "Restaurar") + "</button></div>";
  }).join("");
  box.querySelectorAll("[data-nia-restore]").forEach(function (btn) {
    btn.onclick = function () {
      const id = btn.getAttribute("data-nia-restore");
      // V503: primer clic arma (no restaura), segundo clic en la misma
      // copia dentro de ~6 s restaura. Sin diálogos nativos.
      if (niaArmadorRestaurar.pulsar(id) === "confirmado") {
        niaDesarmarRestaurar(id);
        niaRestaurarCopia(id, { skipConfirm: true });
        return;
      }
      niaRenderBackups();
      const snap = niaBackupsLoadSync().find(function (x) { return x.id === id; });
      mostrarEnBarra("¿Restaurar la copia del " + (snap ? fechaLegible(snap.fecha) + " (" + snap.motivo + ")" : id) + "? Pulsa otra vez «Restaurar» en esa copia para confirmar; el contenido actual se sustituye y antes se hará una copia del estado actual.");
      if (niaArmadoTimer) clearTimeout(niaArmadoTimer);
      niaArmadoTimer = setTimeout(function () {
        niaArmadoTimer = null;
        niaArmadorRestaurar.desarmar(id);
        niaRenderBackups(); // el botón vuelve a decir «Restaurar»
      }, RESTORE_ARM_MS);
    };
  });
}
function niaVerificarArranque() {
  // Si el índice de libros está corrupto o la lista sale vacía habiendo
  // copias buenas, ofrece restaurar la última copia en vez de arrancar vacío.
  let idxOk = true;
  try { const raw = localStorage.getItem(LS_IDX); if (raw) JSON.parse(raw); } catch (e) { idxOk = false; }
  const habia = (function () { try { return !!localStorage.getItem("nIA_studio_v5:ultimaCopia"); } catch (e) { return false; } })() || niaBackupsLoadSync().length > 0;
  const chk = arranqueSospechoso({ idxParseOk: idxOk, librosCount: (DB_BOOKS && DB_BOOKS.libros ? DB_BOOKS.libros.length : 0), habiaLibrosAntes: habia });
  if (!chk.sospechoso) { niaRenderBackups(); return; }
  const buenas = niaBackupsLoadSync().filter(function (s) { return validateSnapshot(s).ok; });
  if (!buenas.length) { showBannerError("Datos de arranque sospechosos (" + chk.motivo + ") y no hay copias buenas para restaurar."); return; }
  const ultima = buenas[buenas.length - 1];
  if (window.confirm("Los datos guardados parecen dañados (" + chk.motivo + ").\n\n¿Restaurar la última copia buena (" + fechaLegible(ultima.fecha) + " · " + ultima.motivo + ")?")) {
    // V500: copia del estado actual antes de restaurar (aunque esté
    // dañado/vacío) y validación de libros antes de asignar.
    niaCrearCopia("Antes de restaurar por arranque dañado", { keepId: ultima.id });
    if (!Array.isArray(ultima.payload.libros)) {
      showBannerError("La última copia buena no trae libros válidos; no se ha restaurado nada.");
    } else {
      const yoPerfil = (typeof window !== "undefined" && window.NIA_PERFIL) || "Principal";
      const propios = librosDelPerfil(ultima.payload.libros, yoPerfil);
      const entrantes = propios.length ? propios : ultima.payload.libros.map(function (b) { return Object.assign({}, b, { perfil: yoPerfil }); });
      const conCaratulas = conservarCaratulasAlRestaurar(entrantes, DB_BOOKS.libros);
      DB_BOOKS.libros = conCaratulas.libros;
      DB_BOOKS.activo = ultima.payload.activo;
      CUR_BOOK = DB_BOOKS.libros.find(function (x) { return x.id === DB_BOOKS.activo; }) || DB_BOOKS.libros[0];
      if (!CUR_BOOK) {
        showBannerError("La última copia buena no trae ningún libro; no se ha restaurado nada.");
      } else {
        saveStore();
        mostrarEnBarra("✓ Restaurada la última copia buena: " + (CUR_BOOK.titulo || "sin título") + " · " + fechaLegible(ultima.fecha) + "." +
          informeCaratulasRestauradas(conCaratulas, !!(ultima.sinCaratulas || ultima.payload.sinCaratulas)));
      }
    }
  }
  niaRenderBackups();
}
if (typeof document !== "undefined") {
  // V528: ningún clic de copia sin catch: si algo lanza fuera de los
  // try internos, se pinta el error en vez de «no reacciona».
  const bNow = document.getElementById("btnNiaBackupNow");
  if (bNow) bNow.onclick = function () {
    Promise.resolve(niaCopiaEnTresSitios({ motivo: "Copia manual", descargar: false, botonId: "btnNiaBackupNow" }))
      .catch(function (e) { niaPintarErrorCopia("haciendo la copia", e); });
  };
  const bExp = document.getElementById("btnNiaExportAll");
  if (bExp) bExp.onclick = function () {
    Promise.resolve(niaCopiaEnTresSitios({ motivo: "Exportar todo", descargar: true, botonId: "btnNiaExportAll" }))
      .catch(function (e) { niaPintarErrorCopia("exportando la copia", e); });
  };
  const bCorreo = document.getElementById("btnNiaCorreoCopia");
  if (bCorreo) bCorreo.onclick = function () {
    Promise.resolve(niaEnviarCopiaPorCorreo())
      .catch(function (e) { niaPintarErrorCopia("preparando la copia para el correo", e); });
  };
  const inpCorreo = document.getElementById("inpNiaCorreoCopia");
  const chkCorreo = document.getElementById("chkNiaCorreoConfirmado");
  if (inpCorreo) {
    // Al abrir: el correo confirmado guardado manda; si no hay, el
    // último escrito o el de defecto, sin confirmar.
    try {
      inpCorreo.value = niaCorreoConfirmadoGuardado() ||
        localStorage.getItem(NIA_CORREO_COPIA_KEY) || CORREO_COPIA_DEFECTO;
    } catch (e) { inpCorreo.value = CORREO_COPIA_DEFECTO; }
    // Editar desmarca sola la casilla; el confirmado anterior no se
    // pisa hasta que David confirme el nuevo marcándola.
    inpCorreo.addEventListener("input", function () { niaPintarConfirmacionCorreo(); });
    niaPintarConfirmacionCorreo();
  }
  if (chkCorreo) {
    chkCorreo.addEventListener("change", function () {
      const campo = String((inpCorreo && inpCorreo.value) || "").trim();
      if (chkCorreo.checked) {
        if (!esCorreoCopiaValido(campo)) {
          chkCorreo.checked = false;
          niaPintarConfirmacionCorreo();
          niaPintarEstadoCopia("⚠ Ese correo no parece válido; corrígelo y marca la casilla para guardarlo en memoria.");
          if (inpCorreo) inpCorreo.focus();
          return;
        }
        try {
          localStorage.setItem(NIA_CORREO_CONFIRMADO_KEY, campo);
          localStorage.setItem(NIA_CORREO_COPIA_KEY, campo);
        } catch (e) {}
        niaGuardarAjustesEnOrdenador(); // V531: también en tu ordenador, no solo en el navegador
        niaPintarConfirmacionCorreo();
        niaPintarEstadoCopia("✓ Guardado en memoria: " + campo +
          ". La copia por correo irá a esa dirección.");
      } else {
        // Desmarcar a mano quita la confirmación; el texto del
        // campo se queda.
        try { localStorage.removeItem(NIA_CORREO_CONFIRMADO_KEY); } catch (e) {}
        niaGuardarAjustesEnOrdenador();
        niaPintarConfirmacionCorreo();
        niaPintarEstadoCopia("Correo sin confirmar: marca la casilla para guardarlo en memoria. " +
          "Sin confirmar no preparo ningún envío.");
      }
    });
  }
  const bImp = document.getElementById("btnNiaImportBackup");
  if (bImp) bImp.onclick = function () { const i = document.getElementById("inpNiaImportBackup"); if (i) i.click(); };
  const inp = document.getElementById("inpNiaImportBackup");
  if (inp) inp.onchange = async function (e) {
    const f = e.target.files && e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      let textoCopia;
      if (/\.zip$/i.test(f.name)) {
        const dentro = await leerCopiaZip(await f.arrayBuffer());
        textoCopia = dentro.texto;
      } else {
        textoCopia = await f.text();
      }
      const snap = JSON.parse(textoCopia);
      const v = validateSnapshot(snap);
      if (!v.ok) { showBannerError("Ese archivo no es una copia válida (" + v.error + ")."); return; }
      let list = niaBackupsLoadSync(); list.push(snap);
      // V500: la copia importada no puede ser podada por ser la más antigua.
      list = pruneSnapshots(list, BACKUP_MAX, [snap.id]).keep;
      niaBackupsSaveSync(list);
      niaRenderBackups();
      // V503: sin window.confirm tampoco al importar. La copia queda en
      // la lista y se aplica con el Restaurar de dos clics, como las demás.
      mostrarEnBarra("✓ Copia importada (" + fechaLegible(snap.fecha) + " · " + snap.motivo + "). Está en la lista de copias: pulsa «Restaurar» en esa copia (dos veces) para aplicarla.");
    } catch (err) { showBannerError("No se pudo importar esa copia: " + String(err && err.message || err).slice(0, 140)); }
  };
  niaRenderBackups();
  // V510: migración de copias a IndexedDB + poda de la caché (sin bloquear).
  try { niaBackupsMigrarIdb(); } catch (e) {}
}

// ---------- Copia automática en Google Drive cada minuto (V509, sigue en V510) ----------
// Petición de David (2026-12-11): «Quiero que se guarde una copia
// automática cada minuto en drive». OAuth con Google Identity Services
// y ámbito mínimo drive.file: la app solo ve los archivos que ella crea.
// El Client ID lo pega David una vez (se guarda en este navegador, no en
// el código) y autoriza su cuenta la primera vez; a partir de ahí, cada
// 60 s se comprueba si algo cambió (hash) y solo entonces se sube, en
// segundo plano, sin pausar la cola ni la redacción. Si falla, el estado
// lo dice en español y se reintenta solo en el siguiente minuto.
// El token de acceso vive solo en memoria (nunca se guarda en disco).
const NIA_DRIVE_LS_KEY = "nIA_studio_v5:drive";
let niaDriveToken = null;
let niaDriveTokenExp = 0;
let niaDriveTokenClient = null;
let niaDriveGisPromise = null;
let niaDriveEnCurso = false;
let niaDriveUltimoError = "";

function niaDriveEstado() {
  try { return JSON.parse(localStorage.getItem(NIA_DRIVE_LS_KEY) || "{}") || {}; }
  catch (e) { return {}; }
}
function niaDriveGuardarEstado(patch) {
  const st = Object.assign(niaDriveEstado(), patch || {});
  try { localStorage.setItem(NIA_DRIVE_LS_KEY, JSON.stringify(st)); } catch (e) {}
  if (patch && patch.clientId) niaGuardarAjustesEnOrdenador(); // V531
  return st;
}
function niaDriveHora(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function niaDrivePintar(extra) {
  const st = niaDriveEstado();
  const el = document.getElementById("niaDriveStatus");
  const side = document.getElementById("niaDriveSideStatus");
  const btnConectar = document.getElementById("btnDriveConectar");
  const btnAhora = document.getElementById("btnDriveGuardarAhora");
  const btnDesconectar = document.getElementById("btnDriveDesconectar");
  const inp = document.getElementById("inpDriveClientId");
  const origen = document.getElementById("niaDriveOrigen");
  if (origen) origen.textContent = location.origin && location.origin !== "null" ? location.origin : "(abre la app desde GitHub Pages, no como archivo local)";
  if (inp && st.clientId && !inp.value) inp.value = st.clientId;
  let msg, sideMsg;
  if (!st.connected || !st.clientId) {
    msg = "Sin conectar. Pega tu Client ID de Google y pulsa «Conectar con Google» una sola vez; después la copia en Drive será automática cada minuto (solo sube si algo ha cambiado).";
    sideMsg = "☁ Drive: sin conectar";
  } else if (niaDriveUltimoError) {
    msg = "⚠ " + niaDriveUltimoError + (st.lastOkAt ? " Última copia buena en Drive: " + niaDriveHora(st.lastOkAt) + "." : " Aún no hay ninguna copia en Drive.");
    sideMsg = "☁ Drive: error (mira Manual → Copia en Drive)";
  } else if (st.lastOkAt) {
    msg = "✓ Última copia en Drive: " + niaDriveHora(st.lastOkAt) + (st.lastFile ? " · " + st.lastFile : "") +
      ". Al día: se revisa cada minuto y solo sube si algo ha cambiado." + (extra ? " " + extra : "");
    sideMsg = "☁ Drive: copia a las " + niaDriveHora(st.lastOkAt) + " ✓";
  } else {
    msg = "Conectado con Google. La primera copia se hará en el siguiente minuto, o pulsa «Guardar en Drive ahora».";
    sideMsg = "☁ Drive: conectado, primera copia en camino";
  }
  if (el) el.textContent = msg;
  if (side) side.textContent = sideMsg;
  if (btnConectar) btnConectar.textContent = st.connected ? "☁ Reconectar con Google" : "☁ Conectar con Google";
  if (btnAhora) btnAhora.disabled = niaDriveEnCurso;
  if (btnDesconectar) btnDesconectar.style.display = st.connected ? "" : "none";
}
function niaDriveCargarGis() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  if (niaDriveGisPromise) return niaDriveGisPromise;
  niaDriveGisPromise = new Promise(function (resolve, reject) {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = function () { resolve(); };
    s.onerror = function () { niaDriveGisPromise = null; reject(new Error("Failed to fetch Google Identity Services")); };
    document.head.appendChild(s);
  });
  return niaDriveGisPromise;
}
// Pide un token. interactivo=true solo desde un clic (la primera vez o
// al reconectar): Google puede abrir su ventana de autorización. En
// automático se pide sin ventana; si Google no lo da, el estado avisa
// y se reintenta en el siguiente minuto, sin molestar.
async function niaDrivePedirToken(interactivo) {
  if (niaDriveToken && Date.now() < niaDriveTokenExp) return niaDriveToken;
  const st = niaDriveEstado();
  if (!st.clientId) throw new Error("Falta el Client ID de Google");
  await niaDriveCargarGis();
  return new Promise(function (resolve, reject) {
    let hecho = false;
    const ok = function (v) { if (!hecho) { hecho = true; resolve(v); } };
    const mal = function (e) { if (!hecho) { hecho = true; reject(e); } };
    niaDriveTokenClient = google.accounts.oauth2.initTokenClient({
      client_id: st.clientId,
      scope: DRIVE_SCOPE,
      callback: function (resp) {
        if (resp && resp.access_token) {
          niaDriveToken = resp.access_token;
          niaDriveTokenExp = Date.now() + Math.max(60, (Number(resp.expires_in) || 3600) - 120) * 1000;
          ok(niaDriveToken);
        } else {
          mal({ status: 401, message: (resp && resp.error) || "sin token" });
        }
      },
      error_callback: function (err) { mal({ message: (err && (err.type || err.message)) || "popup_closed" }); },
    });
    try {
      niaDriveTokenClient.requestAccessToken({ prompt: interactivo && !st.connected ? "consent" : "" });
    } catch (e) { mal(e); }
    setTimeout(function () { mal({ message: "popup timeout" }); }, 120000);
  });
}
async function niaDriveFetch(url, opts) {
  const resp = await fetch(url, opts);
  if (!resp.ok) {
    let detalle = "";
    try { detalle = (await resp.text()).slice(0, 300); } catch (e) {}
    if (resp.status === 401) { niaDriveToken = null; niaDriveTokenExp = 0; }
    throw { status: resp.status, message: detalle || resp.statusText };
  }
  return resp;
}
function niaDriveAuthHeaders(extra) {
  return Object.assign({ Authorization: "Bearer " + niaDriveToken }, extra || {});
}
// Carpeta propia de la app en Drive: se busca por su marca y, si no
// existe, se crea. Con drive.file la app solo ve lo que ella crea.
async function niaDriveCarpeta() {
  const st = niaDriveEstado();
  if (st.folderId) return st.folderId;
  const q = "mimeType='application/vnd.google-apps.folder' and trashed=false and appProperties has {key='" +
    DRIVE_APP_PROP_KEY + "' and value='" + DRIVE_APP_PROP_VALUE + "'}";
  const url = "https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({
    q: q, fields: "files(id,name)", pageSize: "10",
  }).toString();
  const lista = await (await niaDriveFetch(url, { headers: niaDriveAuthHeaders() })).json();
  let id = lista.files && lista.files[0] && lista.files[0].id;
  if (!id) {
    const creada = await (await niaDriveFetch("https://www.googleapis.com/drive/v3/files", {
      method: "POST",
      headers: niaDriveAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: "application/vnd.google-apps.folder",
        description: "Copias automáticas de Iris Alcázar (cada minuto si algo cambió).",
        appProperties: { [DRIVE_APP_PROP_KEY]: DRIVE_APP_PROP_VALUE },
      }),
    })).json();
    id = creada.id;
  }
  niaDriveGuardarEstado({ folderId: id });
  return id;
}
// Foto de todo lo que guarda «Guardar», sin tocar el estado vivo: los
// libros se clonan y el capítulo en streaming se vuelca solo en el clon
// (con la misma guardia anti-machaque de V505).
function niaDrivePayload() {
  // V531: sin copiar en profundidad todos los libros (con carátulas)
  // en cada guardado: referencias tal cual, y solo se copia el libro
  // en streaming para volcar su texto sin tocar el original.
  const libros = ((DB_BOOKS && DB_BOOKS.libros) || []).slice();
  const s = window.NIA_STREAM_ACTUAL;
  if (s && s.bookId && Number.isInteger(s.chapterIdx)) {
    const idxLibro = libros.findIndex(function (b) { return b && b.id === s.bookId; });
    if (idxLibro >= 0) libros[idxLibro] = JSON.parse(JSON.stringify(libros[idxLibro]));
    const libro = idxLibro >= 0 ? libros[idxLibro] : null;
    if (libro) {
      if (!Array.isArray(libro.capitulos)) libro.capitulos = [];
      while (libro.capitulos.length <= s.chapterIdx) libro.capitulos.push({ titulo: "", texto: "", resumen: "", resumenLen: -1 });
      const cap = libro.capitulos[s.chapterIdx];
      if (cap && debeVolcarStreaming(cap.texto, s.texto)) {
        cap.texto = s.texto;
        if (!cap.titulo && s.titulo) cap.titulo = s.titulo;
        cap.resumenLen = -1;
      }
    }
  }
  const jobs = [];
  if (typeof JOB_RUNNING !== "undefined" && JOB_RUNNING) jobs.push(JOB_RUNNING);
  if (typeof JOB_QUEUE !== "undefined" && Array.isArray(JOB_QUEUE)) JOB_QUEUE.forEach(function (j) { jobs.push(j); });
  return construirPayloadDrive({
    libros: libros,
    activo: DB_BOOKS ? DB_BOOKS.activo : null,
    colaJobs: jobs,
    colaStartAt: typeof QUEUE_START_AT !== "undefined" ? QUEUE_START_AT : 0,
    config: typeof AI_CFG !== "undefined" ? AI_CFG : {},
    ideas: { lista: typeof IDEAS_GENERADAS !== "undefined" ? IDEAS_GENERADAS : [], snap: typeof BASE_IDEAS_SNAP !== "undefined" ? BASE_IDEAS_SNAP : null },
    perfil: window.NIA_PERFIL || "",
  });
}
async function niaDriveSubir(nombre, contenido, hash) {
  const folderId = await niaDriveCarpeta();
  const meta = {
    name: nombre,
    parents: [folderId],
    mimeType: "application/json",
    description: "Copia automática de Iris Alcázar (" + DRIVE_VERSION + "). Se puede importar desde Manual → Copias de seguridad.",
    appProperties: { [DRIVE_APP_PROP_KEY]: DRIVE_APP_PROP_VALUE, version: DRIVE_VERSION, hash: String(hash || "").slice(0, 100) },
  };
  // Subida reanudable: vale también si la copia pesa varios MB (carátulas).
  const inicio = await niaDriveFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable", {
    method: "POST",
    headers: niaDriveAuthHeaders({ "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/json" }),
    body: JSON.stringify(meta),
  });
  const sesion = inicio.headers.get("Location");
  if (!sesion) throw { status: 500, message: "Drive no dio sesión de subida" };
  const resp = await niaDriveFetch(sesion, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: contenido,
  });
  return resp.json();
}
// Rotación: lista las copias de la carpeta y borra solo las que sobran
// según planRotacionDrive (que ya ignora todo lo que no creó la app).
async function niaDriveRotar(protegerId) {
  const st = niaDriveEstado();
  if (!st.folderId) return 0;
  const q = "'" + st.folderId + "' in parents and trashed=false and appProperties has {key='" +
    DRIVE_APP_PROP_KEY + "' and value='" + DRIVE_APP_PROP_VALUE + "'}";
  const url = "https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({
    q: q, fields: "files(id,name,createdTime,modifiedTime,appProperties)", pageSize: "1000", orderBy: "createdTime desc",
  }).toString();
  const lista = await (await niaDriveFetch(url, { headers: niaDriveAuthHeaders() })).json();
  const plan = planRotacionDrive(lista.files || [], { ahora: Date.now(), protegerId: protegerId });
  let borradas = 0;
  for (const f of plan.drop) {
    try {
      await niaDriveFetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(f.id), {
        method: "DELETE", headers: niaDriveAuthHeaders(),
      });
      borradas++;
    } catch (e) { /* si una no se puede borrar, se reintenta en la próxima copia */ }
  }
  return borradas;
}
// Una comprobación de copia. Nunca lanza ni bloquea la interfaz: todo
// es async y cualquier fallo queda en el estado, para reintentar en el
// siguiente minuto. No pausa la cola ni la redacción.
async function niaDriveCopiar(opts) {
  opts = opts || {};
  // V532: en rescate con 0 palabras no se sube el vacío a la nube.
  if (typeof window !== "undefined" &&
      debeBloquearGuardadoPorRescate(window.NIA_RESCATE_PENDIENTE,
        (typeof DB_BOOKS !== "undefined" && DB_BOOKS && DB_BOOKS.libros) || [])) {
    return { ok: false, motivo: "rescate-vacio" };
  }
  const st = niaDriveEstado();
  if (!st.connected || !st.clientId) { niaDrivePintar(); return { ok: false, motivo: "sin-conectar" }; }
  if (niaDriveEnCurso) return { ok: false, motivo: "en-curso" };
  niaDriveEnCurso = true;
  niaDrivePintar();
  try {
    const payload = niaDrivePayload();
    const payloadTxt = JSON.stringify(payload);
    const hash = await hashTextoDrive(payloadTxt);
    if (!debeSubirDrive(hash, st.lastHash, !!opts.forzar)) {
      niaDriveUltimoError = "";
      niaDrivePintar("Sin cambios desde la última copia.");
      return { ok: true, sinCambios: true };
    }
    await niaDrivePedirToken(!!opts.interactivo);
    const snap = makeSnapshot(opts.forzar ? "Copia en Drive (manual)" : "Copia automática en Drive", payload, {
      libro: CUR_BOOK && CUR_BOOK.titulo, libroId: CUR_BOOK && CUR_BOOK.id,
    });
    snap.crc32 = crc32Text(payloadTxt);
    const nombre = driveFileName(new Date());
    const subido = await niaDriveSubir(nombre, JSON.stringify(snap), hash);
    niaDriveGuardarEstado({ lastHash: hash, lastOkAt: Date.now(), lastFile: (subido && subido.name) || nombre });
    niaDriveUltimoError = "";
    try { await niaDriveRotar(subido && subido.id); } catch (e) { /* la copia ya está subida; la rotación se reintenta luego */ }
    niaDrivePintar();
    if (opts.interactivo) mostrarEnBarra("✓ Copia guardada en Drive a las " + niaDriveHora(Date.now()) + " (" + nombre + ").");
    return { ok: true, subido: subido };
  } catch (e) {
    // Carpeta borrada a mano en Drive: se olvida y se recrea al reintentar.
    if (e && e.status === 404) niaDriveGuardarEstado({ folderId: null });
    niaDriveUltimoError = mensajeErrorDrive(e);
    niaDrivePintar();
    if (opts.interactivo) mostrarEnBarra("⚠ " + niaDriveUltimoError);
    return { ok: false, error: e };
  } finally {
    niaDriveEnCurso = false;
    niaDrivePintar();
  }
}
async function niaDriveConectar() {
  const inp = document.getElementById("inpDriveClientId");
  const clientId = String((inp && inp.value) || "").trim();
  const validacionDrive = validarClientIdGoogle(clientId);
  if (!validacionDrive.ok) {
    niaDriveUltimoError = validacionDrive.mensaje;
    niaDrivePintar();
    mostrarEnBarra("⚠ " + validacionDrive.mensaje);
    return;
  }
  niaDriveGuardarEstado({ clientId: clientId });
  niaDriveToken = null; niaDriveTokenExp = 0;
  try {
    await niaDrivePedirToken(true);
    niaDriveGuardarEstado({ connected: true });
    niaDriveUltimoError = "";
    niaDrivePintar();
    mostrarEnBarra("✓ Conectado con Google. Haciendo la primera copia en Drive…");
    await niaDriveCopiar({ forzar: true, interactivo: true });
  } catch (e) {
    niaDriveUltimoError = mensajeErrorDrive(e);
    niaDrivePintar();
    mostrarEnBarra("⚠ " + niaDriveUltimoError);
  }
}
function niaDriveDesconectar() {
  const token = niaDriveToken;
  niaDriveToken = null; niaDriveTokenExp = 0;
  niaDriveGuardarEstado({ connected: false, folderId: null, lastHash: null });
  niaDriveUltimoError = "";
  niaDrivePintar();
  mostrarEnBarra("Copia en Drive desconectada. Las copias que ya están en tu Drive se quedan ahí.");
  try {
    if (token && window.google && google.accounts && google.accounts.oauth2) google.accounts.oauth2.revoke(token, function () {});
  } catch (e) {}
}
if (typeof document !== "undefined") {
  const bConectar = document.getElementById("btnDriveConectar");
  if (bConectar) bConectar.onclick = function () { niaDriveConectar(); };
  const bAhoraDrive = document.getElementById("btnDriveGuardarAhora");
  if (bAhoraDrive) bAhoraDrive.onclick = function () { niaDriveCopiar({ forzar: true, interactivo: true }); };
  const bDesconectar = document.getElementById("btnDriveDesconectar");
  if (bDesconectar) bDesconectar.onclick = function () { niaDriveDesconectar(); };
  const bSideDrive = document.getElementById("btnSideDrive");
  if (bSideDrive) bSideDrive.onclick = function () {
    try { switchPage("manual"); } catch (e) {}
    const card = document.getElementById("niaDriveCard");
    if (card) setTimeout(function () { card.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
  };
  niaDrivePintar();
  // Cada minuto: si no está conectado no hace nada; si lo está, copia
  // solo cuando algo cambió. La primera comprobación espera unos
  // segundos a que la app termine de cargar los libros.
  setInterval(function () { niaDriveCopiar({}); }, DRIVE_INTERVAL_MS);
  setTimeout(function () { if (niaDriveEstado().connected) niaDriveCopiar({}); }, 5000);
}

// ---------- V516: recuadro «💬 Dile a la IA qué hacer» ----------
// David (2026-12-11 19:51): «Quiero que aparezca un recuadro donde le
// pueda escribir directamente a la IA… quiero que me revises todos,
// quiero que continúes con todos los capítulos que faltan, quiero
// que me hagas la carátula de todos». La orden la interpreta el motor
// activo (LM Studio o el que esté) como un plan JSON validado contra
// el catálogo real (src/ordenes.js); si el motor no responde o no
// devuelve nada aprovechable, respaldo por palabras. El plan se
// enseña en español claro y NADA se encola hasta pulsar «Hacerlo».
// Al hacerlo, todo entra en la cola de siempre (pausa, hora
// programada, guardado cada minuto y reanudación tras actualizar).
const NIA_ORDENES_KEY = "nIA_studio_v5:ordenes_ia"; // por perfil (envoltorio)
let niaOrdenPendiente = null; // { orden, plan, trabajos, via } sin confirmar
function niaOrdenesHistorial() {
  try { return JSON.parse(localStorage.getItem(NIA_ORDENES_KEY) || "[]") || []; }
  catch (e) { return []; }
}
function niaOrdenesGuardarHistorial(entrada) {
  try {
    const lista = niaOrdenesHistorial();
    lista.unshift(entrada);
    localStorage.setItem(NIA_ORDENES_KEY, JSON.stringify(lista.slice(0, 8)));
  } catch (e) {}
  niaGuardarAjustesEnOrdenador(); // V531: historial también en la carpeta
  niaOrdenesPintarHistorial();
}
function niaOrdenesPintarHistorial() {
  const el = document.getElementById("niaOrdenHistorial");
  if (!el) return;
  const lista = niaOrdenesHistorial();
  el.innerHTML = lista.length
    ? "<div style=\"font-weight:700;margin-bottom:2px\">Últimas órdenes</div>" +
      lista.map(function (x) {
        return "<div style=\"margin-top:2px\">• " + esc(x.hora || "") + " «" + esc(x.orden || "") +
          "» → " + esc(x.resultado || "") + "</div>";
      }).join("")
    : "";
}
function niaLibrosResumenOrden() {
  return ((typeof DB_BOOKS !== "undefined" && DB_BOOKS && DB_BOOKS.libros) || []).map(function (b) {
    return {
      id: b.id, titulo: b.titulo || "Sin título",
      capsHechos: (typeof capitulosCompletos === "function") ? capitulosCompletos(b) : 0,
      capsTotal: (typeof capitulosTotales === "function") ? capitulosTotales(b) : (b.numCaps || 30),
      tieneCaratula: !!b.caratulaDataUrl,
      faltasBtns: (typeof faltasLibro === "function") ? faltasLibro(b).map(function (f) { return f.btn; }) : [],
    };
  });
}
function niaLibroActivoIdOrden() {
  if (typeof VIEW_BOOK !== "undefined" && VIEW_BOOK && VIEW_BOOK.id) return VIEW_BOOK.id;
  if (typeof DB_BOOKS !== "undefined" && DB_BOOKS && DB_BOOKS.activo) return DB_BOOKS.activo;
  const libros = niaLibrosResumenOrden();
  return libros.length ? libros[0].id : null;
}
function niaRegistrarHumanizarEnCola() {
  // JOB_HANDLERS se declara después de este bloque en index.html: se
  // registra al usarlo, para que el trabajo sobreviva a recargar y a
  // la autoactualización como cualquier otro de la cola.
  try {
    if (typeof JOB_HANDLERS !== "undefined" && !JOB_HANDLERS.niaHumanizarLocal) {
      JOB_HANDLERS.niaHumanizarLocal = async function () {
        const res = await niaHumanizarLibroLocal();
        if (res) mostrarEnBarra("✓ Humanizado en local «" + ((CUR_BOOK && CUR_BOOK.titulo) || "libro") +
          "»: IA " + formatIa(computeIaScore(res.despuesTxt).ia) + " (suelo 2%).");
        return res;
      };
    }
  } catch (e) {}
}
function niaOrdenMensaje(html) {
  const el = document.getElementById("niaOrdenResultado");
  if (el) el.innerHTML = html;
}
async function niaOrdenInterpretar(orden) {
  const libros = niaLibrosResumenOrden();
  const activoId = niaLibroActivoIdOrden();
  let plan = null, via = "";
  try {
    const prompt = construirPromptOrden(orden, libros, activoId);
    const r = await pedirJsonEscalado({
      llamar: function (extra) {
        return runPrompt(prompt + (extra || ""), "quick",
          "Eres un intérprete de órdenes. Respondes SOLO con el JSON del plan, sin texto antes ni después.",
          { maxTokens: 600 });
      },
    });
    plan = validarPlanIA(r.obj, libros, activoId);
    if (plan) via = "ia";
  } catch (e) { plan = null; }
  if (!plan) {
    plan = interpretarPorPalabras(orden, libros, activoId);
    if (plan) via = "palabras";
  }
  return { plan: plan, via: via, libros: libros, activoId: activoId };
}
async function niaOrdenEnviar() {
  const ta = document.getElementById("niaOrdenTexto");
  const btn = document.getElementById("niaOrdenEnviar");
  const orden = ta ? ta.value.trim() : "";
  if (!orden) { niaOrdenMensaje("Escribe primero qué quieres que haga, con tus palabras."); return; }
  if (esOrdenDestructiva(orden)) {
    niaOrdenPendiente = null;
    niaOrdenMensaje("<b>⚠ " + esc(MENSAJE_DESTRUCTIVA) + "</b>");
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Entendiendo tu orden…"; }
  niaOrdenMensaje("⏳ Le estoy preguntando a la IA qué has querido decir…");
  try {
    const r = await niaOrdenInterpretar(orden);
    if (!r.plan) {
      niaOrdenPendiente = null;
      niaOrdenMensaje("<b>No he entendido esa orden y no voy a adivinar.</b> Prueba con algo como " +
        "«Revísame todos los libros», «Continúa con todos los capítulos que faltan», " +
        "«Hazme la carátula de todos» o «Revisa este libro». No se ha encolado nada.");
      return;
    }
    const trabajos = planATrabajos(r.plan, r.libros, r.activoId);
    niaOrdenPendiente = { orden: orden, plan: r.plan, trabajos: trabajos, via: r.via };
    const notaVia = r.via === "palabras"
      ? "<div style=\"margin-top:4px\">(La IA no ha respondido o no ha devuelto un plan válido: lo he interpretado yo por las palabras de tu orden.)</div>"
      : "";
    const lista = trabajos.length
      ? "<div style=\"margin-top:6px\">" + trabajos.map(function (t) {
          return "<div>• " + esc(t.etiqueta) + "</div>";
        }).join("") + "</div>"
      : "";
    niaOrdenMensaje("<b>" + esc(textoPlan(r.plan, trabajos, r.libros, r.activoId)) + "</b>" + notaVia + lista +
      (trabajos.length
        ? "<div class=\"row\" style=\"margin-top:10px;gap:8px\">" +
          "<button type=\"button\" class=\"btn primary\" id=\"niaOrdenHacerlo\" style=\"padding:10px 22px;font-size:1.02rem;font-weight:800\">✓ Hacerlo</button>" +
          "<button type=\"button\" class=\"btn\" id=\"niaOrdenCancelar\" style=\"padding:10px 18px\">Cancelar</button></div>"
        : ""));
    const bHacer = document.getElementById("niaOrdenHacerlo");
    if (bHacer) bHacer.onclick = niaOrdenHacerlo;
    const bCancelar = document.getElementById("niaOrdenCancelar");
    if (bCancelar) bCancelar.onclick = function () {
      niaOrdenPendiente = null;
      niaOrdenMensaje("Cancelado. No se ha encolado nada.");
    };
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Enviar"; }
  }
}
// Encola trabajos de una orden omitiendo los que ya están en cola o
// en ejecución. Lo usan el recuadro (tras pulsar «Hacerlo») y el
// buzón del móvil V527 (la confirmación es el mensaje a Muse).
function niaEncolarTrabajosOrden(trabajos) {
  niaRegistrarHumanizarEnCola();
  let encolados = 0, omitidos = 0;
  (trabajos || []).forEach(function (t) {
    const yaEsta = (typeof JOB_QUEUE !== "undefined" && JOB_QUEUE.some(function (j) {
        return j.btnId === t.btnId && j.bookId === t.libroId;
      })) || (typeof JOB_RUNNING !== "undefined" && JOB_RUNNING &&
        JOB_RUNNING.btnId === t.btnId && JOB_RUNNING.bookId === t.libroId);
    if (yaEsta) { omitidos++; return; }
    enqueueJob(t.etiqueta, function () {
      niaRegistrarHumanizarEnCola();
      if (typeof JOB_HANDLERS !== "undefined" && JOB_HANDLERS[t.btnId]) return JOB_HANDLERS[t.btnId](t.libroId);
      const el = document.getElementById(t.btnId);
      if (el) el.click();
    }, t.btnId, t.libroId);
    encolados++;
  });
  return { encolados: encolados, omitidos: omitidos };
}
function niaOrdenHacerlo() {
  const p = niaOrdenPendiente;
  if (!p || !p.trabajos.length) return;
  niaOrdenPendiente = null;
  const r = niaEncolarTrabajosOrden(p.trabajos);
  const encolados = r.encolados, omitidos = r.omitidos;
  const hora = new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  const resultado = encolados + " trabajo(s) encolado(s)" +
    (omitidos ? " · " + omitidos + " ya estaba(n) en cola" : "");
  niaOrdenesGuardarHistorial({ hora: hora, orden: p.orden, resultado: resultado });
  niaOrdenMensaje("<b>✓ " + esc(resultado) + ".</b> Van en orden en la cola de siempre: " +
    "míralos en <b>📋 Pendientes</b> y en la barra superior. Se guarda todo cada minuto " +
    "y, si la app se actualiza, la cola se reanuda sola.");
  mostrarEnBarra("✓ Orden encolada: " + resultado + ". Progreso en 📋 Pendientes.");
  const ta = document.getElementById("niaOrdenTexto");
  if (ta) ta.value = "";
}
function niaMontarRecuadroOrdenes() {
  if (typeof document === "undefined" || document.getElementById("niaOrdenCard")) return;
  const destino = document.querySelector(".main-inner");
  if (!destino) return;
  const card = document.createElement("div");
  card.className = "card";
  card.id = "niaOrdenCard";
  card.style.cssText = "border:2px solid var(--primary);padding:12px 14px";
  card.innerHTML =
    "<h2 style=\"margin:0 0 4px\">💬 Dile a la IA qué hacer</h2>" +
    "<p class=\"desc\" style=\"margin:0 0 8px\">Escríbele directamente a la IA (LM Studio o la que esté puesta) " +
    "con tus palabras. Te enseño el plan antes de encolar nada, y nunca borra libros ni texto.</p>" +
    "<textarea id=\"niaOrdenTexto\" rows=\"2\" placeholder=\"Ej.: revísame todos y hazme la carátula de los que no tienen\" " +
    "style=\"width:100%;box-sizing:border-box;font-size:1rem;padding:8px\"></textarea>" +
    "<div class=\"row\" style=\"margin-top:8px;gap:6px;flex-wrap:wrap;align-items:center\">" +
    "<button type=\"button\" class=\"btn primary\" id=\"niaOrdenEnviar\" style=\"padding:10px 26px;font-size:1.05rem;font-weight:800\">Enviar</button>" +
    ["Revísame todos los libros", "Continúa con todos los capítulos que faltan",
     "Hazme la carátula de todos", "Revisa este libro"].map(function (ej) {
      return "<button type=\"button\" class=\"btn sm niaOrdenEjemplo\">" + esc(ej) + "</button>";
    }).join("") +
    "</div>" +
    "<div id=\"niaOrdenResultado\" style=\"margin-top:10px;font-size:0.95rem;line-height:1.45\"></div>" +
    "<div id=\"niaMovilEstado\" style=\"margin-top:10px;font-size:0.9rem;line-height:1.45;border-top:1px solid var(--border,#ccc);padding-top:8px\"></div>" +
    "<div id=\"niaOrdenHistorial\" style=\"margin-top:10px;font-size:0.85rem;color:var(--muted)\"></div>";
  destino.insertBefore(card, destino.firstChild);
  document.getElementById("niaOrdenEnviar").onclick = function () { niaOrdenEnviar(); };
  card.querySelectorAll(".niaOrdenEjemplo").forEach(function (b) {
    b.onclick = function () {
      const ta = document.getElementById("niaOrdenTexto");
      if (ta) { ta.value = b.textContent.trim(); ta.focus(); }
    };
  });
  const ta = document.getElementById("niaOrdenTexto");
  if (ta) ta.addEventListener("keydown", function (e) {
    // Enter envía; Mayús+Enter sigue escribiendo en otra línea.
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); niaOrdenEnviar(); }
  });
  niaOrdenesPintarHistorial();
  niaRegistrarHumanizarEnCola();
  if (typeof niaMovilPintar === "function") niaMovilPintar();
}
// ---------- V527: buzón de órdenes desde el móvil (Muse) ----------
// David (2026-12-12): «Querría poder controlar la web de Iris
// Alcázar con Muse desde el móvil, para poder crear algún libro y
// demás mientras estoy de viaje». Muse no puede entrar en esta
// pestaña: deja las órdenes en `_ordenes_movil.json` dentro de la
// carpeta «Iris Alcázar» de Google Drive y esta app las recoge cada
// minuto de la carpeta principal y de la segunda/espejo (la de
// Drive puede ser cualquiera de las dos). Se ejecutan sin
// confirmación en el PC —la confirmación es su mensaje a Muse—
// pero solo acciones no destructivas + crear un libro nuevo. El
// resultado se devuelve en `_ordenes_movil_estado.json` (principal
// y espejo) para que Cuqui lo lea desde Drive y se lo cuente. El
// archivo de órdenes nunca se sobrescribe desde aquí.
const NIA_MOVIL_KEY = "nIA_studio_v5:ordenes_movil_estado";
let niaMovilEnCurso = false;
let niaMovilUltima = null;        // último estado procesado en esta sesión
let niaMovilEstadoHashEscrito = "";
let niaMovilUltimoError = "";
function niaMovilEstadosLocales() {
  try { return parseEstadoMovil(localStorage.getItem(NIA_MOVIL_KEY) || "[]"); }
  catch (e) { return []; }
}
function niaMovilGuardarEstadosLocales(estados) {
  try { localStorage.setItem(NIA_MOVIL_KEY, JSON.stringify((estados || []).slice(-ORDENES_MOVIL_ESTADOS_MAX))); }
  catch (e) {}
}
function niaMovilCarpetas() {
  const lista = [];
  try {
    if (typeof DIR_HANDLE !== "undefined" && DIR_HANDLE && !FILE_PENDING) {
      lista.push({ handle: DIR_HANDLE, nombre: DIR_HANDLE.name, rol: "principal" });
    }
    if (typeof DIR_HANDLE_2 !== "undefined" && DIR_HANDLE_2 && ESPEJO_OK) {
      lista.push({ handle: DIR_HANDLE_2, nombre: DIR_HANDLE_2.name, rol: "segunda" });
    }
  } catch (e) { /* DIR_HANDLE aún no declarado en el arranque */ }
  return lista;
}
function niaMovilListoParaEjecutar() {
  try {
    return niaMovilCarpetas().length > 0 &&
      typeof DISCO_CARGADO !== "undefined" && DISCO_CARGADO &&
      !(typeof window !== "undefined" && window.NIA_RESCATE_PENDIENTE) &&
      typeof DB_BOOKS !== "undefined" && DB_BOOKS && (DB_BOOKS.libros || []).length > 0;
  } catch (e) { return false; }
}
function niaMovilPintar() {
  const el = typeof document !== "undefined" && document.getElementById("niaMovilEstado");
  if (!el) return;
  try {
    const carpetas = niaMovilCarpetas();
    let html;
    if (!carpetas.length) {
      html = "<b>📱 Órdenes desde el móvil:</b> aún no están activas. Crea la carpeta " +
        "«Iris Alcázar» en Google Drive y elígela en <b>Manual → Copias</b> como carpeta " +
        "principal o como segunda; a partir de ahí reviso tu buzón de órdenes cada minuto.";
    } else if (typeof window !== "undefined" && window.NIA_RESCATE_PENDIENTE) {
      html = "<b>📱 Órdenes desde el móvil:</b> en espera hasta que entres en tu perfil " +
        "con tus libros (aviso de rescate). No ejecuto nada desde un perfil vacío.";
    } else if (typeof DISCO_CARGADO === "undefined" || !DISCO_CARGADO) {
      html = "<b>📱 Órdenes desde el móvil:</b> cargando tu carpeta de libros; en cuanto " +
        "esté fusionada reviso el buzón y luego cada minuto.";
    } else {
      html = "<b>📱 Órdenes desde el móvil: activas.</b> Reviso la carpeta «" +
        esc(carpetas[0].nombre) + "»" +
        (carpetas[1] ? " y la segunda «" + esc(carpetas[1].nombre) + "»" : "") +
        " cada minuto: déjame la orden con Muse desde el móvil («crea un libro…», " +
        "«revísame todos»…) y la hago aquí. Si el PC está apagado, la orden espera en " +
        "Drive y se hace al abrir la app. Nunca borro libros ni texto.";
    }
    const estados = niaMovilEstadosLocales();
    const ultima = niaMovilUltima || estados[estados.length - 1];
    if (ultima) {
      html += "<div style=\"margin-top:4px\">Última orden del móvil: «" +
        esc(String(ultima.texto || "").slice(0, 160)) + "» → " + esc(ultima.detalle || ultima.estado || "") + "</div>";
    }
    if (niaMovilUltimoError) {
      html += "<div style=\"margin-top:4px\">⚠ " + esc(niaMovilUltimoError) + " Se reintenta en un minuto.</div>";
    }
    el.innerHTML = html;
  } catch (e) {
    el.textContent = "📱 Órdenes desde el móvil: reviso la carpeta de libros cada minuto.";
  }
}
async function niaMovilLeerArchivo(handle, nombre) {
  try {
    const fh = await handle.getFileHandle(nombre);
    const file = await fh.getFile();
    if (file.size > ORDENES_MOVIL_MAX_BYTES) return { error: "el archivo «" + nombre + "» es demasiado grande" };
    return { texto: await file.text() };
  } catch (e) {
    if (e && (e.name === "NotFoundError" || /not found/i.test(String(e.message || "")))) return null;
    return { error: "no pude leer «" + nombre + "» (" + String(e && e.message || e).slice(0, 120) + ")" };
  }
}
async function niaMovilInterpretarConMotor(orden, libros, activoId) {
  try {
    const prompt = construirPromptOrden(orden, libros, activoId);
    const r = await pedirJsonEscalado({
      llamar: function (extra) {
        return runPrompt(prompt + (extra || ""), "quick",
          "Eres un intérprete de órdenes. Respondes SOLO con el JSON del plan, sin texto antes ni después.",
          { maxTokens: 600 });
      },
    });
    return validarPlanIA(r.obj, libros, activoId);
  } catch (e) { return null; }
}
function niaMovilEstadoBase(orden, estado, detalle, extra) {
  return Object.assign({
    id: orden.id, fecha: new Date().toISOString(), estado: estado,
    detalle: detalle, texto: String(orden.texto || "").slice(0, 500),
    origen: orden.origen || "Muse móvil", app: ORDENES_VERSION,
  }, extra || {});
}
async function niaMovilEjecutarOrden(orden) {
  const texto = String(orden.texto || "");
  if (esOrdenDestructiva(texto)) {
    return niaMovilEstadoBase(orden, "rechazada", MENSAJE_DESTRUCTIVA);
  }
  // Crear un libro nuevo (el caso de viaje de David).
  const crear = parseCrearLibroMovil(texto);
  if (crear) {
    const tituloBuscado = normalizarOrden(crear.titulo);
    const existente = tituloBuscado
      ? (DB_BOOKS.libros || []).find(function (b) { return normalizarOrden(b.titulo) === tituloBuscado; })
      : null;
    const acciones = accionesTrasCrearMovil(texto);
    if (existente) {
      let detalle = "Ya existía un libro titulado «" + (existente.titulo || crear.titulo) +
        "»: no he creado ningún duplicado.";
      let trabajos = [];
      if (acciones.length) {
        const plan = { acciones: acciones.map(function (a) {
          return { accion: a, alcance: "libro", libroId: existente.id };
        }) };
        trabajos = planATrabajos(plan, niaLibrosResumenOrden(), existente.id);
        const r = niaEncolarTrabajosOrden(trabajos);
        detalle += " Trabajos encolados sobre ese libro: " + r.encolados +
          (r.omitidos ? " (" + r.omitidos + " ya estaba(n) en cola)" : "") + ".";
      }
      return niaMovilEstadoBase(orden, "ya-existia", detalle, {
        libro: existente.titulo || crear.titulo,
        trabajos: trabajos.map(function (t) { return t.etiqueta; }),
      });
    }
    const titulo = crear.titulo || "Nueva novela desde el móvil";
    const nb = makeBook(titulo, {
      numCaps: crear.numCaps,
      sinopsis: crear.idea || "",
      braindump: crear.idea ? (titulo + "\n" + crear.idea) : "",
    });
    if (typeof sincronizarCapitulos === "function") sincronizarCapitulos(nb);
    DB_BOOKS.libros.push(nb);
    // No se cambia el libro abierto: si David está en el PC, sigue donde estaba.
    try { scheduleDiskSave([nb.id]); } catch (e) {}
    try { if (typeof renderSidebar === "function") renderSidebar(); } catch (e) {}
    let trabajos = [], encolados = 0, omitidos = 0;
    if (acciones.length) {
      const plan = { acciones: acciones.map(function (a) {
        return { accion: a, alcance: "libro", libroId: nb.id };
      }) };
      trabajos = planATrabajos(plan, niaLibrosResumenOrden(), nb.id);
      const r = niaEncolarTrabajosOrden(trabajos);
      encolados = r.encolados; omitidos = r.omitidos;
    }
    let guardado = "";
    try {
      const g = await niaDiscoGuardar({ forzar: true });
      guardado = g && g.ok ? " Guardado ya en la carpeta (y en el espejo si está conectado)."
        : " Queda guardado en este navegador y se volcará a la carpeta en el guardado de cada minuto.";
    } catch (e) {
      guardado = " Queda guardado en este navegador y se volcará a la carpeta en el guardado de cada minuto.";
    }
    const detalle = "Libro creado: «" + titulo + "» (" + crear.numCaps + " capítulos" +
      (crear.idea ? ", con tu idea en la Biblia" : "") + ")." +
      (acciones.length
        ? " Trabajos encolados: " + encolados + (omitidos ? " (" + omitidos + " ya estaba(n) en cola)" : "") + "."
        : "") + guardado;
    mostrarEnBarra("📱 Orden del móvil hecha: " + detalle);
    return niaMovilEstadoBase(orden, acciones.length ? "encolada" : "hecha", detalle, {
      libro: titulo, trabajos: trabajos.map(function (t) { return t.etiqueta; }),
    });
  }
  // Resto del catálogo: primero por palabras, luego el motor activo.
  const libros = niaLibrosResumenOrden();
  const activoId = niaLibroActivoIdOrden();
  let plan = interpretarPorPalabras(texto, libros, activoId);
  if (!plan) plan = await niaMovilInterpretarConMotor(texto, libros, activoId);
  if (!plan) {
    return niaMovilEstadoBase(orden, "no-entendida",
      "No he entendido esa orden y no he encolado nada, por no adivinar. " +
      "Prueba con «revísame todos los libros», «continúa con los capítulos que faltan», " +
      "«hazme la carátula de todos» o «crea un libro nuevo titulado… sobre…».");
  }
  const trabajos = planATrabajos(plan, libros, activoId);
  if (!trabajos.length) {
    return niaMovilEstadoBase(orden, "hecha",
      "Entendido (" + textoPlan(plan, trabajos, libros, activoId) + ") No había ningún trabajo que encolar.");
  }
  const r = niaEncolarTrabajosOrden(trabajos);
  const detalle = textoPlan(plan, trabajos, libros, activoId) +
    " Encolados: " + r.encolados + (r.omitidos ? " · " + r.omitidos + " ya estaba(n) en cola" : "") + ".";
  mostrarEnBarra("📱 Orden del móvil encolada: " + r.encolados + " trabajo(s). Progreso en 📋 Pendientes.");
  return niaMovilEstadoBase(orden, "encolada", detalle, {
    trabajos: trabajos.map(function (t) { return t.etiqueta; }),
  });
}
async function niaMovilRevisarBuzon() {
  if (niaMovilEnCurso) return;
  const carpetas = niaMovilCarpetas();
  if (!carpetas.length || !niaMovilListoParaEjecutar()) { niaMovilPintar(); return; }
  niaMovilEnCurso = true;
  try {
    let estados = niaMovilEstadosLocales();
    const buzones = [], estadosCarpeta = [], textosEstadoCarpeta = [], erroresArchivo = [];
    for (const carpeta of carpetas) {
      const leidoEstado = await niaMovilLeerArchivo(carpeta.handle, ORDENES_MOVIL_ESTADO_FILE);
      if (leidoEstado && leidoEstado.texto != null) {
        textosEstadoCarpeta.push(leidoEstado.texto);
        estadosCarpeta.push(parseEstadoMovil(leidoEstado.texto));
      }
      const leidoBuzon = await niaMovilLeerArchivo(carpeta.handle, ORDENES_MOVIL_FILE);
      if (!leidoBuzon) continue;
      if (leidoBuzon.error) {
        erroresArchivo.push({ id: "buzon-error-" + hashTextoOrden(carpeta.rol + leidoBuzon.error), detalle: leidoBuzon.error });
        continue;
      }
      const parseado = parseBuzonMovil(leidoBuzon.texto);
      if (!parseado.ok) {
        erroresArchivo.push({
          id: "buzon-mal-" + hashTextoOrden(leidoBuzon.texto),
          detalle: parseado.error || "el archivo de órdenes no se pudo leer",
        });
      } else {
        buzones.push(parseado.ordenes);
        if (parseado.errores && parseado.errores.length) {
          erroresArchivo.push({
            id: "buzon-avisos-" + hashTextoOrden(leidoBuzon.texto),
            detalle: parseado.errores.join("; "),
          });
        }
      }
    }
    estados = fusionarEstadosMovil([estados].concat(estadosCarpeta));
    const procesados = new Set(estados.map(function (e) { return e.id; }));
    let huboNovedad = false;
    for (const err of erroresArchivo) {
      if (procesados.has(err.id)) continue;
      const estado = {
        id: err.id, fecha: new Date().toISOString(), estado: "error",
        detalle: "No he ejecutado nada de ese buzón: " + err.detalle + ".",
        texto: "", origen: "Muse móvil", app: ORDENES_VERSION,
      };
      estados = fusionarEstadosMovil([estados, [estado]]);
      procesados.add(err.id);
      niaMovilUltima = estado;
      huboNovedad = true;
      niaMovilGuardarEstadosLocales(estados);
    }
    const nuevas = fusionarBuzonesMovil(buzones).filter(function (o) { return !procesados.has(o.id); });
    for (const orden of nuevas) {
      let estado;
      try { estado = await niaMovilEjecutarOrden(orden); }
      catch (e) {
        estado = niaMovilEstadoBase(orden, "error",
          "No se pudo hacer: " + String(e && e.message || e).slice(0, 200) + ". No se ha borrado nada.");
      }
      estados = fusionarEstadosMovil([estados, [estado]]);
      procesados.add(orden.id);
      niaMovilUltima = estado;
      huboNovedad = true;
      // Idempotencia inmediata: si la app se cierra o se actualiza
      // ahora, esta orden no se repite al volver.
      niaMovilGuardarEstadosLocales(estados);
      try {
        niaOrdenesGuardarHistorial({
          hora: new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
          orden: "📱 " + String(orden.texto || "").slice(0, 120),
          resultado: estado.detalle,
        });
      } catch (e) {}
    }
    niaMovilGuardarEstadosLocales(estados);
    // Devolver el estado a la carpeta (principal y espejo) para que
    // Cuqui lo lea desde Drive. Solo si cambió, para no escribir
    // cada minuto sin necesidad. Nunca se toca el archivo de órdenes.
    const fechaEstado = estados.length ? estados[estados.length - 1].fecha : "";
    const payload = estadoMovilPayload(estados, ORDENES_VERSION, fechaEstado);
    const hash = hashTextoOrden(payload);
    const faltaEnCarpeta = textosEstadoCarpeta.length < carpetas.length ||
      textosEstadoCarpeta.some(function (t) { return t !== payload; });
    if (hash !== niaMovilEstadoHashEscrito && (huboNovedad || faltaEnCarpeta)) {
      try {
        await writeFileIn(ORDENES_MOVIL_ESTADO_FILE, payload);
        niaMovilEstadoHashEscrito = hash;
        niaMovilUltimoError = "";
      } catch (e) {
        niaMovilUltimoError = "La orden se ha hecho, pero no pude dejar el resultado en la carpeta (" +
          String(e && e.message || e).slice(0, 140) + ").";
      }
    } else if (hash === niaMovilEstadoHashEscrito) {
      niaMovilUltimoError = "";
    }
  } catch (e) {
    niaMovilUltimoError = "No pude revisar el buzón del móvil (" +
      String(e && e.message || e).slice(0, 140) + ").";
  } finally {
    niaMovilEnCurso = false;
    niaMovilPintar();
  }
}
if (typeof document !== "undefined") {
  // Al arrancar (tras cargar/fusionar la carpeta) y luego cada minuto.
  setTimeout(function () { niaMovilRevisarBuzon(); }, 8000);
  setTimeout(function () { niaMovilRevisarBuzon(); }, 25000);
  setTimeout(function () { niaMovilRevisarBuzon(); }, 45000);
  setInterval(function () { niaMovilRevisarBuzon(); }, ORDENES_MOVIL_INTERVAL_MS);
}

if (typeof document !== "undefined") niaMontarRecuadroOrdenes();

// ---------- V516: banner de rescate al arrancar ----------
// Si este perfil solo tiene libros vacíos y los libros con texto
// están en otro perfil de la carpeta (o falta el permiso de la
// carpeta), se dice en grande, con botones de un clic, y este perfil
// vacío no escribe su índice/estado encima del de verdad.
// V523: ir al perfil con los libros, con señal visible de que el
// clic ha funcionado y con camino directo si el selector de perfiles
// aún no se ha montado (antes el botón podía no hacer nada visible y
// David veía el aviso «todo el rato»).
function niaIrAlPerfilConLibros(boton, perfilDestino) {
  const destino = perfilDestino === "Iris Alcázar" ? "Ares Iriarte" : perfilDestino;
  if (boton) { boton.disabled = true; boton.textContent = "Abriendo tu perfil con tus libros…"; }
  if (typeof window.nIAbrirPerfil === "function") { window.nIAbrirPerfil(destino); return; }
  try { sessionStorage.setItem("nIA_perfil", destino); } catch (e) {}
  try { localStorage.setItem("nIA_perfil_activo", destino); } catch (e) {}
  location.reload();
}
function niaMostrarRescate(decision, contexto) {
  if (typeof document === "undefined" || !decision || !decision.mostrar) return;
  // V532: el rescate por historial (con su botón de recuperar) no se
  // tapa con el aviso de permiso/sin carpeta: aquel ya trae también
  // el botón de recargar desde la carpeta.
  if (decision.tipo !== "historial" && window.NIA_RESCATE_PENDIENTE &&
      window.NIA_RESCATE_PENDIENTE.tipo === "historial" &&
      contenidoLibros((typeof DB_BOOKS !== "undefined" && DB_BOOKS && DB_BOOKS.libros) || []).palabras === 0) {
    return;
  }
  const ctx = contexto || {};
  window.NIA_RESCATE_PENDIENTE = decision;
  let banner = document.getElementById("niaRescateBanner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "niaRescateBanner";
    banner.style.cssText = "position:sticky;top:0;z-index:450;background:#fff7ed;border:3px solid #b45309;" +
      "border-radius:12px;padding:14px 16px;margin:8px;font-size:1rem;line-height:1.5;color:#431407;" +
      "box-shadow:0 8px 28px rgba(0,0,0,.25)";
    const workspace = document.querySelector(".workspace");
    if (workspace && workspace.parentNode) workspace.parentNode.insertBefore(banner, workspace);
    else document.body.insertBefore(banner, document.body.firstChild);
  }
  const perfilActivoVisible = (typeof nombrePerfilVisible === "function")
    ? nombrePerfilVisible(window.NIA_PERFIL || "Principal") : (window.NIA_PERFIL || "Principal");
  let texto = "", botones = "";
  if (decision.tipo === "historial") {
    // V532: arranque vacío con la copia buena en el historial. En
    // sencillo: qué pasa, dónde están los libros y qué botón pulsar.
    texto = "<b>⚠ La app ha arrancado con libros vacíos, pero tus libros están a salvo.</b> " +
      "Ahora mismo solo se ven " + decision.cargados.libros + " libro(s) sin texto, y en la copia del " +
      esc(decision.copiaFecha) + " (" + esc(decision.copiaMotivo) + ") están tus <b>" +
      decision.libros + " libro(s), " + decision.palabras.toLocaleString("es-ES") +
      " palabras</b>. No trabajes ni guardes así: pulsa el botón y te los recupero ahora. " +
      "Mientras tanto, la app no guardará este estado vacío encima de tu disco ni de tus nubes.";
    botones = "<button type=\"button\" class=\"btn primary\" id=\"niaRescateRecuperar\" " +
      "style=\"padding:14px 28px;font-size:1.1rem;font-weight:800\">📚 Recuperar mis " +
      decision.libros + " libros</button>" +
      "<button type=\"button\" class=\"btn\" id=\"niaRescateRecargar\" " +
      "style=\"padding:12px 20px;font-size:1rem\">↻ O recargar desde la carpeta</button>";
  } else if (decision.tipo === "otro-perfil" && decision.destino) {
    const d = decision.destino;
    const nombreDestino = (typeof nombrePerfilVisible === "function")
      ? nombrePerfilVisible(d.perfil) : d.perfil;
    texto = "<b>⚠ Aquí solo hay libros vacíos.</b> Estás en el perfil «" + esc(perfilActivoVisible) +
      "», que no tiene ni una palabra. Tus libros con texto están en el perfil <b>«" + esc(nombreDestino) +
      "»</b> de la carpeta" + (ctx.carpeta ? " «" + esc(ctx.carpeta) + "»" : "") + ": <b>" + d.libros +
      " libro(s), " + d.palabras.toLocaleString("es-ES") + " palabras</b>" +
      (d.titulos && d.titulos.length
        ? " (" + d.titulos.slice(0, 4).map(function (t) { return "«" + esc(t) + "»"; }).join(", ") +
          (d.titulos.length > 4 ? "…" : "") + ")"
        : "") +
      ". No se ha borrado nada: este perfil vacío no va a sobrescribir tus libros.";
    botones = "<button type=\"button\" class=\"btn primary\" id=\"niaRescateIrPerfil\" " +
      "style=\"padding:12px 24px;font-size:1.05rem;font-weight:800\">Ir a mi perfil con mis libros («" +
      esc(nombreDestino) + "»)</button>";
  } else if (decision.tipo === "permiso") {
    texto = "<b>⚠ Aquí solo hay libros vacíos porque aún no se ha podido leer la carpeta.</b> " +
      "Tus libros están en la carpeta" + (ctx.carpeta ? " «" + esc(ctx.carpeta) + "»" : " NOVELAIA") +
      ", pero el navegador pide reconceder el permiso. Un clic y se cargan; no se ha sobrescrito nada.";
    botones = "<button type=\"button\" class=\"btn primary\" id=\"niaRescateRecargar\" " +
      "style=\"padding:12px 24px;font-size:1.05rem;font-weight:800\">↻ Recargar desde la carpeta (dar permiso)</button>";
  } else {
    texto = "<b>⚠ Aquí solo hay libros vacíos y no hay carpeta conectada.</b> " +
      "Si tus libros están en la carpeta NOVELAIA de este ordenador, elígela y se cargan ahora. " +
      "Ojo: la app instalada y la pestaña del navegador no comparten perfil ni carpeta; " +
      "usa siempre la misma para ver tus libros.";
    botones = "<button type=\"button\" class=\"btn primary\" id=\"niaRescateRecargar\" " +
      "style=\"padding:12px 24px;font-size:1.05rem;font-weight:800\">↻ Recargar desde la carpeta (elegir NOVELAIA)</button>";
  }
  // V532: el rescate por historial es bloqueante: sin «Ahora no» que
  // lo esconda y deje a David trabajando sobre libros vacíos.
  banner.innerHTML = "<div>" + texto + "</div>" +
    "<div class=\"row\" style=\"margin-top:10px;gap:8px;flex-wrap:wrap\">" + botones +
    (decision.tipo === "historial" ? "" :
      "<button type=\"button\" class=\"btn\" id=\"niaRescateCerrar\">Ahora no</button>") + "</div>";
  banner.style.display = "";
  const bIr = document.getElementById("niaRescateIrPerfil");
  if (bIr) bIr.onclick = function () { niaIrAlPerfilConLibros(bIr, decision.destino.perfil); };
  const bRec = document.getElementById("niaRescateRecargar");
  if (bRec) bRec.onclick = function () {
    if (typeof recargarDesdeCarpeta === "function") recargarDesdeCarpeta();
  };
  const bRecuperar = document.getElementById("niaRescateRecuperar");
  if (bRecuperar) bRecuperar.onclick = function () {
    niaRecuperarDesdeHistorial(decision, bRecuperar);
  };
  const bCerrar = document.getElementById("niaRescateCerrar");
  if (bCerrar) bCerrar.onclick = function () { banner.style.display = "none"; };
}
function niaOcultarRescate() {
  window.NIA_RESCATE_PENDIENTE = null;
  const banner = typeof document !== "undefined" && document.getElementById("niaRescateBanner");
  if (banner) banner.style.display = "none";
}
// V532: un clic y los libros vuelven desde la copia del historial;
// después se guardan al momento en todas las carpetas (disco
// primero verificado, nubes incluidas) con informe por destino.
async function niaRecuperarDesdeHistorial(decision, boton) {
  if (boton) { boton.disabled = true; boton.textContent = "📚 Recuperando tus libros…"; }
  try {
    const ok = niaRestaurarCopia(decision.copiaId, { skipConfirm: true });
    if (!ok) {
      if (boton) { boton.disabled = false; boton.textContent = "📚 Recuperar mis " + decision.libros + " libros"; }
      return;
    }
    niaOcultarRescate();
    if (typeof renderAll === "function") renderAll();
    mostrarEnBarra("✓ Libros recuperados: " + decision.libros + " libro(s), " +
      decision.palabras.toLocaleString("es-ES") + " palabras. Guardando en tus carpetas…");
    const informe = await niaSubirLibrosANube("Libros recuperados del historial");
    mostrarEnBarra("✓ Libros recuperados: " + decision.libros + " libro(s), " +
      decision.palabras.toLocaleString("es-ES") + " palabras. " + informe);
  } catch (e) {
    showBannerError("No pude recuperar la copia: " +
      String(e && e.message || e).slice(0, 160) +
      ". No se ha borrado nada; prueba «↻ O recargar desde la carpeta».");
    if (boton) { boton.disabled = false; boton.textContent = "📚 Recuperar mis " + decision.libros + " libros"; }
  }
}
// V532: guardado inmediato en TODAS las carpetas de copia (disco
// primero verificado, OneDrive/Drive incluidas) tras importar o
// recuperar libros, sin esperar al guardado de cada minuto. Si un
// destino falla se dice y el guardado de cada minuto lo reintenta;
// nunca se da por subido lo que no se verificó.
async function niaSubirLibrosANube(motivo, alPaso) {
  const plan = planDestinosCopia(niaEstadoDestinosCopia());
  const paso = typeof alPaso === "function" ? alPaso : function () {};
  paso("☁ Subiendo a tus carpetas (disco y nube)…");
  const resultados = await niaGuardarDestinosCopia(plan, paso);
  const hayNube = hayDestinoNube(niaEstadoDestinosCopia());
  let informe = "☁ Subido a tus carpetas: " + informeDestinosCopia(resultados) + ".";
  const fallos = resultados.filter(function (r) { return r.ok !== true && r.ok !== "sin-cambios"; });
  if (fallos.length) {
    informe += " Lo que falló se reintenta solo cada minuto; no des por subido lo marcado ✗.";
  }
  if (!hayNube) {
    informe += " Ojo: no tienes ninguna carpeta de nube (OneDrive/Drive) en la lista, " +
      "así que de momento solo queda en tu disco. Añade una en Manual → Copias " +
      "(«➕ Añadir otra carpeta de copia») y desde entonces se subirá también a la nube.";
  }
  return informe;
}
// V532: carpetas con handle para guardar exportados, disco primero.
function niaCarpetasParaExportar() {
  const lista = [];
  try {
    if (typeof DIR_HANDLE !== "undefined" && DIR_HANDLE) {
      lista.push({ id: "principal",
        etiqueta: "Disco (" + DIR_HANDLE.name + ")",
        handle: DIR_HANDLE, disponible: !FILE_PENDING,
        motivo: FILE_PENDING ? "carpeta pendiente de permiso" : "" });
    } else {
      lista.push({ id: "principal", etiqueta: "Disco", handle: null,
        disponible: false, motivo: "carpeta del disco no elegida todavía" });
    }
    if (typeof DIR_HANDLE_2 !== "undefined" && DIR_HANDLE_2) {
      lista.push({ id: "segunda",
        etiqueta: "Segunda carpeta «" + DIR_HANDLE_2.name + "» (la otra nube)",
        handle: DIR_HANDLE_2, disponible: !!ESPEJO_OK,
        motivo: ESPEJO_OK ? "" : "carpeta pendiente de permiso" });
    }
    if (typeof CARPETAS_EXTRA !== "undefined" && Array.isArray(CARPETAS_EXTRA)) {
      CARPETAS_EXTRA.forEach(function (x) {
        lista.push({ id: x.id,
          etiqueta: "Carpeta de copia «" + (x.etiqueta || x.nombre) + "»",
          handle: x.handle, disponible: x.permiso === "granted",
          motivo: x.permiso === "granted" ? "" : "carpeta pendiente de permiso" });
      });
    }
  } catch (e) { /* carpetas aún no declaradas en el arranque */ }
  return lista;
}
// V532: además de la descarga normal, el archivo exportado se guarda
// en «Exportados» de cada carpeta (disco y nubes), con fecha y sin
// sobrescribir. Sin carpeta de nube se dice en claro y se ofrece
// añadir una, sin bloquear la descarga. Informe visible siempre.
async function niaGuardarExportado(nombre, datos, opts) {
  const o = opts || {};
  const nombreConFecha = nombreExportadoConFecha(nombre, o.fecha || new Date());
  const pintar = function (texto, ofrecerNube) {
    const el = document.getElementById(o.estadoId || "niaExportadosStatus");
    if (el) {
      el.textContent = texto;
      if (ofrecerNube) {
        const btn = document.createElement("button");
        btn.type = "button"; btn.className = "btn sm primary";
        btn.textContent = "☁ Añadir carpeta de nube (Manual → Copias)";
        btn.style.marginLeft = "8px";
        btn.onclick = function () {
          if (typeof switchPage === "function") switchPage("manual");
          const b = document.getElementById("btnAnadirCarpetaCopia");
          if (b) b.scrollIntoView({ behavior: "smooth", block: "center" });
        };
        el.appendChild(btn);
      }
    }
    mostrarEnBarra(texto);
  };
  pintar("☁ Guardando «" + nombreConFecha + "» en «" + CARPETA_EXPORTADOS +
    "» de tus carpetas…");
  try {
    const resultados = await guardarExportadoEnCarpetas(
      niaCarpetasParaExportar(), nombreConFecha, datos, {});
    const hayNube = hayDestinoNube(niaEstadoDestinosCopia());
    let informe = informeExportadoEnCarpetas(resultados, nombreConFecha);
    if (!hayNube) {
      informe += (informe ? " " : "") +
        "Ojo: no tienes ninguna carpeta de nube (OneDrive/Drive) en la lista, " +
        "así que el exportado solo queda en tu disco. Añade una y los próximos " +
        "exportados se subirán también a la nube.";
    }
    pintar(informe, !hayNube);
    return { resultados: resultados, informe: informe, archivo: nombreConFecha };
  } catch (e) {
    const informe = "⚠ La descarga sí se hizo, pero no pude guardar el exportado en tus carpetas: " +
      String(e && e.message || e).slice(0, 160);
    pintar(informe, false);
    return { resultados: [], informe: informe, archivo: nombreConFecha };
  }
}
// Descarga normal del navegador + copia en «Exportados» (V532).
function niaDescargarYGuardarExportado(nombre, blob, opts) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  return niaGuardarExportado(nombre, blob, opts);
}

// ---------- V520: lo primero, el guardado configurado ----------
// David (2026-12-12): «lo primero que tiene que hacer es configurar
// para guardar los datos, tengo muchos libros no los quiero perder».
// Al arrancar, antes de escribir: si los libros de verdad están en
// otro perfil de la carpeta (aunque este perfil tenga algún libro),
// o si no hay disco ni nube donde guardar, se dice en grande con el
// botón que lo arregla. «Seguir así» recuerda la firma y no repite
// el aviso hasta que la situación cambie.
const NIA_GUARDADO_IGNORADO_KEY = "nIA_studio_v5:guardadoArranqueIgnorado";
function niaMostrarGuardadoArranque(decision, contexto) {
  if (typeof document === "undefined" || !decision || !decision.mostrar) return;
  try {
    if (localStorage.getItem(NIA_GUARDADO_IGNORADO_KEY) === decision.firma) return;
  } catch (e) {}
  const ctx = contexto || {};
  let banner = document.getElementById("niaGuardadoBanner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "niaGuardadoBanner";
    banner.style.cssText = "position:sticky;top:0;z-index:460;background:#eff6ff;border:3px solid #1d4ed8;" +
      "border-radius:12px;padding:14px 16px;margin:8px;font-size:1rem;line-height:1.5;color:#172554;" +
      "box-shadow:0 8px 28px rgba(0,0,0,.25)";
    const workspace = document.querySelector(".workspace");
    if (workspace && workspace.parentNode) workspace.parentNode.insertBefore(banner, workspace);
    else document.body.insertBefore(banner, document.body.firstChild);
  }
  const visible = function (p) {
    return (typeof nombrePerfilVisible === "function") ? nombrePerfilVisible(p) : p;
  };
  const estadoGuardado = "Guardado ahora mismo: disco " +
    (decision.discoConectado ? "conectado ✓ (cada minuto si algo cambió)" : "sin conectar") +
    " · nube (OneDrive/Drive) " + (decision.nubeConectada ? "conectada ✓" : "sin conectar") + ".";
  let texto = "", botones = "";
  if (decision.tipo === "perfil-con-libros-ocultos" && decision.destino) {
    const d = decision.destino;
    texto = "<b>🛡 Primero, tus libros a salvo.</b> Estás en el perfil «" +
      esc(visible(decision.perfilActivo)) + "», donde se ven <b>" + decision.activos.libros +
      " libro(s), " + decision.activos.palabras.toLocaleString("es-ES") + " palabras</b>. " +
      "En la carpeta" + (ctx.carpeta ? " «" + esc(ctx.carpeta) + "»" : "") +
      " hay además <b>" + d.libros + " libro(s) con texto (" +
      d.palabras.toLocaleString("es-ES") + " palabras) del perfil «" + esc(visible(d.perfil)) +
      "»</b> que no se ven desde aquí. No se ha borrado ni sobrescrito nada: siguen en tu " +
      "carpeta. Si esos son tus libros de verdad, entra en ese perfil antes de seguir " +
      "escribiendo, para trabajar y guardar sobre ellos. " + estadoGuardado;
    botones = "<button type=\"button\" class=\"btn primary\" id=\"niaGuardadoIrPerfil\" " +
      "style=\"padding:12px 24px;font-size:1.05rem;font-weight:800\">Ir a mi perfil con mis libros («" +
      esc(visible(d.perfil)) + "»)</button>";
  } else if (decision.tipo === "permiso-guardado") {
    texto = "<b>🛡 Primero, el guardado.</b> Tu carpeta" +
      (ctx.carpeta ? " «" + esc(ctx.carpeta) + "»" : " NOVELAIA") +
      " está pendiente de permiso, así que ahora mismo tus libros solo se guardan en este " +
      "navegador. Un clic para dar permiso y vuelve a guardar en disco cada minuto. " +
      estadoGuardado;
    botones = "<button type=\"button\" class=\"btn primary\" id=\"niaGuardadoConectar\" " +
      "style=\"padding:12px 24px;font-size:1.05rem;font-weight:800\">↻ Dar permiso a la carpeta y guardar en disco</button>";
  } else {
    texto = "<b>🛡 Primero configura dónde se guardan tus libros.</b> Ahora mismo solo " +
      "están en este navegador, y si se llena o se limpia se pueden perder. " +
      "<b>1)</b> Conecta la carpeta NOVELAIA de tu disco: desde ahí se guarda solo cada " +
      "minuto, todos los libros empezados, terminados y a medias. <b>2)</b> Si quieres " +
      "además copia en la nube, conecta OneDrive o Drive en Manual → Copias de seguridad. " +
      estadoGuardado;
    botones = "<button type=\"button\" class=\"btn primary\" id=\"niaGuardadoConectar\" " +
      "style=\"padding:12px 24px;font-size:1.05rem;font-weight:800\">💾 Conectar carpeta NOVELAIA (guardar en disco)</button>";
  }
  banner.innerHTML = "<div>" + texto + "</div>" +
    "<div class=\"row\" style=\"margin-top:10px;gap:8px;flex-wrap:wrap\">" + botones +
    "<button type=\"button\" class=\"btn\" id=\"niaGuardadoSeguir\">Seguir así (no avisar de esto)</button></div>";
  banner.style.display = "";
  const bIr = document.getElementById("niaGuardadoIrPerfil");
  if (bIr) bIr.onclick = function () { niaIrAlPerfilConLibros(bIr, decision.destino.perfil); };
  const bCon = document.getElementById("niaGuardadoConectar");
  if (bCon) bCon.onclick = function () {
    if (typeof recargarDesdeCarpeta === "function") recargarDesdeCarpeta();
  };
  const bSeguir = document.getElementById("niaGuardadoSeguir");
  if (bSeguir) bSeguir.onclick = function () {
    try { localStorage.setItem(NIA_GUARDADO_IGNORADO_KEY, decision.firma); } catch (e) {}
    banner.style.display = "none";
  };
}
function niaOcultarGuardadoArranque() {
  const banner = typeof document !== "undefined" && document.getElementById("niaGuardadoBanner");
  if (banner) banner.style.display = "none";
}

// ---------- V517: copia automática en OneDrive cada minuto ----------
// David (2026-12-11 19:56): «que se conecte mejor a onedrive».
// OneDrive es destino de primera clase junto al disco y Drive: cada
// minuto, solo si algo cambió (hash), sube la misma foto que Drive
// (todos los libros con el capítulo en streaming, cola y
// configuración sin claves) a la carpeta de aplicación de OneDrive,
// con la misma rotación. OAuth código+PKCE en ventana emergente, sin
// secreto (PWA estática); el token vive solo en memoria y se renueva
// en silencio con el refresh token mientras la página esté abierta.
// Al recargar, el estado dice «Reconectar con OneDrive» en claro.
const NIA_ONEDRIVE_LS_KEY = "nIA_studio_v5:onedrive";
let niaOneDriveToken = null;
let niaOneDriveTokenExp = 0;
let niaOneDriveRefresh = null;
let niaOneDriveEnCurso = false;
let niaOneDriveUltimoError = "";
function niaOneDriveEstado() {
  try { return JSON.parse(localStorage.getItem(NIA_ONEDRIVE_LS_KEY) || "{}") || {}; }
  catch (e) { return {}; }
}
function niaOneDriveGuardarEstado(patch) {
  const st = Object.assign(niaOneDriveEstado(), patch || {});
  try { localStorage.setItem(NIA_ONEDRIVE_LS_KEY, JSON.stringify(st)); } catch (e) {}
  if (patch && patch.clientId) niaGuardarAjustesEnOrdenador(); // V531
  return st;
}
function niaOneDriveRedirectUri() {
  return location.origin + location.pathname;
}
function niaOneDrivePintar(extra) {
  const st = niaOneDriveEstado();
  const el = document.getElementById("niaOneDriveStatus");
  const side = document.getElementById("niaOneDriveSideStatus");
  const btnConectar = document.getElementById("btnOneDriveConectar");
  const btnAhora = document.getElementById("btnOneDriveGuardarAhora");
  const btnDesconectar = document.getElementById("btnOneDriveDesconectar");
  const inp = document.getElementById("inpOneDriveClientId");
  const uri = document.getElementById("niaOneDriveRedirectUri");
  if (uri) uri.textContent = niaOneDriveRedirectUri();
  if (inp && st.clientId && !inp.value) inp.value = st.clientId;
  let msg, sideMsg;
  if (!st.connected || !st.clientId) {
    msg = "Sin conectar. Pega tu Id. de aplicación (cliente) de Microsoft y pulsa «Conectar con OneDrive» una sola vez; después la copia en OneDrive será automática cada minuto (solo sube si algo ha cambiado).";
    sideMsg = "☁ OneDrive: sin conectar";
  } else if (!niaOneDriveToken && !niaOneDriveRefresh) {
    msg = "⚠ OneDrive estaba conectado, pero la sesión se cerró al recargar (el permiso vive solo en memoria). Pulsa «Reconectar con OneDrive» para seguir con la copia cada minuto." +
      (st.lastOkAt ? " Última copia buena: " + niaDriveHora(st.lastOkAt) + "." : "");
    sideMsg = "☁ OneDrive: reconectar";
  } else if (niaOneDriveUltimoError) {
    msg = "⚠ " + niaOneDriveUltimoError + (st.lastOkAt ? " Última copia buena en OneDrive: " + niaDriveHora(st.lastOkAt) + "." : " Aún no hay ninguna copia en OneDrive.");
    sideMsg = "☁ OneDrive: error (mira Manual → Copia en OneDrive)";
  } else if (st.lastOkAt) {
    msg = "✓ Última copia en OneDrive: " + niaDriveHora(st.lastOkAt) + (st.lastFile ? " · " + st.lastFile : "") +
      ". Al día: se revisa cada minuto y solo sube si algo ha cambiado." + (extra ? " " + extra : "");
    sideMsg = "☁ OneDrive: copia a las " + niaDriveHora(st.lastOkAt) + " ✓";
  } else {
    msg = "Conectado con Microsoft. La primera copia se hará en el siguiente minuto, o pulsa «Guardar en OneDrive ahora».";
    sideMsg = "☁ OneDrive: conectado, primera copia en camino";
  }
  if (el) el.textContent = msg;
  if (side) side.textContent = sideMsg;
  if (btnConectar) btnConectar.textContent = st.connected ? "☁ Reconectar con OneDrive" : "☁ Conectar con OneDrive";
  if (btnAhora) btnAhora.disabled = niaOneDriveEnCurso;
  if (btnDesconectar) btnDesconectar.style.display = st.connected ? "" : "none";
}
async function niaOneDriveTokenDesdeRespuesta(resp) {
  const datos = await resp.json().catch(function () { return {}; });
  if (!resp.ok || !datos.access_token) {
    throw { status: resp.status, message: (datos.error || "") + " " + (datos.error_description || "") };
  }
  niaOneDriveToken = datos.access_token;
  niaOneDriveTokenExp = Date.now() + Math.max(60, (Number(datos.expires_in) || 3600) - 120) * 1000;
  if (datos.refresh_token) niaOneDriveRefresh = datos.refresh_token;
  return niaOneDriveToken;
}
async function niaOneDriveRenovarSilencioso() {
  const st = niaOneDriveEstado();
  if (!niaOneDriveRefresh || !st.clientId) return null;
  const resp = await fetch(ONEDRIVE_AUTH_BASE + "/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: st.clientId, grant_type: "refresh_token",
      refresh_token: niaOneDriveRefresh, scope: ONEDRIVE_SCOPE,
    }).toString(),
  });
  return niaOneDriveTokenDesdeRespuesta(resp);
}
// Pide token: en memoria si vale; si caducó, renovación silenciosa;
// solo con clic (interactivo) abre la ventana de Microsoft.
async function niaOneDrivePedirToken(interactivo) {
  if (niaOneDriveToken && Date.now() < niaOneDriveTokenExp) return niaOneDriveToken;
  if (niaOneDriveRefresh) {
    try { return await niaOneDriveRenovarSilencioso(); }
    catch (e) { niaOneDriveToken = null; niaOneDriveRefresh = null; if (!interactivo) throw e; }
  }
  if (!interactivo) {
    throw { status: 401, message: "token expired: reconectar con OneDrive" };
  }
  const st = niaOneDriveEstado();
  const verificador = generarAleatorioOneDrive(64);
  const estado = generarAleatorioOneDrive(24);
  const desafio = await desafioPkceOneDrive(verificador);
  const url = construirUrlAutorizacionOneDrive({
    clientId: st.clientId, redirectUri: niaOneDriveRedirectUri(),
    codeChallenge: desafio, state: estado,
  });
  const codigo = await new Promise(function (resolve, reject) {
    const ventana = window.open(url, "nia-onedrive", "width=520,height=680");
    if (!ventana) { reject({ message: "popup blocked" }); return; }
    let hecho = false;
    const fin = function (fn, v) {
      if (hecho) return; hecho = true;
      window.removeEventListener("message", alMensaje);
      clearInterval(vigilante);
      fn(v);
    };
    const alMensaje = function (ev) {
      if (ev.origin !== location.origin) return;
      const d = ev.data || {};
      if (d.tipo !== "nia-onedrive-codigo") return;
      if (d.state !== estado) { fin(reject, { message: "state no coincide" }); return; }
      if (d.error) { fin(reject, { message: d.error + " " + (d.error_description || "") }); return; }
      fin(resolve, d.code);
    };
    window.addEventListener("message", alMensaje);
    const vigilante = setInterval(function () {
      if (ventana.closed) fin(reject, { message: "popup closed" });
    }, 500);
    setTimeout(function () { fin(reject, { message: "popup timeout" }); }, 180000);
  });
  const resp = await fetch(ONEDRIVE_AUTH_BASE + "/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: st.clientId, grant_type: "authorization_code",
      code: codigo, redirect_uri: niaOneDriveRedirectUri(),
      code_verifier: verificador, scope: ONEDRIVE_SCOPE,
    }).toString(),
  });
  return niaOneDriveTokenDesdeRespuesta(resp);
}
async function niaOneDriveFetch(url, opts) {
  const o = Object.assign({}, opts || {});
  o.headers = Object.assign({ Authorization: "Bearer " + niaOneDriveToken }, o.headers || {});
  const resp = await fetch(url, o);
  if (!resp.ok) {
    let detalle = "";
    try { detalle = (await resp.text()).slice(0, 300); } catch (e) {}
    if (resp.status === 401) { niaOneDriveToken = null; niaOneDriveTokenExp = 0; }
    throw { status: resp.status, message: detalle || resp.statusText };
  }
  return resp;
}
async function niaOneDriveSubir(nombre, contenido) {
  const bytes = new TextEncoder().encode(contenido);
  const ruta = "/me/drive/special/approot:/" + encodeURIComponent(nombre) + ":";
  if (bytes.length <= 4 * 1024 * 1024) {
    const resp = await niaOneDriveFetch(ONEDRIVE_GRAPH + ruta + "/content", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: bytes,
    });
    return resp.json();
  }
  // Grande (carátulas): sesión de subida por trozos de 5 MiB
  // (múltiplo de 320 KiB, como exige Microsoft Graph).
  const sesion = await (await niaOneDriveFetch(ONEDRIVE_GRAPH + ruta + "/createUploadSession", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace", name: nombre } }),
  })).json();
  if (!sesion.uploadUrl) throw { status: 500, message: "OneDrive no dio sesión de subida" };
  const TROZO = 5 * 1024 * 1024;
  let ultimo = null;
  for (let desde = 0; desde < bytes.length; desde += TROZO) {
    const hasta = Math.min(bytes.length, desde + TROZO);
    const resp = await fetch(sesion.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Length": String(hasta - desde),
        "Content-Range": "bytes " + desde + "-" + (hasta - 1) + "/" + bytes.length,
      },
      body: bytes.slice(desde, hasta),
    });
    if (!resp.ok && resp.status !== 202) {
      throw { status: resp.status, message: (await resp.text().catch(function () { return ""; })).slice(0, 300) };
    }
    ultimo = resp;
  }
  return ultimo ? ultimo.json().catch(function () { return { name: nombre }; }) : { name: nombre };
}
async function niaOneDriveRotar(protegerId) {
  const url = ONEDRIVE_GRAPH + "/me/drive/special/approot/children?" + new URLSearchParams({
    "$top": "200",
    "$select": "id,name,createdDateTime,lastModifiedDateTime,size,file,folder",
  }).toString();
  const lista = await (await niaOneDriveFetch(url)).json();
  const plan = planRotacionOneDrive(lista.value || [], { ahora: Date.now(), protegerId: protegerId });
  let borradas = 0;
  for (const f of plan.drop) {
    try {
      await niaOneDriveFetch(ONEDRIVE_GRAPH + "/me/drive/items/" + encodeURIComponent(f.id), { method: "DELETE" });
      borradas++;
    } catch (e) { /* se reintenta en la próxima copia */ }
  }
  return borradas;
}
// Una comprobación de copia, igual que Drive: nunca lanza ni bloquea.
async function niaOneDriveCopiar(opts) {
  opts = opts || {};
  // V532: en rescate con 0 palabras no se sube el vacío a la nube.
  if (typeof window !== "undefined" &&
      debeBloquearGuardadoPorRescate(window.NIA_RESCATE_PENDIENTE,
        (typeof DB_BOOKS !== "undefined" && DB_BOOKS && DB_BOOKS.libros) || [])) {
    return { ok: false, motivo: "rescate-vacio" };
  }
  const st = niaOneDriveEstado();
  if (!st.connected || !st.clientId) { niaOneDrivePintar(); return { ok: false, motivo: "sin-conectar" }; }
  if (niaOneDriveEnCurso) return { ok: false, motivo: "en-curso" };
  niaOneDriveEnCurso = true;
  niaOneDrivePintar();
  try {
    const payload = niaDrivePayload(); // misma foto que Drive/disco
    const payloadTxt = JSON.stringify(payload);
    const hash = await hashTextoDrive(payloadTxt);
    if (!debeSubirOneDrive(hash, st.lastHash, !!opts.forzar)) {
      niaOneDriveUltimoError = "";
      niaOneDrivePintar("Sin cambios desde la última copia.");
      return { ok: true, sinCambios: true };
    }
    await niaOneDrivePedirToken(!!opts.interactivo);
    const snap = makeSnapshot(opts.forzar ? "Copia en OneDrive (manual)" : "Copia automática en OneDrive", payload, {
      libro: CUR_BOOK && CUR_BOOK.titulo, libroId: CUR_BOOK && CUR_BOOK.id,
    });
    snap.crc32 = crc32Text(payloadTxt);
    const nombre = driveFileName(new Date());
    const subido = await niaOneDriveSubir(nombre, JSON.stringify(snap));
    niaOneDriveGuardarEstado({ lastHash: hash, lastOkAt: Date.now(), lastFile: (subido && subido.name) || nombre });
    niaOneDriveUltimoError = "";
    try { await niaOneDriveRotar(subido && subido.id); } catch (e) { /* la copia ya está subida */ }
    niaOneDrivePintar();
    if (opts.interactivo) mostrarEnBarra("✓ Copia guardada en OneDrive a las " + niaDriveHora(Date.now()) + " (" + nombre + ").");
    return { ok: true, subido: subido };
  } catch (e) {
    niaOneDriveUltimoError = mensajeErrorOneDrive(e);
    niaOneDrivePintar();
    if (opts.interactivo) mostrarEnBarra("⚠ " + niaOneDriveUltimoError);
    return { ok: false, error: e };
  } finally {
    niaOneDriveEnCurso = false;
    niaOneDrivePintar();
  }
}
async function niaOneDriveConectar() {
  const inp = document.getElementById("inpOneDriveClientId");
  const clientId = String((inp && inp.value) || "").trim();
  const validacion = validarClientIdMicrosoft(clientId);
  if (!validacion.ok) {
    niaOneDriveUltimoError = validacion.mensaje;
    niaOneDrivePintar();
    mostrarEnBarra("⚠ " + validacion.mensaje);
    return;
  }
  niaOneDriveGuardarEstado({ clientId: clientId });
  niaOneDriveToken = null; niaOneDriveTokenExp = 0; niaOneDriveRefresh = null;
  try {
    await niaOneDrivePedirToken(true);
    niaOneDriveGuardarEstado({ connected: true });
    niaOneDriveUltimoError = "";
    niaOneDrivePintar();
    mostrarEnBarra("✓ Conectado con Microsoft. Haciendo la primera copia en OneDrive…");
    await niaOneDriveCopiar({ forzar: true, interactivo: true });
  } catch (e) {
    niaOneDriveUltimoError = mensajeErrorOneDrive(e);
    niaOneDrivePintar();
    mostrarEnBarra("⚠ " + niaOneDriveUltimoError);
  }
}
function niaOneDriveDesconectar() {
  niaOneDriveToken = null; niaOneDriveTokenExp = 0; niaOneDriveRefresh = null;
  niaOneDriveGuardarEstado({ connected: false, lastHash: null });
  niaOneDriveUltimoError = "";
  niaOneDrivePintar();
  mostrarEnBarra("Copia en OneDrive desconectada. Las copias que ya están en tu OneDrive se quedan ahí.");
}
if (typeof document !== "undefined") {
  const bConectarOD = document.getElementById("btnOneDriveConectar");
  if (bConectarOD) bConectarOD.onclick = function () { niaOneDriveConectar(); };
  const bAhoraOD = document.getElementById("btnOneDriveGuardarAhora");
  if (bAhoraOD) bAhoraOD.onclick = function () { niaOneDriveCopiar({ forzar: true, interactivo: true }); };
  const bDesconectarOD = document.getElementById("btnOneDriveDesconectar");
  if (bDesconectarOD) bDesconectarOD.onclick = function () { niaOneDriveDesconectar(); };
  const bCopiarUri = document.getElementById("btnOneDriveCopiarUri");
  if (bCopiarUri) bCopiarUri.onclick = function () {
    const uri = niaOneDriveRedirectUri();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(uri).then(function () {
        mostrarEnBarra("✓ URI de redirección copiada: " + uri);
      }).catch(function () { mostrarEnBarra("URI de redirección: " + uri); });
    } else mostrarEnBarra("URI de redirección: " + uri);
  };
  const bSideOD = document.getElementById("btnSideOneDrive");
  if (bSideOD) bSideOD.onclick = function () {
    try { switchPage("manual"); } catch (e) {}
    const card = document.getElementById("niaOneDriveCard");
    if (card) setTimeout(function () { card.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
  };
  niaOneDrivePintar();
  setInterval(function () { niaOneDriveCopiar({}); }, ONEDRIVE_INTERVAL_MS);
  setTimeout(function () { if (niaOneDriveEstado().connected) niaOneDriveCopiar({}); }, 6000);
}

// ---------- V538: editar a mano en el modo lectura ----------
// David (2026-12-12): «Quiere en el modo lectura, poder editar la
// novela a mano, para cambiar pequeñas cosas». Botón «✏️ Editar a
// mano» en el lector: editor con el texto completo del capítulo,
// título editable, contador de palabras, Guardar/Cancelar. Antes de
// aplicar: copia del capítulo tal como está en «Exportados» de cada
// carpeta + versión anterior en el historial del capítulo (máx. 5).
// Tras aplicar: guardado verificado en disco y demás carpetas/nubes
// (niaGuardarDestinosCopia); si ningún destino confirma, el editor
// se queda abierto con el texto para reintentar, sin darlo por
// guardado. Si la IA está trabajando en ESE libro (en marcha o en
// cola), no se edita a mano hasta que termine: el resto del lote
// sigue. Cancelar no toca nada.
let niaReaderEdit = null; // { bookId, capIdx, textoAntes, tituloAntes, aplicado }
function niaReaderEditOcupado(libro) {
  return libroOcupadoEdicion(libro && libro.id,
    typeof JOB_QUEUE !== "undefined" ? JOB_QUEUE : [],
    typeof JOB_RUNNING !== "undefined" ? JOB_RUNNING : null,
    typeof RUNNING_JOBS_BY_BOOK !== "undefined" ? RUNNING_JOBS_BY_BOOK : null);
}
function niaReaderEditPintar(texto, esError) {
  const el = document.getElementById("readerEditStatus");
  if (el) {
    el.textContent = texto;
    el.style.color = esError ? "#b91c1c" : "";
    el.style.fontWeight = esError ? "700" : "";
  }
  mostrarEnBarra(texto);
}
function niaReaderEditContador() {
  const ta = document.getElementById("readerEditTexto");
  const el = document.getElementById("readerEditCount");
  if (!ta || !el || !niaReaderEdit) return;
  const antes = contarPalabrasEdicion(niaReaderEdit.textoAntes);
  const ahora = contarPalabrasEdicion(ta.value);
  el.textContent = "Palabras: " + antes.toLocaleString("es-ES") + " → " +
    ahora.toLocaleString("es-ES") +
    (ahora !== antes ? " (" + (ahora > antes ? "+" : "") + (ahora - antes) + ")" : "");
}
function niaReaderEditarAbrir() {
  if (!CUR_BOOK) { mostrarEnBarra("Abre primero un libro para editarlo a mano."); return; }
  const caps = Array.isArray(CUR_BOOK.capitulos) ? CUR_BOOK.capitulos : [];
  if (!caps.length) { mostrarEnBarra("Este libro aún no tiene capítulos que editar."); return; }
  if (typeof READER_VIEW_MODE !== "undefined" && READER_VIEW_MODE === "toc") {
    READER_VIEW_MODE = "chapter";
    if (typeof renderReaderPage === "function") renderReaderPage();
  }
  const idx = Math.min(Math.max(0, READER_CAP_IDX || 0), caps.length - 1);
  const ocupado = niaReaderEditOcupado(CUR_BOOK);
  if (ocupado.ocupado) {
    mostrarEnBarra("⏳ La IA está trabajando en «" + (CUR_BOOK.titulo || "este libro") +
      "» («" + ocupado.etiqueta + "»). Para no pisaros el texto, espera a que termine ese trabajo y entonces editas a mano. El resto del lote sigue igual.");
    return;
  }
  const cap = caps[idx] || { titulo: "", texto: "" };
  niaReaderEdit = { bookId: CUR_BOOK.id, capIdx: idx,
    textoAntes: String(cap.texto || ""), tituloAntes: String(cap.titulo || ""),
    aplicado: false };
  const panel = document.getElementById("readerEditPanel");
  if (!panel) return;
  panel.style.display = "";
  const etiqueta = document.getElementById("readerEditCapLabel");
  if (etiqueta) etiqueta.textContent = "— Capítulo " + (idx + 1) + " de " + caps.length +
    " de «" + (CUR_BOOK.titulo || "Sin título") + "»";
  document.getElementById("readerEditTitulo").value = cap.titulo || "";
  const ta = document.getElementById("readerEditTexto");
  ta.value = cap.texto || "";
  niaReaderEditPintar("", false);
  niaReaderEditContador();
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
  ta.focus();
}
function niaReaderEditarCancelar() {
  const panel = document.getElementById("readerEditPanel");
  if (panel) panel.style.display = "none";
  if (niaReaderEdit && niaReaderEdit.aplicado) {
    mostrarEnBarra("Editor cerrado. Ojo: tu cambio ya estaba aplicado en el libro y el guardado de cada minuto seguirá intentando guardarlo en tus carpetas.");
  } else {
    mostrarEnBarra("Edición cancelada: no se ha tocado nada.");
  }
  niaReaderEdit = null;
}
async function niaReaderEditarGuardar() {
  if (!niaReaderEdit || !CUR_BOOK || CUR_BOOK.id !== niaReaderEdit.bookId) {
    niaReaderEditPintar("⚠ El libro abierto ha cambiado; cierra el editor y vuelve a abrirlo en el capítulo que quieras editar. Tu texto sigue en el cuadro, no se ha perdido.", true);
    return;
  }
  const libro = CUR_BOOK;
  const idx = niaReaderEdit.capIdx;
  const cap = (libro.capitulos || [])[idx];
  if (!cap) { niaReaderEditPintar("⚠ Ese capítulo ya no existe; no se ha tocado nada.", true); return; }
  const btn = document.getElementById("btnReaderEditSave");
  const ta = document.getElementById("readerEditTexto");
  const nuevoTexto = ta ? ta.value : "";
  const nuevoTitulo = (document.getElementById("readerEditTitulo") || {}).value || "";
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Guardando…"; }
  try {
    if (!niaReaderEdit.aplicado) {
      const ocupado = niaReaderEditOcupado(libro);
      if (ocupado.ocupado) {
        niaReaderEditPintar("⏳ La IA ha empezado a trabajar en este libro («" + ocupado.etiqueta +
          "») mientras editabas. No aplico tu cambio todavía para no pisaros: tu texto se queda en el cuadro y podrás guardar cuando ese trabajo termine.", true);
        return;
      }
      if (String(cap.texto || "") !== niaReaderEdit.textoAntes) {
        niaReaderEditPintar("⚠ El capítulo ha cambiado desde que abriste el editor (la IA u otra pantalla). No piso ese texto nuevo: tu edición sigue en el cuadro; cópiala, cierra y vuelve a abrir el editor para aplicarla sobre el texto actual.", true);
        return;
      }
      // Copia previa en «Exportados» de cada carpeta (disco y nubes).
      niaReaderEditPintar("⏳ Haciendo copia del capítulo tal como está, antes de aplicar tu cambio…", false);
      const copia = await niaGuardarExportado(
        nombreCopiaCapituloAntes(libro.titulo, idx),
        contenidoCopiaCapituloAntes(libro.titulo, idx, cap, new Date().toISOString()),
        { estadoId: "readerEditStatus" });
      const copiaOk = (copia.resultados || []).some(function (r) { return r && r.ok; });
      const res = aplicarEdicionManual(cap, nuevoTexto, {
        fecha: new Date().toISOString(), nuevoTitulo: nuevoTitulo });
      if (res.sinCambios) {
        niaReaderEditPintar("No hay cambios que guardar: el texto y el título están como antes.", false);
        return;
      }
      if (!res.ok) {
        niaReaderEditPintar("⚠ No pude aplicar la edición; el capítulo queda como estaba y tu texto sigue en el cuadro.", true);
        return;
      }
      niaReaderEdit.aplicado = true;
      niaReaderEdit.copiaPreviaOk = copiaOk;
      niaReaderEdit.palabrasAntes = res.palabrasAntes;
      niaReaderEdit.palabrasDespues = res.palabrasDespues;
      saveStore();
    }
    // Guardado verificado: disco primero y demás carpetas/nubes.
    niaReaderEditPintar("⏳ Guardando tu cambio en tus carpetas (disco primero, verificado)…", false);
    const resultados = await niaGuardarDestinosCopia(
      planDestinosCopia(niaEstadoDestinosCopia()),
      function (paso) { niaReaderEditPintar(paso, false); });
    const confirmado = guardadoEdicionConfirmado(resultados);
    const informe = informeDestinosCopia(resultados);
    if (!confirmado.ok) {
      niaReaderEditPintar("⚠ Tu cambio está aplicado en el libro, pero NINGUNA carpeta ha confirmado el guardado (" +
        informe + "). No lo doy por guardado: el texto se queda en este cuadro, reconecta tu carpeta de disco y pulsa «Reintentar guardar». El guardado de cada minuto también lo seguirá intentando.", true);
      if (btn) btn.textContent = "💾 Reintentar guardar";
      return;
    }
    const panel = document.getElementById("readerEditPanel");
    if (panel) panel.style.display = "none";
    const palabras = (niaReaderEdit.palabrasAntes != null)
      ? " Palabras: " + niaReaderEdit.palabrasAntes.toLocaleString("es-ES") + " → " +
        niaReaderEdit.palabrasDespues.toLocaleString("es-ES") + "."
      : "";
    const copiaPreviaOk = !!niaReaderEdit.copiaPreviaOk;
    niaReaderEdit = null;
    if (typeof renderReaderPage === "function") renderReaderPage();
    if (typeof renderMsPage === "function") renderMsPage();
    mostrarEnBarra("✓ Capítulo " + (idx + 1) + " editado a mano y guardado verificado: " +
      informe + "." + palabras +
      " La versión anterior queda en el historial del capítulo" +
      (copiaPreviaOk ? " y en «Exportados» de tus carpetas." : "."));
  } catch (e) {
    niaReaderEditPintar("⚠ Falló el guardado de tu edición: " +
      String(e && e.message || e).slice(0, 160) +
      ". Tu texto sigue en el cuadro para reintentar; no se ha perdido.", true);
    if (btn) btn.textContent = "💾 Reintentar guardar";
  } finally {
    if (btn) {
      btn.disabled = false;
      if (btn.textContent.indexOf("Guardando") >= 0) btn.textContent = "💾 Guardar cambios";
    }
  }
}
function niaReaderEditInit() {
  const bEdit = document.getElementById("btnReaderEdit");
  if (bEdit) bEdit.onclick = function () { niaReaderEditarAbrir(); };
  const bCancel = document.getElementById("btnReaderEditCancel");
  if (bCancel) bCancel.onclick = function () { niaReaderEditarCancelar(); };
  const bSave = document.getElementById("btnReaderEditSave");
  if (bSave) bSave.onclick = function () { niaReaderEditarGuardar(); };
  const ta = document.getElementById("readerEditTexto");
  if (ta) ta.oninput = function () { niaReaderEditContador(); };
}
