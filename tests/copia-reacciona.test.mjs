// V528 — Los botones de copia reaccionan (David, 2026-12-12 09:01:
// «algo falla, no reacciona», con 77,23 MB en carátulas), copia de
// correo sin carátulas, casilla de confirmación del correo guardada
// en memoria y comprobación de versión cada minuto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BACKUP_VERSION, makeSnapshot, textoSnapshot, validateSnapshot,
  conTimeoutCopia, mensajeErrorCopia, informeDestinosCopia,
  payloadCopiaCorreo, libroSinCaratula, conservarCaratulasAlRestaurar,
  informeCaratulasRestauradas, construirCorreoCopia,
  esCorreoCopiaValido, estadoConfirmacionCorreo,
  comprimirCopiaZip, leerCopiaZip,
} from "../src/backup.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const glue = readFileSync(new URL("../src/glue.js", import.meta.url), "utf-8");

function libroFixture(id, titulo, conCaratula) {
  return {
    id, titulo, numCaps: 30, canon: "canon de " + titulo,
    bible: { sinopsis: "Sinopsis de " + titulo, personajes: [{ nombre: "Ana" }] },
    capitulos: [{ titulo: "Uno", texto: "La farera guardaba un secreto. ".repeat(50) }],
    ...(conCaratula ? { caratulaDataUrl: "data:image/png;base64," + "QUJD".repeat(5000) } : {}),
  };
}

test("V528 versión y textoSnapshot reutiliza el JSON sin reserializar", () => {
  assert.equal(BACKUP_VERSION, "V534");
  const payload = { libros: [libroFixture("a", "El faro", true)], activo: "a" };
  const payloadJson = JSON.stringify(payload);
  const snap = makeSnapshot("Copia manual", JSON.parse(payloadJson), { payloadJson });
  assert.equal(snap.bytes, payloadJson.length);
  snap.crc32 = null;
  const texto = textoSnapshot(snap, payloadJson);
  const leido = JSON.parse(texto);
  assert.equal(leido.payload.libros[0].titulo, "El faro");
  assert.equal(leido.payload.libros[0].caratulaDataUrl, payload.libros[0].caratulaDataUrl);
  assert.equal(validateSnapshot(leido).ok, true);
});

test("V528 timeout por destino: resuelve, tarda y falla sin fingir", async () => {
  const ok = await conTimeoutCopia(Promise.resolve({ ok: true }), 1000);
  assert.deepEqual(ok, { ok: true, valor: { ok: true } });
  const lento = await conTimeoutCopia(
    new Promise((r) => setTimeout(() => r({ ok: true }), 200)), 20);
  assert.equal(lento.ok, false);
  assert.equal(lento.timeout, true);
  assert.match(lento.motivo, /puede seguir en segundo plano, no lo doy por guardado/);
  const fallo = await conTimeoutCopia(Promise.reject(new Error("sin permiso")), 1000);
  assert.equal(fallo.ok, false);
  assert.match(String(fallo.error.message), /sin permiso/);
  const informe = informeDestinosCopia([
    { etiqueta: "Disco (NOVELAIA)", ok: "sin-cambios" },
    { etiqueta: "Segunda carpeta", ok: "timeout", motivo: lento.motivo },
  ]);
  assert.match(informe, /✓ Disco \(NOVELAIA\) \(ya estaba al día, sin cambios\)/);
  assert.match(informe, /✗ Segunda carpeta: tardó más de/); // V529: timeout = ✗ honesto, sin ⏳ colgando
});

test("V528 error en claro: paso, detalle y qué quedó guardado", () => {
  const msg = mensajeErrorCopia("comprimiendo la copia", new Error("sin memoria"),
    "La copia completa sí quedó guardada en los tres sitios.");
  assert.match(msg, /⚠ Falló comprimiendo la copia: sin memoria\./);
  assert.match(msg, /sí quedó guardada en los tres sitios/);
});

test("V528 correo sin carátulas: fuera caratulaDataUrl, texto intacto, original intacto", () => {
  const payload = {
    libros: [libroFixture("a", "El faro", true), libroFixture("b", "La bahía", false)],
    activo: "a",
  };
  const res = payloadCopiaCorreo(payload);
  assert.equal(res.caratulasQuitadas, 1);
  assert.ok(res.bytesCaratulas > 10000);
  assert.equal(res.payload.sinCaratulas, true);
  assert.ok(!("caratulaDataUrl" in res.payload.libros[0]));
  assert.equal(res.payload.libros[0].capitulos[0].texto, payload.libros[0].capitulos[0].texto);
  assert.equal(res.payload.libros[0].bible.sinopsis, "Sinopsis de El faro");
  // El payload completo (carpeta local/nubes/historial) no se toca.
  assert.ok(payload.libros[0].caratulaDataUrl.startsWith("data:image/png"));
  assert.equal(libroSinCaratula(payload.libros[0]).titulo, "El faro");
  // El correo lo dice y avisa fuerte si supera los 25 MB de Gmail.
  const correo = construirCorreoCopia({
    destinatario: "irisalcazarescritora@gmail.com", archivo: "copia.zip",
    libros: 2, palabras: 1000, bytes: 1024, bytesOriginal: 2048, sinCaratulas: true,
  });
  assert.match(correo.cuerpo, /Copia sin carátulas: las carátulas quedan en tu carpeta local y en OneDrive\/Drive/);
  assert.match(correo.cuerpo, /las carátulas que ya tengas en la app se conservan/);
  const grande = construirCorreoCopia({ archivo: "copia.zip", bytes: 26 * 1024 * 1024, sinCaratulas: true });
  assert.match(grande.avisoTamano, /supera los 25 MB/);
  assert.match(grande.avisoTamano, /no intentes adjuntarla/);
  assert.match(grande.avisoTamano, /La descarga sí quedó hecha/);
});

test("V528 restaurar sin carátulas conserva las actuales por id", () => {
  const entrantes = [libroFixture("a", "El faro", false), libroFixture("nuevo", "Nuevo", false),
    libroFixture("c", "Con carátula nueva", true)];
  const actuales = [libroFixture("a", "El faro", true),
    { ...libroFixture("c", "Con carátula nueva", true), caratulaDataUrl: "data:image/png;base64,VIEJA" }];
  const res = conservarCaratulasAlRestaurar(entrantes, actuales);
  assert.equal(res.conservadas, 1);
  assert.equal(res.libros[0].caratulaDataUrl, actuales[0].caratulaDataUrl);
  assert.deepEqual(res.sinCaratula, ["Nuevo"]);
  // Si la copia trae carátula, manda la de la copia.
  assert.equal(res.libros[2].caratulaDataUrl, entrantes[2].caratulaDataUrl);
  // Sin mutar los entrantes.
  assert.ok(!("caratulaDataUrl" in entrantes[0]));
  const informe = informeCaratulasRestauradas(res, true);
  assert.match(informe, /conservadas 1 carátula\(s\) de tu biblioteca actual/);
  assert.match(informe, /1 libro\(s\) entraron sin carátula \(Nuevo\)/);
  assert.equal(informeCaratulasRestauradas({ conservadas: 0, sinCaratula: [] }, false), "");
});

test("V528 zip de correo restaurable con fixture grande sintético", async () => {
  // ~6 MB de texto repetido + carátulas sintéticas que NO deben ir.
  const libros = Array.from({ length: 12 }, (_, i) => ({
    ...libroFixture("libro-" + i, "Libro " + i, true),
    capitulos: [{ titulo: "Uno", texto: ("Capítulo del libro " + i + ". La farera guardaba un secreto. ").repeat(12000) }],
  }));
  const payloadCompleto = { libros, activo: "libro-0" };
  const sinCar = payloadCopiaCorreo(payloadCompleto);
  assert.equal(sinCar.caratulasQuitadas, 12);
  const payloadJson = JSON.stringify(sinCar.payload);
  const snap = makeSnapshot("Copia para enviar por correo (sin carátulas)",
    sinCar.payload, { payloadJson });
  snap.sinCaratulas = true;
  const contenido = textoSnapshot(snap, payloadJson);
  assert.ok(!contenido.includes("caratulaDataUrl"), "ninguna carátula en el archivo de correo");
  assert.ok(contenido.length > 5 * 1024 * 1024, "fixture grande de verdad");
  const zip = await comprimirCopiaZip("iris-alcazar-copia-" + snap.id + ".json", contenido);
  assert.equal(zip.ok, true);
  assert.ok(zip.bytesZip < zip.bytesOriginal);
  const dentro = await leerCopiaZip(zip.datos);
  assert.equal(dentro.texto, contenido);
  const restaurado = JSON.parse(dentro.texto);
  assert.equal(restaurado.sinCaratulas, true);
  assert.equal(validateSnapshot(restaurado).ok, true);
  // Y al restaurar sobre la misma biblioteca, carátulas conservadas.
  const res = conservarCaratulasAlRestaurar(restaurado.payload.libros, libros);
  assert.equal(res.conservadas, 12);
  assert.equal(res.sinCaratula.length, 0);
});

test("V528 casilla de confirmación: válido, guardar, editar desmarca", () => {
  assert.equal(esCorreoCopiaValido("irisalcazarescritora@gmail.com"), true);
  assert.equal(esCorreoCopiaValido("no-es-correo"), false);
  assert.equal(esCorreoCopiaValido("a@b"), false);
  assert.equal(esCorreoCopiaValido(""), false);
  const guardado = estadoConfirmacionCorreo(
    "irisalcazarescritora@gmail.com", "irisalcazarescritora@gmail.com");
  assert.equal(guardado.confirmado, true);
  assert.equal(guardado.texto, "✓ Guardado en memoria: irisalcazarescritora@gmail.com");
  // Editar tras confirmar: desmarcado y el anterior no se pisa.
  const editado = estadoConfirmacionCorreo(
    "otro@gmail.com", "irisalcazarescritora@gmail.com");
  assert.equal(editado.confirmado, false);
  assert.match(editado.texto, /Sin confirmar: marca la casilla para guardarlo en memoria/);
  assert.match(editado.texto, /Confirmado anterior: irisalcazarescritora@gmail\.com/);
  const invalido = estadoConfirmacionCorreo("mal@", "irisalcazarescritora@gmail.com");
  assert.equal(invalido.confirmado, false);
  assert.match(invalido.texto, /no parece válido/);
});

test("V528 navegador: reacción inmediata, progreso, catch y dos pasos", () => {
  // Etiquetas de trabajo y estado pintado antes del trabajo pesado.
  assert.match(glue, /"⏳ Haciendo copia…"/);
  assert.match(glue, /"⏳ Exportando…"/);
  assert.match(glue, /"⏳ Preparando la copia para el correo…"/);
  assert.match(glue, /"⏳ Comprimiendo…"/);
  assert.match(glue, /niaPintarEstadoCopia\("⏳ Preparando la copia completa, con carátulas…/);
  assert.match(glue, /await niaCederFrame\(\);/);
  assert.match(glue, /requestAnimationFrame/);
  // Botones restaurados siempre.
  assert.match(glue, /finally \{\s*\n\s*niaCopiaTresEnCurso = false;\s*\n\s*if \(restaurarBotones\) restaurarBotones\(\);/);
  // Ningún clic sin catch que pinte el error.
  assert.match(glue, /\.catch\(function \(e\) \{ niaPintarErrorCopia\("haciendo la copia", e\); \}\)/);
  assert.match(glue, /\.catch\(function \(e\) \{ niaPintarErrorCopia\("preparando la copia para el correo", e\); \}\)/);
  // Timeout por destino y sin reescribir destinos al día.
  assert.match(glue, /conTimeoutCopia\(/);
  assert.match(glue, /niaDiscoGuardar\(\{ forzar: false \}\)/);
  assert.match(glue, /niaDriveCopiar\(\{ forzar: false, interactivo: false \}\)/);
  assert.match(glue, /sinCambios \? "sin-cambios" : true/);
  // Correo en dos pasos: enlace real a Gmail y botón Compartir;
  // nada de window.open tras esperas en el flujo de correo.
  assert.ok(!glue.includes("window.open(correo.gmailUrl"), "sin window.open de Gmail tras awaits");
  assert.match(glue, /id=\\"lnkNiaAbrirGmail\\" target=\\"_blank\\" rel=\\"noopener\\"/);
  assert.match(glue, /Abrir Gmail con destinatario y asunto puestos/);
  assert.match(glue, /lnkGmail\.href = correo\.gmailUrl/);
  assert.match(glue, /btnNiaCompartirCopia/);
  assert.match(glue, /navigator\.share\(\{ files: \[listo\.file\]/);
  assert.match(html, /id="niaCorreoAcciones"/);
  assert.match(html, /dos pasos/);
  assert.match(html, /sin carátulas/);
  // La copia local/destinos sigue completa y la de correo sin carátulas.
  assert.match(glue, /payloadCopiaCorreo\(r\.snap\.payload\)/);
  assert.match(glue, /snapCorreo\.sinCaratulas = true/);
  assert.match(glue, /conservarCaratulasAlRestaurar\(entrantes, DB_BOOKS\.libros\)/);
  // Casilla de confirmación visible y puerta de envío.
  assert.match(html, /id="chkNiaCorreoConfirmado"/);
  assert.match(html, /Confirmo este correo, guárdalo en memoria/);
  assert.match(html, /id="niaCorreoConfirmadoEstado"/);
  assert.match(glue, /NIA_CORREO_CONFIRMADO_KEY/);
  assert.match(glue, /localStorage\.setItem\(NIA_CORREO_CONFIRMADO_KEY, campo\)/);
  assert.match(glue, /localStorage\.removeItem\(NIA_CORREO_CONFIRMADO_KEY\)/);
  assert.match(glue, /Marca primero la casilla de confirmación para guardar el correo en memoria/);
  assert.match(glue, /chk\.focus\(\)/);
  assert.match(glue, /inpCorreo\.addEventListener\("input"/);
});
