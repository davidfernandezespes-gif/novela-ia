// src/glue.js — V500 (solo navegador, lo inyecta build.mjs en index.html)
// Une los módulos puros (humanizador, backup, storage) con la app:
// botones, paneles, copias antes de borrar y verificación de arranque.
// No se importa en Node: usa $, esc, CUR_BOOK, DB_BOOKS, saveStore,
// renderMsPage, renderAll, pasadaEstilo, bloqueoIncompletos, idbSet/idbGet.

// V500: la clave NO se renombra a v500 a propósito: las copias de la
// V499 viven bajo esta clave y renombrarla las dejaría huérfanas.
// La versión de cada copia va dentro del snapshot (BACKUP_VERSION).
const NIA_BACKUP_LS_KEY = "nia_backups_v499";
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
if (typeof document !== "undefined") {
  const bPuntuar = document.getElementById("btnPuntuarIA");
  if (bPuntuar) bPuntuar.onclick = function () { niaRenderScore(niaTextoLibro(), null); };
  const bHum = document.getElementById("btnHumanizarLocal");
  if (bHum) bHum.onclick = function () {
    if (bloqueoIncompletos("Humanizar en local")) return;
    const res = niaHumanizarLibroLocal();
    if (res) mostrarEnBarra("✓ Humanizado en local: IA " + formatIa(computeIaScore(res.despuesTxt).ia) + " (suelo 2%).");
  };
}

// ---------- Copias de seguridad (Trabajo 2) ----------
function niaBackupsLoadSync() {
  try { const raw = localStorage.getItem(NIA_BACKUP_LS_KEY); const arr = raw ? JSON.parse(raw) : []; return Array.isArray(arr) ? arr : []; }
  catch (e) { return []; }
}
function niaBackupsSaveSync(list) {
  try { localStorage.setItem(NIA_BACKUP_LS_KEY, JSON.stringify(list)); return { ok: true }; }
  catch (e) { showBannerError(quotaErrorMessage(e, "guardar la copia de seguridad")); return { ok: false, error: e }; }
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
    niaBackupsSaveSync(list);
    try { idbSet(NIA_BACKUP_LS_KEY, list); } catch (e) {} // espejo en IndexedDB, sin bloquear
    if (opts.descargar) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(snap, null, 1)], { type: "application/json" }));
      a.download = "iris-alcazar-copia-" + snap.id + ".json";
      a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    }
    niaRenderBackups();
    const st = $("#niaBackupStatus");
    if (st) st.textContent = "✓ Última copia: " + fechaLegible(snap.fecha) + " · " + snap.motivo + " (" + list.length + " guardada(s), máx. 10).";
    return snap;
  } catch (e) {
    showBannerError("No se pudo hacer la copia de seguridad: " + String(e && e.message || e).slice(0, 140));
    return null;
  }
}
function niaRestaurarCopia(id) {
  const list = niaBackupsLoadSync();
  const snap = list.find(function (x) { return x.id === id; });
  if (!snap) { showBannerError("No encuentro esa copia."); return; }
  const v = validateSnapshot(snap);
  if (!v.ok) { showBannerError("Esa copia está corrupta (" + v.error + "). Prueba con otra."); return; }
  if (!window.confirm("¿Restaurar la copia del " + fechaLegible(snap.fecha) + " (" + snap.motivo + ")? El contenido actual se sustituye (se hará una copia del estado actual antes).")) return;
  // V500: la copia previa no puede podar la que se va a restaurar.
  niaCrearCopia("Antes de restaurar copia del " + fechaLegible(snap.fecha), { keepId: snap.id });
  const payload = snap.payload;
  // V500: validateSnapshot ya lo comprueba, pero se verifica otra vez
  // antes de asignar: sin libros (array) la app se rompería.
  if (!Array.isArray(payload.libros)) { showBannerError("Esa copia no trae libros válidos; no se ha restaurado nada."); return; }
  DB_BOOKS.libros = payload.libros;
  DB_BOOKS.activo = payload.activo;
  CUR_BOOK = DB_BOOKS.libros.find(function (x) { return x.id === DB_BOOKS.activo; }) || DB_BOOKS.libros[0];
  if (!CUR_BOOK) { showBannerError("La copia se restauró pero no trae ningún libro; revisa la lista de copias."); niaRenderBackups(); return; }
  saveStore(); renderAll(); niaRenderBackups();
  mostrarEnBarra("✓ Copia restaurada: " + (CUR_BOOK.titulo || "sin título") + " · " + fechaLegible(snap.fecha) + " (" + snap.motivo + ").");
}
function niaRenderBackups() {
  const box = $("#niaBackupList"); if (!box) return;
  const list = niaBackupsLoadSync().slice().reverse();
  if (!list.length) { box.innerHTML = "<span style=\"color:var(--muted)\">Aún no hay copias. Se crea una automáticamente antes de borrar, rehacer, vaciar o regenerar.</span>"; return; }
  box.innerHTML = list.map(function (s) {
    return "<div style=\"display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-top:1px solid var(--line)\"><span>" + esc(fechaLegible(s.fecha)) + " · " + esc(s.motivo) + " · " + esc(s.version) + "</span><button type=\"button\" class=\"btn sm\" data-nia-restore=\"" + esc(s.id) + "\">Restaurar</button></div>";
  }).join("");
  box.querySelectorAll("[data-nia-restore]").forEach(function (btn) {
    btn.onclick = function () { niaRestaurarCopia(btn.getAttribute("data-nia-restore")); };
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
      DB_BOOKS.libros = ultima.payload.libros; DB_BOOKS.activo = ultima.payload.activo;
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
      if (window.confirm("Copia importada (" + fechaLegible(snap.fecha) + " · " + snap.motivo + "). ¿Restaurarla ahora?")) niaRestaurarCopia(snap.id);
    } catch (err) { showBannerError("No se pudo importar esa copia: " + String(err && err.message || err).slice(0, 140)); }
  };
  niaRenderBackups();
}
