// tests/revision.test.mjs — V511
// David: «PUEDES MEJORAR ESTO, VA MUY LENTO Y CREO QUE MAL» y «cada
// capítulo ya hacía una auditoría… que se audite todo bien, coherencia
// y que no parezca IA… fiable y rápido». Cuatro auditores, incremental,
// parada temprana, verificación antes de aplicar e informe.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  hashTexto, claveFallo, evidenciaEnTexto, clasificarFallos,
  debeSeguirRonda, capitulosPendientes, marcarRevisado,
  aplicarCambiosVerificados, verificarReescritura,
  formatearDuracion, textoProgresoRev, informeRevision, REV_MAX_RONDAS,
} from "../src/revision.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V511 parada temprana: sin fallos nuevos reales no hay otra ronda", () => {
  assert.equal(debeSeguirRonda(0, 1, REV_MAX_RONDAS.auditoria), false);
  assert.equal(debeSeguirRonda(3, 1, REV_MAX_RONDAS.auditoria), true);
  assert.equal(debeSeguirRonda(3, REV_MAX_RONDAS.auditoria, REV_MAX_RONDAS.auditoria), false);
  assert.ok(REV_MAX_RONDAS.auditoria < 6 && REV_MAX_RONDAS.rae < 5 && REV_MAX_RONDAS.lector0 < 4);
});

test("V511 deduplicación: el mismo fallo en otra ronda se ignora y el bucle converge", () => {
  const texto = { 2: "María guardó la llave de plata en el cajón del despacho." };
  const fallo = { capitulo: 2, tipo: "Objeto", problema: "La llave es de plata aquí y de oro en el cap. 5", evidencia: "la llave de plata en el cajón", gravedad: "Menor", hecho_o_hipotesis: "HECHO" };
  const r1 = clasificarFallos([fallo], [], texto);
  assert.equal(r1.nuevos.length, 1);
  // Segunda ronda: el modelo lo repite con otras palabras/puntuación.
  const repetido = { ...fallo, problema: "¡La llave es de plata aquí, y de oro en el cap. 5!" };
  assert.equal(claveFallo(repetido), claveFallo(fallo));
  const r2 = clasificarFallos([repetido], r1.vistos, texto);
  assert.equal(r2.nuevos.length, 0);
  assert.equal(r2.repetidos.length, 1);
  assert.equal(debeSeguirRonda(r2.nuevos.length, 2, REV_MAX_RONDAS.auditoria), false);
});

test("V511 verificación: sin evidencia en el texto o Duda/HIPÓTESIS no se aplica", () => {
  const texto = { 1: "El tren salió de la estación al amanecer, con niebla." };
  const inventado = { capitulo: 1, tipo: "Tiempo", problema: "El tren sale de noche", evidencia: "el tren nocturno partió a medianoche", gravedad: "Crítico", hecho_o_hipotesis: "HECHO" };
  const duda = { capitulo: 1, tipo: "Tiempo", problema: "Quizá amanece dos veces", evidencia: "salió de la estación al amanecer", gravedad: "Duda", hecho_o_hipotesis: "HIPÓTESIS" };
  const real = { capitulo: 1, tipo: "Lugar", problema: "La estación se llama Norte aquí y Sur después", evidencia: "salió de la estación al amanecer", gravedad: "Menor", hecho_o_hipotesis: "HECHO" };
  const r = clasificarFallos([inventado, duda, real], [], texto);
  assert.deepEqual(r.nuevos.map(f => f.problema), [real.problema]);
  assert.equal(r.dudosos.length, 2);
  assert.match(r.dudosos[0].motivoDuda, /no aparece/);
  assert.match(r.dudosos[1].motivoDuda, /duda/);
  assert.equal(evidenciaEnTexto("corto", texto[1]), false);
});

test("V511 incremental: solo se re-revisa lo que cambió (caché por hash)", () => {
  const caps = [
    { texto: "Capítulo uno con texto suficiente." },
    { texto: "Capítulo dos con texto suficiente." },
    { texto: "" },
    { texto: "Capítulo cuatro con texto suficiente." },
  ];
  let cache = {};
  assert.deepEqual(capitulosPendientes(caps, cache), [0, 1, 3]);
  for (const i of [0, 1, 3]) cache = marcarRevisado(cache, i, caps[i].texto);
  assert.deepEqual(capitulosPendientes(caps, cache), []);
  caps[1].texto += " Una frase nueva que cambia el capítulo.";
  assert.deepEqual(capitulosPendientes(caps, cache), [1]);
  assert.notEqual(hashTexto("a"), hashTexto("b"));
});

test("V511 correcciones verificadas: ambiguas, ausentes y desproporcionadas se rechazan", () => {
  const texto = "Dijo que sí. Dijo que sí. La llave de plata estaba en el cajón.";
  const r = aplicarCambiosVerificados(texto, [
    { fallo: 1, antes: "La llave de plata estaba en el cajón", despues: "La llave de oro estaba en el cajón" },
    { fallo: 2, antes: "Dijo que sí", despues: "Dijo que no" },
    { fallo: 3, antes: "fragmento que no existe en el capítulo", despues: "otra cosa" },
    { fallo: 4, antes: "en el cajón", despues: "x".repeat(900) },
  ]);
  assert.equal(r.aplicados, 1);
  assert.deepEqual(r.fallosResueltos, [1]);
  assert.equal(r.rechazados.length, 3);
  assert.match(r.texto, /llave de oro/);
  assert.match(r.texto, /Dijo que sí\. Dijo que sí\./); // ambiguo intacto
});

test("V511 reescritura completa solo si el tamaño es parecido", () => {
  const antes = "a".repeat(1000);
  assert.equal(verificarReescritura(antes, "b".repeat(950)).ok, true);
  assert.equal(verificarReescritura(antes, "b".repeat(300)).ok, false);
  assert.equal(verificarReescritura(antes, "").ok, false);
});

test("V511 progreso e informe: fase, capítulo, tiempo, dudosos y deshacer", () => {
  assert.equal(formatearDuracion(75400), "1:15");
  const p = textoProgresoRev({ titulo: "El Banquete en las Nubes", fase: "1/4 Continuidad", ronda: 1, maxRondas: 4, hecho: 2, total: 8, detalle: "auditando bloque 3", inicio: 1000, ahora: 76000 });
  assert.match(p, /El Banquete en las Nubes · 1\/4 Continuidad · Ronda 1\/4/);
  assert.match(p, /2\/8 \(25 %\) · 1:15/);
  const inf = informeRevision(
    [{ fase: "Continuidad", capitulo: 2, cambios: 1, rechazados: 1 },
     { fase: "RAE", capitulo: 2, cambios: 3, rechazados: 0 },
     { fase: "Voz humana (IA 18%→2%)", capitulo: 5, cambios: 7, rechazados: 0 }],
    [{ capitulo: 9, problema: "Quizá el reloj cambia", motivoDuda: "marcado como duda" }],
    { duracionMs: 125000, respaldo: "Antes de la revisión automática" });
  assert.match(inf, /11 cambio\(s\) aplicado\(s\) en 2 capítulo\(s\) en 2:05/);
  assert.match(inf, /Cap\. 2 — Continuidad: 1 cambio\(s\) \(1 rechazado/);
  assert.match(inf, /dudoso\(s\) SIN aplicar/);
  assert.match(inf, /deshacer la revisión/);
});

test("V511 cancelar sin perder datos: progreso, caché e informe quedan guardados", () => {
  // Simulación del estado del trabajo al cancelar a mitad de RAE:
  // los capítulos ya revisados están en caché y no se repiten al
  // continuar; el informe parcial se conserva.
  const caps = [{ texto: "Uno." }, { texto: "Dos." }, { texto: "Tres." }];
  let cache = {};
  cache = marcarRevisado(cache, 0, caps[0].texto);
  cache = marcarRevisado(cache, 1, caps[1].texto);
  const job = { status: "paused", stage: "rae", cache: { rae: cache },
    informe: [{ fase: "RAE", capitulo: 1, cambios: 2, rechazados: 0 }],
    lastError: "Cancelado por el usuario: lo ya revisado queda guardado" };
  assert.deepEqual(capitulosPendientes(caps, job.cache.rae), [2]);
  const inf = informeRevision(job.informe, [], { cancelada: true });
  assert.match(inf, /cancelada: lo hecho queda guardado/);
  assert.match(html, /Cancelado por el usuario: lo ya revisado queda guardado/);
  assert.match(html, /btnPipePausar/);
  assert.match(html, /btnPipeCancelar/);
  assert.match(html, /btnPipeDeshacer/);
});

test("V511 UI/pipeline: cuatro auditores, incremental y sin reescribir capítulos", () => {
  assert.match(html, /V511/);
  assert.match(html, /1\/4 Continuidad/);
  assert.match(html, /2\/4 RAE/);
  assert.match(html, /3\/4 Lector 0/);
  assert.match(html, /4\/4 Voz humana/);
  assert.match(html, /ENTRE capítulos/);
  assert.match(html, /Antes de la revisión automática/);
  assert.match(html, /revisionCacheBloques/);
  assert.match(html, /capitulosPendientes\(book\.capitulos/);
  // El lector 0 del pipeline ya no pide el capítulo reescrito entero:
  assert.doesNotMatch(html, /3\/3 Lector 0 total/);
  assert.doesNotMatch(html, /Auditando toda la obra\.\.\./);
});

import {
  estimarTokens, presupuestoEntrada, ajustarPromptAContexto,
  esErrorContexto, trocearPorParrafos, CTX_DEFECTO_TOKENS,
} from "../src/revision.js";

test("V511 contexto: ningún prompt supera el contexto del modelo (caso 25.370 tokens)", () => {
  // Sistema completo del libro + capítulo entero, como en V510.
  const sistema = "guías y canon ".repeat(4000);          // ~56.000 caracteres
  const prompt = "capítulo entero ".repeat(2000);          // ~32.000 caracteres
  assert.ok(estimarTokens(sistema) + estimarTokens(prompt) > 25000);
  const ajuste = ajustarPromptAContexto(sistema, prompt, {
    contextoTokens: 16384, maxTokensRespuesta: 2000,
  });
  assert.equal(ajuste.recortado, true);
  assert.ok(ajuste.tokensDespues <= ajuste.presupuesto,
    ajuste.tokensDespues + " <= " + ajuste.presupuesto);
  assert.ok(ajuste.presupuesto < 16384); // margen para la respuesta
  // Un prompt normal no se toca.
  const normal = ajustarPromptAContexto("sistema corto", "prompt corto", {});
  assert.equal(normal.recortado, false);
  assert.equal(presupuestoEntrada(0, 0), CTX_DEFECTO_TOKENS - 2500 - 512);
  assert.equal(esErrorContexto("IA local LM Studio: el texto enviado es demasiado largo para el contexto del modelo (25370 tokens)"), true);
  assert.equal(esErrorContexto("HTTP 500"), false);
});

test("V511 troceo: capítulo grande por párrafos, sin perder texto", () => {
  const parrafos = Array.from({ length: 40 }, (_, i) =>
    "Párrafo " + i + " " + "con texto de relleno para el capítulo. ".repeat(20));
  const texto = parrafos.join("\n\n");
  const bloques = trocearPorParrafos(texto, 9000);
  assert.ok(bloques.length > 1);
  assert.ok(bloques.every(b => b.length <= 9000 + 100));
  assert.equal(bloques.join("\n\n").replace(/\s+/g, " ").length,
    texto.replace(/\s+/g, " ").length);
  assert.deepEqual(trocearPorParrafos("corto", 9000), ["corto"]);
  // Párrafo único gigante: se parte por frases.
  const gigante = "Frase larga de prueba. ".repeat(1000);
  const trozos = trocearPorParrafos(gigante, 4000);
  assert.ok(trozos.length > 1 && trozos.every(t => t.length <= 4100));
});

test("V511 contexto en la app: guardia en runPrompt y troceo en la revisión", () => {
  assert.match(html, /ajustarPromptAContexto\(sys, prompt/);
  assert.match(html, /NIA_CTX_MODELO/);
  assert.match(html, /loaded_context_length/);
  assert.match(html, /trocearPorParrafos\(cap\.texto, 9000\)/);
  assert.match(html, /esErrorContexto\(e && e\.message\)/);
  // La auditoría suelta ya no manda la obra entera en un prompt:
  assert.doesNotMatch(html, /Audita toda la obra usando estas fichas/);
});
