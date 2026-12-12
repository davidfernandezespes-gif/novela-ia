// V518 — La escaleta dice por qué capítulo va (orden de David
// 2026-12-11 20:01, captura de «Escaleta y capítulos»: «0 escritos ·
// 20 escenas planificadas · objetivo 30 capítulos», botón
// «⏳ Trabajando…» y «escaleta: capítulos 21 a 30 de 30»; David:
// «aqui tiene que poner por que capitulo va creando la escaleta»).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PROGRESO_VERSION, estadoProgresoEscaleta, textoProgresoEscaleta,
  hechasDesdeParcial, siguienteBloqueEscaleta, debeContinuarEscaleta,
} from "../src/progreso.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V518 texto: el momento de la captura de David (bloque 21 a 30, van 20)", () => {
  assert.equal(PROGRESO_VERSION, "V523");
  assert.equal(
    textoProgresoEscaleta({ total: 30, desde: 21, hasta: 30, hechas: 20 }),
    "Creando la escaleta del capítulo 21 de 30… (bloque 21 a 30) · van 20 de 30 planificadas");
  assert.equal(
    textoProgresoEscaleta({ total: 30, desde: 21, hasta: 30, hechas: 22 }),
    "Creando la escaleta del capítulo 23 de 30… (bloque 21 a 30) · van 22 de 30 planificadas");
  // Último capítulo del bloque y escaleta terminada.
  assert.match(textoProgresoEscaleta({ total: 30, desde: 21, hasta: 30, hechas: 29 }),
    /capítulo 30 de 30/);
  assert.equal(textoProgresoEscaleta({ total: 30, desde: 21, hasta: 30, hechas: 30 }),
    "Escaleta completa: 30 de 30 capítulos planificados.");
  // En pausa dice por dónde seguirá.
  assert.equal(
    textoProgresoEscaleta({ total: 30, desde: 21, hasta: 30, hechas: 22 }, { enPausa: true }),
    "Escaleta en pausa: van 22 de 30 planificadas; seguirá por el capítulo 23 de 30.");
});

test("V518 estado: capítulo en curso y porcentaje siempre dentro de rango", () => {
  assert.deepEqual(estadoProgresoEscaleta({ total: 30, desde: 21, hasta: 30, hechas: 22 }),
    { total: 30, desde: 21, hasta: 30, hechas: 22, actual: 23, porcentaje: 73, terminada: false });
  // Datos raros no rompen ni enseñan un capítulo imposible.
  assert.equal(estadoProgresoEscaleta({ total: 30, desde: 21, hasta: 30, hechas: -5 }).actual, 21);
  assert.equal(estadoProgresoEscaleta({ total: 30, desde: 1, hasta: 10, hechas: 99 }).terminada, true);
  assert.equal(estadoProgresoEscaleta({}).total, 30);
  assert.equal(estadoProgresoEscaleta({ total: 30, desde: 30, hasta: 30, hechas: 29 }).actual, 30);
});

test("V518 parcial en streaming: cada escena que llega mueve el indicador", () => {
  const escena = (n) => `{"capitulo":${n},"titulo":"Cap ${n}","que":"pasa algo","pov":"Tercera","tono":"Narrativo"}`;
  assert.equal(hechasDesdeParcial("", 21, 30), 20);
  assert.equal(hechasDesdeParcial("[" + escena(21).slice(0, 20), 21, 30), 20); // escribiendo el 21
  assert.equal(hechasDesdeParcial("[" + escena(21) + ",", 21, 30), 20); // aún no llega el 22
  assert.equal(hechasDesdeParcial("[" + escena(21) + "," + escena(22).slice(0, 15), 21, 30), 21);
  assert.equal(hechasDesdeParcial("[" + [21, 22, 23].map(escena).join(",") + "," + escena(24).slice(0, 14), 21, 30), 23);
  // Capítulos fuera del bloque no cuentan; sin comillas también vale.
  assert.equal(hechasDesdeParcial('[{"capitulo":99},{"capitulo":21}', 21, 30), 20);
  assert.equal(hechasDesdeParcial("[{capitulo: 21},{capitulo: 22}", 21, 30), 21);
});

test("V518 simulación con motor simulado: avanza capítulo a capítulo", async () => {
  // Motor simulado: responde por bloques en streaming, trozo a trozo,
  // como LM Studio. Se reproduce la lógica del manejador con las
  // funciones puras: bloque siguiente, conteo en vivo y guardado.
  const total = 30, tamBloque = 10;
  const escenasGuardadas = [];
  const vistos = [];
  const motorSimulado = async (desde, hasta, alLlegar) => {
    let parcial = "[";
    for (let n = desde; n <= hasta; n++) {
      parcial += (n > desde ? "," : "") +
        `{"capitulo":${n},"titulo":"Cap ${n}","que":"pasa algo","pov":"Tercera","tono":"Narrativo"}`;
      alLlegar(parcial); // llega la escena n entera y empieza la siguiente
      await Promise.resolve();
    }
    return parcial + "]";
  };
  let bloque;
  while ((bloque = siguienteBloqueEscaleta(escenasGuardadas.length, total, tamBloque)) !== null) {
    let hechas = escenasGuardadas.length;
    vistos.push(textoProgresoEscaleta({ total, desde: bloque.desde, hasta: bloque.hasta, hechas }));
    await motorSimulado(bloque.desde, bloque.hasta, (parcial) => {
      const vivas = hechasDesdeParcial(parcial, bloque.desde, bloque.hasta);
      if (vivas > hechas) {
        hechas = vivas;
        vistos.push(textoProgresoEscaleta({ total, desde: bloque.desde, hasta: bloque.hasta, hechas }));
      }
    });
    for (let n = bloque.desde; n <= bloque.hasta; n++) escenasGuardadas.push({ capitulo: n });
  }
  assert.equal(escenasGuardadas.length, 30);
  // El indicador pasa por cada capítulo, sin saltos ni congelarse.
  const actuales = vistos.map((t) => +/capítulo (\d+) de 30/.exec(t)[1]);
  assert.deepEqual([...new Set(actuales)], Array.from({ length: 30 }, (_, i) => i + 1));
  assert.ok(vistos.includes(
    "Creando la escaleta del capítulo 23 de 30… (bloque 21 a 30) · van 22 de 30 planificadas"));
});

test("V518 reanudar: sigue por el capítulo que iba, cancelar limpia la marca", () => {
  // Marca guardada a mitad del bloque 21-30 con 22 escenas guardadas.
  const marca = { total: 30, hechas: 22, desde: 21, hasta: 30 };
  assert.equal(debeContinuarEscaleta(marca, 30, 22), true);
  assert.deepEqual(siguienteBloqueEscaleta(marca.hechas, 30, 10), { desde: 23, hasta: 30 });
  assert.match(textoProgresoEscaleta({ total: 30, desde: 23, hasta: 30, hechas: 22 }),
    /capítulo 23 de 30/);
  // Cancelar borra la marca: ya no se continúa, se regenera como siempre.
  assert.equal(debeContinuarEscaleta(null, 30, 22), false);
  assert.equal(debeContinuarEscaleta(undefined, 30, 22), false);
  // Marca que no cuadra (otro objetivo, más hechas que guardadas, terminada).
  assert.equal(debeContinuarEscaleta(marca, 40, 22), false);
  assert.equal(debeContinuarEscaleta(marca, 30, 20), false);
  assert.equal(debeContinuarEscaleta({ total: 30, hechas: 30 }, 30, 30), false);
  assert.equal(debeContinuarEscaleta({ total: 30, hechas: 0 }, 30, 0), false);
  assert.equal(siguienteBloqueEscaleta(30, 30, 10), null);
  assert.deepEqual(siguienteBloqueEscaleta(0, 30, 10), { desde: 1, hasta: 10 });
  assert.deepEqual(siguienteBloqueEscaleta(75, 90, 20), { desde: 76, hasta: 90 });
});

test("V518 integración: tarjeta, avance en vivo, pausa/cancelar y reanudación", () => {
  // La caja de progreso vive en la tarjeta Escaleta y capítulos.
  assert.match(html, /id="escProgreso"[^>]*aria-live="polite"/);
  assert.match(html, /id="escProgresoTexto"/);
  assert.match(html, /id="escProgresoBarra"/);
  assert.ok(html.indexOf('id="escProgreso"') > html.indexOf("Escaleta y capítulos"));
  assert.ok(html.indexOf('id="escProgreso"') < html.indexOf('id="escVersionsBar"'));
  // Pintado desde el estado en vivo y desde la marca guardada, sin parpadeo.
  assert.match(html, /function pintarProgresoEscaleta\(\)/);
  assert.match(html, /ESC_PROGRESO_FIRMA/);
  assert.match(html, /chaptersSummaryText"\)\.textContent =[\s\S]*?pintarProgresoEscaleta\(\);/);
  assert.match(html, /refrescarBotonesIA\(true\); pintarProgresoEscaleta\(\);/);
  // El manejador avanza con el streaming y enseña el mismo texto
  // junto al botón (detalle) que en la tarjeta.
  assert.match(html, /STREAM_HOOK = \(parcial\) => \{[\s\S]*?hechasDesdeParcial\(parcial, start, end\)/);
  assert.match(html, /setBusyDetail\(textoProgresoEscaleta\(ESC_PROGRESO\)\)/);
  assert.doesNotMatch(html, /setBusyDetail\("escaleta: capítulos "/);
  // Reanudar sigue donde iba; la marca solo cuenta escenas guardadas.
  assert.match(html, /debeContinuarEscaleta\(marca, totalCaps, \(libro\.escenas \|\| \[\]\)\.length\)/);
  assert.match(html, /libro\._escProgreso = \{ total: totalCaps, hechas: collected\.length/);
  assert.match(html, /siguienteBloqueEscaleta\(collected\.length, totalCaps, batchSize\)/);
  // Pausar conserva la marca; cancelar la borra y limpia el progreso.
  assert.match(html, /pausedByUser[\s\S]*?if \(!enPausa\) delete libro\._escProgreso;/);
  // Cancelar a mitad de bloque no rellena huecos de relleno.
  assert.match(html, /if \(e && e\.name === "AbortError"\) throw e; \/\/ cancelar\/pausar no rellena huecos/);
  // Al terminar se limpia y se anuncia en claro.
  assert.match(html, /Escaleta completa: " \+ totalCaps \+ " de " \+ totalCaps/);
  // Versión visible V523.
  assert.match(html, /id="niaVersionBadge"[^>]*>V523<\/span>/);
});
