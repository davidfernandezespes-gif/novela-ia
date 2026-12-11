// V513 — Actualización automática segura: detectar la versión nueva,
// guardar antes de recargar, no interrumpir trabajo en curso y
// reanudar la cola tras actualizar.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACTUALIZACION_VERSION,
  crearMarcaActualizacion,
  decisionActualizacion,
  estadoMarcaActualizacion,
  hayVersionNueva,
  numeroVersion,
  trabajosReanudablesTrasActualizacion,
  versionDesdeHtml,
} from "../src/actualizacion.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");

test("V513 detección: solo una versión publicada mayor cuenta como nueva", () => {
  assert.equal(ACTUALIZACION_VERSION, "V513");
  assert.equal(numeroVersion("V513"), 513);
  assert.equal(numeroVersion("sin versión"), 0);
  assert.equal(versionDesdeHtml('<div>Iris Alcázar <span>V514</span> <span id="brandBook"></span></div>'), "V514");
  assert.equal(hayVersionNueva("V513", "V514"), true);
  assert.equal(hayVersionNueva("V513", "V513"), false);
  assert.equal(hayVersionNueva("V513", "V512"), false);
});

test("V513 seguridad: con trabajo en curso espera y nunca recarga sin guardar", () => {
  assert.deepEqual(
    decisionActualizacion({ actual: "V513", nueva: "V514", ocupado: true }),
    { accion: "esperar", motivo: "trabajo-en-curso" },
  );
  assert.equal(decisionActualizacion({ actual: "V513", nueva: "V514" }).accion, "guardar");
  assert.equal(decisionActualizacion({ actual: "V513", nueva: "V514", guardando: true }).accion, "esperar");
  assert.equal(decisionActualizacion({ actual: "V513", nueva: "V514", guardadoOk: true }).accion, "recargar");
});

test("V513 si el guardado falla no recarga: botón de un clic que reintenta guardar", () => {
  assert.equal(
    decisionActualizacion({ actual: "V513", nueva: "V514", falloGuardado: true }).accion,
    "mostrar-boton",
  );
  assert.equal(
    decisionActualizacion({ actual: "V513", nueva: "V514", falloGuardado: true, intentoManual: true }).accion,
    "guardar",
  );
});

test("V513 marca de reanudación: solo vale tras guardar y anuncia al llegar", () => {
  const ahora = 1_800_000_000_000;
  const marca = crearMarcaActualizacion({
    desde: "V513",
    hasta: "V514",
    guardadoOk: true,
    ahora,
    trabajos: [
      { label: "Redactar pendientes", bookId: "libro-1", btnId: "btnAutoWriteBook", secreto: "no" },
      { label: "", bookId: null, btnId: null },
    ],
  });
  assert.deepEqual(marca.trabajos, [
    { label: "Redactar pendientes", bookId: "libro-1", btnId: "btnAutoWriteBook" },
  ]);
  assert.equal(estadoMarcaActualizacion(marca, "V513", ahora + 1000), "pendiente");
  assert.equal(estadoMarcaActualizacion(marca, "V514", ahora + 1000), "actualizada");
  assert.equal(estadoMarcaActualizacion({ ...marca, guardadoOk: false }, "V514", ahora), "invalida");
  assert.equal(estadoMarcaActualizacion(marca, "V514", ahora + 8 * 24 * 60 * 60 * 1000), "caducada");
});

test("V513 reanudación: solo los trabajos de la marca se reanudan solos", () => {
  const marca = crearMarcaActualizacion({
    desde: "V513",
    hasta: "V514",
    guardadoOk: true,
    ahora: 1000,
    trabajos: [{ label: "Revisión RAE", bookId: "b1", btnId: "btnRaeFixAllBook" }],
  });
  const guardados = [
    { label: "Revisión RAE", bookId: "b1", btnId: "btnRaeFixAllBook" },
    { label: "Carátula", bookId: "b2", btnId: "btnGenCoverArt" },
  ];
  assert.deepEqual(trabajosReanudablesTrasActualizacion(marca, guardados), [guardados[0]]);
});

test("V513 integración: comprueba al arrancar y periódicamente, guarda y recarga sola", () => {
  assert.match(html, />V513<\/span> <span id="brandBook"/);
  assert.match(html, /comprobarVersionNueva\(\)/);
  assert.match(html, /setTimeout\(comprobarVersionNueva, 8000\)/);
  assert.match(html, /setInterval\(\(\) => \{ if \(!document\.hidden\) comprobarVersionNueva\(\); \}, 5 \* 60 \* 1000\)/);
  assert.match(html, /guardarTodoAhora\("actualización automática", \{ driveInteractivo:/);
  assert.match(html, /decisionActualizacion\(/);
  assert.match(html, /Actualizada a /);
  assert.match(html, /Guardar y actualizar/);
  assert.doesNotMatch(html, /Pulsa <b>F5<\/b>/);
});

test("V513 service worker: caché nueva y activación sin quedarse con la vieja", () => {
  assert.match(sw, /novela-ia-v513/);
  assert.match(sw, /skipWaiting\(\)/);
  assert.match(sw, /clients\.claim\(\)/);
  assert.match(sw, /caches\.delete/);
});
