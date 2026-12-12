// src/onedrive.js — V531
// Copia automática en OneDrive (pura, sin DOM): validación de Client
// IDs, URL de autorización OAuth con PKCE, nombres, rotación segura y
// mensajes de error. La conexión (ventana de Microsoft, intercambio
// del código y llamadas a Microsoft Graph) vive en el glue.
//
// David (2026-12-11 19:56): «que se conecte mejor a onedrive».
// OneDrive pasa a ser destino de primera clase junto al disco y
// Drive, con las mismas garantías: cada minuto solo si algo cambió
// (hash), todos los libros con el capítulo en streaming, cola y
// configuración sin claves API, mismo formato importable y rotación
// 10 + 1/hora 24 h + 1/día 14 días borrando solo copias de la app.
// Ámbito mínimo: Files.ReadWrite.AppFolder (la app solo ve su
// carpeta de aplicación en OneDrive, «Aplicaciones/Iris Alcázar»).
export const ONEDRIVE_VERSION = "V531";
export const ONEDRIVE_SCOPE =
  "https://graph.microsoft.com/Files.ReadWrite.AppFolder offline_access";
export const ONEDRIVE_INTERVAL_MS = 60000; // copia automática cada minuto
export const ONEDRIVE_GRAPH = "https://graph.microsoft.com/v1.0";
export const ONEDRIVE_AUTH_BASE = "https://login.microsoftonline.com/consumers/oauth2/v2.0";

// ---- Validación de Client IDs (antes de conectar) ------------------
// Fallo real: David pegó «My Project 53721» (el NOMBRE del proyecto
// de Google Cloud) en el campo del Client ID y la conexión habría
// fallado sin explicar nada. Ahora se dice en claro qué ha pegado y
// qué tiene que pegar, en los dos campos (Google y Microsoft).
export function validarClientIdGoogle(id) {
  const v = String(id || "").trim();
  if (!v) return { ok: false, mensaje: "Falta el Client ID de Google: pégalo arriba y pulsa «Conectar con Google»." };
  if (/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(v)) return { ok: true, mensaje: "" };
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(v)) {
    return { ok: false, mensaje: "Eso es un ID de Microsoft (un GUID), no de Google. Pégalo en la tarjeta de OneDrive, abajo. El de Google es el código largo que termina en .apps.googleusercontent.com." };
  }
  if (/\s/.test(v) || !v.includes(".")) {
    return { ok: false, mensaje: "Eso parece el nombre del proyecto («" + v + "»), no el Client ID. El Client ID es el código largo que termina en .apps.googleusercontent.com: en Google Cloud Console ve a APIs y servicios → Credenciales, abre tu ID de cliente de OAuth y copia el «ID de cliente» completo." };
  }
  return { ok: false, mensaje: "Ese Client ID no parece válido: debe ser el código largo que termina en .apps.googleusercontent.com, copiado entero desde APIs y servicios → Credenciales." };
}
export function validarClientIdMicrosoft(id) {
  const v = String(id || "").trim();
  if (!v) return { ok: false, mensaje: "Falta el Id. de aplicación (cliente) de Microsoft: pégalo arriba y pulsa «Conectar con OneDrive»." };
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(v)) return { ok: true, mensaje: "" };
  if (/\.apps\.googleusercontent\.com$/.test(v)) {
    return { ok: false, mensaje: "Eso es un Client ID de Google, no de Microsoft. Pégalo en la tarjeta de Drive, arriba. El de Microsoft es un código con guiones, tipo 12345678-1234-1234-1234-123456789abc (el «Id. de aplicación (cliente)» de tu registro en Azure)." };
  }
  if (/\s/.test(v)) {
    return { ok: false, mensaje: "Eso parece un nombre («" + v + "»), no el Id. de aplicación. El que hay que pegar es el código con guiones, tipo 12345678-1234-1234-1234-123456789abc: en Azure, en tu registro de aplicación, es el «Id. de aplicación (cliente)» de la pantalla Información general." };
  }
  return { ok: false, mensaje: "Ese Id. de aplicación no parece válido: debe ser un código con guiones, tipo 12345678-1234-1234-1234-123456789abc, copiado entero desde Azure → Registros de aplicaciones → tu app → Información general." };
}

// ---- OAuth autorización + PKCE (sin secreto: es una PWA estática) --
export function construirUrlAutorizacionOneDrive(o) {
  const d = o || {};
  const params = new URLSearchParams({
    client_id: d.clientId || "",
    response_type: "code",
    redirect_uri: d.redirectUri || "",
    response_mode: "query",
    scope: ONEDRIVE_SCOPE,
    state: d.state || "",
    code_challenge: d.codeChallenge || "",
    code_challenge_method: "S256",
  });
  if (d.prompt) params.set("prompt", d.prompt);
  return ONEDRIVE_AUTH_BASE + "/authorize?" + params.toString();
}
export function generarAleatorioOneDrive(longitud) {
  const n = longitud || 48;
  const alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const bytes = new Uint8Array(n);
  if (globalThis.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < n; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join("");
}
export async function desafioPkceOneDrive(verificador) {
  const datos = new TextEncoder().encode(String(verificador || ""));
  const buf = await crypto.subtle.digest("SHA-256", datos);
  let bin = "";
  new Uint8Array(buf).forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// ---- Copias en la carpeta de aplicación ----------------------------
// Mismo nombre que en Drive: fecha legible y ordenable. Dentro de la
// carpeta de aplicación solo puede escribir esta app, y aun así la
// rotación exige el nombre exacto de copia: nada más se borra jamás.
const ONEDRIVE_NAME_RE = /^iris-alcazar-copia-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.json$/;
export function esCopiaOneDrive(file) {
  if (!file || typeof file !== "object" || file.folder) return false;
  return ONEDRIVE_NAME_RE.test(String(file.name || ""));
}
export function fechaCopiaOneDrive(file) {
  const t = Date.parse((file && (file.createdDateTime || file.lastModifiedDateTime)) || "");
  if (Number.isFinite(t)) return t;
  const m = String((file && file.name) || "").match(/(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})/);
  if (!m) return 0;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
}
// Misma rotación que Drive: 10 últimas + 1 por hora (24 h) + 1 por
// día (14 días). Solo copias de la app; protegerId siempre se queda.
export function planRotacionOneDrive(files, opts = {}) {
  const ahora = Number(opts.ahora) || Date.now();
  const copias = (Array.isArray(files) ? files : [])
    .filter(esCopiaOneDrive)
    .map((f) => ({ f, t: fechaCopiaOneDrive(f) }))
    .sort((a, b) => b.t - a.t);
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
export function debeSubirOneDrive(hashActual, ultimoHash, forzar) {
  if (forzar) return true;
  if (!hashActual) return false;
  return hashActual !== ultimoHash;
}
// Mensaje claro en español para un fallo de OneDrive/OAuth.
export function mensajeErrorOneDrive(error) {
  const status = Number(error && error.status) || 0;
  const txt = String((error && (error.message || error.error || error.type)) || error || "");
  if (status === 401 || /invalid_grant|unauthorized|token|expired/i.test(txt)) {
    return "Microsoft pide volver a autorizar la copia en OneDrive. Pulsa «Reconectar con OneDrive».";
  }
  if (/AADSTS50011|redirect/i.test(txt)) {
    return "Microsoft no acepta la dirección de retorno: en Azure, en tu registro → Autenticación → plataforma SPA, la URI de redirección tiene que ser exactamente la que muestra la tarjeta de OneDrive.";
  }
  if (/AADSTS700016|invalid_client|client.*not found/i.test(txt)) {
    return "Microsoft no reconoce ese Id. de aplicación. Revisa que pegaste el «Id. de aplicación (cliente)» de tu registro en Azure, entero y sin espacios.";
  }
  if (status === 403 || /insufficient|permission|forbidden|access_denied|consent/i.test(txt)) {
    return "Sin permiso para guardar en OneDrive. Revisa que en Azure añadiste el permiso delegado Files.ReadWrite.AppFolder de Microsoft Graph y que aceptaste al conectar.";
  }
  if (/popup|blocked|closed|cancel/i.test(txt)) {
    return "La ventana de Microsoft se cerró o el navegador la bloqueó. Pulsa «Conectar con OneDrive» y acepta el permiso.";
  }
  if (/failed to fetch|network|offline|load failed/i.test(txt)) {
    return "Sin conexión con OneDrive. Se reintentará solo en el siguiente minuto.";
  }
  if (status === 507 || /quota|storage.*full|insufficientStorage/i.test(txt)) {
    return "Tu OneDrive está lleno: no cabe la copia. Libera espacio o borra copias viejas de la carpeta de la aplicación.";
  }
  if (status >= 500) return "OneDrive ha fallado ahora mismo (error " + status + "). Se reintentará solo en el siguiente minuto.";
  return "No se pudo guardar la copia en OneDrive" + (status ? " (error " + status + ")" : "") + ". Se reintentará solo en el siguiente minuto.";
}
