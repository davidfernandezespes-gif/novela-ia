// V543 — David (2026-12-14): «si se actualice, se ponga todo en
// automático y continúe todo a terminar lo pendiente». Tras
// actualizar y tras recargar/reabrir: sin diálogos, sin pausas que
// se queden, sin duplicar y sin descartar por fallos.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACTUALIZACION_VERSION,
  ciclosPausadosReactivables,
  debeReactivarLote,
  planReanudacionAutomatica,
  textoContinuandoAutomatico,
} from "../src/actualizacion.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("V543 plan: todo lo pendiente se reanuda despausado, sin duplicar y en orden", () => {
  assert.equal(ACTUALIZACION_VERSION, "V543");
  const plan = planReanudacionAutomatica({
    trabajos: [
      { label: "Redactar pendientes", bookId: "libro-1", btnId: "btnAutoWriteBook", hold: true },
      { label: "Revisión total", bookId: "libro-1", btnId: "btnRunAllThreeTotal", autoHold: true, nextRetryAt: Date.now() + 300000 },
      { label: "Redactar pendientes (duplicado guardado)", bookId: "libro-1", btnId: "btnAutoWriteBook" },
      { label: "Humanizar", bookId: "libro-2", btnId: "niaHumanizarLocal", hold: true, autoHold: true },
      { label: "Sin botón, no reanudable", bookId: "libro-3", btnId: null },
    ],
    lote: { total: 10000, completados: 3, pausado: true },
  });
  assert.equal(plan.pendientes, 3);
  assert.equal(plan.duplicados, 1);
  assert.deepEqual(plan.reanudar.map(j => j.btnId),
    ["btnAutoWriteBook", "btnRunAllThreeTotal", "niaHumanizarLocal"]);
  assert.ok(plan.reanudar.every(j => j.hold === false && j.autoHold === false && j.nextRetryAt === 0));
  assert.equal(plan.colaPausada, false);
  assert.equal(plan.programadaPara, 0);
  assert.equal(plan.pilotoOn, true);
  assert.equal(plan.loteReactivar, true);
});

test("V543 lote: se reactiva aunque esté en pausa; cancelado o terminado no se toca", () => {
  assert.equal(debeReactivarLote({ total: 10, completados: 2, pausado: true }), true);
  assert.equal(debeReactivarLote({ total: 10, completados: 2 }), true);
  assert.equal(debeReactivarLote({ total: 10, completados: 2, cancelado: true }), false);
  assert.equal(debeReactivarLote({ total: 10, completados: 10, terminado: true }), false);
  assert.equal(debeReactivarLote(null), false);
  assert.equal(debeReactivarLote({ total: 0, completados: 0 }), false);
});

test("V543 ciclos parados por fallo se reactivan; lo cancelado por David no", () => {
  const libros = [
    { id: "a", pipelineJob: { status: "paused", lastError: "sin IA" } },
    { id: "b", pipelineJob: { status: "paused", lastError: "JSON inválido", autoReanudosJson: 1 } },
    { id: "c", pipelineJob: { status: "paused", lastError: "Cancelado por el usuario" } },
    { id: "d", pipelineJob: { status: "running" } },
    { id: "e" },
  ];
  assert.deepEqual(ciclosPausadosReactivables(libros), ["a", "b"]);
});

test("V543 texto visible: continuando en automático con los pendientes", () => {
  const plan = planReanudacionAutomatica({
    trabajos: [{ label: "X", bookId: "1", btnId: "btnAutoWriteBook" }],
    lote: { total: 5, completados: 1, pausado: true },
  });
  assert.match(textoContinuandoAutomatico(plan, true, "V543"),
    /Actualizada a V543\. 🤖 Continuando en automático: 1 trabajo pendiente y el lote de libros/);
  assert.match(textoContinuandoAutomatico({ pendientes: 0 }, false, ""),
    /Todo en automático: no queda nada pendiente/);
});

test("V543 arranque sin diálogos: resumeSavedQueue ya no pregunta ni descarta", () => {
  const ini = html.indexOf("function resumeSavedQueue() {");
  const fin = html.indexOf("// Hora de inicio programada", ini);
  const cuerpo = html.slice(ini, fin);
  assert.ok(ini > 0 && fin > ini);
  assert.ok(!cuerpo.includes("confirm("), "sin confirm() bloqueante al reabrir");
  assert.match(cuerpo, /planReanudacionAutomatica/);
  assert.match(cuerpo, /QUEUE_PAUSED = false; LOOP_PAUSED = false;/);
  assert.match(cuerpo, /PILOTO\.on = true/);
  assert.match(cuerpo, /textoContinuandoAutomatico/);
  assert.ok(!html.includes('confirm("Tenías '), "fuera el diálogo de reanudar/descartar");
});

test("V543 la cola guardada conserva pausa y reintentos de cada trabajo", () => {
  assert.match(html, /reintentosAuto: j\.reintentosAuto \|\| 0/);
  assert.match(html, /colaPausada: QUEUE_PAUSED/);
});

test("V543 fallos de IA/red: reintento escalonado sin tope que descarte lo pendiente", () => {
  assert.ok(!html.includes("(job.reintentosAuto || 0) < 100"), "sin tope de 100 reintentos");
  assert.match(html, /sin tope de reintentos: lo pendiente no se descarta/);
  assert.match(html, /esperaReintentoTrabajo\(job\.reintentosAuto\)/);
});

test("V543 lote pausado se despausa solo al arrancar; si la actualización falla, todo sigue en automático", () => {
  const ini = html.indexOf("function reanudarLoteAutomatizado() {");
  const cuerpo = html.slice(ini, ini + 900);
  assert.match(cuerpo, /pausado: false/);
  assert.ok(!cuerpo.includes("Pulsa «▶ Reanudar lote»"), "ya no espera a que David pulse");
  const ini2 = html.indexOf("function reanudarTareasTrasFalloActualizacion() {");
  const cuerpo2 = html.slice(ini2, ini2 + 1400);
  assert.match(cuerpo2, /j\.hold = false; j\.autoHold = false/);
  assert.match(cuerpo2, /QUEUE_PAUSED = false;/);
});
