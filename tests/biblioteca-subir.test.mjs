// V522 — Subir a la Biblioteca libros creados con anterioridad
// (David, 2026-12-12: «quiero poder subir a la biblioteca libros
// creados con anterioridad que no me dejan subirlos»). Antes solo se
// podía importar un manuscrito encima del libro abierto y se
// rechazaba si no se detectaban al menos dos capítulos.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V522 botón de subir libros anteriores en la pestaña Biblioteca", () => {
  const tab = html.indexOf('id="tab-biblioteca"');
  const btn = html.indexOf('id="btnBibSubirLibros"');
  const estanteria = html.indexOf('id="bibEstanteria"');
  assert.ok(tab >= 0 && btn > tab && estanteria > btn);
  assert.match(html, /Subir libros anteriores a la biblioteca/);
  assert.match(html, /id="inpBibSubirLibros" multiple accept="\.epub,\.docx,\.txt,\.md,\.pdf/);
  assert.match(html, /soltarlos encima de esta pestaña/);
});

test("V522 cada archivo entra como libro nuevo, sin rechazar por capítulos", () => {
  assert.match(html, /async function bibSubirLibrosAnteriores/);
  assert.match(html, /leerTextoDeArchivo\(f, ext\)/); // ZIP integrado, sin CDN
  assert.match(html, /if \(!caps\.length\) caps = \[\{ titulo: titulo, texto: txt\.trim\(\) \}\]/);
  assert.match(html, /DB_BOOKS\.libros\.push\(nb\)/);
  assert.match(html, /niaSubirLibrosANube\("Libro importado/); // V532: guardado inmediato disco+nube por libro
  assert.match(html, /pintarEstanteria\(true\)/);
  assert.match(html, /Ya hay un libro llamado/);
  assert.match(html, /addEventListener\("drop"/);
});
