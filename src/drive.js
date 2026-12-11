// src/drive.js — V510
// Copia automática en Google Drive (pura, sin DOM): nombres de archivo,
// detección de cambios por hash, rotación segura y payload. La conexión
// OAuth (Google Identity Services) y las llamadas fetch viven en el glue.
// Ámbito mínimo: drive.file (la app solo ve los archivos que ella crea).
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const DRIVE_INTERVAL_MS = 60000; // copia automática cada minuto
export const DRIVE_FOLDER_NAME = "Iris Alcázar — copias";
export const DRIVE_APP_PROP_KEY = "irisAlcazar";
export const DRIVE_APP_PROP_VALUE = "copia-drive";
export const DRIVE_VERSION = "V510";

// Nombre de archivo de una copia: fecha legible y ordenable, con la
// marca de la app. Ej.: iris-alcazar-copia-2026-12-11_17-35-02.json
export function driveFileName(fecha) {
  const d = fecha instanceof Date ? fecha : new Date(fecha || Date.now());
  const p = (n) => String(n).padStart(2, "0");
  const base = d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
    "_" + p(d.getHours()) + "-" + p(d.getMinutes()) + "-" + p(d.getSeconds());
  return "iris-alcazar-copia-" + base + ".json";
}
const DRIVE_NAME_RE = /^iris-alcazar-copia-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.json$/;
// ¿Es este archivo de Drive una copia creada por la app? Solo esos se
// pueden rotar/borrar. Exige la marca appProperties Y el nombre exacto:
// un archivo de David con nombre parecido pero sin marca nunca se toca,
// y una copia marcada con otro nombre tampoco.
export function esCopiaDrive(file) {
  if (!file || typeof file !== "object") return false;
  const props = file.appProperties || {};
  return props[DRIVE_APP_PROP_KEY] === DRIVE_APP_PROP_VALUE &&
    DRIVE_NAME_RE.test(String(file.name || ""));
}
// Fecha de una copia: createdTime de Drive si viene; si no, la del nombre.
export function fechaCopiaDrive(file) {
  const t = Date.parse((file && (file.createdTime || file.modifiedTime)) || "");
  if (Number.isFinite(t)) return t;
  const m = String((file && file.name) || "").match(/(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})/);
  if (!m) return 0;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
}
// Rotación para no llenar Drive sin perder historial útil:
// - las 10 copias más recientes (los últimos minutos de trabajo),
// - la más reciente de cada hora de las últimas 24 h,
// - la más reciente de cada día de los últimos 14 días.
// Devuelve { keep, drop } solo con copias de la app (esCopiaDrive);
// cualquier otro archivo de la lista se ignora por completo (nunca se
// borra). protegerId (la copia recién subida) siempre se conserva.
export function planRotacionDrive(files, opts = {}) {
  const ahora = Number(opts.ahora) || Date.now();
  const copias = (Array.isArray(files) ? files : [])
    .filter(esCopiaDrive)
    .map((f) => ({ f, t: fechaCopiaDrive(f) }))
    .sort((a, b) => b.t - a.t); // más reciente primero
  const keep = new Set();
  copias.slice(0, 10).forEach((c) => keep.add(c.f.id));
  const porHora = new Set(), porDia = new Set();
  for (const c of copias) {
    const edad = ahora - c.t;
    if (edad <= 24 * 3600 * 1000) {
      const hora = Math.floor(c.t / 3600000);
      if (!porHora.has(hora)) { porHora.add(hora); keep.add(c.f.id); }
    }
    if (edad <= 14 * 24 * 3600 * 1000) {
      const d = new Date(c.t);
      const dia = d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
      if (!porDia.has(dia)) { porDia.add(dia); keep.add(c.f.id); }
    }
  }
  if (opts.protegerId) keep.add(opts.protegerId);
  return {
    keep: copias.filter((c) => keep.has(c.f.id)).map((c) => c.f),
    drop: copias.filter((c) => !keep.has(c.f.id)).map((c) => c.f),
  };
}
// ¿Toca subir? Solo si el hash cambió desde la última copia buena
// (o si se fuerza con «Guardar en Drive ahora»).
export function debeSubirDrive(hashActual, ultimoHash, forzar) {
  if (forzar) return true;
  if (!hashActual) return false;
  return hashActual !== ultimoHash;
}
// Hash SHA-256 (hex) del texto; en navegadores sin crypto.subtle cae a
// un FNV-1a de 64 bits con la longitud, suficiente para detectar cambios.
export async function hashTextoDrive(texto) {
  const s = String(texto ?? "");
  try {
    const subtle = globalThis.crypto && globalThis.crypto.subtle;
    if (subtle && typeof TextEncoder !== "undefined") {
      const buf = await subtle.digest("SHA-256", new TextEncoder().encode(s));
      return "sha256:" + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (e) { /* cae al FNV de abajo */ }
  let h1 = 0xcbf29ce484222325n, h2 = 0x84222325cbf29ce4n;
  const primo = 0x100000001b3n, mascara = (1n << 64n) - 1n;
  for (let i = 0; i < s.length; i++) {
    const c = BigInt(s.charCodeAt(i));
    h1 = ((h1 ^ c) * primo) & mascara;
    h2 = ((h2 ^ (c + BigInt(i % 251))) * primo) & mascara;
  }
  return "fnv:" + h1.toString(16) + "-" + h2.toString(16) + "-" + s.length;
}
// La configuración de IA puede llevar claves API (geminiKeys, groqKey,
// orKey, claves…). Una copia en Drive NO debe llevar secretos en claro:
// se quita cualquier campo cuyo nombre huela a clave/token/secreto.
const RE_SECRETO = /key|clave|token|secret|password|contrase/i;
export function sanitizarConfigDrive(cfg) {
  if (Array.isArray(cfg)) return cfg.map(sanitizarConfigDrive);
  if (!cfg || typeof cfg !== "object") return cfg;
  const out = {};
  for (const [k, v] of Object.entries(cfg)) {
    if (RE_SECRETO.test(k)) continue;
    out[k] = sanitizarConfigDrive(v);
  }
  return out;
}
// Payload de la copia en Drive: lo mismo que guarda «Guardar» (todos los
// libros, libro activo, cola y configuración), reutilizando la forma de
// las copias existentes (payload.libros) para que el archivo descargado
// de Drive se pueda importar con «Importar / restaurar (.json)».
export function construirPayloadDrive(datos) {
  const d = datos || {};
  return {
    libros: Array.isArray(d.libros) ? d.libros : [],
    activo: d.activo != null ? d.activo : null,
    cola: {
      jobs: (Array.isArray(d.colaJobs) ? d.colaJobs : []).map((j) => ({
        label: (j && j.label) || "", bookId: (j && j.bookId) || null, btnId: (j && j.btnId) || null,
      })),
      startAt: Number(d.colaStartAt) || 0,
    },
    config: sanitizarConfigDrive(d.config || {}),
    configSinClaves: true,
    ideas: d.ideas != null ? d.ideas : null,
    perfil: d.perfil || "",
  };
}
// Mensaje claro en español para un fallo de Drive/OAuth.
export function mensajeErrorDrive(error) {
  const status = Number(error && error.status) || 0;
  const txt = String((error && (error.message || error.error || error.type)) || error || "");
  if (status === 401 || /invalid_grant|unauthorized|token/i.test(txt)) {
    return "Google pide volver a autorizar la copia en Drive. Pulsa «Conectar con Google» otra vez.";
  }
  if (status === 403 || /insufficient|permission|forbidden|access_denied/i.test(txt)) {
    return "Sin permiso para guardar en Drive. Revisa que aceptaste el permiso al conectar con Google.";
  }
  if (/popup|blocked|closed/i.test(txt)) {
    return "La ventana de Google se cerró o el navegador la bloqueó. Pulsa «Conectar con Google» y acepta el permiso.";
  }
  if (/failed to fetch|network|offline|load failed/i.test(txt)) {
    return "Sin conexión con Google Drive. Se reintentará solo en el siguiente minuto.";
  }
  if (status === 404) return "No se encontró la carpeta de copias en Drive. Se creará de nuevo en el siguiente intento.";
  if (status >= 500) return "Google Drive ha fallado ahora mismo (error " + status + "). Se reintentará solo en el siguiente minuto.";
  return "No se pudo guardar la copia en Drive" + (status ? " (error " + status + ")" : "") + ". Se reintentará solo en el siguiente minuto.";
}
// Un Client ID de Google válido termina en .apps.googleusercontent.com.
export function clientIdValido(id) {
  return /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(String(id || "").trim());
}
