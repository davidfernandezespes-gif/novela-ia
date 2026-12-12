// V515 — JSON de la IA sin atascos. Fallo real de David
// (2026-12-11 19:43): revisión automática, etapa 2/4 RAE cap. 4,
// el modelo respondió pero no como JSON válido; el ciclo se paró y
// reintentaba la misma petición cada 5 minutos para siempre.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  extraerJsonIA, pedirJsonEscalado, ejecutarConSaltos,
  CORRECCION_JSON, esErrorJson, JSONIA_VERSION,
} from "../src/jsonia.js";
import { informeRevision } from "../src/revision.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V515 extracción: ```, prosa alrededor y comas sobrantes", () => {
  assert.equal(JSONIA_VERSION, "V531");
  assert.deepEqual(
    extraerJsonIA("```json\n{\"cambios\":[{\"antes\":\"a\",\"despues\":\"b\",},]}\n```"),
    { cambios: [{ antes: "a", despues: "b" }] });
  assert.deepEqual(
    extraerJsonIA("Claro, aquí tienes la revisión: {\"cambios\":[]} Espero que sirva."),
    { cambios: [] });
  assert.deepEqual(extraerJsonIA("[1,2,3,]"), [1, 2, 3]);
});

test("V515 extracción: comillas tipográficas, simples y claves sin comillas", () => {
  assert.deepEqual(
    extraerJsonIA("{“cambios”:[{“antes”:“hola”,“despues”:“adios”}]}"),
    { cambios: [{ antes: "hola", despues: "adios" }] });
  assert.deepEqual(extraerJsonIA("{'cambios':[]}"), { cambios: [] });
  assert.deepEqual(
    extraerJsonIA("{cambios:[{antes:\"a\",despues:\"b\"}]}"),
    { cambios: [{ antes: "a", despues: "b" }] });
});

test("V515 extracción: saltos sin escapar, coma que falta y literales Python", () => {
  assert.deepEqual(
    extraerJsonIA("{\"cambios\":[{\"antes\":\"línea uno\nlínea dos\",\"despues\":\"x\"}]}"),
    { cambios: [{ antes: "línea uno\nlínea dos", despues: "x" }] });
  assert.deepEqual(extraerJsonIA("{\"a\":1 \"b\":2}"), { a: 1, b: 2 });
  assert.deepEqual(extraerJsonIA("{\"ok\":True,\"n\":None}"), { ok: true, n: null });
});

test("V515 extracción: salida truncada se corta en el último valor completo", () => {
  assert.deepEqual(
    extraerJsonIA("{\"cambios\":[{\"antes\":\"a\",\"despues\":\"b\"},{\"antes\":\"c\",\"desp"),
    { cambios: [{ antes: "a", despues: "b" }, { antes: "c" }] });
  assert.deepEqual(
    extraerJsonIA("{\"cambios\":[{\"antes\":\"a\",\"despues\":\"b\"}"),
    { cambios: [{ antes: "a", despues: "b" }] });
  assert.equal(extraerJsonIA("sin json ninguno"), null);
  assert.equal(extraerJsonIA(""), null);
});

test("V515 escalada: reintento inmediato con correctiva, nunca la misma petición", async () => {
  const extras = [];
  const r = await pedirJsonEscalado({
    llamar: async (extra) => {
      extras.push(extra);
      return extras.length === 1 ? "Perdona, no sé formatearlo" : "{\"cambios\":[]}";
    },
  });
  assert.deepEqual(r.obj, { cambios: [] });
  assert.equal(r.via, "correccion");
  assert.equal(extras.length, 2);
  assert.equal(extras[0], "");
  assert.equal(extras[1], CORRECCION_JSON);
  assert.match(CORRECCION_JSON, /SOLO con el JSON/);
});

test("V515 escalada: si la correctiva no basta, trozos más pequeños", async () => {
  let llamadas = 0;
  const spec = (txt) => ({
    llamar: async () => {
      llamadas++;
      // Solo los trozos pequeños salen bien; el bloque entero no.
      return txt.length <= 5 ? "{\"cambios\":[{\"antes\":\"" + txt + "\",\"despues\":\"x\"}]}"
        : "esto no es json";
    },
    partir: txt.length > 5
      ? () => [spec(txt.slice(0, 5)), spec(txt.slice(5))]
      : null,
  });
  const r = await pedirJsonEscalado(Object.assign(spec("abcdefghij"), {
    combinar: (objs) => ({ cambios: objs.flatMap(o => o.cambios) }),
  }));
  assert.equal(r.via, "trozos");
  assert.equal(r.obj.cambios.length, 2);
  assert.ok(llamadas <= 6, "tope de intentos: " + llamadas);
});

test("V515 escalada: irrecuperable = error saltable con tope, no bucle", async () => {
  let llamadas = 0;
  await assert.rejects(
    pedirJsonEscalado({ llamar: async () => { llamadas++; return "nada de json"; } }),
    (e) => e.saltable === true && e.esJson === true);
  assert.equal(llamadas, 2); // normal + correctiva, y se acabó
});

test("V515 escalada: error del motor se propaga (otra clase, no se salta)", async () => {
  await assert.rejects(
    pedirJsonEscalado({ llamar: async () => { throw new Error("LM Studio no responde"); } }),
    /LM Studio no responde/);
});

test("V515 saltos: un capítulo malo no para el resto y se reintenta al final", async () => {
  const orden = [];
  let intentosCap4 = 0;
  const { hechos, saltados } = await ejecutarConSaltos([1, 2, 3, 4, 5], async (cap) => {
    orden.push(cap);
    if (cap === 4) {
      intentosCap4++;
      const e = new Error("sin JSON"); e.saltable = true; throw e;
    }
  });
  assert.deepEqual(hechos, [1, 2, 3, 5]);
  assert.deepEqual(orden, [1, 2, 3, 4, 5, 4]); // 5 antes que el reintento del 4
  assert.equal(intentosCap4, 2);
  assert.equal(saltados.length, 1);
  assert.equal(saltados[0].item, 4);
});

test("V515 saltos: el reintento final puede recuperar el capítulo", async () => {
  let veces = 0;
  const { hechos, saltados } = await ejecutarConSaltos([4, 5], async (cap) => {
    if (cap === 4 && ++veces === 1) {
      const e = new Error("sin JSON"); e.saltable = true; throw e;
    }
  });
  assert.deepEqual(hechos.sort(), [4, 5]);
  assert.equal(saltados.length, 0);
});

test("V515 simulación del fallo exacto: RAE cap. 4 con prosa y casi-JSON se recupera", async () => {
  // Lo que devolvió el Gemma de David, en esencia: texto + ``` +
  // casi-JSON con coma sobrante y comillas tipográficas.
  const respuestaMala =
    "He revisado el capítulo 4 y estos son los cambios:\n```json\n" +
    "{“cambios”:[{“antes”:“habia una vez”,“despues”:“había una vez”,“motivo”:“tilde”,},]}\n```\n" +
    "Espero que te sirva.";
  const r = await pedirJsonEscalado({ llamar: async () => respuestaMala });
  assert.equal(r.via, "normal"); // la reparación basta, sin gastar otra llamada
  assert.equal(r.obj.cambios[0].despues, "había una vez");
});

test("V515 simulación: cap. 4 irrecuperable, los demás terminan y queda en el informe", async () => {
  const caps = [1, 2, 3, 4, 5, 6];
  const procesar = async (cap) => {
    await pedirJsonEscalado({
      llamar: async () => cap === 4 ? "lo siento, no puedo" : "{\"cambios\":[]}",
    });
  };
  const { hechos, saltados } = await ejecutarConSaltos(caps, procesar);
  assert.deepEqual(hechos, [1, 2, 3, 5, 6]);
  assert.equal(saltados.length, 1);
  const informe = informeRevision([], [], {
    saltados: saltados.map(x => ({ fase: "RAE", capitulo: x.item, motivo: x.motivo })),
  });
  assert.match(informe, /SALTADO/);
  assert.match(informe, /RAE · Cap\. 4/);
  assert.match(informe, /relanzar la revisión/);
});

test("V515 integración: fuera el reintento idéntico de 5 minutos y el aviso sin salida", () => {
  assert.ok(!html.includes("esperar no lo arregla"));
  assert.ok(!html.includes("Lo reintento cada 5 minutos con la misma petición"));
  assert.ok(!html.includes("La IA no devolvió JSON válido en "));
  assert.match(html, /pedirJsonEscalado/);
  assert.match(html, /ejecutarConSaltos\(pendientes, procesarCapitulo/);
  assert.match(html, /saltado por ahora/);
  assert.match(html, /No tienes que hacer nada/);
  assert.match(html, /autoReanudosJson/);
  assert.equal(esErrorJson("La IA no devolvió JSON válido en 2/4 RAE (Cap. 4)."), true);
  assert.equal(esErrorJson("LM Studio no responde"), false);
});
