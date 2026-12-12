// V535 — Fuera el botón «Borrar libro» de la cabecera. David
// (2026-12-12, captura junto a «Guardando todo…»): «quita ese boton
// de quitar libro de alli». Estaba pegado a Guardar y se podía pulsar
// por accidente; también había una ✕ en cada tarjeta de la lista
// lateral. Borrar vive ahora en la ficha del libro en Biblioteca,
// apartado al final, con confirmación en dos pasos dentro de la app
// (nombre y palabras) y copia de seguridad previa automática en
// todas las carpetas: si la copia falla en alguna carpeta conectada,
// no se borra nada.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BACKUP_VERSION, decisionBorradoTrasCopia } from "../src/backup.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V535: versión", () => {
  assert.equal(BACKUP_VERSION, "V535");
  assert.match(html, /id="niaVersionBadge"[^>]*>V535<\/span>/);
});

test("cabecera sin botón Borrar libro: ni creado ni recolocado", () => {
  assert.ok(!html.includes("btnDelBookTop"),
    "no queda rastro del botón de cabecera");
  assert.ok(!/>🗑 Borrar libro</.test(html),
    "ningún botón «🗑 Borrar libro» en el HTML");
  assert.ok(!html.includes("borrarLibroActual"));
  assert.ok(!html.includes("borrarLibroSidebar"));
});

test("lista lateral sin ✕ de eliminar por libro", () => {
  assert.ok(!html.includes('equis.title = "Eliminar este libro"'));
  assert.ok(!/equis\.onclick/.test(html));
});

test("borrar solo desde la ficha en Biblioteca, apartado al final", () => {
  assert.match(html, /id="bibBorrarLibro"[^>]*>🗑 Borrar este libro…<\/button>/);
  assert.match(html, /ov\.querySelector\("#bibBorrarLibro"\)\.onclick = \(\) => borrarLibroSeguro\(b\)/);
  assert.match(html, /Zona apartada: borrar este libro pide confirmación dos veces/);
  // Un único camino de borrado en toda la app.
  assert.equal((html.match(/function borrarLibroSeguro\(/g) || []).length, 1);
});

test("confirmación en dos pasos dentro de la app, con nombre y palabras", () => {
  assert.match(html, /niaBorrarSi1/);
  assert.match(html, /Quiero borrarlo…/);
  assert.match(html, /Última confirmación/);
  assert.match(html, /niaBorrarSi2/);
  assert.match(html, /contenidoLibro\(b\)/);
  assert.match(html, /palabras · /);
  // Sin window.confirm en el flujo de borrado.
  const ini = html.indexOf("function borrarLibroSeguro(");
  const fin = html.indexOf("// Borra el archivo del libro", ini);
  assert.ok(ini > 0 && fin > ini);
  assert.ok(!html.slice(ini, fin).includes("window.confirm"));
});

test("copia previa en todas las carpetas antes de borrar, y si falla no se borra", () => {
  const ini = html.indexOf("function borrarLibroSeguro(");
  const fin = html.indexOf("// Borra el archivo del libro", ini);
  const flujo = html.slice(ini, fin);
  const iCopia = flujo.indexOf("niaCopiaEnTresSitios(");
  const iDecision = flujo.indexOf("decisionBorradoTrasCopia(");
  const iBorrado = flujo.indexOf("DB_BOOKS.libros = DB_BOOKS.libros.filter");
  assert.ok(iCopia > 0 && iDecision > iCopia && iBorrado > iDecision,
    "primero copia, después decisión, y solo entonces se quita el libro");
  assert.match(flujo, /Antes de borrar el libro/);
  assert.match(flujo, /niaGuardarExportado\(/);
});

test("decisionBorradoTrasCopia: sin copia local no se borra", () => {
  const d = decisionBorradoTrasCopia(
    [{ id: "principal", etiqueta: "Disco", ok: true }], false);
  assert.equal(d.borrar, false);
});

test("decisionBorradoTrasCopia: todo conectado bien = se borra", () => {
  const d = decisionBorradoTrasCopia([
    { id: "principal", etiqueta: "Disco (Iris Alcázar)", ok: true },
    { id: "segunda", etiqueta: "Segunda carpeta", ok: "sin-cambios" },
    { id: "driveOAuth", etiqueta: "Google Drive", ok: false, motivo: "cuenta no conectada en la app" },
    { id: "extra1", etiqueta: "Carpeta de copia «OneDrive»", ok: true },
  ], true);
  assert.equal(d.borrar, true);
  assert.equal(d.guardados, 3);
});

test("decisionBorradoTrasCopia: fallo en una carpeta conectada bloquea el borrado", () => {
  const d = decisionBorradoTrasCopia([
    { id: "principal", etiqueta: "Disco (Iris Alcázar)", ok: true },
    { id: "extra1", etiqueta: "Carpeta de copia «OneDrive»", ok: false, motivo: "disco lleno" },
  ], true);
  assert.equal(d.borrar, false);
  assert.match(d.motivo, /OneDrive/);
});

test("decisionBorradoTrasCopia: carpeta pendiente de permiso bloquea; no elegida no", () => {
  const pendiente = decisionBorradoTrasCopia([
    { id: "principal", etiqueta: "Disco", ok: true },
    { id: "segunda", etiqueta: "Segunda carpeta «Drive»", ok: false, motivo: "carpeta «Drive» pendiente de permiso" },
  ], true);
  assert.equal(pendiente.borrar, false);
  const noElegida = decisionBorradoTrasCopia([
    { id: "principal", etiqueta: "Disco", ok: true },
    { id: "segunda", etiqueta: "Segunda carpeta", ok: false, motivo: "segunda carpeta no elegida todavía" },
  ], true);
  assert.equal(noElegida.borrar, true);
});
