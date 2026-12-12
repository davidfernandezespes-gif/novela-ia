// V529 — Dos funciones internas con el mismo nombre se pisaban al
// comprimir (David, 2026-12-12 09:48, captura de V528 en su PC):
// «⚠ Falló preparando la copia de correo sin carátulas: Cannot read
// properties of undefined (reading '132')». En el index.html
// construido había DOS `function crc32Bytes`: la de src/backup.js
// (tabla en crc32Bytes._t) y la del MiniZip EPUB del script
// principal (usa _CRC32_TABLE). Por hoisting ganaba la segunda,
// crc32BytesAsync llamaba a esa (que no crea _t), la tabla quedaba
// undefined y table[132] explotaba. Los tests importan src/ por
// módulos y no veían el duplicado del bundle.
//
// Guardia permanente: este test (y el paso equivalente en
// build.mjs) falla si el index.html construido declara dos veces la
// misma declaración top-level, y prueba el camino real de la copia
// de correo ejecutando el bloque de backup TAL COMO va en el
// bundle, junto al MiniZip del script principal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { esperarDestinoLibreCopia, informeDestinosCopia } from "../src/backup.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const glue = readFileSync(new URL("../src/glue.js", import.meta.url), "utf-8");
const build = readFileSync(new URL("../build.mjs", import.meta.url), "utf-8");

// Misma regla que build.mjs: lo top-level del bundle va a columna 0
// y todos los <script> clásicos comparten ámbito global.
function duplicadosTopLevel(htmlTexto) {
  const scripts = [...htmlTexto.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const vistos = new Map();
  const duplicados = [];
  const patron = /^(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
  for (const script of scripts) {
    for (const m of script.matchAll(patron)) {
      const nombre = m[1];
      const linea = script.slice(0, m.index).split("\n").length;
      if (vistos.has(nombre)) duplicados.push(nombre + " (líneas de script " + vistos.get(nombre) + " y " + linea + ")");
      else vistos.set(nombre, linea);
    }
  }
  return duplicados;
}

test("V529 guardia: reproduce el caso crc32Bytes duplicada y lo detecta", () => {
  const bundleRoto = "<script>\n" +
    "function crc32Bytes(bytes) { const t = crc32Bytes._t; return t[132]; }\n" +
    "async function crc32BytesAsync(bytes) { crc32Bytes(new Uint8Array(0)); return crc32Bytes._t[132]; }\n" +
    "const _CRC32_TABLE = new Uint32Array(256);\n" +
    "function crc32Bytes(u8) { return _CRC32_TABLE[u8[0]]; }\n" +
    "const TABLA = 1;\nconst TABLA = 2;\n</script>";
  const dups = duplicadosTopLevel(bundleRoto);
  assert.ok(dups.some((d) => d.startsWith("crc32Bytes ")), "detecta crc32Bytes duplicada: " + dups.join(", "));
  assert.ok(dups.some((d) => d.startsWith("TABLA ")), "detecta const duplicada: " + dups.join(", "));
});

test("V529 bundle real: ninguna declaración top-level duplicada", () => {
  assert.deepEqual(duplicadosTopLevel(html), []);
  // La CRC de copia tiene nombre único y tabla propia; la del
  // MiniZip sigue siendo la única crc32Bytes.
  assert.equal((html.match(/^function crc32Bytes\(/gm) || []).length, 1);
  assert.match(html, /^function crc32BytesCopia\(bytes\)/m);
  assert.match(html, /^async function crc32BytesCopiaAsync\(bytes\)/m);
  assert.match(html, /^const TABLA_CRC32_COPIA = /m);
  assert.doesNotMatch(html, /crc32Bytes\._t\s*(\|\||=)/); // solo queda citado en el comentario V529
  // La guardia también vive en el build: si vuelve un duplicado,
  // `node build.mjs` falla antes de subir nada.
  assert.match(build, /duplicadosTopLevel/);
  assert.match(build, /Declaraciones top-level duplicadas en el bundle/);
});

test("V529 correo en contexto bundle: sin carátulas -> zip -> leer -> restaurar conservando carátulas", async () => {
  // Bloque de backup tal como va inyectado en el bundle…
  const ini = html.indexOf("// src/backup.js — V534");
  const fin = html.indexOf("// src/drive.js — V534");
  assert.ok(ini >= 0 && fin > ini, "bloque backup localizable en el bundle");
  const bloqueBackup = html.slice(ini, fin);
  // …más el MiniZip del script principal (la otra crc32Bytes y su
  // tabla), en el mismo ámbito y orden que en el navegador: si los
  // nombres volvieran a colisionar, esto explotaría igual que en el
  // PC de David.
  const iniMini = html.indexOf("const _CRC32_TABLE = ");
  const finMini = html.indexOf("function buildZipBlob(");
  assert.ok(iniMini > fin && finMini > iniMini, "MiniZip localizable tras el bloque backup");
  const bloqueMiniZip = html.slice(iniMini, finMini);

  const ctx = vm.createContext({
    console, TextEncoder, TextDecoder, CompressionStream, DecompressionStream,
    ReadableStream, Response, setTimeout, clearTimeout,
  });
  vm.runInContext(bloqueBackup + "\n" + bloqueMiniZip, ctx);

  // Fixture sintético grande (nunca libros reales de David).
  const libro = (id, titulo) => ({
    id, titulo, numCaps: 30,
    bible: { sinopsis: "Sinopsis de " + titulo, personajes: [{ nombre: "Ana" }] },
    capitulos: Array.from({ length: 30 }, (_, i) => ({
      titulo: "Capítulo " + (i + 1),
      texto: ("La farera guardaba un secreto en la bahía. ".repeat(300)),
    })),
    caratulaDataUrl: "data:image/png;base64," + "QUJD".repeat(20000),
  });
  ctx.__payload = {
    libros: [libro("a", "El faro"), libro("b", "La bahía"), libro("c", "El puerto")],
    activo: "a",
  };
  const res = await vm.runInContext(`(async () => {
    const sinCar = payloadCopiaCorreo(__payload);
    const payloadJson = JSON.stringify(sinCar.payload);
    const snap = makeSnapshot("Copia para enviar por correo (sin carátulas)",
      sinCar.payload, { payloadJson, crc32: crc32Text(payloadJson) });
    snap.sinCaratulas = true;
    const contenido = textoSnapshot(snap, payloadJson);
    const zip = await comprimirCopiaZip("iris-alcazar-copia-" + snap.id + ".json", contenido);
    if (!zip.ok) throw new Error("comprimir falló: " + zip.motivo);
    const dentro = await leerCopiaZip(zip.datos);
    const leido = JSON.parse(dentro.texto);
    // Restaurar conservando las carátulas que ya hubiera en la app.
    const restaurado = conservarCaratulasAlRestaurar(leido.payload.libros, __payload.libros);
    return {
      quitadas: sinCar.caratulasQuitadas,
      bytesOriginal: zip.bytesOriginal, bytesZip: zip.bytesZip,
      crcZip: zip.crc32,
      crcEsperado: crc32BytesCopia(new TextEncoder().encode(contenido)),
      crcMiniZip: crc32Bytes(new TextEncoder().encode(contenido)),
      sinCaratulasEnZip: !dentro.texto.includes("caratulaDataUrl"),
      marcadoSinCaratulas: leido.sinCaratulas === true && leido.payload.sinCaratulas === true,
      libros: leido.payload.libros.length,
      textoIntacto: leido.payload.libros[0].capitulos[29].texto ===
        __payload.libros[0].capitulos[29].texto,
      conservadas: restaurado.conservadas,
      caratulaRestaurada: restaurado.libros[0].caratulaDataUrl ===
        __payload.libros[0].caratulaDataUrl,
    };
  })()`, ctx);

  assert.equal(res.quitadas, 3);
  assert.ok(res.bytesOriginal > 500000, "fixture grande: " + res.bytesOriginal);
  assert.ok(res.bytesZip < res.bytesOriginal, "comprime");
  assert.equal(res.crcZip, res.crcEsperado);
  assert.equal(res.crcZip, res.crcMiniZip, "ambas CRC calculan lo mismo sin pisarse");
  assert.equal(res.sinCaratulasEnZip, true);
  assert.equal(res.marcadoSinCaratulas, true);
  assert.equal(res.libros, 3);
  assert.equal(res.textoIntacto, true);
  assert.equal(res.conservadas, 3);
  assert.equal(res.caratulaRestaurada, true);
});

test("V529 destino en curso: espera, reintenta y guarda; si vence, ✗ en claro", async () => {
  // Guardado de cada minuto en curso dos sondeos y luego libre.
  let intentos = 0;
  const avisos = [];
  const ok = await esperarDestinoLibreCopia(
    async () => (++intentos < 3 ? { ok: false, motivo: "en-curso" } : { ok: true, sinCambios: true }),
    { timeoutMs: 5000, intervaloMs: 1, alEsperar: (n) => avisos.push(n) });
  assert.equal(ok.timeoutEspera, false);
  assert.equal(ok.resultado.ok, true);
  assert.equal(ok.esperas, 2);
  assert.deepEqual(avisos, [1, 2]);

  // Nunca se libera: vence la espera y el informe final es ✗ con el
  // motivo, sin ⏳ colgando ni éxito fingido.
  let reloj = 0;
  const vencido = await esperarDestinoLibreCopia(
    async () => ({ ok: false, motivo: "en-curso" }),
    { timeoutMs: 90, intervaloMs: 30, ahora: () => reloj, dormir: async (ms) => { reloj += ms; } });
  assert.equal(vencido.timeoutEspera, true);
  const informe = informeDestinosCopia([
    { etiqueta: "Disco (Iris Alcázar)", ok: "en-curso",
      motivo: "seguía habiendo un guardado en curso tras esperar 90 s; no lo doy por guardado en este intento (el guardado de cada minuto lo recogerá)" },
    { etiqueta: "Segunda carpeta", ok: "timeout", motivo: "tardó más de 180 s; puede seguir en segundo plano, no lo doy por guardado" },
  ]);
  assert.match(informe, /✗ Disco \(Iris Alcázar\): seguía habiendo un guardado en curso tras esperar 90 s/);
  assert.match(informe, /✗ Segunda carpeta: tardó más de 180 s/);
  assert.doesNotMatch(informe, /⏳/);

  // El glue pinta la espera y usa el helper en disco y nubes.
  assert.match(glue, /niaGuardarEsperandoLibre\(porId\.principal\.etiqueta/);
  assert.match(glue, /niaGuardarEsperandoLibre\(destino\.etiqueta, nube\.copiar, paso\)/);
  assert.match(glue, /⏳ esperando a que termine el guardado en curso en /);
});
