// build.mjs — V499
// Genera el index.html desplegable (un solo archivo, GitHub Pages) a
// partir de src/*.js. Los módulos viven en src/ como fuente; el build
// los inyecta en los marcadores /*__NIA_*__*/ de index.html, quitando
// los `export` (el index.html es un <script> clásico, no un módulo).
// Uso: node build.mjs   (también: npm test / node --test tests/)
import { readFileSync, writeFileSync } from "node:fs";

const stripExports = (code) =>
  code
    .replace(/^export\s+function /gm, "function ")
    .replace(/^export\s+const /gm, "const ")
    .replace(/^export\s+let /gm, "let ")
    .replace(/^export\s+\{[^}]*\};?\s*$/gm, "");

const parts = [
  ["/*__NIA_HUMANIZADOR__*/", "src/humanizador.js"],
  ["/*__NIA_BACKUP__*/", "src/backup.js"],
  ["/*__NIA_STORAGE__*/", "src/storage.js"],
  ["/*__NIA_GLUE__*/", "src/glue.js"],
];

let html = readFileSync("index.html", "utf-8");
for (const [marker, file] of parts) {
  if (!html.includes(marker)) throw new Error("Marcador no encontrado en index.html: " + marker);
  const code = stripExports(readFileSync(file, "utf-8"));
  if (/^export\s/m.test(code)) throw new Error("Quedan exports en " + file);
  html = html.replace(marker, () => code);
}
if (/__NIA_/.test(html)) throw new Error("Quedan marcadores sin sustituir");
writeFileSync("index.html", html);
console.log("build OK: index.html regenerado con src/ (" + html.length + " bytes)");
