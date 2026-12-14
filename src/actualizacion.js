// src/actualizacion.js — V543
// Actualización automática segura de la PWA (lógica pura, sin DOM):
// detectar una versión desplegada más nueva, no recargar jamás con
// trabajo en curso sin guardar, y dejar una marca para anunciar la
// actualización y reanudar la cola tras la recarga.

export const ACTUALIZACION_VERSION = "V543";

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
    // V528: recuento verificado antes de recargar, para anunciarlo al volver.
    libros: Number(d.libros) || 0,
    palabras: Number(d.palabras) || 0,
    // V543: inventario de pendientes guardado antes de recargar,
    // para reanudar exacto y enseñar el número real (novelas por
    // crear incluidas) al volver.
    inventario: d.inventario && typeof d.inventario === "object"
      ? resumenInventarioPendientes(d.inventario) : null,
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

// ===== V528: flujo completo pedido por David =====
// «cuando vaya a haber una actualización, quiero que se pausen todas
// las tareas, se guarde extremadamente fiable, se actualice y
// continúe todo, saliendo un mensaje de aviso, con una cuenta atrás,
// pero que sea todo automático».
// Máquina de estados pura: detectada -> cuenta atrás -> pausa ->
// guardado -> verificación (releer lo guardado) -> recarga ->
// reanudar. Si el guardado o la verificación fallan: NO se recarga,
// se avisa una vez por versión/fallo y las tareas se reanudan como
// estaban; se reintenta en la siguiente comprobación (cada minuto).
export const CUENTA_ATRAS_ACTUALIZACION_S = 15;

export function flujoActualizacion(fase, evento) {
  const f = String(fase || "sin-version");
  const e = String(evento || "");
  if (e === "misma-version") return { fase: "sin-version", acciones: [] };
  switch (f) {
    case "sin-version":
      if (e === "version-detectada") return { fase: "cuenta-atras", acciones: ["avisar", "cuenta-atras"] };
      break;
    case "cuenta-atras":
      if (e === "cuenta-terminada" || e === "actualizar-ahora") return { fase: "pausando", acciones: ["pausar-todo"] };
      if (e === "ocupado-no-reanudable") return { fase: "esperando", acciones: ["avisar-espera"] };
      break;
    case "esperando":
      if (e === "libre") return { fase: "cuenta-atras", acciones: ["avisar", "cuenta-atras"] };
      break;
    case "pausando":
      if (e === "pausado") return { fase: "guardando", acciones: ["guardar-todo"] };
      break;
    case "guardando":
      if (e === "guardado-ok") return { fase: "verificando", acciones: ["verificar"] };
      if (e === "guardado-fallo") return { fase: "fallo", acciones: ["avisar-fallo-una-vez", "reanudar-tareas"] };
      break;
    case "verificando":
      if (e === "verificacion-ok") return { fase: "recargando", acciones: ["dejar-marca", "recargar"] };
      if (e === "verificacion-fallo") return { fase: "fallo", acciones: ["avisar-fallo-una-vez", "reanudar-tareas"] };
      break;
    case "fallo":
      // Reintento en la siguiente comprobación, con cuenta atrás otra
      // vez pero sin repetir el aviso si el fallo es el mismo.
      if (e === "reintento") return { fase: "cuenta-atras", acciones: ["cuenta-atras"] };
      break;
    case "recargando":
      if (e === "actualizada") return { fase: "actualizada", acciones: ["reanudar-tareas", "avisar-actualizada"] };
      break;
  }
  return { fase: f, acciones: [] };
}

export function textoCuentaAtrasActualizacion(version, segundos) {
  const s = Math.max(0, Math.round(Number(segundos) || 0));
  return "🔄 Nueva versión " + String(version || "").toUpperCase() +
    ". Actualizando en " + s + "… Se pausarán todas las tareas, se guardará todo de forma fiable (libros, capítulo en curso, cola y configuración), se comprobará lo guardado y todo continuará solo donde iba. No tienes que hacer nada.";
}

// Huella de la biblioteca para verificar el guardado releyéndolo:
// número de libros, capítulos con texto, palabras y una huella del
// contenido (id, título, capítulos y tamaño de carátula). Si lo
// releído no coincide, no se recarga.
export function huellaBiblioteca(libros) {
  const lista = Array.isArray(libros) ? libros : [];
  let capitulosConTexto = 0;
  let palabras = 0;
  let h = 0x811c9dc5;
  const mezcla = texto => {
    const t = String(texto || "");
    for (let i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 0x2f;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  for (const b of lista) {
    if (!b || typeof b !== "object") continue;
    mezcla(b.id);
    mezcla(b.titulo);
    mezcla(String((b.caratulaDataUrl || "").length));
    const caps = Array.isArray(b.capitulos) ? b.capitulos : [];
    mezcla(String(caps.length));
    for (const c of caps) {
      const texto = c && typeof c.texto === "string" ? c.texto : "";
      if (texto.trim()) {
        capitulosConTexto++;
        palabras += texto.trim().split(/\s+/).length;
      }
      mezcla(c && c.titulo);
      mezcla(texto);
    }
  }
  return {
    libros: lista.filter(b => b && typeof b === "object").length,
    capitulosConTexto,
    palabras,
    huella: ("0000000" + h.toString(16)).slice(-8),
  };
}

export function compararHuellaBiblioteca(esperada, releida) {
  const a = esperada || {};
  const b = releida || {};
  const diferencias = [];
  if (a.libros !== b.libros) diferencias.push("libros: había " + a.libros + " y se releyeron " + b.libros);
  if (a.capitulosConTexto !== b.capitulosConTexto) diferencias.push("capítulos con texto: había " + a.capitulosConTexto + " y se releyeron " + b.capitulosConTexto);
  if (a.palabras !== b.palabras) diferencias.push("palabras: había " + a.palabras + " y se releyeron " + b.palabras);
  if (a.huella !== b.huella) diferencias.push("la huella del contenido no coincide");
  return { ok: diferencias.length === 0, diferencias };
}

// Avisar del fallo una sola vez por versión y motivo: el reintento
// de cada minuto no debe machacar a David con el mismo aviso.
export function debeAvisarFalloActualizacion(ultimoAviso, version, motivo) {
  if (!ultimoAviso || typeof ultimoAviso !== "object") return true;
  return !(String(ultimoAviso.version || "") === String(version || "") &&
    String(ultimoAviso.motivo || "") === String(motivo || ""));
}

// ===== V542: todo en automático tras actualizar o reabrir =====
// David (2026-12-14): «Quiero que si se actualice, se ponga todo en
// automático y continúe todo a terminar lo pendiente». Huecos que
// quedaban: al reabrir sin actualización salía un confirm() que
// bloqueaba (y Cancelar descartaba la cola); tras actualizar, la
// cola pausada, los trabajos en pausa (hold/autoHold), la hora
// programada, el piloto apagado y el lote pausado seguían parados
// hasta que David tocaba algo. Desde V542, al arrancar (actualice o
// no) todo lo pendiente reanudable se pone en marcha solo, sin
// diálogos y sin duplicar: misma tarea+libro solo entra una vez, en
// el orden guardado, y cada fase continúa desde la última parte
// guardada (eso ya lo hacen partes/pipeline/lote al reejecutarse).
export function planReanudacionAutomatica(entrada) {
  const e = entrada || {};
  const vistos = new Set();
  const reanudar = [];
  let duplicados = 0;
  for (const t of (Array.isArray(e.trabajos) ? e.trabajos : [])) {
    const seguro = trabajoSeguro(t);
    if (!seguro || !seguro.btnId) continue;
    const clave = seguro.btnId + "\u0000" + (seguro.bookId || "");
    if (vistos.has(clave)) { duplicados++; continue; }
    vistos.add(clave);
    // Nada queda en pausa ni esperando su reintento: arranca ya. Si
    // la IA sigue caída, el reintento escalonado de la cola lo
    // vuelve a esperar solo, sin bloquear a los demás.
    reanudar.push({ ...seguro, hold: false, autoHold: false, nextRetryAt: 0 });
  }
  return {
    reanudar,
    duplicados,
    colaPausada: false,
    programadaPara: 0,
    pilotoOn: true,
    loteReactivar: debeReactivarLote(e.lote),
    pendientes: reanudar.length,
  };
}

// El lote se reactiva solo si quedó a medias, aunque estuviera en
// pausa. Cancelado o terminado por David no se toca jamás.
export function debeReactivarLote(lote) {
  if (!lote || typeof lote !== "object") return false;
  const total = Math.max(0, Math.floor(Number(lote.total) || 0));
  const completados = Math.max(0, Math.floor(Number(lote.completados) || 0));
  return total > 0 && completados < total && lote.cancelado !== true && lote.terminado !== true;
}

// Ciclos (pipeline/revisión) parados por un fallo: se reactivan
// solos al arrancar, incluido el de JSON inválido que ya gastó su
// reanudación automática en la sesión anterior (al reabrir se le
// devuelve el intento; la escalada de V515 sigue protegiendo dentro
// de la sesión). Lo cancelado por David a mano no se reactiva.
export function ciclosPausadosReactivables(libros) {
  return (Array.isArray(libros) ? libros : []).filter(b => {
    const j = b && b.pipelineJob;
    return !!(j && j.status === "paused" && !/Cancelado por el usuario/i.test(j.lastError || ""));
  }).map(b => b.id);
}

export function textoContinuandoAutomatico(plan, trasActualizacion, version) {
  const p = plan || {};
  const n = Number(p.pendientes) || 0;
  const partes = [];
  if (n) partes.push(n + (n === 1 ? " trabajo pendiente" : " trabajos pendientes"));
  if (p.loteReactivar) partes.push("el lote de libros");
  const base = trasActualizacion
    ? "✓ Actualizada a " + String(version || "").toUpperCase() + ". "
    : "";
  if (!partes.length) return base + "🤖 Todo en automático: no queda nada pendiente.";
  return base + "🤖 Continuando en automático: " + partes.join(" y ") +
    ", sin que tengas que tocar nada, hasta terminar lo pendiente.";
}

// ===== V543: buscar TODO lo pendiente y ponerse con ello =====
// David (2026-12-14): «cuando se actualice la App se guarde todo
// antes, se actualice, y busque todo todo lo pendiente y se ponga
// con las tareas pendientes» + «que me cree las novelas que puse a
// trabajar en pendiente, las que le había dicho que creará».
// Inventario puro de TODAS las fuentes de pendientes reales:
// cola de trabajos (incl. no reanudables, que quedan anotados),
// novelas por crear del lote (número GUARDADO, jamás cambiado
// aquí), libro del lote en curso y saltados, faltas por libro
// (Biblia/escaleta/redactar/revisión) de libros en automático,
// ciclos parados por fallo, pack de promoción pendiente, carátula
// a medias, órdenes del buzón móvil sin procesar y guardado en
// carpetas pendiente. Sin duplicar: lo que ya está en la cola no
// se cuenta otra vez como falta. Lo cancelado por David (lote o
// ciclo) y los libros en modo manual no se tocan: quedan fuera
// de lo accionable y solo se anotan como respetados.
export function inventarioPendientes(entrada) {
  const e = entrada || {};
  const items = [];
  const enCola = new Set();
  const trabajos = Array.isArray(e.trabajos) ? e.trabajos : [];
  let cola = 0, noReanudables = 0;
  for (const t of trabajos) {
    const seguro = trabajoSeguro(t);
    if (!seguro) continue;
    if (t.reanudable === false || !seguro.btnId) {
      noReanudables++;
      items.push({ tipo: "no-reanudable", accion: "anotado", bookId: seguro.bookId,
        btnId: seguro.btnId, etiqueta: seguro.label || seguro.btnId || "trabajo sin nombre" });
      continue;
    }
    const clave = seguro.btnId + "\u0000" + (seguro.bookId || "");
    if (enCola.has(clave)) continue;
    enCola.add(clave);
    cola++;
    items.push({ tipo: "cola", accion: "reanudar", bookId: seguro.bookId,
      btnId: seguro.btnId, etiqueta: seguro.label || seguro.btnId });
  }
  // Novelas por crear: manda el número guardado en el PC de David.
  const lote = e.lote && typeof e.lote === "object" ? e.lote : null;
  let novelasPorCrear = 0, loteEnCurso = 0, loteSaltados = 0, loteRespetado = "";
  if (lote) {
    const total = Math.max(0, Math.floor(Number(lote.total) || 0));
    const siguiente = Math.min(total, Math.max(0, Math.floor(Number(lote.siguiente) || 0)));
    const completados = Math.max(0, Math.floor(Number(lote.completados) || 0));
    if (lote.cancelado === true) loteRespetado = "cancelado";
    else if (lote.terminado === true || (total > 0 && completados >= total)) loteRespetado = "terminado";
    else if (total > 0) {
      novelasPorCrear = Math.max(0, total - siguiente);
      loteEnCurso = lote.actual && lote.actual.bookId ? 1 : 0;
      loteSaltados = Array.isArray(lote.saltados) ? lote.saltados.length : 0;
      if (novelasPorCrear) items.push({ tipo: "novelas-por-crear", accion: "crear",
        cantidad: novelasPorCrear, total: total,
        etiqueta: novelasPorCrear + " novela(s) por crear de las " + total + " que mandaste crear" });
      if (loteEnCurso) items.push({ tipo: "lote-en-curso", accion: "reanudar",
        bookId: String(lote.actual.bookId),
        etiqueta: "novela del lote en curso «" + String(lote.actual.titulo || "") + "»" +
          (lote.actual.fase ? " (" + lote.actual.fase + ")" : "") });
      if (loteSaltados) items.push({ tipo: "lote-saltados", accion: "reintentar",
        cantidad: loteSaltados,
        etiqueta: loteSaltados + " novela(s) del lote saltadas, se reintentan al final" });
    }
  }
  let faltas = 0, ciclos = 0, promocion = 0, caratulas = 0, manualesRespetados = 0;
  for (const b of (Array.isArray(e.libros) ? e.libros : [])) {
    if (!b || !b.id || b.loteAutomatizado) continue;
    const titulo = String(b.titulo || "Sin título");
    const j = b.pipelineJob;
    if (j && j.status === "paused") {
      if (/Cancelado por el usuario/i.test(j.lastError || "")) {
        items.push({ tipo: "ciclo-cancelado", accion: "respetado", bookId: b.id,
          etiqueta: "ciclo de «" + titulo + "» cancelado por ti: no se toca" });
      } else {
        ciclos++;
        items.push({ tipo: "ciclo", accion: "reanudar", bookId: b.id,
          etiqueta: "ciclo parado por fallo de «" + titulo + "»" });
      }
    }
    if (b.promocionEstado === "pendiente") {
      promocion++;
      items.push({ tipo: "promocion", accion: "reintentar", bookId: b.id,
        btnId: "niaPromocionPendiente",
        etiqueta: "pack de promoción pendiente de «" + titulo + "»" });
    }
    if (/generando/i.test(String(b.caratulaEstado || "")) && !b.caratulaDataUrl &&
        !enCola.has("btnGenCoverArt\u0000" + b.id)) {
      caratulas++;
      items.push({ tipo: "caratula", accion: "reintentar", bookId: b.id,
        btnId: "btnGenCoverArt",
        etiqueta: "carátula a medias de «" + titulo + "»" });
    }
    const listaFaltas = Array.isArray(b.faltas) ? b.faltas : [];
    if (!listaFaltas.length) continue;
    // Los libros del lote los completa el propio lote (en curso /
    // saltados / por crear): sus faltas no se cuentan otra vez.
    if (b.loteOrigen) continue;
    if (b.modo === "manual") { manualesRespetados++; continue; }
    for (const f of listaFaltas) {
      if (!f || !f.btn) continue;
      if (enCola.has(f.btn + "\u0000" + b.id)) continue; // ya está en la cola: no duplicar
      faltas++;
      items.push({ tipo: "falta", accion: "encolar", bookId: b.id, btnId: f.btn,
        etiqueta: String(f.label || f.btn) + " de «" + titulo + "»" });
    }
  }
  const ordenes = Math.max(0, Math.floor(Number(e.ordenesSinProcesar) || 0));
  if (ordenes) items.push({ tipo: "ordenes-movil", accion: "procesar", cantidad: ordenes,
    etiqueta: ordenes + " orden(es) del buzón móvil sin procesar" });
  const guardado = e.guardadoPendiente && typeof e.guardadoPendiente === "object"
    ? e.guardadoPendiente : {};
  const destinosFallidos = Array.isArray(guardado.destinosFallidos)
    ? guardado.destinosFallidos.filter(Boolean).map(String) : [];
  const guardadoPendiente = guardado.sucio === true || destinosFallidos.length > 0;
  if (guardadoPendiente) items.push({ tipo: "guardado", accion: "reintentar",
    etiqueta: "guardado en carpetas pendiente" +
      (destinosFallidos.length ? " (" + destinosFallidos.join(", ") + ")" : "") });
  const accionables = items.filter(i => i.accion !== "respetado");
  return {
    items: items,
    total: accionables.length,
    cola: cola,
    noReanudables: noReanudables,
    novelasPorCrear: novelasPorCrear,
    loteTotal: lote ? Math.max(0, Math.floor(Number(lote.total) || 0)) : 0,
    loteEnCurso: loteEnCurso,
    loteSaltados: loteSaltados,
    loteRespetado: loteRespetado,
    faltas: faltas,
    ciclos: ciclos,
    promocion: promocion,
    caratulas: caratulas,
    manualesRespetados: manualesRespetados,
    ordenesSinProcesar: ordenes,
    guardadoPendiente: guardadoPendiente,
  };
}

export function textoInventarioPendientes(inv, trasActualizacion, version) {
  const i = inv || {};
  const base = trasActualizacion
    ? "✓ Actualizada a " + String(version || "").toUpperCase() + ". "
    : "";
  if (!i.total) return base + "🔎 Buscando pendientes… 0 encontrados. Todo en automático, nada que hacer.";
  const partes = [];
  if (i.novelasPorCrear) partes.push(i.novelasPorCrear.toLocaleString("es-ES") +
    " novela(s) por crear de las " + Number(i.loteTotal || 0).toLocaleString("es-ES") + " que mandaste crear");
  if (i.loteEnCurso) partes.push("la novela del lote en curso");
  if (i.loteSaltados) partes.push(i.loteSaltados + " saltada(s) para reintentar al final");
  if (i.cola) partes.push(i.cola + " trabajo(s) en cola");
  if (i.faltas) partes.push(i.faltas + " paso(s) que faltan en tus libros");
  if (i.ciclos) partes.push(i.ciclos + " ciclo(s) parado(s) por fallo");
  if (i.promocion) partes.push(i.promocion + " pack(s) de promoción");
  if (i.caratulas) partes.push(i.caratulas + " carátula(s) a medias");
  if (i.ordenesSinProcesar) partes.push(i.ordenesSinProcesar + " orden(es) del móvil");
  if (i.guardadoPendiente) partes.push("el guardado en carpetas");
  if (i.noReanudables) partes.push(i.noReanudables + " anotado(s) que no se pueden reanudar solos (quedan guardados, no se descartan)");
  return base + "🔎 Buscando pendientes… " + i.total + " encontrado(s): " +
    partes.join(", ") + ". Me pongo con todo en automático, sin duplicar nada.";
}

// Resumen compacto del inventario para guardarlo en la marca de
// actualización (antes de recargar) y poder reanudar exacto.
export function resumenInventarioPendientes(inv) {
  const i = inv || {};
  return {
    total: Number(i.total) || 0,
    cola: Number(i.cola) || 0,
    novelasPorCrear: Number(i.novelasPorCrear) || 0,
    loteTotal: Number(i.loteTotal) || 0,
    faltas: Number(i.faltas) || 0,
    ciclos: Number(i.ciclos) || 0,
    promocion: Number(i.promocion) || 0,
    caratulas: Number(i.caratulas) || 0,
    ordenesSinProcesar: Number(i.ordenesSinProcesar) || 0,
    guardadoPendiente: i.guardadoPendiente === true,
    noReanudables: Number(i.noReanudables) || 0,
  };
}
