// V523 — El banner de rescate salía «todo el rato» y pulsar «Ir a mi
// perfil con mis libros» no cargaba los libros (David, 2026-12-12,
// capturas en «Principal» y en «np_mxhpb89w», destino «Iris Alcázar»,
// 31 libros, 1.441.297 palabras). Causas: el alias nombre visible/id
// del perfil histórico se trataban como dos perfiles, y la elección
// explícita de la pestaña la pisaba el rescate de arranque si ese
// perfil no tenía palabras en el navegador (están en la carpeta).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  normalizarIdPerfil, duenoLibro, librosDelPerfil,
  resumenLibrosPorPerfil, decisionRescateArranque,
} from "../src/storage.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V523 «Iris Alcázar» y «Ares Iriarte» son el mismo perfil dueño", () => {
  assert.equal(normalizarIdPerfil("Iris Alcázar"), "Ares Iriarte");
  assert.equal(normalizarIdPerfil("Ares Iriarte"), "Ares Iriarte");
  assert.equal(normalizarIdPerfil("Principal"), "Principal");
  assert.equal(duenoLibro({ perfil: "Iris Alcázar" }), "Ares Iriarte");
  assert.equal(duenoLibro({}), "Ares Iriarte");
  const libros = [
    { id: "1", titulo: "A", perfil: "Iris Alcázar", capitulos: [{ texto: "uno dos tres" }] },
    { id: "2", titulo: "B", perfil: "Ares Iriarte", capitulos: [{ texto: "cuatro cinco" }] },
    { id: "3", titulo: "C", perfil: "Principal", capitulos: [{ texto: "seis" }] },
  ];
  assert.equal(librosDelPerfil(libros, "Ares Iriarte").length, 2);
  assert.equal(librosDelPerfil(libros, "Iris Alcázar").length, 2);
  const resumen = resumenLibrosPorPerfil(libros);
  assert.equal(resumen[0].perfil, "Ares Iriarte");
  assert.equal(resumen[0].libros, 2);
  // Ya dentro de ese perfil no hay rescate que valga, se llame como se llame.
  const decision = decisionRescateArranque({
    perfilActivo: "Iris Alcázar", librosActivos: [], librosCarpeta: libros, permiso: "granted",
  });
  assert.equal(decision.mostrar, true); // activos vacíos, pero destino es Principal
  assert.equal(decision.destino.perfil, "Principal");
});

test("V523 la elección explícita de perfil no la pisa el rescate de arranque", () => {
  assert.match(html, /var eleccionExplicita = !!perfil;/);
  assert.match(html, /if \(!eleccionExplicita && palabrasPerfil\(actualId\) === 0\)/);
  assert.match(html, /normalizarPerfil\(localStorage\.getItem\("nIA_perfil_activo"\)\)/);
  assert.match(html, /window\.nIAbrirPerfil = function \(id\) \{[\s\S]*?x\.nombre === id/);
  assert.match(html, /function niaIrAlPerfilConLibros/);
  assert.match(html, /Abriendo tu perfil con tus libros…/);
});

test("V523 libro__undefined.json se rescata y no se vuelve a escribir sin id", () => {
  assert.match(html, /if \(!b\.id\) b\.id = nid\(\);.*libro__undefined/);
  assert.match(html, /d\.libro\.id = "sinid_" \+/);
  assert.match(html, /readBookFileHandle\(fh, name\)/);
});
