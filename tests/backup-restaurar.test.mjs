// V503: Restaurar con confirmación en dos clics, sin window.confirm.
// Caso real (prueba de navegador 2026-12-11 08:55-09:05): el diálogo
// nativo se descartaba solo, confirm devolvía false y Restaurar no
// hacía nada, sin ningún mensaje.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { crearArmadorRestaurar, RESTORE_ARM_MS } from "../src/backup.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const glue = readFileSync(path.join(root, "src/glue.js"), "utf-8");

function relojFalso(inicio = 1000) {
  let t = inicio;
  return { ahora: () => t, avanzar: (ms) => { t += ms; } };
}

test("V503 armado: el primer clic arma y NO restaura; el segundo confirma", () => {
  const reloj = relojFalso();
  const armador = crearArmadorRestaurar({ ahora: reloj.ahora });
  let restauraciones = 0;
  const clic = (id) => { if (armador.pulsar(id) === "confirmado") restauraciones++; };
  clic("copia-1");
  assert.equal(restauraciones, 0, "el primer clic no debe restaurar");
  assert.equal(armador.armado("copia-1"), true);
  assert.equal(armador.idArmado(), "copia-1");
  clic("copia-1");
  assert.equal(restauraciones, 1, "el segundo clic en la misma copia restaura una vez");
  assert.equal(armador.armado("copia-1"), false, "tras confirmar queda desarmado");
  clic("copia-1");
  assert.equal(restauraciones, 1, "un tercer clic vuelve a armar, no restaura de nuevo");
});

test("V503 armado: pulsar otra copia re-arma esa, nunca confirma la anterior", () => {
  const reloj = relojFalso();
  const armador = crearArmadorRestaurar({ ahora: reloj.ahora });
  assert.equal(armador.pulsar("copia-a"), "armado");
  assert.equal(armador.pulsar("copia-b"), "armado", "otra copia no confirma la primera");
  assert.equal(armador.armado("copia-a"), false);
  assert.equal(armador.idArmado(), "copia-b");
  assert.equal(armador.pulsar("copia-b"), "confirmado");
});

test("V503 armado: caduca a los ~6 s y el siguiente clic vuelve a armar", () => {
  const reloj = relojFalso();
  const armador = crearArmadorRestaurar({ ahora: reloj.ahora });
  assert.equal(RESTORE_ARM_MS, 6000);
  assert.equal(armador.pulsar("copia-1"), "armado");
  reloj.avanzar(RESTORE_ARM_MS + 1);
  assert.equal(armador.armado("copia-1"), false, "pasado el plazo ya no está armado");
  assert.equal(armador.idArmado(), null);
  assert.equal(armador.pulsar("copia-1"), "armado", "tras caducar, el clic re-arma en vez de restaurar");
  reloj.avanzar(1000);
  assert.equal(armador.pulsar("copia-1"), "confirmado", "dentro del nuevo plazo sí confirma");
});

test("V503 armado: desarmar cancela la confirmación pendiente", () => {
  const reloj = relojFalso();
  const armador = crearArmadorRestaurar({ ahora: reloj.ahora });
  armador.pulsar("copia-1");
  armador.desarmar("copia-1");
  assert.equal(armador.pulsar("copia-1"), "armado", "tras desarmar hace falta armar otra vez");
  armador.desarmar();
  assert.equal(armador.idArmado(), null);
});

test("V503 glue: niaRestaurarCopia no usa window.confirm y exige skipConfirm", () => {
  const ini = glue.indexOf("function niaRestaurarCopia");
  const fin = glue.indexOf("function niaRenderBackups");
  assert.ok(ini >= 0 && fin > ini, "no se encontró niaRestaurarCopia en src/glue.js");
  const fn = glue.slice(ini, fin);
  assert.ok(!fn.includes("window.confirm("), "niaRestaurarCopia sigue dependiendo del diálogo nativo");
  assert.ok(/opts\.skipConfirm/.test(fn), "debe aceptar opts.skipConfirm para llamadas programáticas");
  assert.ok(/mostrarEnBarra\(/.test(fn), "sin confirmación previa debe avisar de forma visible, no en silencio");
  assert.ok(/showBannerError\("No encuentro esa copia\."\)/.test(fn), "copia inexistente: aviso visible");
  assert.ok(/Copia restaurada:/.test(fn), "tras restaurar debe decir qué libro y qué fecha se restauró");
});

test("V503 glue: el botón Restaurar arma en el primer clic y restaura en el segundo", () => {
  const ini = glue.indexOf("function niaRenderBackups");
  const fin = glue.indexOf("function niaVerificarArranque");
  assert.ok(ini >= 0 && fin > ini, "no se encontró niaRenderBackups en src/glue.js");
  const fn = glue.slice(ini, fin);
  assert.ok(fn.includes("¿Seguro? Pulsa otra vez para restaurar"), "el botón armado debe decirlo en el propio botón");
  assert.ok(/niaArmadorRestaurar\.pulsar\(id\) === "confirmado"/.test(fn), "solo el segundo clic confirma");
  assert.ok(/niaRestaurarCopia\(id, \{ skipConfirm: true \}\)/.test(fn), "al confirmar restaura con skipConfirm");
  assert.ok(/setTimeout\(/.test(fn) && /RESTORE_ARM_MS/.test(fn), "se desarma solo pasado el plazo");
});

test("V503 glue: importar una copia ya no pregunta con window.confirm", () => {
  const ini = glue.indexOf("inp.onchange");
  assert.ok(ini >= 0, "no se encontró el onchange de importar en src/glue.js");
  const handler = glue.slice(ini);
  assert.ok(!handler.includes("window.confirm("), "importar sigue usando el diálogo nativo");
  assert.ok(/Copia importada/.test(handler) && /está en la lista de copias/i.test(handler),
    "tras importar debe avisar de que la copia está en la lista y se aplica con Restaurar");
});

test("V503 glue: solo el arranque dañado conserva window.confirm", () => {
  const llamadas = glue.split("\n").filter((l) => l.includes("window.confirm(") && !l.trim().startsWith("//"));
  assert.equal(llamadas.length, 1, "debe quedar una sola llamada a window.confirm: " + llamadas.join(" | "));
  assert.ok(/datos guardados parecen dañados/.test(llamadas[0]), "la única llamada es la de niaVerificarArranque");
});
