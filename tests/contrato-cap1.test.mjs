// V538 — Contrato del primer capítulo. David (2026-12-13) pasó un
// reel (@virginiaargumosa): en el capítulo 1 deben quedar claros
// protagonista y deseo, tono, voz del narrador y conflicto.
// Fixtures limpios, nunca libros reales.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CONTRATO_VERSION, CONTRATO_CAMPOS, contratoDeLibro, contratoCompleto,
  instruccionContratoBiblia, aplicarContratoBiblia,
  instruccionCapitulo1Contrato, promptComprobacionContrato,
  evaluarContratoCap1, textoInformeContrato, tarjetaContratoHtml,
  modoContrato, fijarContratoElemento, camposContratoPendientes,
} from "../src/contrato.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

const libroNuevo = () => ({
  titulo: "La residencia",
  bible: {
    genero: ["Comedia"], subgenero: [], pov: "tercera limitada", tiempo: "pasado",
    voz: "", personajes: [{ nombre: "Loli", descripcion: "64 años" }],
    contrato: {
      protagonistaDeseo: "Loli quiere jubilarse tranquila en un año",
      tono: "comedia cálida con misterio",
      vozNarrador: "tercera persona pegada a Loli, irónica",
      conflicto: "un muerto y un inspector que no la deja en paz",
    },
  },
  capitulos: [{ titulo: "Día 1", texto: "Loli contó los días que le quedaban." }],
});

test("V543: versión, módulo en el bundle y tarjeta en la Biblia", () => {
  assert.equal(CONTRATO_VERSION, "V543");
  assert.match(html, /id="niaVersionBadge"[^>]*>V543<\/span>/);
  assert.match(html, /\/\/ src\/contrato\.js — V543/);
  assert.match(html, /id="contratoCap1Card"/);
  assert.match(html, /id="contratoCap1Box"/);
  assert.match(html, /tarjetaContratoHtml\(CUR_BOOK\)/);
});

test("prompt Biblia: exige los 4 elementos y el campo contrato", () => {
  const ins = instruccionContratoBiblia();
  for (const campo of CONTRATO_CAMPOS) assert.match(ins, new RegExp(campo.id));
  assert.match(ins, /protagonista y su deseo/);
  assert.match(ins, /tono de la historia/);
  assert.match(ins, /voz del narrador/);
  assert.match(ins, /conflicto central/);
  assert.match(ins, /contrato de expectativas/);
  // Enganchado en la extracción de Biblia (manual y lote usan el mismo botón)
  assert.match(html, /instruccionContratoBiblia\(\)/);
  assert.match(html, /aplicarContratoBiblia\(CUR_BOOK, obj\)/);
  assert.match(html, /\\"contrato\\":\{\\"protagonistaDeseo\\"/);
  // Y la idea del lote nace ya pidiendo los 4 elementos
  assert.match(html, /contrato del primer capítulo claro: protagonista y su deseo, tono de la historia, voz del narrador, conflicto central/);
});

test("aplicar contrato de la Biblia: guarda los 4 y no pisa con vacíos", () => {
  const libro = { bible: {} };
  const n = aplicarContratoBiblia(libro, { contrato: {
    protagonistaDeseo: " Ana quiere volver a casa ", tono: "suspense",
    vozNarrador: "primera persona", conflicto: "la casa está ocupada",
  }});
  assert.equal(n, 4);
  assert.equal(libro.bible.contrato.protagonistaDeseo, "Ana quiere volver a casa");
  assert.equal(contratoCompleto(libro), true);
  // Respuesta sin contrato o con huecos: no rompe ni borra lo que había
  assert.equal(aplicarContratoBiblia(libro, {}), 0);
  assert.equal(aplicarContratoBiblia(libro, { contrato: { tono: "  " } }), 0);
  assert.equal(libro.bible.contrato.tono, "suspense");
  assert.equal(aplicarContratoBiblia(null, { contrato: {} }), 0);
});

test("prompt capítulo 1: establece los 4 con valores de la Biblia, en escena", () => {
  const ins = instruccionCapitulo1Contrato(libroNuevo());
  assert.match(ins, /CONTRATO DEL PRIMER CAPÍTULO/);
  assert.match(ins, /Loli quiere jubilarse tranquila/);
  assert.match(ins, /comedia cálida con misterio/);
  assert.match(ins, /tercera persona pegada a Loli/);
  assert.match(ins, /un muerto y un inspector/);
  assert.match(ins, /nunca como una ficha/);
  assert.match(ins, /sin romper el estilo ni el género/);
  // Solo en el capítulo 1 de la redacción
  assert.match(html, /idx === 0 \? instruccionCapitulo1Contrato\(targetBook\) : ""/);
});

test("revisión: prompt, evaluación ✓/⚠ e informe solo-aviso", () => {
  const prompt = promptComprobacionContrato(libroNuevo(), "Texto del capítulo uno.");
  assert.match(prompt, /PRIMER CAPÍTULO/);
  assert.match(prompt, /Loli quiere jubilarse/);
  assert.match(prompt, /No reescribas nada/);
  assert.match(prompt, /"protagonistaDeseo":\{"claro":true/);
  const res = evaluarContratoCap1({
    protagonistaDeseo: { claro: true, nota: "se sabe qué quiere" },
    tono: { claro: false, nota: "parece drama y luego es comedia" },
    vozNarrador: { claro: true, nota: "tercera pegada a Loli" },
    // conflicto ausente: cuenta como no claro
  });
  assert.equal(res.length, 4);
  assert.deepEqual(res.map(r => r.claro), [true, false, true, false]);
  const informe = textoInformeContrato(res);
  assert.match(informe, /Contrato del primer capítulo \(2 de 4 claros\)/);
  assert.match(informe, /✓ Protagonista y su deseo/);
  assert.match(informe, /⚠ Tono de la historia/);
  assert.match(informe, /no he reescrito el capítulo 1/);
  // Enganchado en la revisión final, con caché por huella
  assert.match(html, /promptComprobacionContrato\(book, cap1\.texto\)/);
  assert.match(html, /contratoCap1Informe\.huella === huellaCap1/);
  assert.match(html, /job\.contratoTexto/);
});

test("tarjeta UI: 4 elementos, sin definir y marcas de la revisión", () => {
  const libro = libroNuevo();
  libro.contratoCap1Informe = { resultados: evaluarContratoCap1({
    protagonistaDeseo: { claro: true, nota: "ok" },
    tono: { claro: false, nota: "no" },
    vozNarrador: { claro: true, nota: "ok" },
    conflicto: { claro: true, nota: "ok" },
  })};
  const tarjeta = tarjetaContratoHtml(libro);
  assert.match(tarjeta, /Contrato del primer capítulo/);
  assert.match(tarjeta, /Protagonista y su deseo ✓/);
  assert.match(tarjeta, /Tono de la historia ⚠/);
  assert.match(tarjeta, /Loli quiere jubilarse/);
  assert.doesNotMatch(tarjeta, /sin definir/);
});

test("compatibilidad: libro antiguo sin contrato no rompe y muestra sin definir", () => {
  const antiguo = { titulo: "Viejo", bible: {
    genero: ["Misterio"], pov: "primera", tiempo: "presente",
    personajes: [{ nombre: "Ana", descripcion: "" }],
  }, capitulos: [{ titulo: "", texto: "Hola." }] };
  const c = contratoDeLibro(antiguo);
  assert.equal(c.protagonistaDeseo, "");
  assert.equal(c.tono, "Misterio"); // equivalente: género
  assert.equal(c.vozNarrador, "primera, en presente"); // equivalente: POV+tiempo
  assert.equal(c.conflicto, "");
  assert.equal(contratoCompleto(antiguo), false);
  const tarjeta = tarjetaContratoHtml(antiguo);
  assert.match(tarjeta, /sin definir/);
  // El prompt del cap. 1 pide establecer lo que falte, sin inventar ficha
  assert.match(instruccionCapitulo1Contrato(antiguo), /sin definir en la Biblia: establécelo tú/);
  // Libro sin bible siquiera
  assert.deepEqual(contratoDeLibro({}), {
    protagonistaDeseo: "", tono: "", vozNarrador: "", conflicto: "",
  });
  assert.match(tarjetaContratoHtml(null), /sin definir/);
});

test("manual/automático/mixto: lo de David es canon y la IA solo completa el resto", () => {
  const libro = { bible: {} };
  // Por defecto todo automático (lote y libros antiguos no piden nada)
  for (const campo of CONTRATO_CAMPOS) assert.equal(modoContrato(libro, campo.id), "automatico");
  assert.deepEqual(camposContratoPendientes(libro),
    ["protagonistaDeseo", "tono", "vozNarrador", "conflicto"]);
  // David pone a mano protagonista y conflicto; tono y voz quedan automáticos
  assert.equal(fijarContratoElemento(libro, "protagonistaDeseo", "manual", "Loli quiere jubilarse"), true);
  assert.equal(fijarContratoElemento(libro, "conflicto", "manual", "El inspector Valenzuela"), true);
  assert.equal(modoContrato(libro, "protagonistaDeseo"), "manual");
  assert.deepEqual(camposContratoPendientes(libro), ["tono", "vozNarrador"]);
  // El prompt de la Biblia lleva lo manual como canon intocable
  const ins = instruccionContratoBiblia(libro);
  assert.match(ins, /canon intocable/);
  assert.match(ins, /Loli quiere jubilarse/);
  assert.match(ins, /Genera automáticamente solo los elementos que no estén en esa lista/);
  // La IA intenta pisar lo manual y completa lo automático: solo entra lo automático
  const n = aplicarContratoBiblia(libro, { contrato: {
    protagonistaDeseo: "OTRA COSA", tono: "comedia cálida",
    vozNarrador: "tercera irónica", conflicto: "OTRO CONFLICTO",
  }});
  assert.equal(n, 2);
  assert.equal(libro.bible.contrato.protagonistaDeseo, "Loli quiere jubilarse");
  assert.equal(libro.bible.contrato.conflicto, "El inspector Valenzuela");
  assert.equal(libro.bible.contrato.tono, "comedia cálida");
  assert.equal(contratoCompleto(libro), true);
  // Editar a mano en un libro existente: se guarda y manda en adelante
  fijarContratoElemento(libro, "tono", "manual", "humor negro, sin ternura");
  aplicarContratoBiblia(libro, { contrato: { tono: "ternura" } });
  assert.equal(libro.bible.contrato.tono, "humor negro, sin ternura");
  // Volver a automático no borra el texto; la IA podrá regenerarlo
  fijarContratoElemento(libro, "tono", "automatico");
  assert.equal(modoContrato(libro, "tono"), "automatico");
  assert.equal(libro.bible.contrato.tono, "humor negro, sin ternura");
  assert.equal(fijarContratoElemento(libro, "inventado", "manual", "x"), false);
});

test("tarjeta: selector manual/automático por elemento y cableado con guardado", () => {
  const libro = libroNuevo();
  fijarContratoElemento(libro, "tono", "manual", "comedia cálida con misterio");
  const tarjeta = tarjetaContratoHtml(libro);
  for (const campo of CONTRATO_CAMPOS) {
    assert.match(tarjeta, new RegExp('data-contrato-modo="' + campo.id + '"'));
    assert.match(tarjeta, new RegExp('data-contrato-valor="' + campo.id + '"'));
  }
  assert.match(tarjeta, /Lo pongo yo/);
  assert.match(tarjeta, /Automático \(lo pone la IA\)/);
  assert.match(tarjeta, /canon tuyo: la IA lo respeta tal cual/);
  assert.match(html, /fijarContratoElemento\(CUR_BOOK, campo, sel\.value/);
  assert.match(html, /instruccionContratoBiblia\(CUR_BOOK\)/);
});
