// V527 — Buzón de órdenes desde el móvil (David, 2026-12-12:
// controlar Iris Alcázar con Muse desde el móvil para crear algún
// libro y demás mientras viaja). Cuqui deja `_ordenes_movil.json` en
// la carpeta de Drive; la app lo revisa cada minuto en principal y
// espejo, ejecuta solo acciones no destructivas + crear libro, y
// devuelve `_ordenes_movil_estado.json`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ORDENES_VERSION, ORDENES_MOVIL_FILE, ORDENES_MOVIL_ESTADO_FILE,
  ORDENES_MOVIL_INTERVAL_MS, parseBuzonMovil, fusionarBuzonesMovil,
  parseCrearLibroMovil, accionesTrasCrearMovil, estadoMovilPayload,
  fusionarEstadosMovil, parseEstadoMovil, esOrdenDestructiva,
  interpretarPorPalabras, hashTextoOrden,
} from "../src/ordenes.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const glue = readFileSync(new URL("../src/glue.js", import.meta.url), "utf-8");

test("V527 buzón: formato canónico y variantes razonables", () => {
  assert.equal(ORDENES_VERSION, "V533");
  assert.equal(ORDENES_MOVIL_FILE, "_ordenes_movil.json");
  assert.equal(ORDENES_MOVIL_ESTADO_FILE, "_ordenes_movil_estado.json");
  assert.equal(ORDENES_MOVIL_INTERVAL_MS, 60000);
  const canonico = parseBuzonMovil(JSON.stringify({
    version: 1,
    ordenes: [{ id: "m1", creada: "2026-12-12T09:00:00Z", texto: "Revísame todos los libros", origen: "Muse móvil" }],
  }));
  assert.equal(canonico.ok, true);
  assert.deepEqual(canonico.ordenes.map((o) => o.id), ["m1"]);
  assert.equal(canonico.ordenes[0].texto, "Revísame todos los libros");
  // Array suelto, objeto único y {orden:"..."} también valen.
  assert.equal(parseBuzonMovil([{ id: "a", texto: "Revisa este libro" }]).ordenes.length, 1);
  assert.equal(parseBuzonMovil({ id: "b", texto: "Revisa este libro" }).ordenes.length, 1);
  assert.equal(parseBuzonMovil({ orden: "Revisa este libro" }).ordenes.length, 1);
  assert.equal(parseBuzonMovil("").ordenes.length, 0);
  // Sin id: id estable derivado del texto (misma orden, mismo id).
  const sinId1 = parseBuzonMovil({ texto: "Hazme la carátula de todos" }).ordenes[0];
  const sinId2 = parseBuzonMovil({ texto: "Hazme la carátula de todos" }).ordenes[0];
  assert.equal(sinId1.id, sinId2.id);
  assert.match(sinId1.id, /^movil-/);
});

test("V527 buzón mal formado: no se ejecuta nada y se registra el error", () => {
  const roto = parseBuzonMovil("{esto no es json");
  assert.equal(roto.ok, false);
  assert.equal(roto.ordenes.length, 0);
  assert.match(roto.error, /JSON/);
  const raro = parseBuzonMovil({ cualquier: "cosa" });
  assert.equal(raro.ok, false);
  assert.equal(raro.ordenes.length, 0);
  // Órdenes vacías o larguísimas se descartan con aviso, no se adivinan.
  const mezcla = parseBuzonMovil({ ordenes: [
    { id: "ok", texto: "Revisa este libro" },
    { id: "vacia", texto: "   " },
    { id: "larga", texto: "x".repeat(5000) },
  ] });
  assert.deepEqual(mezcla.ordenes.map((o) => o.id), ["ok"]);
  assert.equal(mezcla.errores.length, 2);
});

test("V527 fusión principal+espejo sin duplicar, en orden de creación", () => {
  const principal = parseBuzonMovil({ ordenes: [
    { id: "m2", creada: "2026-12-12T10:00:00Z", texto: "Hazme la carátula de todos" },
    { id: "m1", creada: "2026-12-12T09:00:00Z", texto: "Revísame todos" },
  ] }).ordenes;
  const espejo = parseBuzonMovil({ ordenes: [
    { id: "m1", creada: "2026-12-12T09:00:00Z", texto: "Revísame todos" },
    { id: "m3", creada: "2026-12-12T11:00:00Z", texto: "Continúa con los capítulos que faltan" },
  ] }).ordenes;
  const fusion = fusionarBuzonesMovil([principal, espejo]);
  assert.deepEqual(fusion.map((o) => o.id), ["m1", "m2", "m3"]);
});

test("V527 crear libro: título, idea y capítulos de la orden del móvil", () => {
  const c1 = parseCrearLibroMovil("Crea un libro nuevo titulado «El faro de la bahía» sobre una farera que guarda un secreto, de 24 capítulos, y complétalo");
  assert.equal(c1.titulo, "El faro de la bahía");
  assert.match(c1.idea, /farera que guarda un secreto/);
  assert.equal(c1.numCaps, 24);
  assert.deepEqual(accionesTrasCrearMovil("Crea un libro nuevo titulado «El faro» sobre una farera, y complétalo"), ["completar"]);

  const c2 = parseCrearLibroMovil("Créame una novela nueva llamada La casa de papel sobre dos hermanos que heredan una imprenta y escríbela");
  assert.equal(c2.titulo, "La casa de papel");
  assert.match(c2.idea, /dos hermanos/);
  assert.equal(c2.numCaps, 30); // defecto de la app
  assert.deepEqual(accionesTrasCrearMovil("Créame una novela nueva llamada X sobre Y y escríbela"),
    ["biblia", "escaleta", "continuar"]);

  const c3 = parseCrearLibroMovil("Crea un libro sobre un tren que nunca llega");
  assert.equal(c3.titulo, "");
  assert.match(c3.idea, /tren que nunca llega/);

  // No es crear libro: carátula, revisar, continuar.
  assert.equal(parseCrearLibroMovil("Crea la carátula de todos los libros"), null);
  assert.equal(parseCrearLibroMovil("Revísame todos los libros"), null);
  assert.equal(parseCrearLibroMovil("Continúa con los capítulos que faltan"), null);
  assert.deepEqual(accionesTrasCrearMovil("Crea un libro nuevo titulado X sobre Y y hazle la carátula"), ["caratula"]);
});

test("V527 seguridad: destructivas rechazadas, catálogo no destructivo intacto", () => {
  for (const orden of ["Borra todos los libros", "Elimina este libro", "Reescribe el capítulo 1"]) {
    assert.equal(esOrdenDestructiva(orden), true, orden);
    assert.equal(interpretarPorPalabras(orden, [], null), null, orden);
  }
  assert.match(glue, /esOrdenDestructiva\(texto\)/);
  assert.match(glue, /"rechazada"/);
});

test("V527 estado de salida: payload, fusión e idempotencia por id", () => {
  const e1 = { id: "m1", fecha: "2026-12-12T09:01:00Z", estado: "encolada", detalle: "2 trabajos", texto: "Revísame todos" };
  const e2 = { id: "m2", fecha: "2026-12-12T10:01:00Z", estado: "hecha", detalle: "Libro creado: «El faro»", texto: "Crea un libro" };
  const payload = estadoMovilPayload([e1, e2], "V527", "2026-12-12T10:01:00Z");
  const doc = JSON.parse(payload);
  assert.equal(doc.app, "V527");
  assert.deepEqual(doc.ordenes.map((e) => e.id), ["m1", "m2"]);
  assert.deepEqual(parseEstadoMovil(payload).map((e) => e.id), ["m1", "m2"]);
  assert.deepEqual(parseEstadoMovil("{roto"), []);
  // La misma orden vista en navegador, principal y espejo: un solo estado.
  const fusion = fusionarEstadosMovil([[e1], [e1, e2], [e2]]);
  assert.deepEqual(fusion.map((e) => e.id), ["m1", "m2"]);
  assert.notEqual(hashTextoOrden("a"), hashTextoOrden("b"));
});

test("V527 navegador: revisión cada minuto en principal y espejo, sin tocar el buzón", () => {
  assert.match(glue, /setInterval\(function \(\) \{ niaMovilRevisarBuzon\(\); \}, ORDENES_MOVIL_INTERVAL_MS\)/);
  assert.match(glue, /DIR_HANDLE_2 && ESPEJO_OK/);
  assert.match(glue, /niaMovilLeerArchivo\(carpeta\.handle, ORDENES_MOVIL_FILE\)/);
  assert.match(glue, /writeFileIn\(ORDENES_MOVIL_ESTADO_FILE, payload\)/);
  // Nunca se sobrescribe el archivo de órdenes desde la app.
  assert.doesNotMatch(glue, /writeFileIn\(ORDENES_MOVIL_FILE/);
  assert.doesNotMatch(glue, /writeFileInHandle\([^,]+, ORDENES_MOVIL_FILE/);
  // No ejecuta con rescate pendiente ni antes de cargar/fusionar la carpeta.
  assert.match(glue, /NIA_RESCATE_PENDIENTE/);
  assert.match(glue, /DISCO_CARGADO/);
  // Crear libro sin cambiar el libro abierto y con guardado inmediato.
  assert.match(glue, /makeBook\(titulo/);
  assert.match(glue, /scheduleDiskSave\(\[nb\.id\]\)/);
  assert.match(glue, /niaDiscoGuardar\(\{ forzar: true \}\)/);
  assert.match(glue, /ya-existia/);
  // UI visible: línea en la tarjeta de órdenes y pasos en Manual.
  assert.match(glue, /niaMovilEstado/);
  assert.match(glue, /Órdenes desde el móvil/);
  assert.match(html, /Controlar Iris Alcázar desde el móvil con Muse/);
  assert.match(html, /_ordenes_movil\.json/);
  assert.match(html, /PC encendido con Iris abierta y LM Studio/);
  // La carga de carpeta no trata el buzón como libros dañados.
  assert.match(html, /name === "_ordenes_movil\.json" \|\| name === "_ordenes_movil_estado\.json"/);
  // Versión visible V528.
  assert.match(html, /id="niaVersionBadge"[^>]*>V533<\/span>/);
});
