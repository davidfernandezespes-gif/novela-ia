// V531 — En el ordenador, no en la memoria del navegador; trabajos
// poco a poco, por partes, guardando cada una.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PARTES_VERSION, AJUSTES_FILE, dividirEnPartes, estadoTrabajoPartes,
  marcarParteHecha, parteYaHecha, textoProgresoPartes,
  ejecutarPorPartes, recorrerPorTrozos,
  sanitizarAjustes, payloadAjustes, parseAjustes, fusionarAjustes,
  textoDondeSeGuarda,
} from "../src/partes.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const glue = readFileSync(new URL("../src/glue.js", import.meta.url), "utf-8");

test("V531 versión y archivo de ajustes en la carpeta", () => {
  assert.equal(PARTES_VERSION, "V532");
  assert.equal(AJUSTES_FILE, "_ajustes.json");
  assert.match(html, /id="niaVersionBadge"[^>]*>V532<\/span>/);
});

test("dividir en partes: lotes con número, sin perder elementos", () => {
  const partes = dividirEnPartes([1, 2, 3, 4, 5], 2);
  assert.deepEqual(partes.map(p => p.numero), [1, 2, 3]);
  assert.deepEqual(partes.flatMap(p => p.elementos), [1, 2, 3, 4, 5]);
  assert.deepEqual(dividirEnPartes([], 3), []);
  assert.equal(dividirEnPartes([1, 2], 0).length, 2);
});

test("marcar parte hecha es idempotente: repetir no duplica", () => {
  let s = estadoTrabajoPartes({ tipo: "redactar", total: 3 });
  s = marcarParteHecha(s, "cap-1", 100);
  s = marcarParteHecha(s, "cap-1", 200);
  assert.deepEqual(s.hechas, ["cap-1"]);
  assert.equal(s.terminado, false);
  assert.equal(parteYaHecha(s, "cap-1"), true);
  assert.match(textoProgresoPartes(s, "Redactar"), /parte 2 de 3/);
  s = marcarParteHecha(marcarParteHecha(s, "cap-2"), "cap-3");
  assert.equal(s.terminado, true);
  assert.match(textoProgresoPartes(s, "Redactar"), /terminado, 3 de 3/);
});

test("ejecutar por partes guarda tras cada parte y cede entre partes", async () => {
  const orden = [];
  const r = await ejecutarPorPartes(["cap-1", "cap-2", "cap-3"], {
    etiqueta: "Redactar",
    hacer: async (clave) => { orden.push("hacer " + clave); },
    guardar: async (estado, clave) => { orden.push("guardar " + clave + " (" + estado.hechas.length + ")"); },
    ceder: async () => { orden.push("ceder"); },
    alProgreso: (texto) => { orden.push(texto); },
  });
  assert.equal(r.ok, true);
  assert.equal(r.hechasAhora, 3);
  const iHacer2 = orden.indexOf("hacer cap-2");
  const iGuardar1 = orden.findIndex(x => x.startsWith("guardar cap-1"));
  assert.ok(iGuardar1 >= 0 && iGuardar1 < iHacer2, "guarda la parte 1 antes de hacer la 2");
  assert.ok(orden.includes("ceder"));
  assert.ok(orden.some(x => /parte 1 de 3/.test(x)));
});

test("reanudar tras recarga simulada: continúa sin repetir lo guardado", async () => {
  // Primera sesión: falla en la parte 3; quedan guardadas 1 y 2.
  let guardado = null;
  const r1 = await ejecutarPorPartes(["cap-1", "cap-2", "cap-3", "cap-4"], {
    hacer: async (clave) => { if (clave === "cap-3") throw new Error("sin IA"); },
    guardar: async (estado) => { guardado = JSON.parse(JSON.stringify(estado)); },
    ceder: async () => {},
  });
  assert.equal(r1.ok, false);
  assert.deepEqual(guardado.hechas, ["cap-1", "cap-2"]);
  // «Recarga»: estado leído del ordenador, se sigue desde cap-3.
  const hechas = [];
  const r2 = await ejecutarPorPartes(["cap-1", "cap-2", "cap-3", "cap-4"], {
    estado: guardado,
    hacer: async (clave) => { hechas.push(clave); },
    guardar: async () => {},
    ceder: async () => {},
  });
  assert.equal(r2.ok, true);
  assert.deepEqual(hechas, ["cap-3", "cap-4"]);
  assert.equal(r2.saltadas, 2);
  assert.equal(r2.estado.terminado, true);
});

test("claves repetidas en la lista no se hacen dos veces", async () => {
  const hechas = [];
  const r = await ejecutarPorPartes(["a", "a", "b"], {
    hacer: async (c) => { hechas.push(c); },
    ceder: async () => {},
  });
  assert.deepEqual(hechas, ["a", "b"]);
  assert.equal(r.estado.total, 2);
});

test("recorrer por trozos cede entre trozos y no pierde ninguno", async () => {
  let cedes = 0;
  const r = await recorrerPorTrozos([1, 2, 3, 4, 5], 2,
    async (x) => x * 10, async () => { cedes++; });
  assert.deepEqual(r, [10, 20, 30, 40, 50]);
  assert.equal(cedes, 2);
});

test("ajustes: solo ajustes, nunca tokens ni claves", () => {
  const limpio = sanitizarAjustes({
    correoConfirmado: "irisalcazarescritora@gmail.com",
    driveClientId: "123.apps.googleusercontent.com",
    token: "secreto", password: "secreto", apiKey: "secreto",
    ordenesHistorial: [{ hora: "10:00", orden: "revisa todos", resultado: "ok", token: "x" }],
  });
  assert.equal(limpio.correoConfirmado, "irisalcazarescritora@gmail.com");
  assert.equal(limpio.driveClientId, "123.apps.googleusercontent.com");
  assert.equal("token" in limpio, false);
  assert.equal("password" in limpio, false);
  assert.equal("apiKey" in limpio, false);
  assert.deepEqual(limpio.ordenesHistorial, [{ hora: "10:00", orden: "revisa todos", resultado: "ok" }]);
  const doc = parseAjustes(payloadAjustes(limpio, 1234));
  assert.equal(doc.actualizado, 1234);
  assert.equal(doc.correoConfirmado, "irisalcazarescritora@gmail.com");
  assert.equal(parseAjustes("{roto"), null);
});

test("fusionar ajustes: manda el más reciente y el historial se une sin duplicar", () => {
  const local = { actualizado: 100, correoConfirmado: "viejo@gmail.com",
    ordenesHistorial: [{ hora: "09:00", orden: "una", resultado: "ok" }] };
  const carpeta = { actualizado: 200, correoConfirmado: "irisalcazarescritora@gmail.com",
    driveClientId: "cid", ordenesHistorial: [{ hora: "10:00", orden: "otra", resultado: "ok" }] };
  const f = fusionarAjustes(local, carpeta);
  assert.equal(f.correoConfirmado, "irisalcazarescritora@gmail.com");
  assert.equal(f.driveClientId, "cid");
  assert.equal(f.ordenesHistorial.length, 2);
  // Sin localStorage (navegador limpio): los datos clave salen de la carpeta.
  const soloCarpeta = fusionarAjustes({}, carpeta);
  assert.equal(soloCarpeta.correoConfirmado, "irisalcazarescritora@gmail.com");
  assert.equal(soloCarpeta.ordenesHistorial.length, 1);
});

test("texto en claro: en tu ordenador, navegador solo caché", () => {
  assert.match(textoDondeSeGuarda(true), /en tu ordenador/);
  assert.match(textoDondeSeGuarda(true), /solo una caché temporal/);
  assert.match(textoDondeSeGuarda(false), /Todavía no hay carpeta/);
  assert.match(html, /Se guarda <b>en tu ordenador<\/b>, no en la memoria del navegador/);
  assert.match(html, /parte X de Y/);
});

test("integración: _ajustes.json se escribe y se lee de las carpetas", () => {
  assert.match(html, /writeFileIn\(AJUSTES_FILE, ajustesTexto\)/);
  assert.match(html, /name === AJUSTES_FILE/);
  assert.match(html, /niaAplicarAjustesCarpeta\(ajustesDoc\)/);
  assert.match(glue, /function niaAjustesLocales\(\)/);
  assert.match(glue, /function niaGuardarAjustesEnOrdenador\(\)/);
  // Confirmar el correo y guardar una orden disparan el guardado en el ordenador.
  assert.ok((glue.match(/niaGuardarAjustesEnOrdenador\(\)/g) || []).length >= 5);
});

test("integración: redactar, rehacer y humanizar van por partes guardando cada una", () => {
  assert.match(html, /ejecutarPorPartes\(claves, \{/);
  assert.match(html, /ejecutarPorPartes\(clavesRehacer, \{/);
  assert.match(glue, /async function niaHumanizarLibroLocal\(\)/);
  assert.match(glue, /ejecutarPorPartes\(claves, \{/);
  // Tras cada parte: guardado en el ordenador (disco primero).
  assert.match(html, /libro\.trabajoPartesRedactar = estado/);
  assert.match(glue, /libro\.trabajoPartesHumanizar = estado/);
});

test("guardado ligero: sin copia profunda de todos los libros ni serializar todo de golpe", () => {
  assert.doesNotMatch(glue, /const libros = JSON\.parse\(JSON\.stringify\(\(DB_BOOKS/);
  assert.match(html, /hashesLibros\[b\.id\] = hashLibroDisco\(b\)/);
  assert.doesNotMatch(html, /hashTextoDrive\(JSON\.stringify\(payload\)\)/);
});
