// tests/portada-prompt.test.mjs — V519
// El prompt de carátula debe ordenar que título y autor vengan IMPRESOS
// en la imagen, exactos letra a letra. Antes pedía «espacio libre para
// el título y el autor» y ChatGPT entregaba la ilustración sin texto
// (David, 2026-12-12, con «El Elixir de la Confesión Inevitable»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

// Extrae ESTILOS_PORTADA + buildEditorialCoverPromptText del index.html
// y los ejecuta con stubs mínimos de DOM/estado.
function cargarConstructor({ titulo, autor, genero = ["Ficción"], idea = "" }) {
  const ini = html.indexOf("const ESTILOS_PORTADA = {");
  const fin = html.indexOf("async function copyTextWithFallback");
  assert.ok(ini >= 0 && fin > ini, "no se encontró el constructor del prompt en index.html");
  const codigo = html.slice(ini, fin);
  const campos = {
    "#pubAuthorInp": { value: autor },
    "#pubStyleSel": { value: "editorial" },
    "#pubRatioSel": { value: "3:4" },
    "#pubCoverIdeaTa": { value: idea }
  };
  const $ = (sel) => campos[sel] || null;
  const CUR_BOOK = { titulo, pub: { autor }, bible: { genero, subgenero: [], sinopsis: idea } };
  const autorConFirma = (a) => (a ? a + " & Iris Alcázar" : a);
  const fn = new Function("$", "CUR_BOOK", "autorConFirma", codigo + "\nreturn buildEditorialCoverPromptText;");
  return fn($, CUR_BOOK, autorConFirma);
}

test("el prompt ordena título y autor impresos, exactos letra a letra", () => {
  const construir = cargarConstructor({
    titulo: "El Elixir de la Confesión Inevitable",
    autor: "David Fernández Espés",
    idea: "Un frasco de elixir luminoso sobre un confesionario de madera"
  });
  const prompt = construir();
  assert.match(prompt, /TEXTO OBLIGATORIO IMPRESO EN LA PORTADA/);
  assert.ok(prompt.includes("«El Elixir de la Confesión Inevitable»"), prompt);
  assert.ok(prompt.includes("«David Fernández Espés & Iris Alcázar»"), prompt);
  assert.match(prompt, /parte superior/);
  assert.match(prompt, /parte inferior/);
  assert.match(prompt, /letra a letra/);
  assert.match(prompt, /No dejes ningún hueco vacío/);
  assert.match(prompt, /únicos textos de toda la imagen/);
  assert.match(prompt, /Antes de entregar la imagen, comprueba/);
  // La frase que causaba el fallo ya no puede estar
  assert.ok(!prompt.includes("espacio libre en la parte superior para el título"), prompt);
  assert.ok(prompt.includes("Escena y elementos visuales"));
});

test("sin autor, el prompt sigue exigiendo el título impreso y no inventa autor", () => {
  const construir = cargarConstructor({ titulo: "Libro de prueba", autor: "" });
  const prompt = construir();
  assert.ok(prompt.includes("«Libro de prueba»"), prompt);
  assert.ok(!prompt.includes("- Autor,"), prompt);
  assert.match(prompt, /el título tiene que venir ya escrito/);
});

test("título con comillas o saltos no rompe el prompt", () => {
  const construir = cargarConstructor({ titulo: "El «gran»\nsalto", autor: "Ana" });
  const prompt = construir();
  assert.ok(prompt.includes("«El gran salto»"), prompt);
});
