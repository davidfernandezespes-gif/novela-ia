// build.mjs — V542
// Genera el index.html desplegable (un solo archivo, GitHub Pages) a
// partir de src/*.js. Los módulos viven en src/ como fuente; el build
// los inyecta en los marcadores /*__NIA_*__*/ de index.html, quitando
// los `export` (el index.html es un <script> clásico, no un módulo).
// Si index.html ya está generado (sin marcadores, como se guarda en el
// repo), primero restaura los marcadores desde los bloques inyectados,
// así `node build.mjs` siempre se puede repetir.
// Uso: node build.mjs   (también: node --test tests/*.test.mjs)
import { readFileSync, writeFileSync } from "node:fs";

const stripExports = (code) =>
  code
    .replace(/^export\s+(async\s+)?function /gm, "$1function ")
    .replace(/^export\s+const /gm, "const ")
    .replace(/^export\s+let /gm, "let ")
    .replace(/^export\s+\{[^}]*\};?\s*$/gm, "");

const parts = [
  ["/*__NIA_HUMANIZADOR__*/", "src/humanizador.js"],
  ["/*__NIA_BACKUP__*/", "src/backup.js"],
  ["/*__NIA_DRIVE__*/", "src/drive.js"],
  ["/*__NIA_STORAGE__*/", "src/storage.js"],
  ["/*__NIA_JSONIA__*/", "src/jsonia.js"],
  ["/*__NIA_REVISION__*/", "src/revision.js"],
  ["/*__NIA_ACTUALIZACION__*/", "src/actualizacion.js"],
  ["/*__NIA_ORDENES__*/", "src/ordenes.js"],
  ["/*__NIA_ONEDRIVE__*/", "src/onedrive.js"],
  ["/*__NIA_PROGRESO__*/", "src/progreso.js"],
  ["/*__NIA_PARTES__*/", "src/partes.js"],
  ["/*__NIA_LOTE__*/", "src/lote.js"],
  ["/*__NIA_EDICION__*/", "src/edicion.js"],
  ["/*__NIA_CONTRATO__*/", "src/contrato.js"],
  ["/*__NIA_OFICIO__*/", "src/oficio.js"],
  ["/*__NIA_MERCADO__*/", "src/mercado.js"],
  ["/*__NIA_PROMOCION__*/", "src/promocion.js"],
  ["/*__NIA_GLUE__*/", "src/glue.js"],
];

// Restaura los marcadores en un index.html ya generado: cada bloque
// inyectado empieza en su cabecera `// src/<nombre>.js — V<n>` y termina
// en su última línea de código (glue termina antes de
// `async function pasadaEstilo()`). Las líneas en blanco que separaban
// los bloques se eliminan: el código inyectado ya termina en salto de
// línea y la propia línea del marcador aporta el otro, así tras el build
// queda exactamente una línea en blanco entre bloques (como en V499).
function restoreMarkers(html) {
  if (html.includes("/*__NIA_HUMANIZADOR__*/")) return html; // ya es plantilla
  const names = ["humanizador", "backup", "drive", "storage", "jsonia", "revision", "actualizacion", "ordenes", "onedrive", "progreso", "partes", "lote", "edicion", "contrato", "oficio", "mercado", "promocion", "glue"];
  const lines = html.split("\n");
  const startOf = (name, i) => {
    const h = lines.findIndex((l) => new RegExp(`^// src/${name}\\.js — V\\d+`).test(l));
    return h >= 0 ? h : lines.findIndex((l) => l === parts[i][0]);
  };
  const starts = names.map((n, i) => startOf(n, i));
  if (starts.some((i) => i < 0)) throw new Error("No se encontraron los bloques inyectados para restaurar los marcadores");
  if (!starts.every((v, i) => i === 0 || starts[i - 1] < v)) throw new Error("Bloques inyectados fuera de orden");
  const pasadaIdx = lines.findIndex((l) => l.startsWith("async function pasadaEstilo() {"));
  if (pasadaIdx < 0) throw new Error("No se encontró `async function pasadaEstilo()`");
  const limits = [...starts.slice(1), pasadaIdx];
  // De atrás hacia adelante para no invalidar índices. Se borra el
  // bloque entero más las líneas en blanco que lo siguen, y queda solo
  // el marcador en su línea.
  for (let i = names.length - 1; i >= 0; i--) {
    let end = limits[i] - 1;
    while (end > starts[i] && lines[end].trim() === "") end--;
    if (lines[starts[i]] === parts[i][0]) continue; // aún sin inyectar: queda el marcador
    if (lines[end] !== "}") throw new Error(`El bloque ${names[i]} no termina en } (línea ${end + 1})`);
    lines.splice(starts[i], limits[i] - starts[i], parts[i][0]);
  }
  return lines.join("\n");
}

let html = readFileSync("index.html", "utf-8");
html = restoreMarkers(html);
for (const [marker, file] of parts) {
  if (!html.includes(marker)) throw new Error("Marcador no encontrado en index.html: " + marker);
  const code = stripExports(readFileSync(file, "utf-8"));
  if (/^export\s/m.test(code)) throw new Error("Quedan exports en " + file);
  html = html.replace(marker, () => code);
}
if (/\/\*__NIA_[A-Z]+__\*\//.test(html)) throw new Error("Quedan marcadores sin sustituir");

// V529 — Guardia permanente anti-duplicados. El index.html es UN
// <script> clásico: src/*.js inyectados y el script principal
// comparten ámbito global, así que dos declaraciones top-level con
// el mismo nombre se pisan (function: gana la última por hoisting;
// const/let/class: error de sintaxis). Pasó con crc32Bytes (copia
// en src/backup.js vs MiniZip EPUB del script principal) y rompió
// comprimir la copia de correo en el PC de David sin que los tests
// por módulos lo vieran. Convención del bundle: lo top-level va a
// columna 0. Si aparece un duplicado, el build FALLA con los
// nombres y líneas; renombra uno (p. ej. sufijo Copia) y reintenta.
function duplicadosTopLevel(html) {
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const vistos = new Map();
  const duplicados = [];
  const patron = /^(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
  for (const script of scripts) {
    for (const m of script.matchAll(patron)) {
      const nombre = m[1];
      const linea = script.slice(0, m.index).split("\n").length;
      if (vistos.has(nombre)) duplicados.push(nombre + " (líneas de script " + vistos.get(nombre) + " y " + linea + ")");
      else vistos.set(nombre, linea);
    }
  }
  return duplicados;
}
const duplicados = duplicadosTopLevel(html);
if (duplicados.length) {
  throw new Error("Declaraciones top-level duplicadas en el bundle (se pisarían entre src/ y el script principal): " +
    duplicados.join(", ") + ". Renombra una de cada par.");
}
writeFileSync("index.html", html);
console.log("build OK: index.html regenerado con src/ (" + html.length + " bytes)");
