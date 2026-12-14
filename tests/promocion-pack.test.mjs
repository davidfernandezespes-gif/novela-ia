// V541 — Pack de promoción (@johanna.48, presentación en
// redes). Su oficio ya entró en V539 y mercado/venta en V540;
// esto aplica lo que quedaba: tarjetas de personaje, frase
// gancho de una línea, «si amas…», tropos visibles, estética
// coherente y llamada a la acción simple. Fixtures limpios, sin
// libros reales y sin publicar en redes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PROMOCION_VERSION, PROMOCION_CAMPOS, promocionDeLibro,
  modoPromocion, fijarPromocionElemento, instruccionPromocionBiblia,
  promptPackPromocion, aplicarPromocionBiblia, estadoPackPromocion,
  textosCopiablesPromocion, textoPackPromocion, tarjetaPromocionHtml,
} from "../src/promocion.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

const libro = () => ({
  titulo: "Verano sin ataduras",
  bible: {
    genero: ["Romance"], subgenero: [],
    sinopsis: "Naya y Koen se conocen un verano en España.",
    braindump: "", personajes: [
      { nombre: "Naya", descripcion: "Dulce e indecisa, busca su camino." },
      { nombre: "Koen", descripcion: "Problemático, con sueños que nadie entiende." },
    ],
    mercado: {
      generoExacto: "romance de verano juvenil",
      nicho: "lectoras de romance veraniego",
      promesaComercial: "un verano que cambia dos vidas",
      sinopsisVenta: "Juró que era solo un verano…",
    },
  },
  capitulos: [],
});

const packIA = () => ({ promocion: {
  fraseGancho: "Juraste que solo buscabas una aventura de verano sin ataduras… pero él quiere un futuro a tu lado.",
  tropos: "romance de verano, fecha de caducidad, segundas oportunidades, él se enamora primero",
  siAmas: "Si amas los romances de verano con fecha de caducidad y los chicos que se quedan, este libro es para ti.",
  esteticaVibra: "Paleta cálida de atardecer, ilustración de la pareja y tipografía redondeada en todas las piezas.",
  tarjetasPersonaje: "Naya: dulce, un poquito indecisa, aprendiendo que su paz vale más; conflicto: elegir su propio camino.\nKoen: un poco problemático, con sueños que nadie más entiende; conflicto: reescribir su futuro.",
  textoPresentacionLibro: "☀️ Un verano en España, decisiones inesperadas y dos personas que no saben qué quieren.\nSi amas el romance con fecha de caducidad, este es el tuyo.",
  textoPresentacionPersonaje: "🌸 Conoce a Naya: dulce, indecisa y decidida a encontrar su paz.",
  textoGanchoCapitulo: "«Solo era un verano», se repitió. Y entonces él se quedó.",
  llamadaAccion: "Link en mi bio para leerlo 📖",
} });

test("V543: versión, módulo en el bundle y tarjeta en la Biblia", () => {
  assert.equal(PROMOCION_VERSION, "V543");
  assert.match(html, /id="niaVersionBadge"[^>]*>V543<\/span>/);
  assert.match(html, /\/\/ src\/promocion\.js — V543/);
  assert.match(html, /id="promocionCard"/);
  assert.match(html, /tarjetaPromocionHtml\(CUR_BOOK\)/);
  assert.match(html, /instruccionPromocionBiblia\(CUR_BOOK\)/);
  assert.match(html, /aplicarPromocionBiblia\(CUR_BOOK, obj\)/);
});

test("libro antiguo sin pack: sin definir, nada inventado ni tocado", () => {
  const b = { titulo: "Viejo", bible: { personajes: [] }, capitulos: [] };
  const p = promocionDeLibro(b);
  assert.equal(PROMOCION_CAMPOS.length, 9);
  assert.ok(PROMOCION_CAMPOS.every(c => p[c.id] === ""));
  assert.deepEqual(estadoPackPromocion(b),
    { completo: false, listos: 0, total: 9, faltan: PROMOCION_CAMPOS.map(c => c.id) });
  assert.deepEqual(textosCopiablesPromocion(b), []);
  assert.equal(textoPackPromocion(b), "");
  assert.match(tarjetaPromocionHtml(b), /Pack sin definir todavía/);
  assert.equal(b.bible.promocion, undefined);
});

test("manual/automático: lo de David es canon y la IA no lo pisa", () => {
  const b = libro();
  assert.equal(modoPromocion(b, "fraseGancho"), "automatico");
  fijarPromocionElemento(b, "fraseGancho", "manual", "  Mi gancho, tal cual.  ");
  fijarPromocionElemento(b, "llamadaAccion", "manual", "En mi web, enlace en bio");
  assert.equal(promocionDeLibro(b).fraseGancho, "Mi gancho, tal cual.");
  const n = aplicarPromocionBiblia(b, packIA());
  assert.equal(n, 7);
  assert.equal(promocionDeLibro(b).fraseGancho, "Mi gancho, tal cual.");
  assert.equal(promocionDeLibro(b).llamadaAccion, "En mi web, enlace en bio");
  assert.match(promocionDeLibro(b).tropos, /fecha de caducidad/);
  assert.equal(estadoPackPromocion(b).completo, true);
  // Volver a automático no borra el texto.
  fijarPromocionElemento(b, "fraseGancho", "automatico");
  assert.equal(promocionDeLibro(b).fraseGancho, "Mi gancho, tal cual.");
  assert.equal(fijarPromocionElemento(b, "inventado", "manual", "x"), false);
});

test("aplicar pack: forma directa, respuestas viejas y vacíos", () => {
  const b = libro();
  assert.equal(aplicarPromocionBiblia(b, null), 0);
  assert.equal(aplicarPromocionBiblia(b, { sinopsis: "sin pack" }), 0);
  assert.equal(aplicarPromocionBiblia(b, { promocion: { fraseGancho: "  " } }), 0);
  assert.equal(aplicarPromocionBiblia(b, packIA().promocion), 9);
  assert.equal(estadoPackPromocion(b).listos, 9);
});

test("instrucción de Biblia y prompt suelto: reglas sin duplicar mercado", () => {
  const b = libro();
  fijarPromocionElemento(b, "tropos", "manual", "mis tropos");
  const ins = instruccionPromocionBiblia(b);
  assert.match(ins, /frase gancho de UNA línea/);
  assert.match(ins, /tarjetas de personaje/);
  assert.match(ins, /3-4 rasgos con gancho/);
  assert.match(ins, /si amas X, este libro es para ti/);
  assert.match(ins, /nunca títulos, autores ni marcas ajenas/);
  assert.match(ins, /SIN inventar enlaces/);
  assert.match(ins, /No repitas la sinopsis de venta ni la ficha KDP/);
  assert.match(ins, /"promocion":\{/);
  assert.match(ins, /canon intocable/);
  assert.match(ins, /mis tropos/);

  const prompt = promptPackPromocion(b);
  assert.match(prompt, /Verano sin ataduras/);
  assert.match(prompt, /romance de verano juvenil/);
  assert.match(prompt, /Naya: Dulce e indecisa/);
  assert.match(prompt, /contexto, no la copies/);
  assert.match(prompt, /SOLO JSON válido/);
});

test("textos copiables: orden, llamada a la acción pegada sin duplicar", () => {
  const b = libro();
  aplicarPromocionBiblia(b, packIA());
  const piezas = textosCopiablesPromocion(b);
  assert.deepEqual(piezas.map(p => p.id), [
    "fraseGancho", "tropos", "siAmas", "tarjetasPersonaje",
    "textoPresentacionLibro", "textoPresentacionPersonaje",
    "textoGanchoCapitulo", "llamadaAccion",
  ]);
  const libroTxt = piezas.find(p => p.id === "textoPresentacionLibro").texto;
  assert.ok(libroTxt.endsWith("Link en mi bio para leerlo 📖"));
  const pack = textoPackPromocion(b);
  assert.match(pack, /Pack de promoción — «Verano sin ataduras»/);
  assert.match(pack, /## Tarjetas de personaje/);
  assert.equal((pack.match(/Link en mi bio para leerlo/g) || []).length, 4);
});

test("tarjeta: campos, copiar con un toque y generar; nada se publica", () => {
  const b = libro();
  aplicarPromocionBiblia(b, packIA());
  const t = tarjetaPromocionHtml(b);
  assert.match(t, /<strong>Promoción<\/strong>/);
  assert.match(t, /Pack completo ✓ \(9 de 9 piezas\)/);
  for (const c of PROMOCION_CAMPOS) {
    assert.match(t, new RegExp(`data-promocion-modo="${c.id}"`));
    assert.match(t, new RegExp(`data-promocion-copiar="${c.id}"`));
  }
  assert.match(t, /data-promocion-generar="1"/);
  assert.match(t, /data-promocion-copiar-todo="1"/);
  assert.match(t, /publicar en redes lo haces tú/);
  // Cableado en la app: copiar y generar con guardado verificado.
  assert.match(html, /data-promocion-copiar/);
  assert.match(html, /promptPackPromocion\(CUR_BOOK\)/);
  assert.match(html, /navigator\.clipboard\.writeText\(texto\)/);
});

test("lote: pack automático al terminar, sin bloquear si falla", () => {
  assert.match(html, /fase: "Promoción"/);
  assert.match(html, /promptPackPromocion\(libro\)/);
  assert.match(html, /libro\.promocionEstado = "pendiente"/);
  assert.match(html, /queda pendiente y se reintentará; el lote sigue/);
  assert.match(html, /estadoPackPromocion\(libro\)\.completo/);
});
