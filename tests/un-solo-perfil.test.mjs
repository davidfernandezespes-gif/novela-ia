// V524 — Un solo perfil con todos los libros guardados juntos
// (David, 2026-12-12): «dejame un solo perfil, yo me apaño, pero
// quiero todos los libros que se hayan guardado, que revise cual es
// la mejor version, mas terminada y los junte todos, no quiero que
// se borren».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fusionarTodosLosPerfiles, claveTituloLibro } from "../src/storage.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const libro = (id, titulo, perfil, caps, extra = {}) => ({
  id, titulo, perfil,
  capitulos: caps.map((palabras) => ({
    titulo: "", texto: Array.from({ length: palabras }, () => "palabra").join(" "),
  })),
  ...extra,
});

test("V524 junta todos los perfiles y elige la versión más terminada sin borrar", () => {
  const libros = [
    libro("a1", "Cenas de Sangre y Canela", "Principal", [100, 100]),
    libro("a2", "Cenas de Sangre y Canela", "Iris Alcázar", [500, 500, 500]),
    libro("a3", "¡Cenas de sangre y canela!", "np_mxhpb89w", [10]),
    libro("b1", "365 días para no matar a nadie", "Ares Iriarte", [800, 800]),
    libro("c1", "Libro solo en Principal", "Principal", [300]),
    libro("d1", "Nueva novela", "Principal", [0]),
  ];
  const f = fusionarTodosLosPerfiles(libros);
  assert.equal(f.totalGuardados, 6);
  assert.equal(f.libros.length, 4);
  const cenas = f.libros.find((b) => claveTituloLibro(b.titulo) === "cenas de sangre y canela");
  assert.equal(cenas.id, "a2"); // 3 capítulos, 1.500 palabras: la más terminada
  assert.ok(f.libros.some((b) => b.id === "c1")); // el de Principal también entra
  assert.equal(f.duplicados.length, 1);
  assert.equal(f.duplicados[0].descartados.length, 2); // quedan en carpeta, no se borran
  // A igualdad de capítulos/palabras gana la revisada y luego la reciente.
  const empate = fusionarTodosLosPerfiles([
    libro("x1", "Empate", "Principal", [100], { actualizado: 2000 }),
    libro("x2", "Empate", "Ares Iriarte", [100], { actualizado: 1000, revisionFirma: "abc" }),
  ]);
  assert.equal(empate.libros[0].id, "x2");
});

test("V524 arranque siempre en el único perfil y sin selector", () => {
  assert.match(html, /dejame un solo perfil/);
  assert.match(html, /perfil = "Ares Iriarte";\n  eleccionExplicita = true;/);
  assert.match(html, /function boton\(\) \{\n    return;.*un solo perfil, sin selector/);
  assert.match(html, /fusionarTodosLosPerfiles\(libros\)/);
  assert.match(html, /todos los perfiles juntos en uno/);
  assert.match(html, /sin borrarse \(se enseña la más terminada/);
  assert.ok(!html.includes("libros = libros.filter(b => duenoDe(b) === yo)"));
});
