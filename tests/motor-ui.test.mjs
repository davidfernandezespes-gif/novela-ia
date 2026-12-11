// tests/motor-ui.test.mjs — V500
// Comprobaciones estáticas sobre index.html (sin DOM en Node):
// - Probar IA muestra el texto y el modelo que realmente respondió,
//   no "[object Object]" (callOpenAICompatible devuelve {text, model}).
// - Detectar no machaca el modelo guardado si el mejor no está cargado,
//   y la recomendación no afirma "cargado y Q4 o superior" en falso.
// Uso: node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const html = readFileSync(path.join(root, "index.html"), "utf-8");

const testStart = html.indexOf('$("#mTestLMStudio").onclick');
const detectStart = html.indexOf('$("#mDetectLMStudio").onclick');
const detectEnd = html.indexOf('$("#cfgLocalModelSel").onchange', detectStart);
assert.ok(testStart >= 0 && detectStart > testStart && detectEnd > detectStart,
  "handlers de Probar/Detectar no encontrados en index.html");
const testH = html.slice(testStart, detectStart);
const detectH = html.slice(detectStart, detectEnd);

test("Probar IA: usa res.text y res.model, no String(objeto)", () => {
  assert.ok(!/String\(texto(\s*\|\||\))/.test(testH), "sigue usando String(texto) -> [object Object]");
  assert.ok(/res\.text/.test(testH), "debe leer .text del objeto devuelto");
  assert.ok(/res\.model/.test(testH), "debe leer .model (el modelo que realmente respondió)");
  assert.ok(/modeloReal/.test(testH), "debe guardar el modelo real en una variable");
});

test("Detectar: no cambia AI_CFG.localModel si el mejor no está cargado", () => {
  const idxGuard = detectH.indexOf('best.state === "loaded"');
  const idxAssign = detectH.indexOf("AI_CFG.localModel = best.id");
  assert.ok(idxGuard >= 0, 'falta el guarda best.state === "loaded"');
  assert.ok(idxAssign > idxGuard, "AI_CFG.localModel = best.id debe ir tras el guarda de cargado");
  assert.ok(!/cargado y con cuantización Q4 o superior/.test(detectH),
    "la recomendación no debe afirmar cargado+Q4 en falso");
  assert.ok(/no ha cambiado tu modelo guardado/.test(detectH),
    "debe avisar de que no cambió el modelo guardado");
  assert.ok(/no está cargado/.test(detectH), "debe avisar de que el mejor no está cargado");
  assert.ok(/lenta e imprecisa/.test(detectH), "debe avisar si el mejor es Q3");
});

test("Detectar: el mejor se sugiere en el desplegable aunque no esté cargado", () => {
  assert.ok(/sel\.value = best\.id/.test(detectH), "el desplegable debe marcar el mejor");
  // ...pero el campo de texto solo se toca si está cargado.
  const idxInput = detectH.indexOf('$("#cfgLocalModelInp").value = best.id');
  const idxGuard = detectH.indexOf('best.state === "loaded"');
  assert.ok(idxInput > idxGuard, "el campo solo se actualiza si el mejor está cargado");
});
