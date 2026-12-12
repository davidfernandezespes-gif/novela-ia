// src/backup.js — V534
// Copias de seguridad versionadas (puras, sin DOM): un snapshot es un
// objeto JSON serializable con fecha, versión, motivo, crc32 y payload.
// V510: el historial (10) vive en IndexedDB y el disco manda; en
// localStorage solo queda una caché mínima (1-3 copias), porque 10
// copias completas con carátulas llenaban su cuota (~5 MB).
export const BACKUP_VERSION = "V534";
export const BACKUP_MAX = 10; // historial en IndexedDB/disco; en localStorage solo unas pocas (V510, ver maxCopiasNavegador)

export function snapshotId(fechaIso) {
  return "nia-" + String(fechaIso || new Date().toISOString()).replace(/[:.]/g, "-");
}
export function makeSnapshot(reason, payload, opts = {}) {
  const fecha = opts.fecha || new Date().toISOString();
  // V528: si quien llama ya calculó el JSON del payload (copia de
  // ~80 MB con las carátulas de David), se reutiliza tal cual para el
  // tamaño en vez de volver a serializar todo el payload.
  const json = typeof opts.payloadJson === "string" ? opts.payloadJson : JSON.stringify(payload ?? null);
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
// V528: texto JSON completo de una copia reutilizando el JSON del
// payload ya calculado. Serializar el snapshot entero otra vez (y
// encima con sangría, como hacía la descarga) duplicaba en memoria
// una copia que con las carátulas de David ronda los 80 MB: la
// pestaña parecía muerta. Sin payloadJson, serializa como siempre.
export function textoSnapshot(snap, payloadJson) {
  if (!snap || typeof payloadJson !== "string") return JSON.stringify(snap);
  const meta = {
    id: snap.id, fecha: snap.fecha, version: snap.version,
    motivo: snap.motivo, libro: snap.libro, libroId: snap.libroId,
    crc32: snap.crc32, bytes: snap.bytes,
    ...(snap.sinCaratulas ? { sinCaratulas: true } : {}),
  };
  return JSON.stringify(meta).slice(0, -1) + ",\"payload\":" + payloadJson + "}";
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

// ---- V527: copia en los tres sitios + copia por correo -------------
// David (2026-12-12, captura de «Hacer copia ahora» y «Exportar todo
// (.json)»): «cuando le dé a estos botones, que haga copia en los
// tres sitios». Y su idea de la copia por correo a una dirección ya
// puesta, por si no guarda ni en disco ni en nube. Aquí la parte
// pura: qué destinos hay, cómo se informa de cada uno y cómo se
// construye el correo. La parte de navegador vive en src/glue.js.
// Una web estática no puede enviar correo con adjunto por sí sola sin
// un servicio detrás, y la copia completa de David no debe pasar por
// un tercero desconocido solo para reenviarla: el botón prepara la
// copia, guarda en los tres sitios y abre su correo con destinatario
// y asunto puestos; adjuntar y Enviar es su único toque manual.
export const CORREO_COPIA_DEFECTO = "davidfernandezespes@gmail.com";
// V528: casilla de confirmación del correo de la copia (David, con
// captura de irisalcazarescritora@gmail.com: «que aquí haya un check
// de confirmación que lo guarde en memoria»). Solo se prepara el
// correo a una dirección confirmada y guardada; editar el campo
// desmarca y el confirmado anterior no se pisa hasta confirmar el
// nuevo.
export function esCorreoCopiaValido(correo) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(correo || "").trim());
}
export function estadoConfirmacionCorreo(campo, confirmado) {
  const c = String(campo || "").trim();
  const g = String(confirmado || "").trim();
  if (g && c === g && esCorreoCopiaValido(g)) {
    return { confirmado: true, texto: "✓ Guardado en memoria: " + g };
  }
  if (c && !esCorreoCopiaValido(c)) {
    return { confirmado: false,
      texto: "⚠ Ese correo no parece válido; corrígelo y marca la casilla para guardarlo en memoria." };
  }
  return { confirmado: false,
    texto: "Sin confirmar: marca la casilla para guardarlo en memoria." +
      (g ? " Confirmado anterior: " + g + " (no se pisa hasta que confirmes el nuevo)." : "") };
}
export const CORREO_COPIA_AVISO_BYTES = 20 * 1024 * 1024; // Gmail admite adjuntos hasta 25 MB

// Destinos de la copia manual según el estado real de la app:
// carpeta principal (disco o dentro de OneDrive/Drive), segunda
// carpeta espejo (la otra nube) y las nubes OAuth si están
// conectadas. Con rescate de perfil activo no se toca ningún destino.
export function planDestinosCopia(estado) {
  const e = estado || {};
  const rescate = !!e.rescate;
  const motivoRescate = "perfil en rescate: no piso copias buenas hasta que entres en tu perfil con tus libros";
  const principal = e.principal || {};
  const segunda = e.segunda || {};
  const destinoCarpeta = function (id, etiqueta, datos, motivoSinElegir) {
    if (rescate) return { id: id, etiqueta: etiqueta, disponible: false, motivo: motivoRescate };
    if (!datos.nombre) return { id: id, etiqueta: etiqueta, disponible: false, motivo: motivoSinElegir };
    if (datos.permiso && datos.permiso !== "granted") {
      return { id: id, etiqueta: etiqueta, disponible: false, motivo: "carpeta «" + datos.nombre + "» pendiente de permiso" };
    }
    return { id: id, etiqueta: etiqueta, disponible: true, motivo: "" };
  };
  const etiquetaPrincipal = principal.nombre
    ? (e.principalEsNube
        ? "Carpeta principal «" + principal.nombre + "» (OneDrive/Drive)"
        : "Disco (" + principal.nombre + ")")
    : "Disco";
  const etiquetaSegunda = segunda.nombre
    ? "Segunda carpeta «" + segunda.nombre + "» (la otra nube)"
    : "Segunda carpeta (la otra nube)";
  const destinoOAuth = function (id, etiqueta, datos) {
    if (rescate) return { id: id, etiqueta: etiqueta, disponible: false, motivo: motivoRescate };
    if (!datos || !datos.conectado) {
      return { id: id, etiqueta: etiqueta, disponible: false, motivo: "cuenta no conectada en la app" };
    }
    return { id: id, etiqueta: etiqueta, disponible: true, motivo: "" };
  };
  // V530: carpetas de copia extra que David añada (disco, OneDrive
  // o Drive, por si acaso), tras la principal y la segunda.
  const extras = (Array.isArray(e.extras) ? e.extras : []).filter(Boolean).map(function (x) {
    return destinoCarpeta(x.id,
      "Carpeta de copia «" + (x.etiqueta || x.nombre || "sin nombre") + "»",
      x, "carpeta de copia no elegida todavía");
  });
  return [
    destinoCarpeta("principal", etiquetaPrincipal, principal, "carpeta del disco no elegida todavía"),
    destinoCarpeta("segunda", etiquetaSegunda, segunda, "segunda carpeta no elegida todavía"),
    ...extras,
    destinoOAuth("driveOAuth", "Google Drive (cuenta conectada)", e.driveOAuth),
    destinoOAuth("oneDriveOAuth", "OneDrive (cuenta conectada)", e.oneDriveOAuth),
  ];
}

// Informe honesto por destino: «✓ Disco (NOVELAIA) · ✓ Segunda
// carpeta… · ✗ Google Drive…: cuenta no conectada». Un destino en
// curso se dice como tal, nunca como éxito fingido.
// V530: el disco primero en el informe, siempre; después segunda,
// carpetas extra y cuentas OAuth, en el orden en que se guardó.
export function ordenarResultadosCopia(resultados) {
  const rango = function (r) {
    if (!r) return 9;
    if (r.id === "principal") return 0;
    if (r.id === "segunda") return 1;
    if (r.id === "driveOAuth" || r.id === "oneDriveOAuth") return 3;
    return 2; // carpetas de copia extra
  };
  return (Array.isArray(resultados) ? resultados : [])
    .map(function (r, i) { return { r: r, i: i }; })
    .sort(function (a, b) { return rango(a.r) - rango(b.r) || a.i - b.i; })
    .map(function (x) { return x.r; });
}
export function informeDestinosCopia(resultados) {
  return ordenarResultadosCopia(resultados).map(function (r) {
    if (r.ok === true) return "✓ " + r.etiqueta;
    if (r.ok === "sin-cambios") return "✓ " + r.etiqueta + " (ya estaba al día, sin cambios)";
    // V529: el informe FINAL nunca deja un ⏳ colgando (David vio
    // «⏳ Disco: ya hay una copia en curso» como resultado). Si tras
    // esperar sigue en curso o vence el timeout, es ✗ en claro: no
    // se da por guardado en este intento y el guardado de cada
    // minuto lo recogerá.
    if (r.ok === "en-curso") return "✗ " + r.etiqueta + ": " + (r.motivo ||
      "seguía habiendo un guardado en curso tras esperar; no lo doy por guardado en este intento (el guardado de cada minuto lo recogerá)");
    if (r.ok === "timeout") return "✗ " + r.etiqueta + ": " + (r.motivo || "tardó demasiado; puede seguir en segundo plano, no lo doy por guardado");
    return "✗ " + r.etiqueta + (r.motivo ? ": " + r.motivo : "");
  }).join(" · ");
}

// V534: borrar un libro exige copia previa buena. David pidió quitar
// el botón «Borrar libro» de la cabecera (pegado a Guardar, se podía
// pulsar por accidente); el borrado vive ahora en la ficha del libro
// en Biblioteca, con confirmación en dos pasos y esta copia previa
// automática en todas las carpetas. Decisión pura: solo se borra si
// la copia local existe y ningún destino que David tenga conectado
// falló. Un destino nunca elegido o una cuenta OAuth no conectada no
// bloquean (no hay nada que copiar ahí); una carpeta elegida pero
// pendiente de permiso sí bloquea, porque esa copia no llegaría.
export function decisionBorradoTrasCopia(resultados, hayCopiaLocal) {
  if (!hayCopiaLocal) {
    return { borrar: false,
      motivo: "la copia de seguridad previa no se pudo hacer; no borro nada" };
  }
  const lista = Array.isArray(resultados) ? resultados : [];
  const noBloquea = function (r) {
    const m = String((r && r.motivo) || "");
    return /no elegida|no conectado|cuenta no conectada/.test(m);
  };
  const fallos = lista.filter(function (r) {
    return r && r.ok !== true && r.ok !== "sin-cambios" && !noBloquea(r);
  });
  if (fallos.length) {
    return { borrar: false,
      motivo: "la copia previa falló en " +
        fallos.map(function (r) { return r.etiqueta; }).join(", ") +
        "; no borro nada hasta que la copia quede en todas tus carpetas" };
  }
  const guardados = lista.filter(function (r) {
    return r && (r.ok === true || r.ok === "sin-cambios");
  }).length;
  return { borrar: true, guardados: guardados, motivo: "" };
}
// V528: un destino lento o colgado (carpeta en el Drive virtual,
// permiso, OAuth) no puede bloquear todo el flujo en silencio. Se
// espera como mucho `ms`; si tarda más, se informa como timeout y
// el trabajo de fondo, si termina, lo recogerá el guardado de cada
// minuto. Nunca se finge éxito.
export function conTimeoutCopia(promesa, ms) {
  const limite = Math.max(1, Number(ms) || 90000);
  let timer = null;
  const timeout = new Promise(function (resolve) {
    timer = setTimeout(function () {
      resolve({ ok: false, timeout: true,
        motivo: "tardó más de " + Math.round(limite / 1000) +
          " s; puede seguir en segundo plano, no lo doy por guardado" });
    }, limite);
  });
  return Promise.race([
    Promise.resolve(promesa).then(
      function (valor) { return { ok: true, valor: valor }; },
      function (error) { return { ok: false, error: error }; }),
    timeout,
  ]).then(function (r) { if (timer) clearTimeout(timer); return r; });
}

// V529: si al pulsar un botón de copia hay un guardado de cada
// minuto en curso en un destino, la copia manual ESPERA a que
// termine y reintenta (entonces guarda o confirma «ya estaba al
// día»), en vez de rendirse con «ya hay una copia en curso» como
// resultado final. Espera como mucho timeoutMs sondeando cada
// intervaloMs; alEsperar(esperas) pinta el progreso. Si vence,
// timeoutEspera=true y quien llama lo dice en claro sin fingir.
export async function esperarDestinoLibreCopia(intentar, opts) {
  const o = opts || {};
  const limite = o.timeoutMs != null ? Math.max(0, Number(o.timeoutMs) || 0) : 90000;
  const intervalo = o.intervaloMs != null ? Math.max(1, Number(o.intervaloMs) || 1000) : 1000;
  const ahora = typeof o.ahora === "function" ? o.ahora : function () { return Date.now(); };
  const dormir = typeof o.dormir === "function" ? o.dormir
    : function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const inicio = ahora();
  let esperas = 0;
  for (;;) {
    const resultado = await intentar();
    if (!resultado || resultado.motivo !== "en-curso") {
      return { resultado: resultado, esperas: esperas, esperoMs: ahora() - inicio, timeoutEspera: false };
    }
    if (ahora() - inicio >= limite) {
      return { resultado: resultado, esperas: esperas, esperoMs: ahora() - inicio, timeoutEspera: true };
    }
    esperas++;
    if (typeof o.alEsperar === "function") o.alEsperar(esperas);
    await dormir(Math.min(intervalo, Math.max(1, limite - (ahora() - inicio))));
  }
}

// V528: ningún error de los botones de copia en silencio. Mensaje en
// español claro con el paso donde falló y qué sí quedó guardado.
export function mensajeErrorCopia(paso, error, guardado) {
  const detalle = String((error && error.message) || error || "error desconocido").slice(0, 200);
  return "⚠ Falló " + (paso || "la copia") + ": " + detalle + ". " +
    (guardado || "No se ha borrado nada; tus libros siguen como estaban.");
}

// V528: la copia de CORREO va sin carátulas (David: «en las copias
// por correo no me pongas las carátulas, ponlas en las carpetas
// locales o nubes»). Solo se quita caratulaDataUrl, el único campo
// de imagen de portada del libro; texto, capítulos, Biblia,
// escaleta y configuración van igual. Las copias de carpeta local,
// OneDrive, Drive e historial local siguen completas, con
// carátulas. El payload de correo se construye sin esos campos
// desde el principio (copia superficial por libro, sin duplicar los
// ~77 MB de carátulas para borrarlos después).
export const CAMPOS_CARATULA = ["caratulaDataUrl"];
export function libroSinCaratula(libro) {
  if (!libro || typeof libro !== "object") return libro;
  const copia = {};
  Object.keys(libro).forEach(function (k) {
    if (CAMPOS_CARATULA.indexOf(k) < 0) copia[k] = libro[k];
  });
  return copia;
}
export function payloadCopiaCorreo(payload) {
  const p = payload || {};
  let quitadas = 0, bytesCaratulas = 0;
  const libros = (Array.isArray(p.libros) ? p.libros : []).map(function (b) {
    if (b && typeof b.caratulaDataUrl === "string" && b.caratulaDataUrl) {
      quitadas++; bytesCaratulas += b.caratulaDataUrl.length;
    }
    return libroSinCaratula(b);
  });
  return {
    payload: { libros: libros, activo: p.activo, sinCaratulas: true },
    caratulasQuitadas: quitadas,
    bytesCaratulas: bytesCaratulas,
  };
}
// V528: restaurar una copia sin carátulas (la del correo) no debe
// borrar las carátulas que David ya tiene: cada libro entrante sin
// caratulaDataUrl conserva la actual del libro con el mismo id. Si
// el libro no existe aún, entra sin carátula y se nombra en el
// informe. No muta ni los entrantes ni los actuales.
export function conservarCaratulasAlRestaurar(librosEntrantes, librosActuales) {
  const actuales = new Map();
  (Array.isArray(librosActuales) ? librosActuales : []).forEach(function (b) {
    if (b && b.id && typeof b.caratulaDataUrl === "string" && b.caratulaDataUrl) {
      actuales.set(b.id, b.caratulaDataUrl);
    }
  });
  let conservadas = 0;
  const sinCaratula = [];
  const libros = (Array.isArray(librosEntrantes) ? librosEntrantes : []).map(function (b) {
    if (!b || (typeof b.caratulaDataUrl === "string" && b.caratulaDataUrl)) return b;
    const actual = b.id ? actuales.get(b.id) : null;
    if (actual) {
      conservadas++;
      return Object.assign({}, b, { caratulaDataUrl: actual });
    }
    sinCaratula.push(b.titulo || "Sin título");
    return b;
  });
  return { libros: libros, conservadas: conservadas, sinCaratula: sinCaratula };
}
export function informeCaratulasRestauradas(res, eraSinCaratulas) {
  if (!res || (!eraSinCaratulas && !res.conservadas)) return "";
  const partes = [];
  if (res.conservadas) {
    partes.push("conservadas " + res.conservadas + " carátula(s) de tu biblioteca actual");
  }
  if (res.sinCaratula && res.sinCaratula.length) {
    const nombres = res.sinCaratula.slice(0, 3).join(", ") +
      (res.sinCaratula.length > 3 ? "…" : "");
    partes.push(res.sinCaratula.length + " libro(s) entraron sin carátula (" + nombres +
      "); las carátulas completas quedan en tu carpeta local y en OneDrive/Drive");
  }
  return partes.length ? " Carátulas: " + partes.join("; ") + "." : "";
}

export function formatearTamanoCopia(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return Math.round(n) + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + " KB";
  return (n / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB";
}

// Correo de copia: destinatario ya puesto (editable), asunto y
// cuerpo con fecha, archivo exacto a adjuntar y qué contiene
// (libros/palabras/tamaño). Nunca lleva el JSON ni texto de libros
// en el cuerpo ni en la URL.
export function construirCorreoCopia(opts) {
  const o = opts || {};
  const destinatario = String(o.destinatario || "").trim() || CORREO_COPIA_DEFECTO;
  const fecha = String(o.fechaTexto || "");
  const archivo = String(o.archivo || "iris-alcazar-copia.json");
  const libros = Math.max(0, Number(o.libros) || 0);
  const palabras = Math.max(0, Number(o.palabras) || 0);
  const bytes = Math.max(0, Number(o.bytes) || 0);
  const asunto = "Copia de seguridad Iris Alcázar" + (fecha ? " — " + fecha : "");
  const cuerpo = [
    "Copia de seguridad de Iris Alcázar" + (fecha ? " del " + fecha : "") + ".",
    "",
    "Adjunta el archivo descargado: " + archivo,
    "Contiene " + libros + " libro(s), " + palabras.toLocaleString("es-ES") +
      " palabras, y pesa " + formatearTamanoCopia(bytes) +
      (Number(o.bytesOriginal) > bytes
        ? " (comprimido desde " + formatearTamanoCopia(Number(o.bytesOriginal)) + "; dentro va el .json de siempre)"
        : "") + ".",
    ...(o.sinCaratulas
      ? ["Copia sin carátulas: las carátulas quedan en tu carpeta local y en OneDrive/Drive. " +
         "Al restaurarla, las carátulas que ya tengas en la app se conservan."]
      : []),
    "",
    "Para restaurarla: Manual → Copias de seguridad → Importar / restaurar (.json).",
  ].join("\n");
  const avisoTamano = bytes > 25 * 1024 * 1024
    ? "Ojo: la copia comprimida pesa " + formatearTamanoCopia(bytes) +
      " y supera los 25 MB que admite Gmail como adjunto: no intentes adjuntarla, el correo la rechazará. " +
      "La descarga sí quedó hecha y la copia completa sigue en tu carpeta local y en OneDrive/Drive."
    : bytes > CORREO_COPIA_AVISO_BYTES
      ? "Ojo: la copia pesa " + formatearTamanoCopia(bytes) +
        " y Gmail admite adjuntos de hasta 25 MB; si el correo la rechaza, guarda la copia en Drive/OneDrive."
      : "";
  return {
    destinatario: destinatario,
    asunto: asunto,
    cuerpo: cuerpo,
    archivo: archivo,
    bytes: bytes,
    avisoTamano: avisoTamano,
    gmailUrl: "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(destinatario) +
      "&su=" + encodeURIComponent(asunto) + "&body=" + encodeURIComponent(cuerpo),
    mailtoUrl: "mailto:" + encodeURIComponent(destinatario) +
      "?subject=" + encodeURIComponent(asunto) + "&body=" + encodeURIComponent(cuerpo),
  };
}

// Vía de envío según lo que el navegador permita de verdad: panel de
// compartir con el archivo si canShare lo acepta; si no, Gmail
// redactar + descarga para adjuntar a mano.
export function decidirViaCorreo(capacidades) {
  return capacidades && capacidades.canShareFiles ? "compartir" : "gmail";
}

// Compresor ZIP automático de la copia (sin WinRAR ni CDN): el .json
// de la copia se comprime a .zip dentro del navegador con
// CompressionStream('deflate-raw') y un escritor ZIP mínimo propio
// (CRC32, cabecera local y central), en la línea del MiniZip del
// Humanizador v2.1. Formato .zip, no .rar (RAR es propietario): lo
// abre Windows sin instalar nada y también WinRAR. Dentro va el
// .json con su nombre de siempre, intacto byte a byte.
// V529: nombre ÚNICO y tabla propia. Antes se llamaba crc32Bytes,
// igual que la del MiniZip EPUB del script principal de index.html:
// en el bundle construido (un solo <script> clásico) la segunda
// declaración ganaba por hoisting, crc32BytesAsync llamaba a la del
// MiniZip (que no crea crc32Bytes._t), la tabla quedaba undefined y
// comprimir la copia de correo explotaba en el PC de David con
// «Cannot read properties of undefined (reading '132')». Los tests
// por módulos no lo veían; ahora build.mjs y
// tests/bundle-sin-duplicados.test.mjs prohíben duplicados.
const TABLA_CRC32_COPIA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32BytesCopia(bytes) {
  const table = TABLA_CRC32_COPIA;
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
// V528: mismo CRC cediendo el hilo cada 8 MB, para que el cálculo
// sobre una copia grande no congele la pestaña ni el botón pulsado.
export async function crc32BytesCopiaAsync(bytes) {
  const table = TABLA_CRC32_COPIA;
  const TROZO = 8 * 1024 * 1024;
  let crc = 0xFFFFFFFF;
  for (let base = 0; base < bytes.length; base += TROZO) {
    const fin = Math.min(bytes.length, base + TROZO);
    for (let i = base; i < fin; i++) crc = table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    if (fin < bytes.length) await new Promise(function (r) { setTimeout(r, 0); });
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
async function transformarStreamZip(bytes, stream) {
  // V528: por trozos, para que el navegador respire mientras
  // comprime/descomprime en vez de tragar decenas de MB de golpe.
  const TROZO = 4 * 1024 * 1024;
  const source = new ReadableStream({
    start: function (controller) {
      for (let i = 0; i < bytes.length; i += TROZO) {
        controller.enqueue(bytes.subarray(i, Math.min(bytes.length, i + TROZO)));
      }
      controller.close();
    },
  });
  const piped = source.pipeThrough(stream);
  if (typeof Response !== "undefined") {
    return new Uint8Array(await new Response(piped).arrayBuffer());
  }
  const reader = piped.getReader(), chunks = [];
  let total = 0;
  for (;;) {
    const res = await reader.read();
    if (res.done) break;
    chunks.push(res.value); total += res.value.length;
  }
  const out = new Uint8Array(total);
  let pos = 0;
  chunks.forEach(function (c) { out.set(c, pos); pos += c.length; });
  return out;
}
// Comprime el texto de la copia a un .zip de una sola entrada. Si el
// navegador no trae CompressionStream devuelve ok:false con el
// motivo en claro y quien llama entrega el .json tal cual.
export async function comprimirCopiaZip(nombreInterno, contenido, opts) {
  const o = opts || {};
  const nombre = String(nombreInterno || "iris-alcazar-copia.json");
  const bytes = new TextEncoder().encode(String(contenido || ""));
  const nombreZip = nombre.replace(/\.json$/i, "") + ".zip";
  const Ctor = o.compressionStreamCtor !== undefined
    ? o.compressionStreamCtor
    : (typeof CompressionStream !== "undefined" ? CompressionStream : null);
  if (!Ctor) {
    return { ok: false, comprimido: false, nombreZip: nombreZip, nombreInterno: nombre,
      bytesOriginal: bytes.length, bytesZip: 0, datos: null,
      motivo: "este navegador no me deja comprimir; te dejo el .json tal cual" };
  }
  let comprimidos;
  try {
    comprimidos = await transformarStreamZip(bytes, new Ctor("deflate-raw"));
  } catch (e) {
    return { ok: false, comprimido: false, nombreZip: nombreZip, nombreInterno: nombre,
      bytesOriginal: bytes.length, bytesZip: 0, datos: null,
      motivo: "este navegador no me deja comprimir; te dejo el .json tal cual" };
  }
  const useDeflate = comprimidos.length < bytes.length;
  const stored = useDeflate ? comprimidos : bytes;
  const method = useDeflate ? 8 : 0;
  const nameBytes = new TextEncoder().encode(nombre);
  const crc = await crc32BytesCopiaAsync(bytes);
  const now = o.fecha ? new Date(o.fecha) : new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) |
    ((Math.floor(now.getSeconds() / 2)) & 31);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) |
    (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  local.setUint16(4, 20, true);
  local.setUint16(6, 0x0800, true); // nombre en UTF-8
  local.setUint16(8, method, true);
  local.setUint16(10, dosTime, true);
  local.setUint16(12, dosDate, true);
  local.setUint32(14, crc, true);
  local.setUint32(18, stored.length, true);
  local.setUint32(22, bytes.length, true);
  local.setUint16(26, nameBytes.length, true);
  local.setUint16(28, 0, true);
  const central = new DataView(new ArrayBuffer(46));
  central.setUint32(0, 0x02014b50, true);
  central.setUint16(4, 20, true);
  central.setUint16(6, 20, true);
  central.setUint16(8, 0x0800, true);
  central.setUint16(10, method, true);
  central.setUint16(12, dosTime, true);
  central.setUint16(14, dosDate, true);
  central.setUint32(16, crc, true);
  central.setUint32(20, stored.length, true);
  central.setUint32(24, bytes.length, true);
  central.setUint16(28, nameBytes.length, true);
  central.setUint32(42, 0, true); // offset de la cabecera local
  const centralSize = 46 + nameBytes.length;
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, 1, true);
  end.setUint16(10, 1, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, 30 + nameBytes.length + stored.length, true);
  const partes = [new Uint8Array(local.buffer), nameBytes, stored,
    new Uint8Array(central.buffer), nameBytes, new Uint8Array(end.buffer)];
  const total = partes.reduce(function (s, p) { return s + p.length; }, 0);
  const datos = new Uint8Array(total);
  let pos = 0;
  partes.forEach(function (p) { datos.set(p, pos); pos += p.length; });
  return { ok: true, comprimido: useDeflate, nombreZip: nombreZip, nombreInterno: nombre,
    bytesOriginal: bytes.length, bytesZip: datos.length, datos: datos, crc32: crc, motivo: "" };
}
// Lee el .json de dentro de un .zip de copia (para que Restaurar
// acepte directamente el .zip que llega por correo, sin descomprimir
// a mano). Devuelve { nombre, texto } o lanza con el motivo.
export async function leerCopiaZip(buffer, opts) {
  const o = opts || {};
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("ese archivo no es un .zip válido");
  const count = view.getUint16(eocd + 10, true);
  let pos = view.getUint32(eocd + 16, true);
  for (let n = 0; n < count; n++) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const crcEsperado = view.getUint32(pos + 16, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const nombre = new TextDecoder("utf-8")
      .decode(bytes.subarray(pos + 46, pos + 46 + nameLen)).replace(/\\/g, "/");
    pos += 46 + nameLen + extraLen + commentLen;
    if (!/\.json$/i.test(nombre)) continue;
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error("el .zip está dañado: no se pudo leer «" + nombre + "»");
    }
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const comp = bytes.subarray(dataStart, dataStart + compSize);
    let datos;
    if (method === 0) datos = new Uint8Array(comp);
    else if (method === 8) {
      const Ctor = o.decompressionStreamCtor !== undefined
        ? o.decompressionStreamCtor
        : (typeof DecompressionStream !== "undefined" ? DecompressionStream : null);
      if (!Ctor) throw new Error("este navegador no puede abrir archivos comprimidos");
      datos = await transformarStreamZip(comp, new Ctor("deflate-raw"));
    } else {
      throw new Error("el .zip usa una compresión no admitida en «" + nombre + "»");
    }
    if (crc32BytesCopia(datos) !== crcEsperado) {
      throw new Error("el .zip está dañado: la copia de dentro no cuadra (CRC)");
    }
    return { nombre: nombre, texto: new TextDecoder("utf-8").decode(datos) };
  }
  throw new Error("dentro del .zip no hay ninguna copia .json");
}
export function informeCompresionCopia(bytesOriginal, bytesZip) {
  return "Copia: " + formatearTamanoCopia(bytesOriginal) +
    " → comprimida " + formatearTamanoCopia(bytesZip) + " (.zip)";
}

// ===== V532: los libros descargados se suben a la nube =====
// David (2026-12-12): «que los libros descargados se suban a la
// nuebe?». Dos lecturas, las dos cubiertas: (1) los libros que sube
// o importa a la biblioteca se guardan al momento en todas sus
// carpetas (disco primero verificado, OneDrive/Drive incluidas), sin
// esperar al guardado de cada minuto; (2) los libros que descarga o
// exporta desde la app (EPUB, PDF, DOCX, CBZ, copia .json/.zip) se
// guardan además en una subcarpeta «Exportados» de cada carpeta de
// copia, con fecha y sin sobrescribir exportaciones anteriores.
// Límite honesto: la app no puede vigilar la carpeta Descargas de
// Windows ni subir libros descargados fuera de Iris; solo entra o
// sale por la app lo que la app puede subir.
export const CARPETA_EXPORTADOS = "Exportados";
export function nombreExportadoConFecha(nombre, fecha) {
  const f = fecha instanceof Date ? fecha : new Date(fecha || Date.now());
  const pad = function (n) { return String(n).padStart(2, "0"); };
  const sello = f.getFullYear() + pad(f.getMonth() + 1) + pad(f.getDate()) +
    "-" + pad(f.getHours()) + pad(f.getMinutes());
  const limpio = String(nombre || "libro")
    .replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim() || "libro";
  const m = limpio.match(/^(.*?)(\.[A-Za-z0-9]{1,8})$/);
  if (m && m[1].trim()) return m[1].trim() + " - " + sello + m[2].toLowerCase();
  return limpio + " - " + sello;
}
// Nombre libre dentro de «Exportados»: si ya existe una exportación
// con ese nombre (misma fecha al minuto), sufijo « (2)», « (3)»…;
// nunca se sobrescribe una exportación anterior.
export function nombreLibreExportado(nombre, existentes) {
  const usados = new Set((Array.isArray(existentes) ? existentes : [])
    .map(function (x) { return String(x).toLowerCase(); }));
  if (!usados.has(String(nombre).toLowerCase())) return nombre;
  const m = String(nombre).match(/^(.*?)(\.[A-Za-z0-9]{1,8})$/);
  const base = m ? m[1] : String(nombre);
  const ext = m ? m[2] : "";
  for (let i = 2; i < 1000; i++) {
    const candidato = base + " (" + i + ")" + ext;
    if (!usados.has(candidato.toLowerCase())) return candidato;
  }
  return base + " (" + Date.now() + ")" + ext;
}
// ¿Hay alguna carpeta de nube entre los destinos? La app no puede
// ver la ruta completa de una carpeta (el navegador solo da el
// nombre), así que cuenta como nube: la principal marcada como
// dentro de OneDrive/Drive, una segunda/extra cuyo nombre o
// etiqueta lo diga, o una cuenta Drive/OneDrive conectada.
export function hayDestinoNube(estado) {
  const e = estado || {};
  if (e.principalEsNube) return true;
  if (e.driveOAuth && e.driveOAuth.conectado) return true;
  if (e.oneDriveOAuth && e.oneDriveOAuth.conectado) return true;
  const pareceNube = function (x) {
    return /onedrive|google drive|drive|nube/i.test(
      String((x && (x.etiqueta || x.nombre)) || ""));
  };
  if (pareceNube(e.segunda)) return true;
  return (Array.isArray(e.extras) ? e.extras : []).some(pareceNube);
}
// Escribe el archivo exportado en «Exportados» de cada carpeta, una
// a una y en orden (disco primero): el fallo de una no bloquea a las
// demás, y cada escritura se verifica releyendo el tamaño. carpetas:
// [{ id, etiqueta, handle, disponible, motivo }]. datos: Blob,
// Uint8Array o texto. Devuelve resultados por destino para el
// informe ✓/✗; nunca da por subido lo que no se verificó.
export async function guardarExportadoEnCarpetas(carpetas, nombre, datos, opts) {
  const o = opts || {};
  const resultados = [];
  const tamanoEsperado = datos && typeof datos.size === "number" ? datos.size
    : datos && typeof datos.length === "number" ? datos.length
    : new TextEncoder().encode(String(datos || "")).length;
  for (const carpeta of (Array.isArray(carpetas) ? carpetas : [])) {
    if (!carpeta || !carpeta.disponible || !carpeta.handle) {
      resultados.push({ id: carpeta && carpeta.id, etiqueta: (carpeta && carpeta.etiqueta) || "Carpeta",
        ok: false, motivo: (carpeta && carpeta.motivo) || "carpeta no disponible" });
      continue;
    }
    try {
      const dir = await carpeta.handle.getDirectoryHandle(
        o.subcarpeta || CARPETA_EXPORTADOS, { create: true });
      const existentes = [];
      if (typeof dir.entries === "function") {
        for await (const entrada of dir.entries()) existentes.push(entrada[0]);
      }
      const nombreLibre = nombreLibreExportado(nombre, existentes);
      const fh = await dir.getFileHandle(nombreLibre, { create: true });
      const w = await fh.createWritable({ keepExistingData: false });
      await w.write(datos);
      await w.close();
      const releido = await fh.getFile();
      if (!releido || releido.size !== tamanoEsperado) {
        throw new Error("se escribió a medias (esperaba " + tamanoEsperado +
          " bytes y hay " + (releido ? releido.size : 0) + ")");
      }
      resultados.push({ id: carpeta.id, etiqueta: carpeta.etiqueta,
        ok: true, archivo: nombreLibre, bytes: tamanoEsperado });
    } catch (e) {
      resultados.push({ id: carpeta.id, etiqueta: carpeta.etiqueta, ok: false,
        motivo: String(e && e.message || e).slice(0, 160) });
    }
    if (typeof o.alPaso === "function") o.alPaso(resultados.slice());
  }
  return resultados;
}
export function informeExportadoEnCarpetas(resultados, nombre) {
  const lista = Array.isArray(resultados) ? resultados : [];
  const bien = lista.filter(function (r) { return r.ok === true; });
  const mal = lista.filter(function (r) { return r.ok !== true; });
  const partes = [];
  if (bien.length) {
    partes.push("☁ Guardado también en «" + CARPETA_EXPORTADOS + "» de: " +
      bien.map(function (r) { return "✓ " + r.etiqueta; }).join(" · ") +
      " (archivo «" + (bien[0].archivo || nombre) + "»)");
  }
  if (mal.length) {
    partes.push("No se pudo guardar en: " +
      mal.map(function (r) { return "✗ " + r.etiqueta + (r.motivo ? ": " + r.motivo : ""); }).join(" · "));
  }
  return partes.join(". ");
}
