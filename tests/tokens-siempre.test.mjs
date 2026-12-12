// V526 — Tokens guardados para siempre, entre versiones (David,
// 2026-12-12, captura «Tokens usados» de hoy: 15.301 tokens en 2
// llamadas con Gemma): «esto estaría bien que se guardaran en
// versión para continuar, para ver cuánto gasto realmente con la
// app siempre».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fusionarTokens, resumenTokens } from "../src/storage.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V526 fusión de historiales sin duplicar y resumen total siempre", () => {
  const navegador = [
    { id: "a1", v: "V525", f: "2026-12-12", h: "08:19", p: "lmstudio", m: "google/gemma-4-12b-qat", e: 12453, s: 635 },
    { f: "2026-12-11", h: "19:00", p: "lmstudio", m: "google/gemma-4-12b-qat", e: 1000, s: 500 },
  ];
  const carpeta = [
    { id: "a1", v: "V525", f: "2026-12-12", h: "08:19", p: "lmstudio", m: "google/gemma-4-12b-qat", e: 12453, s: 635 },
    { f: "2026-12-11", h: "19:00", p: "lmstudio", m: "google/gemma-4-12b-qat", e: 1000, s: 500 },
    { id: "b2", v: "V526", f: "2026-12-12", h: "08:29", p: "lmstudio", m: "google/gemma-4-12b-qat", e: 1877, s: 336 },
  ];
  const fusion = fusionarTokens(navegador, carpeta);
  assert.equal(fusion.length, 3);
  const r = resumenTokens(fusion);
  assert.equal(r.llamadas, 3);
  assert.equal(r.entrada, 15330);
  assert.equal(r.salida, 1471);
  assert.equal(r.total, 16801);
  assert.equal(r.desde, "2026-12-11");
  assert.equal(r.porVersion["V525"].total, 13088);
  assert.equal(r.porVersion["antes de V526"].total, 1500);
  assert.equal(r.porDia["2026-12-12"].total, 15301);
});

test("V526 historial en carpeta, sin tope que borre y total en el modal", () => {
  assert.match(html, /const TOKENS_FILE = "_tokens\.json";/);
  assert.match(html, /fusionarTokensDesdeCarpeta\(tokensDoc\)/);
  assert.match(html, /writeFileIn\(TOKENS_FILE, payloadTokens\(leerTokens\(\)\)\)/);
  assert.ok(!html.includes("while (lista.length > 3000) lista.shift();"));
  assert.match(html, /Gasto total con la app, siempre:/);
  assert.match(html, /Siempre \(todo el historial\)/);
  assert.match(html, /actualizar la app no lo pone a cero/);
  assert.match(html, /v: versionAppActual\(\)/);
});
