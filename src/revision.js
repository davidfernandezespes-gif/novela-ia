// src/revision.js — V521
// Revisión automática del libro (continuidad + RAE + lector 0), lógica
// pura sin DOM: caché por hash, deduplicación y verificación de fallos,
// correcciones por fragmentos verificados, parada temprana e informe.
// David: «PUEDES MEJORAR ESTO, VA MUY LENTO Y CREO QUE MAL».
//
// Por qué iba lento y mal (V510): RAE repetía TODOS los capítulos en
// cada ronda (hasta 5) si uno solo cambiaba; el lector 0 reescribía el
// capítulo entero (hasta 4 rondas) y como el modelo nunca devuelve el
// texto idéntico, siempre hacía el máximo de rondas; la auditoría
// repetía hasta 6 rondas completas y el modelo inventaba fallos nuevos
// en cada una (sin deduplicar ni verificar la evidencia), y las
// correcciones de continuidad reescribían el capítulo entero sin
// comprobar tamaño ni contenido. Aquí: salida por fragmentos (pocos
// tokens), solo se re-revisa lo que cambió (hash), se para en cuanto
// no hay fallos nuevos reales y lo dudoso se enseña sin aplicarse.
export const REVISION_VERSION = "V521";
export const REV_MAX_RONDAS = { auditoria: 4, rae: 3, lector0: 2 };

// Hash corto y estable (FNV-1a) para la caché por capítulo/bloque.
export function hashTexto(s) {
  const t = String(s || "");
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return t.length.toString(36) + "-" + h.toString(36);
}

// Normaliza para comparar: minúsculas, sin acentos ni puntuación,
// espacios colapsados. Dos fallos redactados casi igual dan la misma
// clave y se deduplican entre rondas.
export function normalizarRev(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function claveFallo(f) {
  if (!f) return "";
  return (Math.max(1, +f.capitulo || 1)) + "|" +
    normalizarRev(f.tipo || "continuidad").slice(0, 24) + "|" +
    normalizarRev(f.problema || "").slice(0, 120);
}

// ¿La evidencia citada está de verdad en el capítulo? Comparación con
// espacios colapsados y sin distinguir mayúsculas. Sin evidencia
// localizable, el fallo no se puede verificar.
export function evidenciaEnTexto(evidencia, texto) {
  const ev = String(evidencia || "").replace(/\s+/g, " ").trim();
  if (ev.length < 12) return false;
  const tx = String(texto || "").replace(/\s+/g, " ");
  if (tx.includes(ev)) return true;
  return tx.toLowerCase().includes(ev.toLowerCase());
}

// Clasifica los fallos de una ronda:
// - nuevos: verificados (evidencia en el texto, no es Duda ni
//   HIPÓTESIS) y no vistos antes -> se corrigen.
// - repetidos: ya vistos en rondas anteriores -> se ignoran (esto es
//   lo que hace que el bucle converja en vez de inventar sin fin).
// - dudosos: sin evidencia localizable o marcados Duda/HIPÓTESIS ->
//   se enseñan en el informe, NO se aplican.
// vistos: array de claves ya tratadas. textoPorCap: {capNum: texto}.
export function clasificarFallos(fallos, vistos, textoPorCap) {
  const ya = new Set(Array.isArray(vistos) ? vistos : []);
  const nuevos = [], repetidos = [], dudosos = [];
  for (const f of (Array.isArray(fallos) ? fallos : [])) {
    if (!f || !String(f.problema || "").trim()) continue;
    const clave = claveFallo(f);
    if (ya.has(clave)) { repetidos.push(f); continue; }
    const esDuda = /duda/i.test(String(f.gravedad || "")) ||
      /hip[oó]tesis/i.test(String(f.hecho_o_hipotesis || ""));
    const texto = (textoPorCap || {})[Math.max(1, +f.capitulo || 1)] || "";
    if (esDuda || !evidenciaEnTexto(f.evidencia, texto)) {
      dudosos.push(Object.assign({}, f, {
        motivoDuda: esDuda ? "marcado como duda/hipótesis por el propio modelo"
          : "la evidencia citada no aparece en el capítulo",
      }));
      ya.add(clave); // no volver a enseñarlo en cada ronda
      continue;
    }
    nuevos.push(f);
    ya.add(clave);
  }
  return { nuevos, repetidos, dudosos, vistos: [...ya] };
}

// Parada temprana: sin fallos nuevos reales no hay otra ronda, aunque
// queden dudosos o repetidos. Nunca se fuerzan las rondas máximas.
export function debeSeguirRonda(nuevos, ronda, maxRondas) {
  return (nuevos || 0) > 0 && ronda < (maxRondas || 1);
}

// Capítulos que hay que (re)revisar en una fase: los escritos cuyo
// hash no coincide con la caché de esa fase. En la ronda siguiente
// solo entran los que cambiaron en la anterior.
export function capitulosPendientes(capitulos, cacheFase) {
  const cache = cacheFase || {};
  const idxs = [];
  (capitulos || []).forEach((c, i) => {
    if (!c || !c.texto || !c.texto.trim()) return;
    if (cache[i] !== hashTexto(c.texto)) idxs.push(i);
  });
  return idxs;
}
export function marcarRevisado(cacheFase, idx, texto) {
  const cache = Object.assign({}, cacheFase || {});
  cache[idx] = hashTexto(texto || "");
  return cache;
}

// Aplica correcciones por fragmentos {antes, despues, motivo, fallo}
// verificando cada una antes de tocar el texto:
// - «antes» tiene que existir tal cual en el capítulo;
// - si aparece varias veces y es corto, es ambiguo -> se rechaza
//   (antes se sustituían TODAS las apariciones sin mirar);
// - «despues» no puede ser desproporcionado respecto a «antes»
//   (protege de reescrituras encubiertas o texto inventado).
// Devuelve { texto, aplicados, rechazados, fallosResueltos }.
export function aplicarCambiosVerificados(texto, cambios) {
  let tx = String(texto || "");
  let aplicados = 0;
  const rechazados = [];
  const fallosResueltos = [];
  for (const ch of (Array.isArray(cambios) ? cambios : [])) {
    const antes = ch && typeof ch.antes === "string" ? ch.antes : "";
    const despues = ch && typeof ch.despues === "string" ? ch.despues : "";
    const rechazar = (motivo) => rechazados.push({ antes: antes.slice(0, 120), motivo });
    if (!antes || !despues || antes === despues) { rechazar("cambio vacío o idéntico"); continue; }
    if (despues.length > antes.length * 3 + 200) { rechazar("la corrección es desproporcionada respecto al fragmento"); continue; }
    const veces = tx.split(antes).length - 1;
    if (veces === 0) { rechazar("el fragmento no aparece en el capítulo"); continue; }
    if (veces > 1 && antes.length < 40) { rechazar("fragmento ambiguo: aparece " + veces + " veces"); continue; }
    tx = tx.split(antes).join(despues);
    aplicados++;
    if (ch.fallo != null && !fallosResueltos.includes(ch.fallo)) fallosResueltos.push(ch.fallo);
  }
  return { texto: tx, aplicados, rechazados, fallosResueltos };
}

// Red de seguridad para cualquier reescritura completa que quede:
// solo se acepta si el tamaño es parecido y no se pierde el texto.
export function verificarReescritura(antes, despues) {
  const a = String(antes || ""), d = String(despues || "").trim();
  if (!d) return { ok: false, motivo: "respuesta vacía" };
  const ratio = d.length / Math.max(1, a.length);
  if (ratio < 0.85 || ratio > 1.15) {
    return { ok: false, motivo: "cambia el tamaño un " + Math.round(Math.abs(1 - ratio) * 100) + " %" };
  }
  return { ok: true, motivo: "" };
}

// Tiempo transcurrido legible para el progreso (mm:ss o h:mm:ss).
export function formatearDuracion(ms) {
  const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), seg = s % 60;
  const p = (n) => String(n).padStart(2, "0");
  return h > 0 ? h + ":" + p(m) + ":" + p(seg) : m + ":" + p(seg);
}

// Línea de progreso: fase, ronda, capítulo hecho/total, % y tiempo.
export function textoProgresoRev(o) {
  const op = o || {};
  const total = Math.max(0, op.total || 0), hecho = Math.min(total, Math.max(0, op.hecho || 0));
  const pct = total ? Math.round((hecho / total) * 100) : 100;
  let t = "[" + (op.titulo || "Libro") + " · " + (op.fase || "") +
    (op.ronda ? " · Ronda " + op.ronda + "/" + (op.maxRondas || op.ronda) : "") + "] ";
  t += op.detalle || "";
  if (total) t += " · " + hecho + "/" + total + " (" + pct + " %)";
  if (op.inicio) t += " · " + formatearDuracion((op.ahora || Date.now()) - op.inicio);
  return t;
}

// Informe final por capítulos: qué se cambió en cada fase, qué quedó
// como dudoso sin tocar y si hay copia previa para deshacer.
export function informeRevision(entradas, dudosos, opts) {
  const op = opts || {};
  const lineas = [];
  const porCap = new Map();
  for (const e of (Array.isArray(entradas) ? entradas : [])) {
    if (!e || !(e.cambios > 0)) continue;
    const cap = Math.max(1, +e.capitulo || 1);
    if (!porCap.has(cap)) porCap.set(cap, []);
    porCap.get(cap).push(e.fase + ": " + e.cambios + " cambio(s)" +
      (e.rechazados ? " (" + e.rechazados + " rechazado(s) por seguridad)" : ""));
  }
  const totalCambios = (Array.isArray(entradas) ? entradas : [])
    .reduce((a, e) => a + (e && e.cambios > 0 ? e.cambios : 0), 0);
  lineas.push("Revisión automática terminada" + (op.cancelada ? " (cancelada: lo hecho queda guardado)" : "") +
    ": " + totalCambios + " cambio(s) aplicado(s) en " + porCap.size + " capítulo(s)" +
    (op.duracionMs ? " en " + formatearDuracion(op.duracionMs) : "") + ".");
  for (const cap of [...porCap.keys()].sort((a, b) => a - b)) {
    lineas.push("Cap. " + cap + " — " + porCap.get(cap).join(" · "));
  }
  const dud = Array.isArray(dudosos) ? dudosos : [];
  if (dud.length) {
    lineas.push(dud.length + " fallo(s) dudoso(s) SIN aplicar (revísalos tú si quieres):");
    dud.slice(0, 12).forEach((f) => lineas.push(
      "· Cap. " + Math.max(1, +f.capitulo || 1) + ": " + String(f.problema || "").slice(0, 160) +
      (f.motivoDuda ? " [" + f.motivoDuda + "]" : "")));
    if (dud.length > 12) lineas.push("· …y " + (dud.length - 12) + " más.");
  }
  // V515: capítulos/bloques saltados porque la IA no devolvió JSON
  // válido ni con la escalada. No pararon la revisión y quedan
  // listados con su motivo; no se marcaron como revisados.
  const salt = Array.isArray(op.saltados) ? op.saltados : [];
  if (salt.length) {
    lineas.push(salt.length + " capítulo(s)/bloque(s) SALTADO(s) en esta revisión (la IA no devolvió el formato esperado ni troceando; no se tocaron y el resto siguió):");
    salt.slice(0, 20).forEach((x) => lineas.push(
      "· " + (x.fase ? x.fase + " · " : "") +
      (x.capitulo ? "Cap. " + x.capitulo : (x.bloque ? "Bloque " + x.bloque : "Sin capítulo")) +
      (x.motivo ? ": " + String(x.motivo).slice(0, 160) : "")));
    if (salt.length > 20) lineas.push("· …y " + (salt.length - 20) + " más.");
    lineas.push("Puedes relanzar la revisión cuando quieras: solo se revisará lo que quedó saltado y lo que haya cambiado.");
  }
  if (op.respaldo) lineas.push("Copia previa guardada («" + op.respaldo + "»): puedes deshacer la revisión restaurándola desde Copias de seguridad.");
  return lineas.join("\n");
}

// ===== Presupuesto de contexto (V511, error real de David) =====
// «el texto enviado es demasiado largo para el contexto del modelo
// (25370 tokens)»: ningún prompt debe superar el contexto del modelo
// configurado. Se calcula el tamaño antes de enviar, dejando margen
// para la respuesta; si no cabe, se recorta el sistema y luego el
// centro del prompt (principio y final se conservan), y el trabajo
// por capítulos se trocea por párrafos en vez de mandar el libro
// entero. Coherencia entre capítulos = fichas/resúmenes compactos.
export const CTX_DEFECTO_TOKENS = 16384;
// Estimación conservadora para español (~3,4 caracteres por token).
export function estimarTokens(s) {
  return Math.ceil(String(s || "").length / 3.4);
}
export function presupuestoEntrada(contextoTokens, maxTokensRespuesta) {
  const ctx = Number(contextoTokens) > 0 ? Number(contextoTokens) : CTX_DEFECTO_TOKENS;
  const resp = Number(maxTokensRespuesta) > 0 ? Number(maxTokensRespuesta) : 2500;
  return Math.max(2000, ctx - resp - 512);
}
function recorteCabezaCola(t, maxChars) {
  const s = String(t || "");
  if (s.length <= maxChars) return s;
  const marca = "\n[…recortado para caber en el contexto del modelo…]\n";
  if (maxChars <= marca.length + 40) return s.slice(0, Math.max(0, maxChars));
  const util = maxChars - marca.length;
  const cabeza = Math.ceil(util * 0.65);
  return s.slice(0, cabeza) + marca + s.slice(-(util - cabeza));
}
// Ajusta sistema+prompt al presupuesto. Devuelve también si recortó,
// para poder registrarlo sin enseñar un error a David.
export function ajustarPromptAContexto(system, prompt, opts) {
  const op = opts || {};
  const presupuesto = presupuestoEntrada(op.contextoTokens, op.maxTokensRespuesta);
  let sys = String(system || ""), pro = String(prompt || "");
  const antes = estimarTokens(sys) + estimarTokens(pro);
  if (antes <= presupuesto) {
    return { system: sys, prompt: pro, recortado: false, tokensAntes: antes, tokensDespues: antes, presupuesto };
  }
  // Primero el sistema (guías/referencias/canon): máximo 25 % del
  // presupuesto; el prompt conserva el resto.
  const maxSysChars = Math.floor(presupuesto * 0.25 * 3.4);
  sys = recorteCabezaCola(sys, maxSysChars);
  const queda = Math.max(1000, presupuesto - estimarTokens(sys));
  pro = recorteCabezaCola(pro, Math.floor(queda * 3.4));
  return {
    system: sys, prompt: pro, recortado: true,
    tokensAntes: antes,
    tokensDespues: estimarTokens(sys) + estimarTokens(pro),
    presupuesto,
  };
}
export function esErrorContexto(msg) {
  return /demasiado largo para el contexto|exceeds|context length|too many tokens|maximum context/i
    .test(String(msg || ""));
}
// Trocea un capítulo en bloques por párrafos de como mucho maxChars,
// sin partir párrafos salvo que uno solo ya supere el límite.
export function trocearPorParrafos(texto, maxChars) {
  const limite = Math.max(500, Number(maxChars) || 9000);
  const t = String(texto || "");
  if (t.length <= limite) return t ? [t] : [];
  const bloques = [];
  let actual = "";
  const empujar = () => { if (actual.trim()) bloques.push(actual); actual = ""; };
  for (const parrafo of t.split(/\n{2,}/)) {
    if (parrafo.length > limite) {
      empujar();
      let resto = parrafo;
      while (resto.length > limite) {
        let corte = resto.lastIndexOf(". ", limite);
        if (corte < limite * 0.4) corte = limite;
        bloques.push(resto.slice(0, corte + 1));
        resto = resto.slice(corte + 1).trimStart();
      }
      if (resto.trim()) actual = resto;
      continue;
    }
    if (actual && actual.length + parrafo.length + 2 > limite) empujar();
    actual = actual ? actual + "\n\n" + parrafo : parrafo;
  }
  empujar();
  return bloques;
}
