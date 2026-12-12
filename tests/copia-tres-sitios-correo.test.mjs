// V527 — Copia en los tres sitios + copia por correo comprimida
// (David, 2026-12-12: «cuando le dé a estos botones, que haga copia
// en los tres sitios», la copia por correo a una dirección ya puesta
// y el compresor automático tipo WinRAR dentro de la app).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  planDestinosCopia, informeDestinosCopia, construirCorreoCopia,
  decidirViaCorreo, CORREO_COPIA_DEFECTO, comprimirCopiaZip,
  leerCopiaZip, crc32BytesCopia, informeCompresionCopia, formatearTamanoCopia,
} from "../src/backup.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const glue = readFileSync(new URL("../src/glue.js", import.meta.url), "utf-8");

test("V527 plan de destinos: tres sitios según lo elegido/conectado", () => {
  const plan = planDestinosCopia({
    principal: { nombre: "NOVELAIA", permiso: "granted" },
    segunda: { nombre: "Iris Alcázar", permiso: "granted" },
    driveOAuth: { conectado: true },
    oneDriveOAuth: { conectado: false },
  });
  assert.deepEqual(plan.map((d) => [d.id, d.disponible]), [
    ["principal", true], ["segunda", true], ["driveOAuth", true], ["oneDriveOAuth", false],
  ]);
  assert.match(plan[0].etiqueta, /Disco \(NOVELAIA\)/);
  assert.match(plan[1].etiqueta, /Segunda carpeta «Iris Alcázar»/);
  assert.match(plan[3].motivo, /cuenta no conectada/);
  // Nada elegido todavía: todo pendiente, nada fingido.
  const vacio = planDestinosCopia({});
  assert.ok(vacio.every((d) => !d.disponible));
  assert.match(vacio[0].motivo, /no elegida/);
  assert.match(vacio[1].motivo, /no elegida/);
  // Carpeta pendiente de permiso.
  const permiso = planDestinosCopia({ principal: { nombre: "Iris Alcázar", permiso: "prompt" } });
  assert.equal(permiso[0].disponible, false);
  assert.match(permiso[0].motivo, /pendiente de permiso/);
  // Principal dentro de OneDrive/Drive se nombra como tal.
  const nube = planDestinosCopia({
    principal: { nombre: "Iris Alcázar", permiso: "granted" }, principalEsNube: true,
  });
  assert.match(nube[0].etiqueta, /Carpeta principal «Iris Alcázar» \(OneDrive\/Drive\)/);
});

test("V527 rescate: ningún destino se toca desde un perfil vacío", () => {
  const plan = planDestinosCopia({
    rescate: true,
    principal: { nombre: "NOVELAIA", permiso: "granted" },
    segunda: { nombre: "Iris Alcázar", permiso: "granted" },
    driveOAuth: { conectado: true }, oneDriveOAuth: { conectado: true },
  });
  assert.ok(plan.every((d) => !d.disponible));
  assert.ok(plan.every((d) => /rescate/.test(d.motivo)));
});

test("V527 informe por destino: ✓/✗ con motivo, fallo sin tapar éxitos", () => {
  const informe = informeDestinosCopia([
    { etiqueta: "Disco (NOVELAIA)", ok: true },
    { etiqueta: "Segunda carpeta «Iris Alcázar» (la otra nube)", ok: true },
    { etiqueta: "Google Drive (cuenta conectada)", ok: false, motivo: "cuenta no conectada en la app" },
    { etiqueta: "OneDrive (cuenta conectada)", ok: "en-curso" },
  ]);
  assert.match(informe, /✓ Disco \(NOVELAIA\)/);
  assert.match(informe, /✗ Google Drive \(cuenta conectada\): cuenta no conectada/);
  assert.match(informe, /✗ OneDrive \(cuenta conectada\): seguía habiendo un guardado en curso tras esperar/); // V529: sin ⏳ colgando en el informe final
});

test("V527 correo: destinatario puesto, URLs codificadas, sin JSON en el cuerpo", () => {
  const correo = construirCorreoCopia({
    fechaTexto: "12/12/2026, 08:42",
    archivo: "iris-alcazar-copia-nia-1.zip",
    libros: 31, palabras: 1441297, bytes: 6 * 1024 * 1024, bytesOriginal: 38 * 1024 * 1024,
  });
  assert.equal(correo.destinatario, CORREO_COPIA_DEFECTO);
  assert.equal(CORREO_COPIA_DEFECTO, "davidfernandezespes@gmail.com");
  assert.match(correo.asunto, /Copia de seguridad Iris Alcázar — 12\/12\/2026/);
  assert.match(correo.cuerpo, /iris-alcazar-copia-nia-1\.zip/);
  assert.match(correo.cuerpo, /31 libro\(s\), 1\.441\.297 palabras/);
  assert.match(correo.cuerpo, /comprimido desde 38,0 MB/);
  assert.ok(correo.gmailUrl.startsWith("https://mail.google.com/mail/?view=cm&fs=1&to="));
  assert.ok(correo.gmailUrl.includes(encodeURIComponent(CORREO_COPIA_DEFECTO)));
  assert.ok(correo.gmailUrl.includes(encodeURIComponent(correo.asunto)));
  assert.ok(correo.mailtoUrl.startsWith("mailto:"));
  assert.equal(correo.avisoTamano, "");
  // Destinatario editable y aviso solo si el .zip supera ~20 MB.
  const grande = construirCorreoCopia({
    destinatario: "otro@ejemplo.es", archivo: "copia.zip", bytes: 24 * 1024 * 1024,
  });
  assert.equal(grande.destinatario, "otro@ejemplo.es");
  assert.match(grande.avisoTamano, /25 MB/);
  assert.match(grande.avisoTamano, /Drive\/OneDrive/);
});

test("V527 vía de envío: compartir si canShare acepta archivos, si no Gmail", () => {
  assert.equal(decidirViaCorreo({ canShareFiles: true }), "compartir");
  assert.equal(decidirViaCorreo({ canShareFiles: false }), "gmail");
  assert.equal(decidirViaCorreo({}), "gmail");
});

test("V527 compresor ZIP: ida y vuelta exacta, CRC y nombre interno", async () => {
  const fixture = JSON.stringify({
    id: "nia-test", motivo: "Copia para enviar por correo",
    payload: { libros: [{ titulo: "El faro de la bahía", capitulos: [{ texto: "La farera guardaba un secreto. ".repeat(400) }] }] },
  }, null, 1);
  const zip = await comprimirCopiaZip("iris-alcazar-copia-nia-test.json", fixture);
  assert.equal(zip.ok, true);
  assert.equal(zip.nombreZip, "iris-alcazar-copia-nia-test.zip");
  assert.equal(zip.nombreInterno, "iris-alcazar-copia-nia-test.json");
  assert.ok(zip.bytesZip < zip.bytesOriginal, "el texto JSON encoge al comprimir");
  assert.equal(zip.crc32, crc32BytesCopia(new TextEncoder().encode(fixture)));
  // Cabeceras ZIP locales/central presentes.
  const view = new DataView(zip.datos.buffer, zip.datos.byteOffset, zip.datos.byteLength);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  const dentro = await leerCopiaZip(zip.datos);
  assert.equal(dentro.nombre, "iris-alcazar-copia-nia-test.json");
  assert.equal(dentro.texto, fixture); // intacto byte a byte
  assert.match(informeCompresionCopia(zip.bytesOriginal, zip.bytesZip), /→ comprimida .* \(\.zip\)/);
  assert.equal(formatearTamanoCopia(38.4 * 1024 * 1024), "38,4 MB");
});

test("V527 compresor sin CompressionStream: respaldo honesto con el .json", async () => {
  const zip = await comprimirCopiaZip("copia.json", "{}", { compressionStreamCtor: null });
  assert.equal(zip.ok, false);
  assert.equal(zip.datos, null);
  assert.match(zip.motivo, /no me deja comprimir; te dejo el \.json tal cual/);
});

test("V527 navegador: ambos botones a los tres sitios y botón de correo visible", () => {
  assert.match(glue, /niaCopiaEnTresSitios\(\{ motivo: "Copia manual", descargar: false, botonId: "btnNiaBackupNow" \}\)/);
  assert.match(glue, /niaCopiaEnTresSitios\(\{ motivo: "Exportar todo", descargar: true, botonId: "btnNiaExportAll" \}\)/);
  assert.match(glue, /niaDiscoGuardar\(\{ forzar: false \}\)/); // V528: sin reescribir destinos al día
  assert.match(glue, /niaDriveCopiar\(\{ forzar: false, interactivo: false \}\)/);
  assert.match(glue, /niaOneDriveCopiar\(\{ forzar: false, interactivo: false \}\)/);
  assert.match(glue, /informeDestinosCopia\(resultados\)/);
  assert.match(html, /id="btnNiaCorreoCopia">✉ Enviarme la copia por correo/);
  assert.match(html, /id="inpNiaCorreoCopia" value="davidfernandezespes@gmail\.com"/);
  assert.match(html, /La app no puede enviar el correo sola/);
  assert.match(html, /comprimida automáticamente a \.zip/);
  assert.match(html, /en los tres sitios a la vez/);
  assert.match(glue, /comprimirCopiaZip\(archivoJson, contenido\)/);
  assert.match(glue, /navigator\.canShare/);
  assert.match(glue, /AbortError/);
  assert.match(glue, /no se ha enviado nada/);
  // Restaurar acepta el .zip del correo directamente.
  assert.match(html, /id="inpNiaImportBackup" accept="\.json,\.zip"/);
  assert.match(glue, /leerCopiaZip\(await f\.arrayBuffer\(\)\)/);
});
