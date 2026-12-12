// V522 — Humanizador completo integrado en Escribir (David,
// 2026-12-12, con captura del espacio Humanizador): «integrame este
// humanizador tal cual en la pestaña de escribir al final, quita ese
// boton de humanizar y pon este».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { unirLibroParaHumanizar, partirLibroHumanizado } from "../src/humanizador.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V522 el Humanizador tal cual vive en humanizador.html y se incrusta en Escribir", () => {
  const ruta = new URL("../humanizador.html", import.meta.url);
  assert.ok(existsSync(ruta), "humanizador.html en la raíz del repo");
  const hum = readFileSync(ruta, "utf-8");
  assert.match(hum, /nombres \+ EPUB arreglado/);
  assert.match(hum, /id="btn-humanize"/);
  assert.match(hum, /id="chk-repeat"/);
  assert.match(hum, /id="btn-apply-names"/);
  assert.match(hum, /Repetir hasta 0/);
  assert.match(html, /<iframe id="niaHumanizadorFrame" src="humanizador\.html\?v=V524"/);
  // Al final de Escribir: después de «Cambiar un dato en todo el libro»
  // y antes de «Continuar a Publicar».
  const cambiar = html.indexOf('id="cardSustituirLibro"');
  const marco = html.indexOf('id="niaHumanizadorFrame"');
  const publicar = html.indexOf('id="goToEscribirPublicarBtn"');
  assert.ok(cambiar >= 0 && marco > cambiar && publicar > marco);
});

test("V522 fuera el botón suelto de antes; puente capítulo/libro con copia previa", () => {
  assert.ok(!html.includes('id="btnHumanizarLocal"'), "sin botón Humanizar en local");
  assert.ok(!html.includes('id="btnPuntuarIA"'), "sin botón Puntuar texto");
  assert.match(html, /id="btnHumCargarCapitulo"/);
  assert.match(html, /id="btnHumCargarLibro"/);
  assert.match(html, /id="btnHumAplicarCapitulo"/);
  assert.match(html, /id="btnHumAplicarLibro"/);
  assert.match(html, /niaCrearCopia\("Antes de aplicar el Humanizador al capítulo /);
  assert.match(html, /niaCrearCopia\("Antes de aplicar el Humanizador a todo el libro"\)/);
  assert.match(html, /No se ha aplicado nada/);
});

test("V522 libro entero ida y vuelta por cabeceras de capítulo", () => {
  const caps = [
    { titulo: "El peso del cristal", texto: "Toñi miró la residencia." },
    { titulo: "", texto: "Segundo capítulo sin título." },
    { titulo: "Final", texto: "" },
  ];
  const unido = unirLibroParaHumanizar(caps);
  assert.match(unido, /^# Capítulo 1: El peso del cristal/);
  assert.match(unido, /# Capítulo 2\n/);
  const vuelta = partirLibroHumanizado(unido, 3);
  assert.equal(vuelta.ok, true);
  assert.deepEqual(vuelta.capitulos, [
    "Toñi miró la residencia.",
    "Segundo capítulo sin título.",
    "",
  ]);
  // Si el Humanizador o David borran una cabecera, no se aplica nada.
  const roto = partirLibroHumanizado(unido.replace("# Capítulo 2", "Capítulo dos"), 3);
  assert.equal(roto.ok, false);
  assert.equal(roto.encontradas, 2);
  // Ni con las cabeceras desordenadas.
  const desorden = partirLibroHumanizado(
    "# Capítulo 2\n\nB\n\n# Capítulo 1\n\nA", 2);
  assert.equal(desorden.ok, false);
  assert.equal(desorden.motivo, "orden");
});
