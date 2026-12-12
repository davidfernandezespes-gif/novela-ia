// V514 — Botón «↻ Recargar desde la carpeta» y recarga automática al
// iniciar: fusionar NOVELAIA sin perder lo más nuevo de memoria, sin
// pisar el disco antes de fusionar y pidiendo el permiso con un clic
// cuando el navegador lo exige.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fusionarLibros, resumenRecargaCarpeta } from "../src/storage.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("V514 recarga: la fusión conserva lo más nuevo de memoria y trae lo del disco", () => {
  const memoria = [
    { id: "a", titulo: "En memoria más nuevo", actualizado: 200, capitulos: [{ texto: "texto nuevo" }] },
    { id: "solo-memoria", titulo: "Solo en memoria", actualizado: 200, capitulos: [{ texto: "no perder" }] },
  ];
  const disco = [
    { id: "a", titulo: "En memoria más nuevo", actualizado: 100, capitulos: [{ texto: "texto viejo" }] },
    { id: "solo-disco", titulo: "Solo en disco", actualizado: 100, capitulos: [{ texto: "traer" }] },
  ];
  const fusion = fusionarLibros(memoria, disco);
  assert.equal(fusion.libros.length, 3);
  assert.equal(fusion.libros.find(b => b.id === "a").capitulos[0].texto, "texto nuevo");
  const resumen = resumenRecargaCarpeta(memoria, fusion.libros, fusion.deDisco);
  assert.equal(resumen.total, 3);
  assert.deepEqual(resumen.nuevos, ["Solo en disco"]);
  assert.deepEqual(resumen.actualizados, []);
});

test("V514 recarga: el resumen nombra libros nuevos y actualizados desde el disco", () => {
  const antes = [{ id: "a", titulo: "Actualizado", actualizado: 100, capitulos: [{ texto: "viejo" }] }];
  const disco = [
    { id: "a", titulo: "Actualizado", actualizado: 300, capitulos: [{ texto: "nuevo del disco" }] },
    { id: "b", titulo: "Nuevo del disco", actualizado: 300, capitulos: [{ texto: "hola" }] },
  ];
  const fusion = fusionarLibros(antes, disco);
  const resumen = resumenRecargaCarpeta(antes, fusion.libros, fusion.deDisco);
  assert.deepEqual(resumen.nuevos, ["Nuevo del disco"]);
  assert.deepEqual(resumen.actualizados, ["Actualizado"]);
});

test("V514 botón visible en la barra lateral y conectado a la recarga", () => {
  assert.match(html, /id="btnRecargarCarpeta"[^>]*>↻ Recargar desde la carpeta<\/button>/);
  assert.match(html, /async function recargarDesdeCarpeta\(\)/);
  assert.match(html, /btnRecargarCarpeta\.onclick = \(\) => \{ recargarDesdeCarpeta\(\); \}/);
  assert.match(html, /requestPermission\(\{ mode: "readwrite" \}\)/);
  assert.match(html, /Recargado desde la carpeta:/);
});

test("V514 arranque: con permiso concedido recarga sola y la cola espera a la fusión", () => {
  assert.match(html, /DISCO_ARRANQUE_PROMISE = bootDisk\(\)/);
  assert.match(html, /connectFolder\(null, \{ automatica: true, arranque: true \}\)/);
  assert.match(html, /await esperarArranqueDisco\(\); resumeSavedQueue\(\)/);
  assert.match(html, /await esperarArranqueDisco\(\); revisarCoherenciaInicio\(\)/);
});

test("V514 arranque sin permiso: pide el clic claramente, sin quedarse en silencio", () => {
  assert.match(html, /Pulsa «↻ Recargar desde la carpeta» \(barra lateral, «Libro activo y copias»\) para dar permiso y cargarlos ahora/);
  assert.match(html, /Recargar desde la carpeta \(dar permiso\)/);
});

test("V514 seguridad: no se escribe en disco antes de leer y fusionar", () => {
  assert.match(html, /DISCO_CARGADO = false;\s*\n\s*try \{ saveStore\(\); saveQueue\(\); \}/);
  assert.match(html, /if \(DIR_HANDLE && !FILE_PENDING && !DISCO_CARGADO\) return \{ ok: false, motivo: "cargando-carpeta" \}/);
  assert.match(html, /carpetaOcupadaParaRecargar\(\)/);
  assert.match(html, /RECARGA_CARPETA_PENDIENTE = true/);
});
