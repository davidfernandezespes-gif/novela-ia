// V520 — Lo primero, configurar el guardado (David, 2026-12-12:
// «lo primero que tiene que hacer es configurar para guardar los
// datos, tengo muchos libros no los quiero perder»). Su captura: en
// «Principal» se veía 1 libro y los 31 libros con texto (1.441.297
// palabras) del perfil «Iris Alcázar» en NOVELAIA solo salían en una
// línea pequeña del menú, porque el rescate V516 exigía cero
// palabras en el perfil activo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decisionGuardadoArranque } from "../src/storage.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const glue = readFileSync(new URL("../src/glue.js", import.meta.url), "utf-8");

const libro = (id, titulo, perfil, palabras) => ({
  id, titulo, perfil, numCaps: 30,
  capitulos: [{ titulo: "Capítulo 1", texto: "palabra ".repeat(palabras).trim() }],
});

test("V520 captura de David: 1 libro visible, 31 ocultos en otro perfil", () => {
  const activos = [libro("p1", "El Elixir de la Confesión Inevitable", "Principal", 2000)];
  const carpeta = activos.concat(
    Array.from({ length: 31 }, (_, i) =>
      libro("i" + i, "Libro " + (i + 1), "Iris Alcázar", 1000)));
  const d = decisionGuardadoArranque({
    perfilActivo: "Principal", librosActivos: activos,
    librosCarpeta: carpeta, permiso: "granted", nubeConectada: false,
  });
  assert.equal(d.mostrar, true);
  assert.equal(d.tipo, "perfil-con-libros-ocultos");
  assert.equal(d.destino.perfil, "Ares Iriarte"); // V523: id normalizado, se ve «Iris Alcázar»
  assert.equal(d.destino.libros, 31);
  assert.equal(d.destino.palabras, 31000);
  assert.equal(d.activos.libros, 1);
  assert.equal(d.discoConectado, true);
  assert.match(d.firma, /^perfil\|Principal\|Ares Iriarte\|31\|31000$/);
});

test("V520 perfil correcto y guardado configurado: sin aviso", () => {
  const mios = [libro("a", "Mío", "Iris Alcázar", 5000)];
  const d = decisionGuardadoArranque({
    perfilActivo: "Iris Alcázar", librosActivos: mios,
    librosCarpeta: mios, permiso: "granted", nubeConectada: false,
  });
  assert.equal(d.mostrar, false);
  assert.equal(d.motivo, "guardado-configurado");
  // Otro perfil con menos texto que el visible tampoco molesta.
  const otros = mios.concat([libro("b", "Ajeno pequeño", "Principal", 100)]);
  assert.equal(decisionGuardadoArranque({
    perfilActivo: "Iris Alcázar", librosActivos: mios,
    librosCarpeta: otros, permiso: "granted", nubeConectada: false,
  }).mostrar, false);
});

test("V520 sin disco ni nube: configurar el guardado primero", () => {
  const activos = [libro("a", "Mío", "Principal", 5000)];
  const d = decisionGuardadoArranque({
    perfilActivo: "Principal", librosActivos: activos,
    librosCarpeta: [], permiso: "sin-carpeta", nubeConectada: false,
  });
  assert.deepEqual([d.mostrar, d.tipo], [true, "configurar-guardado"]);
  // Con nube conectada ya hay guardado fuera del navegador.
  assert.equal(decisionGuardadoArranque({
    perfilActivo: "Principal", librosActivos: activos,
    librosCarpeta: [], permiso: "sin-carpeta", nubeConectada: true,
  }).mostrar, false);
  // Carpeta pendiente de permiso y sin nube: pedir el clic.
  const p = decisionGuardadoArranque({
    perfilActivo: "Principal", librosActivos: activos,
    librosCarpeta: [], permiso: "prompt", nubeConectada: false,
  });
  assert.deepEqual([p.mostrar, p.tipo], [true, "permiso-guardado"]);
});

test("V520 integración: banner grande con botones y cableado al arrancar", () => {
  assert.match(glue, /Primero, tus libros a salvo/);
  assert.match(glue, /Primero configura dónde se guardan tus libros/);
  assert.match(glue, /Ir a mi perfil con mis libros/);
  assert.match(glue, /Conectar carpeta NOVELAIA \(guardar en disco\)/);
  assert.match(glue, /Seguir así \(no avisar de esto\)/);
  assert.match(glue, /guardadoArranqueIgnorado/);
  assert.match(html, /niaComprobarGuardadoArranque\(DB_BOOKS\.libros, "granted"/); // V524: lista ya fusionada, un solo perfil
  assert.match(html, /niaComprobarGuardadoArranque\(\[\], "sin-carpeta"/);
  assert.match(html, /niaComprobarGuardadoArranque\(\[\], "prompt"/);
  assert.match(html, /decisionGuardadoArranque/);
});
