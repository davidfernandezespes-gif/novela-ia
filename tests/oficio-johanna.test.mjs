// V539 — Oficio de escritura (@johanna.48). David (2026-12-13)
// pidió revisar ese perfil y aplicar sus ideas: beso sin anatomía,
// personajes a fondo, misterio con pistas, giro plantado, mundo
// con reglas/coste, protagonista memorable, deuteragonista,
// acción, tensión romántica y ritmo. Fixtures limpios.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  OFICIO_VERSION, OFICIO_CAMPOS, esMundoInventado, esMisterioOficio,
  esRomanceOficio, camposOficioAplicables, oficioDeLibro, modoOficio,
  fijarOficioElemento, instruccionOficioBiblia, aplicarOficioBiblia,
  instruccionOficioEscaleta, tipoEscenaOficio, instruccionOficioCapitulo,
  comprobacionesOficio, promptComprobacionOficio, evaluarOficio,
  textoInformeOficio, tarjetaOficioHtml,
} from "../src/oficio.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

const libro = (genero, subgenero = []) => ({
  titulo: "Prueba",
  bible: { genero, subgenero, sinopsis: "", braindump: "", personajes: [] },
  capitulos: [{ titulo: "Cap 1", texto: "Texto." }],
});

test("V539: versión, módulo en el bundle y tarjeta en la Biblia", () => {
  assert.equal(OFICIO_VERSION, "V539");
  assert.match(html, /id="niaVersionBadge"[^>]*>V539<\/span>/);
  assert.match(html, /\/\/ src\/oficio\.js — V539/);
  assert.match(html, /id="oficioCard"/);
  assert.match(html, /id="oficioBox"/);
  assert.match(html, /tarjetaOficioHtml\(CUR_BOOK\)/);
  assert.match(html, /instruccionOficioBiblia\(CUR_BOOK\)/);
  assert.match(html, /aplicarOficioBiblia\(CUR_BOOK, obj\)/);
  assert.match(html, /instruccionOficioEscaleta\(libro, start, end, totalCaps\)/);
  assert.match(html, /instruccionOficioCapitulo\(targetBook, planDesc\)/);
  assert.match(html, /promptComprobacionOficio\(book, materialOficio\)/);
});

test("géneros: mundo inventado y misterio solo donde aplican", () => {
  assert.equal(esMundoInventado(libro(["Fantasía"])), true);
  assert.equal(esMundoInventado(libro(["Ciencia ficción"], ["Distopía / Postapocalíptico"])), true);
  assert.equal(esMundoInventado(libro(["Comedia"])), false);
  assert.equal(esMisterioOficio(libro(["Misterio y Thriller"])), true);
  assert.equal(esMisterioOficio(libro(["Romance y Erótica"])), false);
  assert.equal(esRomanceOficio(libro(["Romance y Erótica"], ["Dark romance"])), true);
  const comedia = camposOficioAplicables(libro(["Comedia"])).map(c => c.id);
  assert.ok(!comedia.includes("reglasMundo") && !comedia.includes("planPistas"));
  assert.ok(comedia.includes("deuteragonista") && comedia.includes("evolucionProtagonista"));
  const fantasiaMisterio = camposOficioAplicables(libro(["Fantasía", "Misterio y Thriller"])).map(c => c.id);
  assert.equal(fantasiaMisterio.length, OFICIO_CAMPOS.length);
});

test("libro antiguo sin oficio: sin definir, sin tocar nada", () => {
  const viejo = libro(["Comedia"]);
  const o = oficioDeLibro(viejo);
  assert.ok(Object.values(o).every(v => v === ""));
  assert.match(tarjetaOficioHtml(viejo), /sin definir todavía/);
  assert.equal(aplicarOficioBiblia(viejo, { sinopsis: "x" }), 0);
  assert.deepEqual(viejo.bible.oficio, undefined);
});

test("prompt Biblia: personajes a fondo y oficio según género", () => {
  const p = instruccionOficioBiblia(libro(["Fantasía", "Misterio y Thriller"]));
  assert.match(p, /herida, sus contradicciones y su motivación/);
  assert.match(p, /activo, nunca pasivo/);
  assert.match(p, /deuteragonista/);
  assert.match(p, /"oficio":\{/);
  assert.match(p, /reglas con límites, coste y consecuencias/);
  assert.match(p, /pista clave escondida a plena vista/);
  assert.match(p, /giro final que duela/);
  const comedia = instruccionOficioBiblia(libro(["Comedia"]));
  assert.doesNotMatch(comedia, /reglasMundo/);
  assert.doesNotMatch(comedia, /planPistas/);
});

test("manual/automático/mixto: lo de David es canon intocable", () => {
  const b = libro(["Misterio y Thriller"]);
  fijarOficioElemento(b, "giroFinal", "manual", "El inspector es el hijo de la víctima");
  assert.equal(modoOficio(b, "giroFinal"), "manual");
  assert.match(instruccionOficioBiblia(b), /canon intocable.*El inspector es el hijo/);
  const n = aplicarOficioBiblia(b, { oficio: {
    giroFinal: "OTRO GIRO QUE NO DEBE PISAR",
    planPistas: "la llave duplicada en el cajón de la cocina",
    deseoProfundo: "que la dejen en paz",
  }});
  assert.equal(n, 2);
  assert.equal(b.bible.oficio.giroFinal, "El inspector es el hijo de la víctima");
  assert.equal(b.bible.oficio.planPistas, "la llave duplicada en el cajón de la cocina");
  fijarOficioElemento(b, "giroFinal", "automatico");
  assert.equal(b.bible.oficio.giroFinal, "El inspector es el hijo de la víctima"); // no borra
});

test("escaleta: puntos clave, ritmo, misterio y pistas tempranas", () => {
  const b = libro(["Misterio y Thriller"]);
  b.bible.oficio = { giroFinal: "el muerto fingió su muerte", planPistas: "el reloj parado" };
  const temprana = instruccionOficioEscaleta(b, 1, 10, 30);
  assert.match(temprana, /puntos clave/);
  assert.match(temprana, /dos pasos adelante y uno atrás/);
  assert.match(temprana, /Siembra ya en estos capítulos tempranos las pistas del giro/);
  assert.match(temprana, /el muerto fingió su muerte/);
  const tardia = instruccionOficioEscaleta(b, 21, 30, 30);
  assert.doesNotMatch(tardia, /Siembra ya/);
  const romance = instruccionOficioEscaleta(libro(["Romance y Erótica"]), 1, 10, 30);
  assert.match(romance, /TENSIÓN ROMÁNTICA.*obstáculo sostenido/);
});

test("capítulo: reglas de escena solo cuando el plan las pide", () => {
  const b = libro(["Romance y Erótica"]);
  assert.deepEqual(tipoEscenaOficio(b, "Se dan el primer beso en el portal"), ["beso", "tensionRomantica"]);
  const beso = instruccionOficioCapitulo(b, "Se dan el primer beso en el portal");
  assert.match(beso, /nada de clase de anatomía/);
  assert.match(beso, /narices que chocan/);
  assert.match(beso, /querer estar juntos y no poder/);
  const normal = instruccionOficioCapitulo(libro(["Comedia"]), "Desayuna y va al mercado");
  assert.doesNotMatch(normal, /ESCENA DE BESO|ESCENA DE ACCIÓN|TENSIÓN ROMÁNTICA/);
  assert.match(normal, /heridas, contradicciones y motivaciones/);
  assert.match(normal, /Ritmo equilibrado/);
  const accion = instruccionOficioCapitulo(libro(["Aventura y Acción"]), "Persecución y pelea en el tejado");
  assert.match(accion, /frases cortas para acelerar/);
  assert.match(accion, /pagan el precio real/);
});

test("revisión: comprobaciones según género, solo avisa", () => {
  const misterio = libro(["Misterio y Thriller"]);
  assert.deepEqual(comprobacionesOficio(misterio).map(c => c.id),
    ["pistasGiro", "protagonistaActivo", "deuteragonistaContraste", "ritmoCapitulos", "emocionCentralCheck"]);
  const fantasia = libro(["Fantasía"]);
  assert.ok(comprobacionesOficio(fantasia).some(c => c.id === "reglasCoste"));
  assert.ok(!comprobacionesOficio(fantasia).some(c => c.id === "pistasGiro"));
  const prompt = promptComprobacionOficio(misterio, "ESCALETA: cap1...");
  assert.match(prompt, /sin reescribir nada/);
  assert.match(prompt, /"pistasGiro"/);
  const res = evaluarOficio(misterio, {
    pistasGiro: { claro: true, nota: "el reloj aparece en el cap. 1" },
    ritmoCapitulos: { claro: false, nota: "el cap. 4 se arrastra" },
  });
  assert.equal(res.find(r => r.id === "pistasGiro").claro, true);
  assert.equal(res.find(r => r.id === "protagonistaActivo").claro, false);
  const informe = textoInformeOficio(res);
  assert.match(informe, /✓ Pistas del giro/);
  assert.match(informe, /⚠ Ritmo de los capítulos: el cap\. 4 se arrastra/);
  assert.match(informe, /no he reescrito ningún capítulo/);
});

test("tarjeta: solo campos aplicables, con selector manual/automático", () => {
  const htmlTarjeta = tarjetaOficioHtml(libro(["Comedia"]));
  assert.match(htmlTarjeta, /Oficio de escritura/);
  assert.match(htmlTarjeta, /data-oficio-modo="deuteragonista"/);
  assert.doesNotMatch(htmlTarjeta, /data-oficio-modo="reglasMundo"/);
  assert.doesNotMatch(htmlTarjeta, /data-oficio-modo="giroFinal"/);
  const fantasia = tarjetaOficioHtml(libro(["Fantasía"]));
  assert.match(fantasia, /data-oficio-modo="reglasMundo"/);
});

test("escritores reconocidos: huevecillo, lector, emoción y mapa", () => {
  const b = libro(["Comedia"]);
  const ids = camposOficioAplicables(b).map(c => c.id);
  for (const id of ["huevecillo", "emocionCentral", "lectorObjetivo", "mapaRelaciones"]) assert.ok(ids.includes(id), id);
  const p = instruccionOficioBiblia(b);
  assert.match(p, /huevecillo: la idea nuclear/);
  assert.match(p, /mapa de relaciones entre personajes, puntos de giro, qué se muestra y qué no/);
  assert.match(p, /lector objetivo/);
  assert.match(p, /emoción central: cada novela busca emocionar/);
  fijarOficioElemento(b, "huevecillo", "manual", "Una jubilada que cuenta los días en una residencia con un muerto");
  assert.match(instruccionOficioBiblia(b), /canon intocable.*Una jubilada que cuenta los días/);
  assert.match(instruccionOficioEscaleta(b, 1, 10, 30), /respeta el huevecillo.*Una jubilada/);
  assert.match(instruccionOficioEscaleta(b, 1, 10, 30), /puntos de giro|dosifica la intriga/);
  const cap = instruccionOficioCapitulo(b, "Desayuna en la residencia");
  assert.match(cap, /Atmósfera al servicio de la acción/);
  assert.match(cap, /escribe como hablas/);
  assert.match(cap, /sin explicar intenciones fuera del texto/);
  assert.ok(comprobacionesOficio(b).some(c => c.id === "emocionCentralCheck"));
  assert.match(tarjetaOficioHtml(b), /data-oficio-modo="huevecillo"/);
});
