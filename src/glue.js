// src/glue.js — V525 (solo navegador, lo inyecta build.mjs en index.html)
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
function niaHumanizarLibroLocal() {
  if (!CUR_BOOK) return null;
  niaCrearCopia("Antes de humanizar en local");
  const nombres = niaNombresProtegidos();
  const antesTxt = niaTextoLibro();
  const log = [];
  let totalCambios = 0, totalPasadas = 0;
  (CUR_BOOK.capitulos || []).forEach(function (cap, i) {
    if (!cap || !cap.texto || !cap.texto.trim()) return;
    const res = repeatUntilZero(cap.texto);
    // Nunca tocar nombres: si un nombre de la Biblia desaparece, se revierte el capítulo.
    if (!nombresProtegidosOk(cap.texto, res.text, nombres)) { log.push("Cap. " + (i + 1) + ": revertido (un nombre de la Biblia habría cambiado)."); return; }
    cap.texto = res.text; cap.resumenLen = -1;
    totalCambios += res.changesTotal; totalPasadas += res.passes;
    log.push("Cap. " + (i + 1) + ": " + res.changesTotal + " cambio(s) en " + res.passes + " pasada(s) interna(s) · marcadores " + totalMarkers(cap.texto) + " · IA " + formatIa(res.after.ia));
  });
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
  const res = niaHumanizarLibroLocal(); // y remate local hasta 2%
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
  let max = maxCopiasNavegador(niaDiscoOk());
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
  // Rescate V510: si la copia más reciente tiene más contenido que lo
  // cargado (más libros o más palabras), se ofrece restaurarla en vez
  // de perderla en silencio. No se restaura sola: decide David.
  try {
    const buenas = historial.filter(function (x) { return validateSnapshot(x).ok; });
    const ultima = buenas[buenas.length - 1];
    const cargados = (typeof DB_BOOKS !== "undefined" && DB_BOOKS && DB_BOOKS.libros) || [];
    if (ultima && tieneMasContenido(ultima.payload.libros, cargados)) {
      const cCopia = contenidoLibros(ultima.payload.libros);
      const cCargado = contenidoLibros(cargados);
      showBannerError("⚠ Rescate: la copia del " + fechaLegible(ultima.fecha) + " (" + ultima.motivo + ") tiene más contenido (" +
        cCopia.libros + " libro(s), " + cCopia.palabras + " palabras) que lo cargado ahora (" +
        cCargado.libros + " libro(s), " + cCargado.palabras + " palabras). " +
        "Si falta trabajo, ve a Manual → Copias de seguridad y restaura esa copia (dos clics). No se ha borrado nada.");
    }
  } catch (e) {}
  return historial;
}
function niaCrearCopia(motivo, opts) {
  opts = opts || {};
  if (!DB_BOOKS) return null;
  try {
    const payload = JSON.parse(JSON.stringify({ libros: DB_BOOKS.libros, activo: DB_BOOKS.activo }));
    const snap = makeSnapshot(motivo, payload, { libro: CUR_BOOK && CUR_BOOK.titulo, libroId: CUR_BOOK && CUR_BOOK.id });
    snap.crc32 = crc32Text(JSON.stringify(payload));
    let list = niaBackupsLoadSync();
    list.push(snap);
    // V500: opts.keepId protege de la poda la copia que se va a
    // restaurar/importar (si es la más antigua, la poda la borraría).
    const pruned = pruneSnapshots(list, BACKUP_MAX, opts.keepId ? [opts.keepId] : (opts.keepIds || []));
    list = pruned.keep;
    niaBackupsSaveSync(list); // historial a IndexedDB; caché mínima en localStorage (V510)
    if (opts.descargar) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(snap, null, 1)], { type: "application/json" }));
      a.download = "iris-alcazar-copia-" + snap.id + ".json";
      a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    }
    niaRenderBackups();
    const st = $("#niaBackupStatus");
    if (st) st.textContent = "✓ Última copia: " + fechaLegible(snap.fecha) + " · " + snap.motivo + " (" + niaBackupsLoadSync().length + " en el historial, máx. 10; en el navegador solo queda una caché mínima).";
    return snap;
  } catch (e) {
    showBannerError("No se pudo hacer la copia de seguridad: " + String(e && e.message || e).slice(0, 140));
    return null;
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
  niaCrearCopia("Antes de restaurar copia del " + fechaLegible(snap.fecha), { keepId: snap.id });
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
  DB_BOOKS.libros = propios.length ? propios : payload.libros.map(function (b) { return Object.assign({}, b, { perfil: yoPerfil }); });
  DB_BOOKS.activo = payload.activo;
  CUR_BOOK = DB_BOOKS.libros.find(function (x) { return x.id === DB_BOOKS.activo; }) || DB_BOOKS.libros[0];
  if (!CUR_BOOK) { showBannerError("La copia se restauró pero no trae ningún libro; revisa la lista de copias."); niaRenderBackups(); return false; }
  saveStore(); renderAll(); niaRenderBackups();
  mostrarEnBarra("✓ Copia restaurada: " + (CUR_BOOK.titulo || "sin título") + " · " + fechaLegible(snap.fecha) + " (" + snap.motivo + ").");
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
      DB_BOOKS.libros = propios.length ? propios : ultima.payload.libros.map(function (b) { return Object.assign({}, b, { perfil: yoPerfil }); });
      DB_BOOKS.activo = ultima.payload.activo;
      CUR_BOOK = DB_BOOKS.libros.find(function (x) { return x.id === DB_BOOKS.activo; }) || DB_BOOKS.libros[0];
      if (!CUR_BOOK) {
        showBannerError("La última copia buena no trae ningún libro; no se ha restaurado nada.");
      } else {
        saveStore();
        mostrarEnBarra("✓ Restaurada la última copia buena: " + (CUR_BOOK.titulo || "sin título") + " · " + fechaLegible(ultima.fecha) + ".");
      }
    }
  }
  niaRenderBackups();
}
if (typeof document !== "undefined") {
  const bNow = document.getElementById("btnNiaBackupNow");
  if (bNow) bNow.onclick = function () { const s = niaCrearCopia("Copia manual"); if (s) mostrarEnBarra("✓ Copia guardada: " + fechaLegible(s.fecha) + "."); };
  const bExp = document.getElementById("btnNiaExportAll");
  if (bExp) bExp.onclick = function () { niaCrearCopia("Exportar todo", { descargar: true }); };
  const bImp = document.getElementById("btnNiaImportBackup");
  if (bImp) bImp.onclick = function () { const i = document.getElementById("inpNiaImportBackup"); if (i) i.click(); };
  const inp = document.getElementById("inpNiaImportBackup");
  if (inp) inp.onchange = async function (e) {
    const f = e.target.files && e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const snap = JSON.parse(await f.text());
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
  const libros = JSON.parse(JSON.stringify((DB_BOOKS && DB_BOOKS.libros) || []));
  const s = window.NIA_STREAM_ACTUAL;
  if (s && s.bookId && Number.isInteger(s.chapterIdx)) {
    const libro = libros.find(function (b) { return b && b.id === s.bookId; });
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
      JOB_HANDLERS.niaHumanizarLocal = function () {
        const res = niaHumanizarLibroLocal();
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
function niaOrdenHacerlo() {
  const p = niaOrdenPendiente;
  if (!p || !p.trabajos.length) return;
  niaOrdenPendiente = null;
  niaRegistrarHumanizarEnCola();
  let encolados = 0, omitidos = 0;
  p.trabajos.forEach(function (t) {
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
  if (decision.tipo === "otro-perfil" && decision.destino) {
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
  banner.innerHTML = "<div>" + texto + "</div>" +
    "<div class=\"row\" style=\"margin-top:10px;gap:8px;flex-wrap:wrap\">" + botones +
    "<button type=\"button\" class=\"btn\" id=\"niaRescateCerrar\">Ahora no</button></div>";
  banner.style.display = "";
  const bIr = document.getElementById("niaRescateIrPerfil");
  if (bIr) bIr.onclick = function () { niaIrAlPerfilConLibros(bIr, decision.destino.perfil); };
  const bRec = document.getElementById("niaRescateRecargar");
  if (bRec) bRec.onclick = function () {
    if (typeof recargarDesdeCarpeta === "function") recargarDesdeCarpeta();
  };
  const bCerrar = document.getElementById("niaRescateCerrar");
  if (bCerrar) bCerrar.onclick = function () { banner.style.display = "none"; };
}
function niaOcultarRescate() {
  window.NIA_RESCATE_PENDIENTE = null;
  const banner = typeof document !== "undefined" && document.getElementById("niaRescateBanner");
  if (banner) banner.style.display = "none";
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
