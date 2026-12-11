// src/jsonia.js — V517
// JSON de la IA sin atascos. Fallo real de David (2026-12-11 19:43):
// en la revisión automática, etapa 2/4 RAE cap. 4, el modelo local
// respondió pero no como JSON válido; el ciclo entero se paró y la
// app reintentaba la MISMA petición cada 5 minutos, pudiendo fallar
// para siempre. Aquí: extracción/reparación robusta de lo que
// devuelva el modelo, escalada al momento (reparar → reintento con
// instrucción correctiva → trozos más pequeños, con tope de
// intentos) y salto de lo que se resista para seguir con el resto.
export const JSONIA_VERSION = "V517";

// Se añade al prompt cuando la respuesta anterior no era JSON válido.
// Nunca se reintenta la petición idéntica.
export const CORRECCION_JSON =
  "\n\nIMPORTANTE: tu respuesta anterior no era JSON válido. " +
  "Responde SOLO con el JSON, sin texto antes ni después, sin ``` " +
  "y sin comillas tipográficas. Si no hay nada que corregir, " +
  "devuelve el JSON con la lista vacía.";

// ¿Este error guardado es de la clase «la IA respondió pero no en
// JSON válido»? Sirve para no reanudar en bucle tareas antiguas.
export function esErrorJson(msg) {
  return /JSON|Expected|Unexpected token|position \d+/i.test(String(msg || ""));
}

function intentarParse(s) {
  try { return { ok: true, valor: JSON.parse(s) }; }
  catch (e) { return { ok: false, valor: null }; }
}

// Escaneo reparador desde el primer { o [: quita comas sobrantes,
// convierte comillas tipográficas y simples, escapa saltos de línea
// dentro de cadenas, quita comentarios, pone comillas a claves sin
// ellas, inserta comas que faltan entre valores, traduce
// True/False/None y, si la salida viene truncada, corta en el
// último valor completo y cierra los corchetes que queden abiertos.
// Devuelve el texto reparado o null si no hay nada aprovechable.
function repararDesde(s, inicio) {
  let out = "";
  const pila = []; // { tipo: "{"|"[", estado: "clave"|"colon"|"valor"|"coma" }
  let seguro = null; // { largo, pila: [...] } último punto cerrable
  const marcarSeguro = () => {
    const top = pila[pila.length - 1];
    if (!pila.length || (top && top.estado === "coma")) {
      seguro = { largo: out.length, pila: pila.map(f => f.tipo) };
    }
  };
  const trasValor = () => {
    const top = pila[pila.length - 1];
    if (top) top.estado = "coma";
    marcarSeguro();
  };
  let i = inicio;
  while (i < s.length) {
    const ch = s[i];
    // Espacios fuera de cadenas: se conserva uno solo si hace falta.
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") { i++; continue; }
    // Comentarios // y /* */ fuera de cadenas.
    if (ch === "/" && s[i + 1] === "/") { while (i < s.length && s[i] !== "\n") i++; continue; }
    if (ch === "/" && s[i + 1] === "*") {
      const fin = s.indexOf("*/", i + 2);
      i = fin < 0 ? s.length : fin + 2;
      continue;
    }
    const top = pila[pila.length - 1];
    if (ch === "{" || ch === "[") {
      if (top && top.estado === "coma") out += ",";
      out += ch;
      pila.push({ tipo: ch, estado: ch === "{" ? "clave" : "valor" });
      i++; continue;
    }
    if (ch === "}" || ch === "]") {
      const esperado = ch === "}" ? "{" : "[";
      if (!top) break; // cierre de más: fin del bloque
      if (top.tipo !== esperado) { i++; continue; } // cierre cruzado: se ignora
      // {"clave":} o {"clave"} no son cerrables tal cual.
      if (top.tipo === "{" && (top.estado === "colon" || top.estado === "clave" && out.endsWith('"'))) {
        // se descarta la clave sin valor cortando al último punto seguro
        if (!seguro) return null;
        out = out.slice(0, seguro.largo);
        pila.length = 0;
        seguro.pila.forEach(t => pila.push({ tipo: t, estado: "coma" }));
        continue;
      }
      if (out.endsWith(",")) out = out.slice(0, -1); // coma sobrante ante el cierre
      out += ch;
      pila.pop();
      i++;
      if (!pila.length) return out;
      trasValor();
      continue;
    }
    if (ch === ",") {
      if (top && top.estado === "coma") {
        out += ",";
        top.estado = top.tipo === "{" ? "clave" : "valor";
      }
      i++; continue; // comas sobrantes o repetidas: fuera
    }
    if (ch === ":") {
      if (top && top.tipo === "{" && top.estado === "colon") {
        out += ":";
        top.estado = "valor";
      }
      i++; continue;
    }
    if (ch === '"' || ch === "“" || ch === "'") {
      // Cadena (con comillas rectas, tipográficas o simples).
      if (top && top.estado === "coma") out += ",";
      const cierre = ch === "“" ? "”" : ch;
      let j = i + 1, cadena = '"', cerrada = false;
      while (j < s.length) {
        const c = s[j];
        if (c === "\\" && j + 1 < s.length) {
          const n = s[j + 1];
          if ('"/\\bfnrt'.includes(n)) { cadena += "\\" + n; j += 2; continue; }
          if (n === "u" && /^[0-9a-fA-F]{4}$/.test(s.slice(j + 2, j + 6))) {
            cadena += s.slice(j, j + 6); j += 6; continue;
          }
          cadena += n === '"' ? '\\"' : n; // escape inválido: queda el carácter
          j += 2; continue;
        }
        if (c === cierre || (ch === "“" && c === '"')) { cerrada = true; j++; break; }
        if (c === '"') { cadena += '\\"'; j++; continue; }
        if (c === "\n") { cadena += "\\n"; j++; continue; }
        if (c === "\r") { j++; continue; }
        if (c === "\t") { cadena += "\\t"; j++; continue; }
        if (c < " ") { j++; continue; } // controles crudos fuera
        cadena += c; j++;
      }
      if (!cerrada && j >= s.length) {
        // Truncado a mitad de cadena: solo vale si era un valor y hay
        // un punto seguro anterior al que volver… o se cierra la
        // cadena si el contenido ya es un valor completo en contexto.
        if (top && top.estado === "valor") {
          out += cadena + '"';
          trasValor();
        }
        i = s.length;
        break;
      }
      out += cadena + '"';
      i = j;
      let k2 = i;
      while (k2 < s.length && /\s/.test(s[k2])) k2++;
      if (top && top.tipo === "{" && (top.estado === "clave" ||
          (top.estado === "coma" && s[k2] === ":"))) top.estado = "colon";
      else trasValor();
      continue;
    }
    // Números, literales y claves sin comillas.
    const resto = s.slice(i);
    const mNum = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(resto);
    const mPal = /^[A-Za-z_À-ÿ][\wÀ-ÿ]*/.exec(resto);
    if (mNum && (!mPal || mNum[0].length >= mPal[0].length)) {
      if (top && top.estado === "coma") out += ",";
      out += mNum[0];
      i += mNum[0].length;
      trasValor();
      continue;
    }
    if (mPal) {
      const pal = mPal[0];
      let k = i + pal.length;
      while (k < s.length && /\s/.test(s[k])) k++;
      if (top && top.tipo === "{" && top.estado === "clave" && s[k] === ":") {
        out += JSON.stringify(pal);
        top.estado = "colon";
        i += pal.length;
        continue;
      }
      const lit = { true: "true", false: "false", null: "null",
        True: "true", False: "false", None: "null",
        NaN: "null", Infinity: "null", undefined: "null" }[pal];
      if (lit) {
        if (top && top.estado === "coma") out += ",";
        out += lit;
        i += pal.length;
        trasValor();
        continue;
      }
      return null; // palabra suelta: no es JSON aprovechable
    }
    i++; // carácter extraño fuera de cadena: se salta
  }
  // Truncado: cortar en el último valor completo y cerrar la pila.
  if (!seguro || seguro.largo < 2) return null;
  let res = out.slice(0, seguro.largo);
  for (let k = seguro.pila.length - 1; k >= 0; k--) {
    res += seguro.pila[k] === "{" ? "}" : "]";
  }
  return res;
}

// Extrae el primer objeto/array JSON aprovechable de la respuesta
// del modelo, venga como venga: con ```, con prosa antes/después,
// comas sobrantes, comillas tipográficas, saltos sin escapar o
// truncado. Devuelve el valor parseado o null si no hay forma.
export function extraerJsonIA(raw) {
  if (raw && typeof raw === "object") return raw;
  const s = String(raw || "").replace(/^﻿/, "").trim();
  if (!s) return null;
  const candidatos = [];
  const reFence = /```(?:json)?\s*([\s\S]*?)```/gi;
  let m;
  while ((m = reFence.exec(s)) !== null) candidatos.push(m[1]);
  candidatos.push(s);
  for (const cand of candidatos) {
    const directo = intentarParse(cand.trim());
    if (directo.ok && directo.valor && typeof directo.valor === "object") return directo.valor;
    // Probar desde cada { o [ inicial (la prosa puede traer alguno).
    let probados = 0;
    for (let i = 0; i < cand.length && probados < 8; i++) {
      if (cand[i] !== "{" && cand[i] !== "[") continue;
      probados++;
      const reparado = repararDesde(cand, i);
      if (!reparado) continue;
      const r = intentarParse(reparado);
      if (r.ok && r.valor && typeof r.valor === "object") return r.valor;
    }
  }
  return null;
}

// Escalada con tope: llamada normal → (si no sale JSON) reintento
// inmediato con la instrucción correctiva → (si sigue sin salir)
// trozos más pequeños, cada uno ya con la correctiva. Nunca repite
// la petición idéntica ni espera minutos. Los errores del motor
// (sin IA, red, contexto) se propagan tal cual: son otra clase.
// op: { llamar(extra)->raw, partir()->[{llamar,partir}]|null,
//       combinar(objs)->obj, onAviso(tipo), correccionInicial,
//       profundidad }
export async function pedirJsonEscalado(op) {
  const o = op || {};
  const profundidad = o.profundidad || 0;
  const avisar = (t) => { if (o.onAviso) o.onAviso(t); };
  let intentos = 0;
  const intentar = async (extra) => {
    intentos++;
    const raw = await o.llamar(extra || "");
    if (!raw || !String(raw).trim()) return null;
    return extraerJsonIA(raw);
  };
  let obj = await intentar(o.correccionInicial ? CORRECCION_JSON : "");
  if (obj) return { obj, via: o.correccionInicial ? "correccion" : "normal", intentos };
  if (!o.correccionInicial) {
    avisar("correccion");
    obj = await intentar(CORRECCION_JSON);
    if (obj) return { obj, via: "correccion", intentos };
  }
  if (o.partir && profundidad < 3) {
    const partes = o.partir();
    if (Array.isArray(partes) && partes.length > 1) {
      avisar("trozos");
      const objs = [];
      for (const parte of partes) {
        const r = await pedirJsonEscalado(Object.assign({}, parte, {
          combinar: o.combinar, onAviso: o.onAviso,
          correccionInicial: true, profundidad: profundidad + 1,
        }));
        objs.push(r.obj);
        intentos += r.intentos;
      }
      const combinado = o.combinar ? o.combinar(objs) : objs[objs.length - 1];
      return { obj: combinado, via: "trozos", intentos };
    }
  }
  const err = new Error("La IA respondió, pero no en el formato JSON esperado ni troceando la petición.");
  err.saltable = true;
  err.esJson = true;
  err.intentos = intentos;
  throw err;
}

// Procesa ítems en orden sin que uno malo pare el resto: si un ítem
// falla con error «saltable» (JSON irrecuperable tras la escalada)
// se salta, se sigue con los demás y al final se reintenta una vez
// cada saltado. Los errores no saltables (cancelación, motor caído)
// se propagan en el acto. Devuelve { hechos, saltados }.
export async function ejecutarConSaltos(items, procesar, onSaltado) {
  const hechos = [];
  let saltados = [];
  const pasada = async (lista, esReintento) => {
    const quedan = [];
    for (const item of lista) {
      try {
        await procesar(item, esReintento);
        hechos.push(item);
      } catch (e) {
        if (!e || !e.saltable) throw e;
        quedan.push({ item, motivo: String(e.message || e) });
        if (onSaltado) onSaltado(item, e, esReintento);
      }
    }
    return quedan;
  };
  saltados = await pasada(items || [], false);
  if (saltados.length) {
    saltados = await pasada(saltados.map(x => x.item), true);
  }
  return { hechos, saltados };
}
