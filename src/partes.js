// src/partes.js — V534
// David (2026-12-12): «que se guarde en el ordenador, no en la
// memoria del explorador, que vaya haciendo de a poco todos los
// trabajos o los divida por partes las que necesite».
//
// Dos piezas puras, sin DOM:
// 1) Trabajos por partes: un trabajo largo se divide en partes con
//    clave estable; cada parte hecha se marca y se guarda antes de
//    seguir con la siguiente, cediendo el hilo entre partes para
//    que la app responda. Si se cierra/recarga/actualiza a mitad, al
//    volver se continúa desde la última parte guardada y una parte
//    repetida no duplica nada (idempotencia por clave).
// 2) Ajustes en el ordenador: lo que aún vivía solo en el navegador
//    (correo confirmado, historial de órdenes, Client ID de
//    Drive/OneDrive, aviso ignorado, perfil) se guarda también en
//    `_ajustes.json` dentro de las carpetas. Sin claves ni tokens:
//    solo ajustes. El navegador queda como caché temporal.
export const PARTES_VERSION = "V534";
export const AJUSTES_FILE = "_ajustes.json";

// ---------- Trabajos por partes ----------

// Divide una lista en lotes de `tam` (mínimo 1). Cada parte lleva su
// número (1..Y) y sus elementos; la clave de cada elemento la pone
// quien llama (p. ej. "cap-7") para poder reanudar sin repetir.
export function dividirEnPartes(elementos, tam) {
  const lista = Array.isArray(elementos) ? elementos : [];
  const t = Math.max(1, Math.floor(Number(tam) || 1));
  const partes = [];
  for (let i = 0; i < lista.length; i += t) {
    partes.push({ numero: partes.length + 1, elementos: lista.slice(i, i + t) });
  }
  return partes;
}

// Estado de progreso de un trabajo por partes, guardable tal cual en
// el libro/la cola (sobrevive a recarga y actualización).
export function estadoTrabajoPartes(entrada) {
  const e = entrada || {};
  const hechas = Array.isArray(e.hechas)
    ? Array.from(new Set(e.hechas.map(String).filter(Boolean)))
    : [];
  const total = Math.max(hechas.length, Math.floor(Number(e.total) || 0));
  return {
    tipo: String(e.tipo || "trabajo"),
    total: total,
    hechas: hechas,
    actualizado: Number(e.actualizado) || 0,
    terminado: total > 0 && hechas.length >= total,
  };
}

// Marca una parte como hecha. Idempotente: marcar dos veces la misma
// clave no la duplica ni infla el progreso.
export function marcarParteHecha(estado, clave, ahora) {
  const s = estadoTrabajoPartes(estado);
  const k = String(clave || "");
  if (k && s.hechas.indexOf(k) < 0) s.hechas.push(k);
  s.actualizado = Number(ahora) || Date.now();
  s.terminado = s.total > 0 && s.hechas.length >= s.total;
  return s;
}

export function parteYaHecha(estado, clave) {
  return estadoTrabajoPartes(estado).hechas.indexOf(String(clave || "")) >= 0;
}

// Texto visible «parte X de Y» para la tarjeta del trabajo.
export function textoProgresoPartes(estado, etiqueta) {
  const s = estadoTrabajoPartes(estado);
  const nombre = String(etiqueta || "Trabajo");
  if (!s.total) return nombre + ": sin partes pendientes.";
  if (s.terminado) return nombre + ": terminado, " + s.total + " de " + s.total + " partes guardadas en tu ordenador.";
  return nombre + ": parte " + (s.hechas.length + 1) + " de " + s.total +
    " · van " + s.hechas.length + " guardadas en tu ordenador";
}

// Ejecuta un trabajo poco a poco, parte a parte:
// - claves: lista de claves estables (p. ej. capítulos pendientes).
// - hacer(clave, numero, total): hace esa parte (puede ser async).
// - guardar(estado, clave): guarda el progreso en el ordenador tras
//   cada parte, antes de seguir (disco primero, verificado: eso lo
//   hace quien llama con su guardado de siempre).
// - ceder(): cede el hilo entre partes (frame/timeout) para que la
//   app responda; por defecto un setTimeout 0.
// - estado: progreso previo guardado (reanudar tras recarga): las
//   partes ya hechas se saltan, sin repetir ni duplicar.
// - alProgreso(texto, estado): pintar «parte X de Y».
// Si una parte falla, se para ahí: lo ya guardado queda guardado y
// el estado devuelto permite continuar luego desde esa parte.
export async function ejecutarPorPartes(claves, opciones) {
  const o = opciones || {};
  const lista = (Array.isArray(claves) ? claves : []).map(String).filter(Boolean);
  const unicas = Array.from(new Set(lista));
  let estado = estadoTrabajoPartes(Object.assign({}, o.estado || {}, {
    tipo: (o.estado && o.estado.tipo) || o.tipo || "trabajo",
    total: Math.max(unicas.length, Number(o.estado && o.estado.total) || 0),
  }));
  const ceder = typeof o.ceder === "function"
    ? o.ceder
    : function () { return new Promise(function (r) { setTimeout(r, 0); }); };
  const pintar = function () {
    if (typeof o.alProgreso === "function") {
      try { o.alProgreso(textoProgresoPartes(estado, o.etiqueta), estado); } catch (e) {}
    }
  };
  pintar();
  let hechasAhora = 0, saltadas = 0;
  for (const clave of unicas) {
    if (parteYaHecha(estado, clave)) { saltadas++; continue; }
    if (typeof o.debeParar === "function" && o.debeParar()) {
      return { ok: false, motivo: "parado", estado: estado, hechasAhora: hechasAhora, saltadas: saltadas };
    }
    try {
      await o.hacer(clave, estado.hechas.length + 1, estado.total);
    } catch (e) {
      return { ok: false, motivo: "error", error: e, clave: clave, estado: estado, hechasAhora: hechasAhora, saltadas: saltadas };
    }
    estado = marcarParteHecha(estado, clave);
    hechasAhora++;
    if (typeof o.guardar === "function") {
      try { await o.guardar(estado, clave); }
      catch (e) {
        return { ok: false, motivo: "guardado", error: e, clave: clave, estado: estado, hechasAhora: hechasAhora, saltadas: saltadas };
      }
    }
    pintar();
    await ceder();
  }
  estado = estadoTrabajoPartes(estado);
  pintar();
  return { ok: true, estado: estado, hechasAhora: hechasAhora, saltadas: saltadas };
}

// Recorre una lista grande por trozos cediendo el hilo entre trozos,
// para no congelar la app serializando/copiando todo de golpe.
export async function recorrerPorTrozos(elementos, tam, fn, ceder) {
  const lista = Array.isArray(elementos) ? elementos : [];
  const t = Math.max(1, Math.floor(Number(tam) || 1));
  const esperar = typeof ceder === "function"
    ? ceder
    : function () { return new Promise(function (r) { setTimeout(r, 0); }); };
  const resultados = [];
  for (let i = 0; i < lista.length; i += t) {
    const trozo = lista.slice(i, i + t);
    for (const el of trozo) resultados.push(await fn(el, resultados.length));
    if (i + t < lista.length) await esperar();
  }
  return resultados;
}

// ---------- Ajustes en el ordenador (_ajustes.json) ----------

const AJUSTES_CAMPOS = [
  "correoCopia", "correoConfirmado", "driveClientId", "oneDriveClientId",
  "guardadoIgnoradoFirma", "perfilActivo",
];

// Solo ajustes, nunca secretos: cualquier clave que parezca token,
// contraseña o clave API se queda fuera del archivo de la carpeta.
export function sanitizarAjustes(entrada) {
  const e = entrada && typeof entrada === "object" ? entrada : {};
  const salida = { version: 1, actualizado: Number(e.actualizado) || 0 };
  AJUSTES_CAMPOS.forEach(function (campo) {
    const v = e[campo];
    if (typeof v === "string" && v.trim()) salida[campo] = v.trim().slice(0, 300);
  });
  if (Array.isArray(e.ordenesHistorial)) {
    salida.ordenesHistorial = e.ordenesHistorial.slice(0, 8).map(function (x) {
      const o = x && typeof x === "object" ? x : {};
      return {
        hora: String(o.hora || "").slice(0, 40),
        orden: String(o.orden || "").slice(0, 300),
        resultado: String(o.resultado || "").slice(0, 300),
      };
    }).filter(function (x) { return x.orden || x.resultado; });
  }
  return salida;
}

export function payloadAjustes(ajustes, ahora) {
  const limpio = sanitizarAjustes(ajustes);
  limpio.actualizado = Number(ahora) || Date.now();
  return JSON.stringify(limpio, null, 1);
}

export function parseAjustes(texto) {
  try {
    const doc = typeof texto === "string" ? JSON.parse(texto) : texto;
    if (!doc || typeof doc !== "object") return null;
    return sanitizarAjustes(doc);
  } catch (e) { return null; }
}

// Fusiona los ajustes del navegador (caché) con los de la carpeta
// (la copia buena en el ordenador). Manda el más reciente campo a
// campo con lo que tenga; el historial de órdenes se une sin
// duplicar. Nunca se pierde un ajuste por fusionar.
export function fusionarAjustes(local, carpeta) {
  const a = sanitizarAjustes(local || {});
  const b = sanitizarAjustes(carpeta || {});
  const carpetaManda = (b.actualizado || 0) >= (a.actualizado || 0);
  const primero = carpetaManda ? a : b;
  const segundo = carpetaManda ? b : a;
  const salida = Object.assign({}, primero, segundo);
  const vistos = new Set();
  const historial = [];
  (segundo.ordenesHistorial || []).concat(primero.ordenesHistorial || []).forEach(function (x) {
    const clave = [x.hora, x.orden, x.resultado].join("|");
    if (!vistos.has(clave)) { vistos.add(clave); historial.push(x); }
  });
  if (historial.length) salida.ordenesHistorial = historial.slice(0, 8);
  salida.actualizado = Math.max(a.actualizado || 0, b.actualizado || 0);
  return sanitizarAjustes(salida);
}

// Texto en claro de dónde viven los datos, para la app.
export function textoDondeSeGuarda(hayCarpeta) {
  return hayCarpeta
    ? "Se guarda en tu ordenador (tu carpeta del disco y las de OneDrive/Drive que añadas), poco a poco y por partes. El navegador es solo una caché temporal para arrancar rápido: si se limpia, tus libros siguen en tu carpeta."
    : "Todavía no hay carpeta de tu ordenador conectada: de momento solo hay caché en este navegador. Conecta tu carpeta y todo pasará a guardarse en tu ordenador, poco a poco y por partes.";
}
