// tests/humanizador.test.mjs — V499
// Tests mínimos, sin dependencias: node --test tests/humanizador.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  computeIaScore, repeatUntilZero, totalMarkers, qualifiedInfo,
  markerBreakdown, formatIa,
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
