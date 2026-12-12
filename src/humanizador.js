// src/humanizador.js — V500
// Reglas puras (sin DOM) del Humanizador de David, adaptadas a Iris Alcázar.
// Sin dependencias. Funciona en Node (ESM) y, tras el build, dentro del
// index.html de un solo archivo (el build quita los `export`).
// Criterio de puntuación: heurística estilo Turnitin — SOLO puntúan las
// frases en prosa de >=10 palabras (texto calificado). La regularidad de la
// longitud se mide sobre TODAS las frases (también el diálogo corto).
// Suelo de puntuación: 2% — nunca se promete 0% ni 1%.

const menteMap = {
            "ligeramente": ["un poco", "apenas", "un pelín"],
            "probablemente": ["a lo mejor", "casi seguro", "igual"],
            "perfectamente": ["bien", "a la perfección", "sin fallos"],
            "lentamente": ["despacio", "con calma", "sin prisa"],
            "rápidamente": ["deprisa", "a toda prisa", "en un pispás"],
            "realmente": ["de verdad", "en serio"],
            "repentinamente": ["de repente", "de pronto"],
            "silenciosamente": ["en silencio", "sin hacer ruido"],
            "cuidadosamente": ["con cuidado", "con tiento"],
            "inmediatamente": ["enseguida", "al momento", "al instante"],
            "especialmente": ["sobre todo", "en especial"],
            "velozmente": ["deprisa", "a toda prisa"],
            "seguramente": ["a lo mejor", "casi seguro", "sin duda"],
            "normalmente": ["por lo común", "en general"],
            "totalmente": ["del todo", "por completo"],
            "completamente": ["por completo", "del todo"],
            "exactamente": ["justo", "tal cual"],
            "solamente": ["solo", "nada más"],
            "únicamente": ["solo", "nada más"],
            "actualmente": ["ahora", "hoy en día"],
            "generalmente": ["por lo general", "en general"],
            "naturalmente": ["claro", "por supuesto"],
            "frecuentemente": ["a menudo", "muchas veces"],
            "recientemente": ["hace poco"],
            "posiblemente": ["a lo mejor", "quizá", "igual"],
            "ciertamente": ["desde luego", "sin duda"],
            "verdaderamente": ["de verdad", "en serio"],
            "personalmente": ["por mi parte", "en persona"],
            "directamente": ["sin rodeos", "directo"],
            "suavemente": ["con suavidad"],
            "tranquilamente": ["con calma"],
            "efectivamente": ["en efecto", "de hecho"],
            "literalmente": ["tal cual", "al pie de la letra"],
            "tristemente": ["con tristeza"],
            "alegremente": ["con alegría"],
            "dulcemente": ["con dulzura"],
            "atentamente": ["con atención"],
            "fijamente": ["de hito en hito"],
            "nerviosamente": ["con nervios"],
            "ansiosamente": ["con ansia"],
            "furiosamente": ["con furia"],
            "orgullosamente": ["con orgullo"],
            "tímidamente": ["con timidez"],
            "valientemente": ["con valor"],
            "pacientemente": ["con paciencia"],
            "impacientemente": ["sin paciencia"],
            "educadamente": ["con educación"],
            "bruscamente": ["de golpe"],
            "débilmente": ["sin fuerza"],
            "fuertemente": ["con fuerza"],
            "profundamente": ["a fondo"],
            "sinceramente": ["de verdad", "con franqueza"],
            "francamente": ["con franqueza"],
            "claramente": ["a las claras", "claro"],
            "obviamente": ["claro", "por supuesto"],
            "evidentemente": ["claro", "a la vista está"],
            "afortunadamente": ["por suerte"],
            "desgraciadamente": ["por desgracia"],
            "lamentablemente": ["por desgracia"],
            "básicamente": ["en el fondo"],
            "prácticamente": ["casi"],
            "seriamente": ["en serio"],
            "levemente": ["un poco"],
            "brevemente": ["en pocas palabras"],
            "constantemente": ["sin parar"],
            "repetidamente": ["una y otra vez"],
            "súbitamente": ["de repente", "de pronto"],
            "inesperadamente": ["sin avisar", "de improviso"],
            "ruidosamente": ["haciendo ruido"],
            "vergonzosamente": ["con vergüenza"],
            "penosamente": ["con pena"],
            "dolorosamente": ["con dolor"],
            "fácilmente": ["sin esfuerzo"],
            "difícilmente": ["casi no", "a duras penas"],
            "pausadamente": ["sin prisa", "con pausas"],
            "precipitadamente": ["a la carrera"],
            "urgentemente": ["de urgencia"],
            "amablemente": ["con amabilidad"],
            "gravemente": ["de gravedad"],
            "eternamente": ["para siempre"]
          };;

const PROTECTED_JOKES = ["santo grial", "trofeo de guerra"];
const MENTE_NO_ADVERBIO = new Set(["vehemente", "clemente", "demente", "inclemente"]);

function countWords(text) {
  const m = String(text || "").trim().match(/\S+/g);
  return m ? m.length : 0;
}
function countRe(text, re) {
  const m = String(text || "").match(re);
  return m ? m.length : 0;
}
function upperFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function capLike(original, replacement) {
  if (!replacement) return replacement;
  if (original && original[0] === original[0].toUpperCase()) return upperFirst(replacement);
  return replacement;
}
// Rotación determinista (sin Math.random): en cada pasada se usa el
// siguiente sinónimo de la lista, así el resultado es reproducible.
function pickRotating(pool, passIndex, keyIndex) {
  if (!pool || !pool.length) return "";
  return pool[(passIndex + keyIndex) % pool.length];
}

export function markerBreakdown(text) {
  const t = String(text || "");
  return {
    parecia: countRe(t, /\bparecí\w+/gi),
    comoSi: countRe(t, /\bcomo si\b/gi),
    comoUn: countRe(t, /\bcomo\s+(?:un|una|unos|unas)\b/gi),
    finalmente: countRe(t, /\bfinalmente\b/gi),
    mente: countRe(t, /\b\w+mente\b/gi),
    sintioQue: countRe(t, /\bsintió que\b/gi),
    enEseMomento: countRe(t, /\ben ese momento\b/gi),
    dialogo: countDialogueTails(t),
  };
}
export function countDialogueTails(text) {
  return countRe(text, /(?:dijo|preguntó|respondió|contestó|exclamó|murmuró|susurró|gritó|añadió|repuso|comentó|intervino|prosiguió|continuó)\s+[^,.\n—]{1,42}?,\s+con\s+(?:una|la)\s+(?:voz|sonrisa|expresión)\b/gi);
}
export function totalMarkers(text) {
  const b = markerBreakdown(text);
  return b.parecia + b.comoSi + b.comoUn + b.finalmente + b.mente + b.sintioQue + b.enEseMomento + b.dialogo;
}
function isListLine(line) {
  const t = String(line || "").trim();
  if (!t) return false;
  if (t.indexOf("|") >= 0) return true;
  return /^([-*•·▪◦]\s+|\d{1,3}[.)]\s+)/.test(t);
}
function makeSentence(text, isList) {
  const words = countWords(text);
  return { text, words, isList: !!isList, qualified: !isList && words >= 10, markers: sentenceMarkers(text) };
}
function sentenceMarkers(text) {
  const b = markerBreakdown(text);
  return b.parecia + b.comoSi + b.comoUn + b.finalmente + b.mente + b.sintioQue + b.enEseMomento + b.dialogo;
}
export function splitSentences(text) {
  const out = [];
  if (!text || !String(text).trim()) return out;
  String(text).split(/\n+/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (isListLine(trimmed)) { out.push(makeSentence(trimmed, true)); return; }
    const parts = trimmed.match(/[^.!?…]+[.!?…]+["»”'']?\s*|[^.!?…]+$/g) || [trimmed];
    parts.forEach((part) => { const t = part.trim(); if (t) out.push(makeSentence(t, false)); });
  });
  return out;
}
export function qualifiedInfo(text) {
  const sents = splitSentences(text || "");
  const qualified = sents.filter((s) => s.qualified);
  return {
    sentences: sents,
    qualifiedSentences: qualified,
    totalSentences: sents.length,
    qualifiedCount: qualified.length,
    totalWords: countWords(text || ""),
    qualifiedWords: qualified.reduce((a, s) => a + s.words, 0),
    qualifiedText: qualified.map((s) => s.text).join(" "),
  };
}
export function qualifiedLabel(info) {
  return "Texto calificado: " + info.qualifiedWords + " palabras de " + info.totalWords +
    " totales · " + info.qualifiedCount + (info.qualifiedCount === 1 ? " frase" : " frases") +
    " de " + info.totalSentences;
}
export function sentenceRegularity(wordCounts) {
  const sents = (wordCounts || []).filter((n) => n >= 2);
  if (sents.length < 3) return 0;
  const mean = sents.reduce((a, b) => a + b, 0) / sents.length;
  if (!mean) return 0;
  const varSum = sents.reduce((a, n) => a + (n - mean) * (n - mean), 0) / sents.length;
  const cv = Math.sqrt(varSum) / mean;
  return Math.max(0, Math.min(1, (0.9 - cv) / 0.9));
}
// Desglose por frase para la barra estilo Turnitin.
export function sentenceScores(text) {
  return splitSentences(text || "").map((s) => ({
    text: s.text, words: s.words, qualified: s.qualified, markers: s.markers,
    density: s.words ? s.markers / s.words : 0,
  }));
}

export function computeIaScore(text) {
  const info = qualifiedInfo(text || "");
  if (!info.qualifiedCount || !info.qualifiedWords) {
    return { ia: null, humano: null, scorable: false, info };
  }
  const qtext = info.qualifiedText;
  const words = info.qualifiedWords;
  const per = 1000 / words;
  const b = markerBreakdown(qtext);
  const norm = (density, cap) => Math.max(0, Math.min(1, density / cap));
  const parts = [
    norm(b.parecia * per, 12), norm(b.comoSi * per, 15), norm(b.comoUn * per, 15),
    norm(b.finalmente * per, 8), norm(b.mente * per, 28), norm(b.sintioQue * per, 8),
    norm(b.enEseMomento * per, 8), norm(b.dialogo * per, 10),
  ];
  const markerScore = parts.reduce((a, x) => a + x, 0) / parts.length;
  // Regularidad sobre TODAS las frases, no solo las calificadas.
  const reg = sentenceRegularity(info.sentences.map((s) => s.words));
  let ia = Math.round((markerScore * 0.85 + reg * 0.15) * 100);
  if (totalMarkers(text) === 0) {
    ia = 2; // sin marcadores: suelo
  } else {
    // Densidad baja (<=2 marcadores por cada 1000 palabras calificadas):
    // el ritmo regular no puede inflar la puntuación: techo 3%.
    // V500: antes era reg*12 y con ritmo muy regular dejaba IA 11-12%
    // aunque apenas quedara un marcador (p. ej. un símil protegido).
    const densityQ = totalMarkers(qtext) * per;
    if (densityQ <= 2) ia = Math.min(ia, 3);
  }
  ia = Math.max(2, Math.min(97, ia));
  return { ia, humano: 100 - ia, scorable: true, info, regularity: reg, breakdown: b };
}
export function iaHasAsterisk(ia) { return typeof ia === "number" && ia >= 1 && ia <= 20; }
export function formatIa(ia) {
  if (typeof ia !== "number") return "—";
  return ia + "%" + (iaHasAsterisk(ia) ? "*" : "");
}

// ---- Humanización (una pasada) ----
function isProtected(text, idx) {
  const low = String(text || "").toLowerCase();
  return PROTECTED_JOKES.some((j) => low.slice(Math.max(0, idx - 60), idx + 80).includes(j));
}

export function humanizePass(source, passIndex = 0, opts = {}) {
  const strong = passIndex >= 3; // pase fuerte: ataca los residuales
  let t = String(source || "");
  const changes = {};
  const bump = (k, n = 1) => { changes[k] = (changes[k] || 0) + n; };
  const rot = (key, pool) => pickRotating(pool, passIndex, key.length);

  // 1. "En ese momento" al abrir frase -> se borra.
  t = t.replace(/(^|[.!?…]\s+|\n\s*)En ese momento,\s+([a-záéíóúñü])/g, (m, pre, l) => { bump("enEseMomento"); return pre + l.toUpperCase(); });
  t = t.replace(/(^|[.!?…]\s+|\n\s*)En ese momento\s+([a-záéíóúñü])/g, (m, pre, l) => { bump("enEseMomento"); return pre + l.toUpperCase(); });
  if (passIndex >= 1) {
    t = t.replace(/,\s+en ese momento\s*,/gi, () => { bump("enEseMomento"); return ","; });
    t = t.replace(/\s+en ese momento(?=[,.;:…]|\s*$)/gim, () => { bump("enEseMomento"); return ""; });
  }
  if (strong) t = t.replace(/\ben ese momento\b/gi, () => { bump("enEseMomento"); return ""; });

  // 2. "X sintió que ..." -> afirmación directa.
  t = t.replace(/([A-ZÁÉÍÓÚÑ][a-záéíóúñü]*\s+)?[Ss]intió que\s+/g, (m) => { bump("sintioQue"); return ""; });

  // 3. "parecía ..." -> afirmar. Incluye "parecía eterno" (adjetivo suelto).
  const pareciaPairs = [
    [/\bparecía haber\b/gi, ["había"]],
    [/\bparecía estar\b/gi, ["estaba", "resultaba estar", "se diría que estaba"]],
    [/\bparecía ser\b/gi, ["era", "resultaba", "se diría que era"]],
    [/\bparecía una\b/gi, ["era una", "resultaba una"]],
    [/\bparecía un\b/gi, ["era un", "resultaba un"]],
    [/\bparecía unos\b/gi, ["eran unos"]],
    [/\bparecía unas\b/gi, ["eran unas"]],
    [/\bparecían ser\b/gi, ["eran", "resultaban"]],
    [/\bparecía que\b/gi, ["", "se diría que"]],
    [/\bpareciera que\b/gi, ["se diría que"]],
    [/\bpareciese que\b/gi, ["se diría que"]],
  ];
  pareciaPairs.forEach(([re, pool], i) => {
    t = t.replace(re, (m) => { bump("parecia"); return capLike(m, rot("parecia" + i, pool)); });
  });
  // parecía + infinitivo -> imperfecto afirmado (parecía pesar -> pesaba).
  t = t.replace(/\bparecía\s+([a-záéíóúñü]+?(?:ar|er|ir))\b/gi, (m, inf) => {
    bump("parecia");
    const stem = inf.slice(0, -2);
    const end = inf.slice(-2);
    const imp = end === "ar" ? stem + "aba" : stem + "ía";
    return capLike(m, imp);
  });
  // parecía + adjetivo/nombre suelto ("el silencio parecía eterno" -> "era eterno").
  t = t.replace(/\bparecía\b(?!\s+(?:haber|estar|ser|una?|unos|unas|que)\b)(?!\s+[a-záéíóúñü]+?(?:ar|er|ir)\b)/gi,
    (m) => { bump("parecia"); return capLike(m, rot("pareciaSuelto", ["era", "resultaba", "se diría que era"])); });
  t = t.replace(/\bparecían\b(?!\s+(?:haber|estar|ser|unos|unas|que)\b)(?!\s+[a-záéíóúñü]+?(?:ar|er|ir)\b)/gi,
    (m) => { bump("parecia"); return capLike(m, rot("parecianSuelto", ["eran", "resultaban"])); });

  // 4. "finalmente" -> rotación / borrado.
  t = t.replace(/(^|[.!?…]\s+|\n\s*)Finalmente,\s+([a-záéíóúñü])/g, (m, pre, l) => {
    bump("finalmente"); const r = rot("finalmenteIni", ["Al final, ", "Por último, ", "Para terminar, ", ""]);
    return pre + (r ? r + l.toUpperCase() : l.toUpperCase());
  });
  t = t.replace(/\bfinalmente\b/gi, (m) => { bump("finalmente"); return capLike(m, rot("finalmente", ["al final", "por último", "para terminar", ""])); });

  // 5. Adverbios en -mente (diccionario del Humanizador, con rotación).
  Object.keys(menteMap).forEach((word, i) => {
    const re = new RegExp("\\b" + word + "\\b", "gi");
    t = t.replace(re, (m) => { bump("mente"); return capLike(m, rot("mente" + i, menteMap[word])); });
  });
  t = t.replace(/\bsimplemente\b/gi, (m) => { bump("mente"); const r = rot("simplemente", ["", "sin más", "sin más vueltas"]); return r ? capLike(m, r) : ""; });
  if (passIndex >= 2 || strong) {
    // Residuales sin sinónimo llano: se borran (salvo adjetivos en -mente).
    t = t.replace(/\b([a-záéíóúñü]{4,}mente)\b/gi, (m, w) => {
      const low = (w || "").toLowerCase();
      if (!low || menteMap[low] || low === "simplemente" || MENTE_NO_ADVERBIO.has(low)) return m;
      bump("mente"); return "";
    });
  }

  // 6. Etiquetas de diálogo con cola ("—dijo X, con una voz que..." -> "—dijo X").
  t = t.replace(/((?:dijo|preguntó|respondió|contestó|exclamó|murmuró|susurró|gritó|añadió|repuso|comentó|intervino|prosiguió|continuó)\s+[^,.\n—]{1,42}?),\s+con\s+(?:una|la)\s+voz\b[^.\n—]*?(?=\.|—|\n|$)/gi, (m, head) => { bump("dialogo"); return head; });
  t = t.replace(/((?:dijo|preguntó|respondió|contestó|exclamó|murmuró|susurró|gritó|añadió|repuso|comentó|intervino|prosiguió|continuó)\s+[^,.\n—]{1,42}?),\s+con\s+una\s+(?:sonrisa|expresión)\b[^.\n—]*?(?=\.|—|\n|$)/gi, (m, head) => { bump("dialogo"); return head; });

  // 7. Símiles "como si fuera/estuviera" -> acortar.
  const similePairs = [
    [/\bcomo si fuera una\b/gi, ["como una", "igual que una"]],
    [/\bcomo si fuera un\b/gi, ["como un", "igual que un"]],
    [/\bcomo si fuese una\b/gi, ["como una", "igual que una"]],
    [/\bcomo si fuese un\b/gi, ["como un", "igual que un"]],
    [/\bcomo si estuviera\b/gi, ["como", "igual que"]],
    [/\bcomo si estuviese\b/gi, ["como", "igual que"]],
    [/\bcomo si estuvieran\b/gi, ["como", "igual que"]],
  ];
  similePairs.forEach(([re, pool], i) => {
    t = t.replace(re, (m) => { bump("similes"); return capLike(m, rot("simil" + i, pool)); });
  });
  // 8. Símiles "como un/una" de relleno entre comas -> se quitan (no si son
  // predicado: "era como un..." se queda, salvo pase fuerte).
  t = t.replace(/, como (?:un|una|unos|unas)\b[^,;.!?…\n]{1,55},\s+/gi, (m, off) => {
    if (typeof off === "number" && isProtected(t, off)) return m;
    bump("similes"); return ", ";
  });
  t = t.replace(/, como (?:un|una|unos|unas)\b[^.,!?…\n]{1,60}(?=[.!?…])/gi, (m, off) => {
    if (typeof off === "number" && isProtected(t, off)) return m;
    bump("similes"); return "";
  });

  // 9. "se quedó ..." -> variar.
  t = t.replace(/\bse quedó allí\b/gi, (m) => { bump("seQuedo"); return capLike(m, rot("quedoAlli", ["se plantó allí", "no se movió de allí", "se paralizó allí"])); });
  t = t.replace(/\bse quedó inmóvil\b/gi, (m) => { bump("seQuedo"); return capLike(m, rot("quedoInmovil", ["se paralizó", "no se movió", "se plantó"])); });
  t = t.replace(/\bse quedó helad[oa]\b/gi, (m) => { bump("seQuedo"); return capLike(m, "se heló"); });
  t = t.replace(/\bse quedó callad[oa]\b/gi, (m) => { bump("seQuedo"); return capLike(m, "calló"); });
  t = t.replace(/\bse quedó mirando\b/gi, (m) => { bump("seQuedo"); return capLike(m, "siguió mirando"); });
  t = t.replace(/\bse quedó\b(?!\s+(?:allí|inmóvil|helad|callad|mirando))/gi, (m) => { bump("seQuedo"); return capLike(m, rot("quedo", ["se plantó", "no se movió", "se paralizó"])); });
  t = t.replace(/\bestaba a punto de\b/gi, (m) => { bump("aPuntoDe"); return capLike(m, rot("punto", ["iba a", "estaba por"])); });

  // 9b. Desde la 2ª pasada: los "como si" / "como un" que queden se
  // convierten ya (antes solo lo hacía el pase fuerte y se perdían
  // pasadas con 0 cambios). V500.
  if (passIndex >= 1) {
    t = t.replace(/\bcomo si\b/gi, (m, off) => {
      if (typeof off === "number" && isProtected(t, off)) return m;
      bump("comoSi"); return capLike(m, "igual que si");
    });
    t = t.replace(/\bcomo\s+(un|una|unos|unas)\b/gi, (m, art, off) => {
      const before = t.slice(Math.max(0, off - 45), off);
      if (/\b(era|es|son|fue|eran|fueron)\s*$/i.test(before)) return m; // predicado: lo ataca el pase fuerte
      if (isProtected(t, off)) return m;
      bump("comoUn"); return "igual que " + art;
    });
  }

  // 10. Pase fuerte: residuales que las reglas suaves dejan.
  if (strong) {
    // "como si ..." restante -> "igual que si ..." (mismo sentido, sin marcador).
    t = t.replace(/\bcomo si\b/gi, (m, off) => {
      if (typeof off === "number" && isProtected(t, off)) return m;
      bump("comoSi"); return capLike(m, "igual que si");
    });
    // "como un/una" restante, TAMBIÉN en predicado ("era como un faro" ->
    // "era igual que un faro"). V500: antes el predicado se dejaba y la
    // puntuación se quedaba atascada (ej. 11% con 3 símiles, 0 cambios).
    t = t.replace(/\bcomo\s+(un|una|unos|unas)\b/gi, (m, art, off) => {
      if (isProtected(t, off)) return m;
      bump("comoUn"); return "igual que " + art;
    });
  }

  // 11. Ritmo: partir frases muy largas (>=34 palabras) por conector.
  if (passIndex >= 1) t = varyRhythm(t);

  // Limpieza final de espacios y puntuación huérfana.
  t = t.replace(/[ \t]{2,}/g, " ");
  t = t.replace(/\s+([,.;:!?…])/g, "$1");
  t = t.replace(/,\s*,/g, ",");
  t = t.replace(/[,;]\s*([.!?…])/g, "$1");
  t = t.replace(/(^|[.!?…]\s+),\s+/g, "$1");
  t = t.replace(/([.!?])\s*\./g, "$1");
  t = t.replace(/\b(había|era|estaba)\s+\1\b/gi, "$1");
  t = t.replace(/([.!?…]\s+)([a-záéíóúñü])/g, (m, pre, l) => pre + l.toUpperCase());
  t = t.replace(/^\s*([a-záéíóúñü])/, (m, l) => upperFirst(l));
  t = t.split("\n").map((line) => line.replace(/\s+$/g, "")).join("\n");
  return { text: t, changes };
}

function varyRhythm(text) {
  const lines = String(text).split("\n");
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const trimmed = line.trim();
    if (!trimmed || isListLine(trimmed) || trimmed.charAt(0) === "—") continue;
    const parts = trimmed.match(/[^.!?…]+[.!?…]+["»”'']?\s*|[^.!?…]+$/g);
    if (!parts) continue;
    const out = [];
    parts.forEach((s) => {
      const st = s.trim();
      if (!st) return;
      if (countWords(st) >= 34) {
        const sp = splitLongSentence(st);
        if (sp) { out.push(sp[0], sp[1]); return; }
      }
      out.push(st);
    });
    const lead = (line.match(/^\s*/) || [""])[0];
    lines[li] = lead + out.join(" ");
  }
  return lines.join("\n");
}
function splitLongSentence(sentence) {
  const words = sentence.trim().split(/\s+/);
  if (words.length < 20) return null;
  const re = /(;\s+)|,\s+(y|pero|aunque|porque|cuando|mientras|donde)\s+/g;
  const target = words.length * (2 / 3);
  let best = null, m;
  while ((m = re.exec(sentence))) {
    const conn = m[2] || "";
    const beforeWords = sentence.slice(0, m.index).trim().split(/\s+/).length;
    const afterWords = words.length - beforeWords - (conn ? 1 : 0);
    if (beforeWords < 9 || afterWords < 9) continue;
    const rest = sentence.slice(m.index + m[0].length).trim();
    if (/^como\s/i.test(rest)) continue;
    const dist = Math.abs(beforeWords - target);
    if (!best || dist < best.dist) best = { idx: m.index, len: m[0].length, conn, dist };
  }
  if (!best) return null;
  const left = sentence.slice(0, best.idx).trim();
  const right = sentence.slice(best.idx + best.len).trim();
  if (!left || !right) return null;
  if (best.conn) return [left + ".", upperFirst(best.conn) + " " + right];
  return [left + ".", upperFirst(right)];
}

// Pase de rescate (V500): convierte directamente cualquier "como si" /
// "como un/una/unos/unas" que quede, salvo chistes protegidos. Solo se
// usa si tras las pasadas internas aún hay marcadores.
export function rescuePass(text) {
  let t = String(text || "");
  let n = 0;
  t = t.replace(/\bcomo si\b/gi, (m, off) => {
    if (typeof off === "number" && isProtected(t, off)) return m;
    n++; return capLike(m, "igual que si");
  });
  t = t.replace(/\bcomo\s+(un|una|unos|unas)\b/gi, (m, art, off) => {
    if (isProtected(t, off)) return m;
    n++; return "igual que " + art;
  });
  return { text: t, changes: n };
}

// ---- Repetir hasta 0 (interno): una sola pasada del usuario deja el
// texto en IA 2% (suelo), con hasta 10 pasadas internas. No toca hechos
// ni nombres: las reglas solo sustituyen marcadores de estilo. ----
export function repeatUntilZero(source, opts = {}) {
  const maxPasses = opts.maxPasses || 10;
  const log = [];
  let current = String(source || "");
  const before = computeIaScore(current);
  for (let pass = 0; pass < maxPasses; pass++) {
    const res = humanizePass(current, pass, opts);
    const nChanges = Object.values(res.changes).reduce((a, b) => a + b, 0);
    const markers = totalMarkers(res.text);
    log.push({ pasada: pass + 1, cambios: nChanges, marcadores: markers, ia: computeIaScore(res.text).ia });
    current = res.text;
    if (markers === 0) break; // suelo 2% garantizado por computeIaScore
    // V500: no rendirse con marcadores >0 solo porque una pasada no
    // cambiara nada: el pase fuerte (>=3) aún puede convertir residuales.
    // Solo se para si dos pasadas seguidas no cambian nada y ya se pasó
    // por el pase fuerte.
    if (nChanges === 0 && pass >= 3) {
      const prev = log[log.length - 2];
      if (prev && prev.cambios === 0) break;
    }
  }
  // Rescate (V500): si aún quedan marcadores, conversión directa.
  if (totalMarkers(current) > 0) {
    const r = rescuePass(current);
    if (r.changes > 0) {
      current = r.text;
      log.push({ pasada: log.length + 1, cambios: r.changes, marcadores: totalMarkers(current), ia: computeIaScore(current).ia, rescate: true });
    }
  }
  const after = computeIaScore(current);
  return { text: current, before, after, log, passes: log.length, markers: totalMarkers(current), changesTotal: log.reduce((a, l) => a + l.cambios, 0) };
}
// Guarda: si un nombre de la Biblia desaparece al humanizar, se revierte
// ese capítulo entero (nunca se tocan nombres/personajes).
export function nombresProtegidosOk(antes, despues, nombres) {
  return (nombres || []).every((n) => {
    if (!n) return true;
    const a = String(antes).includes(n);
    return !a || String(despues).includes(n);
  });
}

// V522: puente con el Humanizador completo integrado en Escribir
// (David, 2026-12-12: «integrame este humanizador tal cual en la
// pestaña de escribir al final, quita ese boton de humanizar y pon
// este»). El libro entero viaja al Humanizador con una cabecera por
// capítulo y vuelve partido por esas cabeceras; si el número o el
// orden de cabeceras no coincide, no se aplica nada (nunca se pisa
// un libro con un reparto dudoso).
export function unirLibroParaHumanizar(capitulos) {
  return (Array.isArray(capitulos) ? capitulos : []).map(function (c, i) {
    const titulo = c && c.titulo ? String(c.titulo).trim() : "";
    return "# Capítulo " + (i + 1) + (titulo ? ": " + titulo : "") +
      "\n\n" + (c && c.texto ? String(c.texto) : "");
  }).join("\n\n");
}
export function partirLibroHumanizado(texto, totalCapitulos) {
  const t = String(texto || "");
  const re = /^#\s*Capítulo\s+(\d+)\s*(?::.*)?$/gim;
  const marcas = [];
  let m;
  while ((m = re.exec(t)) !== null) {
    marcas.push({ num: Number(m[1]), ini: m.index, fin: m.index + m[0].length });
  }
  if (!marcas.length || marcas.length !== totalCapitulos) {
    return { ok: false, motivo: "cabeceras", encontradas: marcas.length };
  }
  for (let i = 0; i < marcas.length; i++) {
    if (marcas[i].num !== i + 1) {
      return { ok: false, motivo: "orden", encontradas: marcas.length };
    }
  }
  const capitulos = marcas.map(function (marca, i) {
    const hasta = i + 1 < marcas.length ? marcas[i + 1].ini : t.length;
    return t.slice(marca.fin, hasta).replace(/^\s*\n/, "").trim();
  });
  return { ok: true, capitulos: capitulos };
}
