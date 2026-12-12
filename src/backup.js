// src/backup.js — V519
// Copias de seguridad versionadas (puras, sin DOM): un snapshot es un
// objeto JSON serializable con fecha, versión, motivo, crc32 y payload.
// V510: el historial (10) vive en IndexedDB y el disco manda; en
// localStorage solo queda una caché mínima (1-3 copias), porque 10
// copias completas con carátulas llenaban su cuota (~5 MB).
export const BACKUP_VERSION = "V519";
export const BACKUP_MAX = 10; // historial en IndexedDB/disco; en localStorage solo unas pocas (V510, ver maxCopiasNavegador)

export function snapshotId(fechaIso) {
  return "nia-" + String(fechaIso || new Date().toISOString()).replace(/[:.]/g, "-");
}
export function makeSnapshot(reason, payload, opts = {}) {
  const fecha = opts.fecha || new Date().toISOString();
  const json = JSON.stringify(payload ?? null);
  return {
    id: snapshotId(fecha),
    fecha,
    version: BACKUP_VERSION,
    motivo: String(reason || "Copia automática"),
    libro: opts.libro || "",
    libroId: opts.libroId || "",
    crc32: opts.crc32 != null ? opts.crc32 : null,
    bytes: json.length,
    payload,
  };
}
// crc32 (mismo algoritmo que ya usa la app para EPUB) sobre texto UTF-8.
export function crc32Text(str) {
  const table = crc32Text._t || (crc32Text._t = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })());
  const bytes = new TextEncoder().encode(String(str ?? ""));
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function validateSnapshot(snap) {
  if (!snap || typeof snap !== "object") return { ok: false, error: "no es un objeto" };
  if (!snap.id || !snap.fecha || !snap.payload) return { ok: false, error: "falta id, fecha o payload" };
  // V500: el payload debe ser un estado de libros válido; sin libros
  // (array) restaurar rompería la app (DB_BOOKS.libros = undefined).
  if (!Array.isArray(snap.payload.libros)) return { ok: false, error: "el payload no trae libros (array)" };
  if (snap.payload.activo != null && typeof snap.payload.activo !== "string") return { ok: false, error: "el libro activo no es válido" };
  if (snap.crc32 != null) {
    const real = crc32Text(JSON.stringify(snap.payload));
    if (real !== snap.crc32) return { ok: false, error: "crc32 no coincide (copia corrupta)" };
  }
  return { ok: true };
}
// Rotación: conserva las N más recientes (por fecha), descarta el resto.
// keepIds (V500): ids que nunca se descartan, aunque sean los más
// antiguos (p. ej. la copia que se está restaurando o importando, que
// la copia previa "Antes de restaurar" podría podar).
// Devuelve { keep, drop } sin mutar la lista de entrada.
export function pruneSnapshots(list, max = BACKUP_MAX, keepIds = []) {
  const keepSet = new Set((keepIds || []).filter(Boolean));
  const sorted = [...(list || [])].sort((a, b) => String(a.fecha || "").localeCompare(String(b.fecha || "")));
  if (sorted.length <= max) return { keep: sorted, drop: [] };
  const protegidas = sorted.filter((s) => keepSet.has(s.id));
  const resto = sorted.filter((s) => !keepSet.has(s.id));
  const huecos = Math.max(0, max - protegidas.length);
  const keepResto = resto.slice(Math.max(0, resto.length - huecos));
  const drop = resto.slice(0, Math.max(0, resto.length - huecos));
  const keep = [...protegidas, ...keepResto].sort((a, b) => String(a.fecha || "").localeCompare(String(b.fecha || "")));
  return { keep, drop };
}
// ¿Son estos datos de arranque sospechosos? (p. ej. lista vacía cuando
// había libros, o JSON que no parsea). Si lo son y hay copia buena,
// el arranque debe ofrecer restaurarla en vez de arrancar vacío.
export function arranqueSospechoso({ idxParseOk, librosCount, habiaLibrosAntes }) {
  if (!idxParseOk) return { sospechoso: true, motivo: "el índice de libros no se pudo leer (JSON corrupto)" };
  if (habiaLibrosAntes && librosCount === 0) return { sospechoso: true, motivo: "había libros guardados y ahora la lista sale vacía" };
  return { sospechoso: false, motivo: "" };
}
export function fechaLegible(iso) {
  try { return new Date(iso).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
  catch (e) { return String(iso || ""); }
}
// V503: confirmación de Restaurar en dos clics, sin window.confirm.
// En la prueba de navegador del 2026-12-11 el diálogo nativo se
// descartaba solo (confirm devolvía false) y Restaurar no hacía nada,
// sin ningún mensaje. Máquina de estados pura y testeable: el primer
// clic en una copia la "arma" durante una ventana corta; solo el
// segundo clic en la MISMA copia dentro de la ventana confirma.
// Pulsar otra copia re-arma esa otra (nunca confirma la anterior) y
// pasado el plazo el armado caduca (el siguiente clic vuelve a armar).
export const RESTORE_ARM_MS = 6000;
export function crearArmadorRestaurar(opts = {}) {
  const ventanaMs = opts.ventanaMs != null ? opts.ventanaMs : RESTORE_ARM_MS;
  const ahora = typeof opts.ahora === "function" ? opts.ahora : function () { return Date.now(); };
  let armadoId = null;
  let armadoHasta = 0;
  function estaArmado(id) { return id != null && armadoId === id && ahora() <= armadoHasta; }
  function desarmar(id) { if (id == null || armadoId === id) { armadoId = null; armadoHasta = 0; } }
  return {
    // Devuelve "armado" (primer clic: aún NO se restaura) o
    // "confirmado" (segundo clic en la misma copia dentro del plazo).
    pulsar: function (id) {
      if (estaArmado(id)) { desarmar(id); return "confirmado"; }
      armadoId = id; armadoHasta = ahora() + ventanaMs;
      return "armado";
    },
    desarmar: desarmar,
    armado: estaArmado,
    idArmado: function () { return estaArmado(armadoId) ? armadoId : null; },
  };
}
