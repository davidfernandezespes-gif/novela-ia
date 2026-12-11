// tests/humanizador.test.mjs — V500
// Tests mínimos, sin dependencias: node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  computeIaScore, repeatUntilZero, totalMarkers, qualifiedInfo,
  markerBreakdown, formatIa, rescuePass,
} from "../src/humanizador.js";
import { makeSnapshot, validateSnapshot, pruneSnapshots, crc32Text, arranqueSospechoso } from "../src/backup.js";
import { quotaErrorMessage, trySaveWithFallback } from "../src/storage.js";

// Texto del ejemplo del Humanizador: cargado de marcadores.
const TEXTO_SUCIO =
  "En ese momento, Marta sintió que el mundo se detenía a su alrededor. " +
  "La carta parecía haber sido escrita hacía siglos y parecía pesar una tonelada entre sus manos. " +
  "Finalmente, respiró hondo y la abrió lentamente. " +
  "El sobre parecía un tesoro y ella lo sostenía como si fuera un escudo de acero. " +
  "Estaba a punto de llorar, probablemente de puro alivio, y simplemente se quedó allí, inmóvil, " +
  "mirando la firma como si estuviera muy lejos. Todo había cambiado ligeramente, pero el silencio parecía eterno.";

const TEXTO_LIMPIO =
  "Marta abrió la carta con las manos temblorosas. El papel olía a café recalentado y a lluvia. " +
  "Leyó la primera línea dos veces. Después dobló la hoja, la guardó en el bolsillo y salió al pasillo " +
  "sin decir nada. En la cocina, Hilario contaba monedas sobre la mesa y no levantó la vista.";

test("puntuación baja tras humanizar un texto con muchos marcadores", () => {
  const antes = computeIaScore(TEXTO_SUCIO);
  assert.equal(antes.scorable, true);
  assert.ok(antes.ia > 10, "antes debería sonar a IA, fue " + antes.ia + "%");
  const res = repeatUntilZero(TEXTO_SUCIO);
  assert.equal(res.markers, 0, "marcadores tras repetir hasta 0: " + JSON.stringify(markerBreakdown(res.text)));
  assert.equal(res.after.ia, 2, "después debe quedar en el suelo 2%, fue " + res.after.ia + "%");
  assert.ok(res.passes >= 1 && res.passes <= 10, "pasadas: " + res.passes);
  assert.ok(res.log.length > 0 && res.log[0].pasada === 1);
});

test("suelo del 2%: nunca se promete 0% ni 1%", () => {
  assert.equal(computeIaScore(TEXTO_LIMPIO).ia, 2);
  assert.equal(formatIa(2), "2%*"); // 1-20% lleva asterisco (falsos positivos)
  const res = repeatUntilZero(TEXTO_LIMPIO);
  assert.equal(res.after.ia, 2);
  assert.ok(res.after.ia >= 2);
});

test("solo puntúan las frases en prosa de >=10 palabras", () => {
  const soloCortas = "Sí. No. Vale. Vete ya. No puedo. Lo haré.";
  const r = computeIaScore(soloCortas);
  assert.equal(r.scorable, false, "sin frases largas no hay base para puntuar");
  const info = qualifiedInfo(TEXTO_SUCIO);
  assert.ok(info.qualifiedWords > 0 && info.qualifiedWords < info.totalWords + 1);
  assert.equal(info.qualifiedCount, info.sentences.filter((s) => s.qualified).length);
  // Una frase corta con marcadores no entra en el texto calificado.
  const mixto = "Vale. " + TEXTO_LIMPIO;
  assert.ok(qualifiedInfo(mixto).qualifiedWords >= qualifiedInfo(TEXTO_LIMPIO).qualifiedWords);
});

test("«parecía eterno» se elimina (parecía + adjetivo)", () => {
  const res = repeatUntilZero("El silencio parecía eterno y la noche parecía infinita para todos los que esperaban en el pasillo sin decir nada.");
  assert.equal(totalMarkers(res.text), 0);
  assert.ok(!/parecí/i.test(res.text), "queda parecía: " + res.text);
  assert.ok(/era eterno|resultaba eterno/i.test(res.text), res.text);
});

test("no se inventan marcadores: un texto limpio queda limpio", () => {
  const res = repeatUntilZero(TEXTO_LIMPIO);
  assert.equal(res.markers, 0);
  assert.ok(res.text.length > 100);
});

// ---- V500: símiles en predicado ("era como un faro") ----

const TEXTO_FARO =
  "Toñi era como un faro en medio de la residencia y su voz era como una campana que sonaba cada mañana en el pasillo largo y silencioso del edificio. " +
  "Luz Divina era como una sombra amable que aparecía siempre detrás de la puerta cuando alguien necesitaba ayuda con las pastillas de la tarde.";

test("V500 símil predicativo: «era como un faro» baja a IA 2%", () => {
  const antes = computeIaScore(TEXTO_FARO);
  assert.equal(antes.ia, 11, "antes debería ser 11%, fue " + antes.ia + "%");
  const res = repeatUntilZero(TEXTO_FARO);
  assert.equal(res.markers, 0, "marcadores tras humanizar: " + JSON.stringify(markerBreakdown(res.text)));
  assert.equal(res.after.ia, 2, "después debe quedar en el suelo 2%, fue " + res.after.ia + "%");
  assert.ok(/faro/i.test(res.text) && /campana/i.test(res.text) && /sombra/i.test(res.text), "se perdió el símil: " + res.text);
  assert.ok(/Toñi/.test(res.text) && /Luz Divina/.test(res.text), "se perdió un nombre: " + res.text);
  assert.ok(/era igual que un faro/i.test(res.text), "el predicado debe ser «era igual que un faro»: " + res.text);
});

const TEXTO_COMO_SI =
  "Toñi caminaba por el pasillo como si fuera la dueña de la residencia y miraba las puertas como si fueran ventanas abiertas al jardín. " +
  "Hablaba como si estuviera en una reunión importante y sonreía como si nada malo pudiera pasarle nunca en aquel lugar tan tranquilo.";

test("V500 «muchos como si»: IA 2% en 4 pasadas internas o menos", () => {
  const res = repeatUntilZero(TEXTO_COMO_SI);
  assert.equal(res.markers, 0);
  assert.equal(res.after.ia, 2, "después debe ser 2%, fue " + res.after.ia + "%");
  assert.ok(res.passes <= 4, "pasadas: " + res.passes + " (antes eran 4 con 2 pasadas a 0 cambios)");
  const ceros = res.log.filter((l) => l.cambios === 0);
  assert.equal(ceros.length, 0, "no debe haber pasadas a 0 cambios: " + JSON.stringify(res.log));
});

test("V500 rescate: convierte «como un» predicativo directamente", () => {
  const r = rescuePass("Toñi era como un faro en medio de la residencia y su voz era como una campana que sonaba cada mañana en el pasillo.");
  assert.equal(totalMarkers(r.text), 0, r.text);
  assert.ok(r.changes >= 2);
  // Un chiste protegido no se toca ni en el rescate.
  const prot = rescuePass("El trofeo de guerra era como un santo grial para todos los que esperaban en el pasillo sin decir nada.");
  assert.ok(/como un santo grial/i.test(prot.text), "el chiste protegido debe quedarse: " + prot.text);
});

test("V500 techo 3%: un resto que no se puede quitar no infla la puntuación", () => {
  // "clemente" cuenta como -mente pero es adjetivo: no se puede quitar.
  // Texto largo y de ritmo muy regular (reg ~1): antes daba IA ~11-12%.
  const frase = "La mañana avanzaba despacio sobre la residencia y el sol entraba por las ventanas altas del comedor principal.";
  const resto = "El director clemente firmaba los papeles de la residencia cada mañana antes del desayuno sin falta.";
  const texto = Array.from({ length: 30 }, () => frase).join(" ") + " " + resto;
  const r = computeIaScore(texto);
  assert.equal(r.scorable, true);
  assert.ok(r.regularity > 0.8, "el ritmo debe ser muy regular para probar el techo, fue " + r.regularity);
  assert.ok(r.ia <= 3, "con un solo resto la IA debe quedar en 3% como mucho, fue " + r.ia + "%");
  assert.ok(r.ia >= 2, "suelo 2%");
});

test("backup: snapshot válido, crc32 detecta corrupción, rotación conserva 10", () => {
  const snap = makeSnapshot("Prueba", { libros: [1] }, { libro: "Prueba", libroId: "x1" });
  snap.crc32 = crc32Text(JSON.stringify(snap.payload));
  assert.equal(validateSnapshot(snap).ok, true);
  const roto = { ...snap, payload: { libros: [2] } };
  assert.equal(validateSnapshot(roto).ok, false);
  const lista = Array.from({ length: 15 }, (_, i) =>
    makeSnapshot("c" + i, {}, { fecha: new Date(2026, 0, i + 1).toISOString() }));
  const { keep, drop } = pruneSnapshots(lista, 10);
  assert.equal(keep.length, 10);
  assert.equal(drop.length, 5);
  assert.equal(arranqueSospechoso({ idxParseOk: false, librosCount: 0, habiaLibrosAntes: true }).sospechoso, true);
  assert.equal(arranqueSospechoso({ idxParseOk: true, librosCount: 2, habiaLibrosAntes: true }).sospechoso, false);
});

test("V500 backup: validateSnapshot rechaza payload sin libros (array)", () => {
  const sinLibros = makeSnapshot("Mala", {}, { libro: "X", libroId: "x" });
  sinLibros.crc32 = crc32Text(JSON.stringify(sinLibros.payload));
  assert.equal(validateSnapshot(sinLibros).ok, false, "payload {} no debe validar");
  const librosTexto = makeSnapshot("Mala", { libros: "no-es-un-array", activo: null }, { libro: "X", libroId: "x" });
  librosTexto.crc32 = crc32Text(JSON.stringify(librosTexto.payload));
  assert.equal(validateSnapshot(librosTexto).ok, false, "libros no-array no debe validar");
  const sinActivo = makeSnapshot("Buena", { libros: [{ id: "l1", titulo: "T" }], activo: 123 }, { libro: "T", libroId: "l1" });
  sinActivo.crc32 = crc32Text(JSON.stringify(sinActivo.payload));
  assert.equal(validateSnapshot(sinActivo).ok, false, "activo no-string no debe validar");
  const buena = makeSnapshot("Buena", { libros: [{ id: "l1", titulo: "T" }], activo: "l1" }, { libro: "T", libroId: "l1" });
  buena.crc32 = crc32Text(JSON.stringify(buena.payload));
  assert.equal(validateSnapshot(buena).ok, true, "una copia válida con libros debe validar");
  const vacia = makeSnapshot("Vacía", { libros: [], activo: null }, { libro: "", libroId: "" });
  vacia.crc32 = crc32Text(JSON.stringify(vacia.payload));
  assert.equal(validateSnapshot(vacia).ok, true, "libros vacío (array) es válido, no undefined");
});

test("V500 backup: pruneSnapshots con keepId conserva la copia protegida aunque sea la más antigua", () => {
  const lista = Array.from({ length: 15 }, (_, i) =>
    makeSnapshot("c" + i, { libros: [] }, { fecha: new Date(2026, 0, i + 1).toISOString() }));
  const masAntigua = lista[0];
  const { keep, drop } = pruneSnapshots(lista, 10, [masAntigua.id]);
  assert.ok(keep.some((s) => s.id === masAntigua.id), "la copia protegida debe conservarse");
  assert.ok(!drop.some((s) => s.id === masAntigua.id), "la copia protegida no debe estar en drop");
  assert.equal(keep.length, 10, "se conservan 10 en total (protegida + 9 más recientes)");
  // Sin keepId, la más antigua sí se poda (comportamiento V499).
  const sinProteger = pruneSnapshots(lista, 10);
  assert.ok(!sinProteger.keep.some((s) => s.id === masAntigua.id));
});

test("storage: mensaje de cuota claro y fallback ligero", () => {
  const q = new Error("QuotaExceededError: storage quota exceeded");
  q.name = "QuotaExceededError";
  assert.match(quotaErrorMessage(q), /Sin espacio/);
  let ligero = false;
  const r = trySaveWithFallback(() => { throw q; }, () => { ligero = true; });
  assert.equal(r.ok, true);
  assert.equal(r.ligero, true);
  assert.equal(ligero, true);
});
