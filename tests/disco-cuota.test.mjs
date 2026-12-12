// V510 — Urgente: pérdida de datos por cuota del navegador.
// David: «cada minuto se haga una copia de seguridad de todos los libros
// empezados, terminados, a medias, todo en Drive» y a la vez en el disco.
// Causa raíz: libros + 10 copias completas en localStorage (~5 MB);
// Guardar fallaba a medias y decía «✓», y al reabrir el disco pisaba la
// memoria con lo viejo. Aquí se simula cuota llena y reapertura.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  esErrorCuota, formatearBytes, usoNavegadorDesdeEntradas, pesoCaratulas,
  resumenUsoTexto, quotaErrorMessage, guardarConPodaYReintento,
  maxCopiasNavegador, reducirDimensionesImagen, caratulaNecesitaCompresion,
  debeGuardarEnDisco, DISCO_INTERVAL_MS, contenidoLibros, tieneMasContenido,
  elegirLibroMasNuevo, fusionarLibros,
} from "../src/storage.js";
import { construirPayloadDrive } from "../src/drive.js";
import { pruneSnapshots, BACKUP_MAX } from "../src/backup.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const glue = readFileSync(new URL("../src/glue.js", import.meta.url), "utf-8");

function libro(id, titulo, palabras, actualizado, caratula) {
  return {
    id, titulo, actualizado,
    caratulaDataUrl: caratula || "",
    capitulos: [{ titulo: "Cap 1", texto: Array(palabras).fill("palabra").join(" ") }],
  };
}

test("V510 uso: categorías y carátulas repetidas en copias", () => {
  const uso = usoNavegadorDesdeEntradas([
    { key: "nIA_studio_v5:b:a", value: "x".repeat(1000) },
    { key: "nia_backups_v499", value: "x".repeat(5000) },
    { key: "nIA_studio_v5:cola", value: "x".repeat(100) },
    { key: "nIA_studio_v5:ai", value: "x".repeat(50) },
    { key: "otra", value: "x".repeat(10) },
  ]);
  assert.ok(uso.copias > uso.libros && uso.total > 6000);
  const libros = [libro("a", "A", 10, 1, "data:image/jpeg;base64," + "A".repeat(1000))];
  const copias = [{ payload: { libros } }, { payload: { libros } }];
  const peso = pesoCaratulas(libros, copias);
  assert.equal(peso.cuantas, 3);
  assert.match(resumenUsoTexto(uso, peso), /Uso del navegador: .*libros .*copias .*carátulas/);
  assert.equal(formatearBytes(1536), "1,5 KB");
});

test("V510 cuota: con disco no alarma; sin disco dice uso y qué hacer", () => {
  const e = { name: "QuotaExceededError", message: "quota exceeded" };
  assert.equal(esErrorCuota(e), true);
  const uso = usoNavegadorDesdeEntradas([{ key: "nia_backups_v499", value: "x".repeat(4000) }]);
  const tranquilo = quotaErrorMessage(e, "guardar la copia", { uso, discoOk: true });
  assert.match(tranquilo, /guardado en el disco: no tienes que hacer nada/);
  const serio = quotaErrorMessage(e, "guardar la copia", { uso, discoOk: false });
  assert.match(serio, /Sin espacio en el navegador/);
  assert.match(serio, /Uso del navegador/);
  assert.match(serio, /NOVELAIA|Drive/);
});

test("V510 poda y reintento: cuota llena -> poda -> guarda", () => {
  let intentos = 0, podado = false;
  const res = guardarConPodaYReintento(
    () => { intentos++; if (!podado) throw { name: "QuotaExceededError" }; },
    () => { podado = true; }
  );
  assert.deepEqual(res, { ok: true, podado: true });
  assert.equal(intentos, 2);
  const res2 = guardarConPodaYReintento(
    () => { throw { name: "QuotaExceededError" }; }, () => {});
  assert.equal(res2.ok, false);
  assert.equal(maxCopiasNavegador(true), 1);
  assert.equal(maxCopiasNavegador(false), 3);
  assert.ok(BACKUP_MAX >= 10, "el historial sigue siendo 10 (IndexedDB/disco)");
});

test("V510 carátulas: reducción sin deformar y umbral", () => {
  assert.deepEqual(reducirDimensionesImagen(2400, 1600, 800), { ancho: 800, alto: 533, escala: 1 / 3 });
  assert.equal(reducirDimensionesImagen(400, 300, 800).ancho, 400, "no amplía");
  assert.equal(caratulaNecesitaCompresion("x".repeat(200000)), true);
  assert.equal(caratulaNecesitaCompresion("x".repeat(1000)), false);
});

test("V510 disco: cada minuto y solo si cambió", () => {
  assert.equal(DISCO_INTERVAL_MS, 60000);
  assert.equal(debeGuardarEnDisco("abc", "abc", false), false);
  assert.equal(debeGuardarEnDisco("def", "abc", false), true);
  assert.equal(debeGuardarEnDisco("abc", "abc", true), true);
});

test("V510 fusión: nunca lo viejo pisa lo nuevo ni se pierde ningún libro", () => {
  const viejo = libro("a", "A", 100, 1000);
  const nuevo = libro("a", "A", 500, 2000);
  const soloMemoria = libro("b", "B a medias", 50, 3000);
  const soloDisco = libro("c", "C terminado", 900, 500);
  assert.equal(elegirLibroMasNuevo(nuevo, viejo), nuevo);
  assert.equal(elegirLibroMasNuevo(viejo, nuevo), nuevo);
  const f = fusionarLibros([nuevo, soloMemoria], [viejo, soloDisco]);
  assert.equal(f.libros.length, 3);
  assert.equal(contenidoLibros(f.libros).palabras, 500 + 50 + 900);
  assert.ok(f.deMemoria.includes("a") && f.deMemoria.includes("b"));
  assert.equal(tieneMasContenido([nuevo, soloMemoria], [viejo]), true);
  assert.equal(tieneMasContenido([viejo], [nuevo]), false);
});

test("V510 simulación: cuota llena + reapertura sin perder datos", () => {
  // localStorage falso con cuota de 60 KB (como el navegador lleno).
  const CUOTA = 60 * 1024;
  const ls = new Map();
  const lsSet = (k, v) => {
    let total = k.length + v.length;
    for (const [kk, vv] of ls) if (kk !== k) total += kk.length + vv.length;
    if (total > CUOTA) throw { name: "QuotaExceededError", message: "quota exceeded" };
    ls.set(k, v);
  };
  const caratula = "data:image/jpeg;base64," + "A".repeat(30000);
  const libros = [
    libro("a", "Empezado", 400, 2000, caratula),
    libro("b", "A medias", 800, 2000, caratula),
    libro("c", "Terminado", 1200, 2000, ""),
  ];
  // 10 copias completas en el navegador: esto llenaba la cuota.
  const copias = Array.from({ length: 10 }, (_, i) => ({
    id: "nia-" + i, fecha: "2026-12-11T17:0" + i + ":00.000Z",
    payload: { libros, activo: "a" },
  }));
  assert.throws(() => lsSet("nia_backups_v499", JSON.stringify(copias)),
    (e) => esErrorCuota(e), "10 copias completas no caben: esa era la causa");
  // Con poda a la última, la caché vuelve a caber o se vacía sin romper.
  const historial = pruneSnapshots(copias, BACKUP_MAX).keep;
  let max = maxCopiasNavegador(true);
  const res = guardarConPodaYReintento(
    () => lsSet("nia_backups_v499", JSON.stringify(max > 0 ? historial.slice(-max) : [])),
    () => { max = 0; }
  );
  assert.equal(res.ok, true);
  // El guardado de verdad (disco/Drive) no depende de esa cuota:
  const payload = construirPayloadDrive({
    libros, activo: "a",
    colaJobs: [{ label: "Redactar", bookId: "b", btnId: "btnAutoWriteBook" }],
    config: { localModel: "gemma", apiKey: "SECRETO" },
  });
  assert.equal(payload.libros.length, 3, "todos: empezados, a medias y terminados");
  assert.ok(!JSON.stringify(payload).includes("SECRETO"), "sin claves");
  const disco = new Map([["payload", JSON.parse(JSON.stringify(payload))]]);
  // Reapertura: el navegador solo tiene un libro viejo y parcial.
  const cargadoNavegador = [libro("a", "Empezado", 100, 1000)];
  const fusion = fusionarLibros(cargadoNavegador, disco.get("payload").libros);
  assert.equal(fusion.libros.length, 3, "al reabrir están los 3 libros");
  assert.equal(contenidoLibros(fusion.libros).palabras, 400 + 800 + 1200,
    "y con todo su texto, no la mitad");
});

test("V510 cableado: disco+Drive cada minuto, Guardar honesto, rescate", () => {
  assert.match(html, /V510/);
  assert.match(html, /async function niaDiscoGuardar\(opts\)/);
  assert.match(html, /setInterval\(function \(\) \{\s*try \{ niaDiscoGuardar\(\{\}\); \}/);
  assert.match(html, /niaOneDriveCopiar\(\{\}\); \} catch \(e\) \{\}\s*\}, DISCO_INTERVAL_MS\)/); // V517: disco+OneDrive+Drive
  assert.match(html, /_estado\.json/);
  assert.match(html, /id="niaDiscoStatus"/);
  assert.match(html, /id="niaDiscoSideStatus"/);
  assert.match(html, /id="niaUsoNavegador"/);
  assert.match(html, /NO GUARDADO en disco, OneDrive ni Drive/);
  assert.match(html, /fusionarLibros\(enMemoria, libros\)/);
  assert.match(html, /archivosDanados/);
  assert.match(glue, /niaBackupsMigrarIdb/);
  assert.match(glue, /decisionRescateHistorial/); // V532: rescate con botón, no solo aviso
  assert.match(glue, /maxCopiasNavegador\(niaDiscoOk\(\)\)/);
  assert.ok(!glue.includes('showBannerError(quotaErrorMessage(e, "guardar la copia de seguridad"))'),
    "la caché ya no alarma con el mensaje genérico");
});
