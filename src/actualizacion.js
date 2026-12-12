// src/actualizacion.js — V525
// Actualización automática segura de la PWA (lógica pura, sin DOM):
// detectar una versión desplegada más nueva, no recargar jamás con
// trabajo en curso sin guardar, y dejar una marca para anunciar la
// actualización y reanudar la cola tras la recarga.

export const ACTUALIZACION_VERSION = "V525";

export function numeroVersion(version) {
  const m = String(version || "").trim().match(/^V(\d+)$/i);
  return m ? Number(m[1]) : 0;
}

export function versionDesdeHtml(html) {
  const texto = String(html || "");
  const marca = texto.match(/(V\d+)<\/span>\s*<span id="brandBook"/i);
  if (marca) return marca[1].toUpperCase();
  const titulo = texto.match(/Iris Alcázar[\s\S]{0,160}?\b(V\d+)\b/i);
  return titulo ? titulo[1].toUpperCase() : "";
}

export function hayVersionNueva(actual, publicada) {
  return numeroVersion(publicada) > numeroVersion(actual) && numeroVersion(actual) > 0;
}

// Decide el siguiente paso. La seguridad manda sobre la comodidad:
// - sin versión nueva: nada;
// - con trabajo/streaming/operación activa: esperar (nunca interrumpir);
// - si el guardado previo falló: enseñar el botón de un clic, no recargar;
// - si ya guardó bien: recargar;
// - en cualquier otro caso: guardar primero.
export function decisionActualizacion(estado) {
  const e = estado || {};
  if (!hayVersionNueva(e.actual, e.nueva)) return { accion: "ninguna", motivo: "sin-version-nueva" };
  if (e.recargando) return { accion: "ninguna", motivo: "recarga-en-curso" };
  if (e.ocupado) return { accion: "esperar", motivo: "trabajo-en-curso" };
  if (e.guardando) return { accion: "esperar", motivo: "guardando" };
  if (e.guardadoOk) return { accion: "recargar", motivo: "guardado-confirmado" };
  if (e.falloGuardado && !e.intentoManual) return { accion: "mostrar-boton", motivo: "guardado-fallido" };
  return { accion: "guardar", motivo: e.intentoManual ? "guardado-manual" : "guardado-previo" };
}

function trabajoSeguro(t) {
  if (!t || typeof t !== "object") return null;
  const label = String(t.label || "").slice(0, 160);
  const bookId = t.bookId == null ? null : String(t.bookId).slice(0, 120);
  const btnId = t.btnId == null ? null : String(t.btnId).slice(0, 120);
  if (!label && !btnId) return null;
  return {
    label, bookId, btnId,
    hold: t.hold === true,
    autoHold: t.autoHold === true,
    nextRetryAt: Number(t.nextRetryAt) || 0,
  };
}

export function crearMarcaActualizacion(datos) {
  const d = datos || {};
  return {
    desde: String(d.desde || "").toUpperCase(),
    hasta: String(d.hasta || "").toUpperCase(),
    guardadoOk: d.guardadoOk === true,
    creadoEn: Number(d.ahora) || Date.now(),
    trabajos: (Array.isArray(d.trabajos) ? d.trabajos : []).map(trabajoSeguro).filter(Boolean),
    colaPausada: d.colaPausada === true,
    programadaPara: Number(d.programadaPara) || 0,
  };
}

// La marca solo vale si venía de un guardado confirmado, apunta a una
// versión posterior y es reciente. Si la app abierta ya alcanzó esa
// versión, la actualización se considera aplicada; si aún no, sigue
// pendiente y no debe anunciarse como hecha.
export function estadoMarcaActualizacion(marca, actual, ahora) {
  if (!marca || typeof marca !== "object" || marca.guardadoOk !== true) return "invalida";
  if (!numeroVersion(marca.desde) || !numeroVersion(marca.hasta)) return "invalida";
  if (numeroVersion(marca.hasta) <= numeroVersion(marca.desde)) return "invalida";
  const edad = (Number(ahora) || Date.now()) - (Number(marca.creadoEn) || 0);
  if (!(edad >= 0 && edad <= 7 * 24 * 60 * 60 * 1000)) return "caducada";
  return numeroVersion(actual) >= numeroVersion(marca.hasta) ? "actualizada" : "pendiente";
}

function claveTrabajo(t) {
  return [t && t.btnId || "", t && t.bookId || "", t && t.label || ""].join("\u0000");
}

// Tras actualizar solo se reanudan solos los trabajos que estaban en la
// marca previa a la recarga; cualquier otro trabajo guardado sigue el
// camino normal de confirmación al abrir.
export function trabajosReanudablesTrasActualizacion(marca, trabajosGuardados) {
  const permitidos = new Set((marca && Array.isArray(marca.trabajos) ? marca.trabajos : []).map(claveTrabajo));
  return (Array.isArray(trabajosGuardados) ? trabajosGuardados : []).filter(t => permitidos.has(claveTrabajo(t)));
}
