// V525 — OneDrive y Drive a la vez con dos carpetas (David,
// 2026-12-12): «¿no puedo seleccionar una carpeta en onedrive y que
// cada minuto guarde en onedrive y en drive lo mismo?».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V525 segunda carpeta espejo: todo se escribe en las dos", () => {
  assert.match(html, /let DIR_HANDLE_2 = null;/);
  assert.match(html, /async function writeFileInHandle\(handle, name, text\)/);
  assert.match(html, /destinos\.push\(\{ handle: DIR_HANDLE, nombre: DIR_HANDLE\.name, rol: "principal" \}\)/);
  assert.match(html, /destinos\.push\(\{ handle: DIR_HANDLE_2, nombre: DIR_HANDLE_2\.name, rol: "segunda" \}\)/);
  assert.match(html, /pero NO en la segunda carpeta/);
  assert.match(html, /idbSet\("dirHandle2", dir\)/);
  assert.match(html, /idbGet\("dirHandle2"\)/);
  assert.match(html, /removeEntryEspejo/);
});

test("V525 botones y pasos para las dos nubes en Manual → Copias", () => {
  assert.match(html, /id="btnCarpetaNube">☁ Elegir carpeta principal en OneDrive o Drive</);
  assert.match(html, /id="btnCarpetaEspejo">☁☁ Elegir segunda carpeta \(la otra nube\)</);
  assert.match(html, /cada minuto se guarda <b>lo mismo en las dos<\/b>/);
  assert.match(html, /cada minuto se guardará lo mismo en las dos carpetas/);
  assert.match(html, /OneDrive y Drive a la vez/);
});
