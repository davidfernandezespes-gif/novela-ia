// V543 — David (2026-12-14): «cuando se actualice la App se
// guarde todo antes, se actualice, y busque todo todo lo
// pendiente y se ponga con las tareas pendientes» + «que me cree
// las novelas que puse a trabajar en pendiente». El número de
// novelas por crear es el GUARDADO en su PC: no se cambia aquí.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACTUALIZACION_VERSION,
  crearMarcaActualizacion,
  inventarioPendientes,
  resumenInventarioPendientes,
  textoInventarioPendientes,
} from "../src/actualizacion.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("V543 inventario: novelas por crear con el número guardado, sin tocarlo", () => {
  assert.equal(ACTUALIZACION_VERSION, "V543");
  const inv = inventarioPendientes({
    lote: { total: 1000, siguiente: 7, completados: 5, pausado: true,
      actual: { bookId: "lote-6", titulo: "La sexta", fase: "Capítulos" },
      saltados: [{ id: "lote-2", titulo: "La segunda", motivo: "resistente" }] },
  });
  assert.equal(inv.novelasPorCrear, 993);
  assert.equal(inv.loteTotal, 1000);
  assert.equal(inv.loteEnCurso, 1);
  assert.equal(inv.loteSaltados, 1);
  assert.match(textoInventarioPendientes(inv, true, "V543"),
    /Actualizada a V543\. 🔎 Buscando pendientes… 3 encontrado\(s\): 993 novela\(s\) por crear de las 1000 que mandaste crear/);
  // Otro número guardado, otro inventario: manda lo guardado.
  const inv2 = inventarioPendientes({ lote: { total: 10000, siguiente: 0, completados: 0 } });
  assert.equal(inv2.novelasPorCrear, 10000);
  assert.match(textoInventarioPendientes(inv2, false, ""), /10\.000 novela\(s\) por crear de las 10\.000/);
});

test("V543 lote cancelado o terminado no se reactiva ni cuenta por crear", () => {
  const cancelado = inventarioPendientes({ lote: { total: 1000, siguiente: 3, completados: 2, cancelado: true } });
  assert.equal(cancelado.novelasPorCrear, 0);
  assert.equal(cancelado.loteRespetado, "cancelado");
  assert.equal(cancelado.total, 0);
  const terminado = inventarioPendientes({ lote: { total: 10, siguiente: 10, completados: 10, terminado: true } });
  assert.equal(terminado.novelasPorCrear, 0);
  assert.equal(terminado.total, 0);
});

test("V543 inventario completo: cola, faltas, ciclo, promoción, carátula, buzón y guardado, sin duplicar", () => {
  const inv = inventarioPendientes({
    trabajos: [
      { label: "Redactar pendientes", bookId: "a", btnId: "btnAutoWriteBook", hold: true },
      { label: "Redactar duplicado", bookId: "a", btnId: "btnAutoWriteBook" },
      { label: "Trabajo raro", bookId: "a", btnId: "btnQueYaNoExiste", reanudable: false },
    ],
    libros: [
      { id: "a", titulo: "Libro A", modo: "automatico",
        faltas: [{ btn: "btnAutoWriteBook", label: "Redactar 3 cap." },
                 { btn: "btnRunAllThreeTotal", label: "Revisión final" }],
        pipelineJob: { status: "paused", lastError: "sin IA" },
        promocionEstado: "pendiente",
        caratulaEstado: "generando con motor de imagen", caratulaDataUrl: "" },
      { id: "b", titulo: "Libro manual", modo: "manual",
        faltas: [{ btn: "btnExtractBibleFull", label: "Biblia" }] },
      { id: "c", titulo: "Libro del lote", modo: "manual", loteOrigen: "Lote",
        faltas: [{ btn: "btnAutoWriteBook", label: "Redactar" }] },
      { id: "d", titulo: "Cancelado", modo: "automatico", faltas: [],
        pipelineJob: { status: "paused", lastError: "Cancelado por el usuario" } },
    ],
    ordenesSinProcesar: 2,
    guardadoPendiente: { sucio: true, destinosFallidos: ["carpeta principal"] },
  });
  assert.equal(inv.cola, 1);
  assert.equal(inv.noReanudables, 1);
  assert.equal(inv.faltas, 1); // solo Revisión final: redactar ya está en cola
  assert.equal(inv.ciclos, 1);
  assert.equal(inv.promocion, 1);
  assert.equal(inv.caratulas, 1);
  assert.equal(inv.manualesRespetados, 1);
  assert.equal(inv.ordenesSinProcesar, 2);
  assert.equal(inv.guardadoPendiente, true);
  assert.ok(inv.items.some(i => i.tipo === "ciclo-cancelado" && i.accion === "respetado"));
  assert.ok(inv.items.some(i => i.tipo === "no-reanudable" && i.accion === "anotado"));
  const texto = textoInventarioPendientes(inv, false, "");
  assert.match(texto, /🔎 Buscando pendientes… \d+ encontrado\(s\)/);
  assert.match(texto, /pack\(s\) de promoción/);
  assert.match(texto, /orden\(es\) del móvil/);
  assert.match(texto, /no se descartan/);
});

test("V543 sin pendientes: inventario a cero y mensaje claro", () => {
  const inv = inventarioPendientes({ trabajos: [], libros: [] });
  assert.equal(inv.total, 0);
  assert.match(textoInventarioPendientes(inv, false, ""), /0 encontrados/);
});

test("V543 marca previa a actualizar guarda el inventario para reanudar exacto", () => {
  const inv = inventarioPendientes({ lote: { total: 1000, siguiente: 7, completados: 5 } });
  const marca = crearMarcaActualizacion({
    desde: "V542", hasta: "V543", guardadoOk: true, ahora: 123,
    trabajos: [], libros: 31, palabras: 100, inventario: inv,
  });
  assert.equal(marca.inventario.novelasPorCrear, 993);
  assert.equal(marca.inventario.loteTotal, 1000);
  assert.deepEqual(resumenInventarioPendientes(inv).novelasPorCrear, 993);
});

test("V543 arranque: inventario visible, encola promoción/carátula/faltas y no descarta lo no reanudable", () => {
  const ini = html.indexOf("function resumeSavedQueue() {");
  const fin = html.indexOf("// Hora de inicio programada", ini);
  const cuerpo = html.slice(ini, fin);
  assert.ok(ini > 0 && fin > ini);
  assert.match(cuerpo, /construirInventarioPendientes/);
  assert.match(cuerpo, /textoInventarioPendientes/);
  assert.match(cuerpo, /PENDIENTES_ANOTADOS_KEY/);
  assert.match(cuerpo, /niaMovilRevisarBuzon/);
  assert.match(html, /JOB_HANDLERS\.niaPromocionPendiente/);
  assert.match(html, /inventario: construirInventarioPendientes\(ACTUALIZACION_PREVIO\.trabajos\)/);
  assert.match(html, /Buscando pendientes… X encontrados/);
  assert.match(html, /id="niaVersionBadge"[^>]*>V543<\/span>/);
});
