// V540 — Mercado y venta. David (2026-12-13) pegó un texto de
// estrategia comercial: nicho hambriento, serie/universo,
// portada y sinopsis que venden en miniatura, lectores cero sin
// piedad, lista de correo, números KDP y cuota diaria. Datos
// KDP corregidos y verificados 2026-12-13: banda 70 % en
// Amazon.es 2,69–12,99 €, Kindle+ (antes Kindle Unlimited),
// KDP Select exclusividad 90 días + KENP + 5 días gratis,
// declaración de contenido IA. Fixtures limpios, sin libros
// reales y sin publicar nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MERCADO_VERSION, MERCADO_CAMPOS, esConsumoRapido, mercadoDeLibro,
  modoMercado, fijarMercadoElemento, incluirPaginaFinal,
  fijarIncluirPaginaFinal, instruccionMercadoBiblia,
  aplicarMercadoBiblia, instruccionMercadoIdea,
  instruccionMercadoEscaleta, codigosGeneroPortada,
  instruccionPortadaMercado, precioSugeridoKdp, paquetePublicacion,
  fichaLanzamiento, textoFichaLanzamiento, paginaFinalTexto,
  comprobacionesMercado, promptLectorCeroMercado, evaluarMercado,
  textoInformeMercado, textoCuotaDiaria, tarjetaMercadoHtml,
} from "../src/mercado.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

const libro = (genero, subgenero = [], caps = []) => ({
  titulo: "Prueba de venta",
  bible: { genero, subgenero, sinopsis: "", braindump: "", personajes: [] },
  capitulos: caps,
});
const capPalabras = (n) => ({ titulo: "Cap", texto: Array(n).fill("palabra").join(" ") });

test("V540: versión, módulo en el bundle y tarjeta en la Biblia", () => {
  assert.equal(MERCADO_VERSION, "V540");
  assert.match(html, /id="niaVersionBadge"[^>]*>V540<\/span>/);
  assert.match(html, /\/\/ src\/mercado\.js — V540/);
  assert.match(html, /id="mercadoCard"/);
  assert.match(html, /id="mercadoBox"/);
  assert.match(html, /tarjetaMercadoHtml\(CUR_BOOK\)/);
  assert.match(html, /instruccionMercadoBiblia\(CUR_BOOK\)/);
  assert.match(html, /aplicarMercadoBiblia\(CUR_BOOK, obj\)/);
  assert.match(html, /instruccionMercadoEscaleta\(libro, start, end, totalCaps\)/);
  assert.match(html, /instruccionMercadoIdea\(sp\)/);
  assert.match(html, /instruccionPortadaMercado\(LIB\)/);
  assert.match(html, /promptLectorCeroMercado\(book, materialMercado\)/);
  assert.match(html, /textoCuotaDiaria\(ev\.palabrasHoy\)/);
});

test("libro antiguo sin mercado: sin definir, sin tocar nada", () => {
  const viejo = libro(["Comedia"]);
  const m = mercadoDeLibro(viejo);
  assert.ok(Object.values(m).every(v => v === ""));
  assert.match(tarjetaMercadoHtml(viejo), /sin definir todavía/);
  assert.equal(aplicarMercadoBiblia(viejo, { sinopsis: "x" }), 0);
  assert.equal(viejo.bible.mercado, undefined);
  assert.equal(incluirPaginaFinal(viejo), true);
});

test("prompt Biblia: nicho, serie, sinopsis de venta y KDP corregido", () => {
  const p = instruccionMercadoBiblia(libro(["Romance y Erótica"], ["Dark romance"]));
  assert.match(p, /nicho hambriento concreto/);
  assert.match(p, /si escribes para todo el mundo, no le vendes a nadie/i);
  assert.match(p, /lector voraz/);
  assert.match(p, /serie o universo/);
  assert.match(p, /gancho de continuidad/);
  assert.match(p, /3 segundos/);
  assert.match(p, /sinopsis de venta/);
  assert.match(p, /sin copiar ninguna portada concreta ni marcas/);
  assert.match(p, /lista de correo/);
  assert.match(p, /2,69 y 12,99 €/);
  assert.match(p, /Kindle\+ \(antes Kindle Unlimited/);
  assert.match(p, /exclusividad digital de 90 días renovables/);
  assert.match(p, /5 días gratis por periodo/);
  assert.match(p, /declaración obligatoria en KDP del contenido generado por IA/);
  assert.match(p, /"mercado":\{/);
  assert.match(p, /"declaracionIA"/);
  assert.doesNotMatch(p, /9,99 € \(70/);
});

test("manual/automático: lo de David es canon intocable", () => {
  const b = libro(["Misterio y Thriller"]);
  fijarMercadoElemento(b, "nicho", "manual", "Thriller doméstico de madres lectoras nocturnas");
  fijarMercadoElemento(b, "paginaFinal", "manual", "Apúntate en https://ejemplo.invalid/lista");
  assert.equal(modoMercado(b, "nicho"), "manual");
  const guardados = aplicarMercadoBiblia(b, { mercado: {
    nicho: "OTRO NICHO QUE NO DEBE PISAR",
    paginaFinal: "OTRA PÁGINA QUE NO DEBE PISAR",
    sinopsisVenta: "Gancho de venta de prueba.",
    precioKdp: "4,99 €",
  }});
  assert.equal(guardados, 2);
  assert.equal(mercadoDeLibro(b).nicho, "Thriller doméstico de madres lectoras nocturnas");
  assert.match(mercadoDeLibro(b).paginaFinal, /ejemplo\.invalid/);
  assert.match(instruccionMercadoBiblia(b), /canon intocable/);
  assert.match(instruccionMercadoBiblia(b), /Thriller doméstico de madres/);
});

test("idea del lote: nicho desde el nacimiento y serie enlazada", () => {
  const suelto = instruccionMercadoIdea({ gen: "Fantasía", parte: 0 });
  assert.match(suelto, /nicho hambriento concreto/);
  assert.match(suelto, /puerta a serie/);
  const parte1 = instruccionMercadoIdea({ gen: "Romance", parte: 1 });
  assert.match(parte1, /parte 1 de una trilogía/);
  assert.match(parte1, /gancho de continuidad/);
  const parte2 = instruccionMercadoIdea({ gen: "Romance", parte: 2 });
  assert.match(parte2, /mismo nicho, mismos personajes\/universo/);
  assert.match(html, /planSerie: "Trilogía/);
});

test("escaleta: retención y gancho solo en el último bloque", () => {
  const b = libro(["Thriller"]);
  fijarMercadoElemento(b, "nicho", "manual", "thriller doméstico");
  fijarMercadoElemento(b, "ganchoContinuidad", "manual", "la vecina guarda la segunda llave");
  const temprano = instruccionMercadoEscaleta(b, 1, 10, 30);
  assert.match(temprano, /lector voraz del nicho/);
  assert.doesNotMatch(temprano, /segunda llave/);
  const final = instruccionMercadoEscaleta(b, 21, 30, 30);
  assert.match(final, /último capítulo/);
  assert.match(final, /segunda llave/);
});

test("portada: códigos del género y miniatura de móvil", () => {
  assert.match(codigosGeneroPortada(libro(["Romance"], ["Dark romance"])), /romance oscuro/);
  assert.match(codigosGeneroPortada(libro([], ["Thriller doméstico"])), /thriller doméstico/);
  assert.match(codigosGeneroPortada(libro(["Comedia"])), /sátira\/comedia/);
  const p = instruccionPortadaMercado(libro(["Romance"], ["Dark romance"]));
  assert.match(p, /3 segundos/);
  assert.match(p, /gritar el género exacto/);
  assert.match(p, /legible en miniatura/);
  assert.match(p, /no copies ninguna portada concreta, ni marcas/);
});

test("precio KDP: sugerido dentro de 2,69–12,99 y aviso si se sale", () => {
  assert.equal(precioSugeridoKdp(libro([], [], [capPalabras(1000)])), "2,99 €");
  assert.equal(precioSugeridoKdp(libro([], [], [capPalabras(70000)])), "4,99 €");
  const b = libro(["Romance"], ["Dark romance"], [capPalabras(70000)]);
  fijarMercadoElemento(b, "precioKdp", "manual", "14,99 €");
  assert.match(fichaLanzamiento(b).avisoPrecio, /Fuera de la banda 2,69–12,99/);
  fijarMercadoElemento(b, "precioKdp", "manual", "4,99 €");
  assert.match(fichaLanzamiento(b).avisoPrecio, /Dentro de la banda 2,69–12,99/);
});

test("ficha: Kindle+, exclusividad, declaración IA y paquete", () => {
  const b = libro(["Romance"], ["Dark romance"], [capPalabras(5000)]);
  assert.equal(esConsumoRapido(b), true);
  const f = fichaLanzamiento(b);
  assert.match(f.kindleUnlimited, /Kindle\+ \(antes Kindle Unlimited\)/);
  assert.match(f.kindleUnlimited, /KENP/);
  assert.match(f.avisoExclusividad, /exclusividad digital/);
  assert.match(f.avisoExclusividad, /90 días/);
  assert.match(f.avisoExclusividad, /5 días/);
  assert.match(f.declaracionIA, /Declarar en KDP el contenido generado por IA/);
  const texto = textoFichaLanzamiento(b);
  assert.match(texto, /Paquete de publicación \(3 de 7 piezas listas\)/);
  assert.match(texto, /✓ EPUB del libro/);
  assert.match(texto, /○ Portada/);
  assert.match(texto, /○ Sinopsis de venta/);
  assert.match(texto, /tu botón Publicar\. La app no publica nada/);
  const completo = libro(["Romance"], [], [capPalabras(5000)]);
  completo.caratulaDataUrl = "data:image/png;base64,AAAA";
  completo.bible.mercado = {
    sinopsisVenta: "Gancho.", categoriasKdp: "Romance oscuro",
    palabrasClaveKdp: "dark romance, mafia, enemies to lovers",
  };
  const pq = paquetePublicacion(completo);
  assert.equal(pq.completo, true);
  assert.equal(pq.listas, 7);
});

test("página final: genérica sin inventar direcciones, manual manda, apagable", () => {
  const b = libro(["Fantasía"]);
  const generica = paginaFinalTexto(b);
  assert.match(generica, /lista de correo/);
  assert.match(generica, /relato corto inédito o el primer capítulo del siguiente libro/);
  assert.doesNotMatch(generica, /https?:\/\//);
  assert.doesNotMatch(generica, /@/);
  fijarMercadoElemento(b, "paginaFinal", "manual", "Mi texto con mi enlace.");
  assert.equal(paginaFinalTexto(b), "Mi texto con mi enlace.");
  fijarIncluirPaginaFinal(b, false);
  assert.equal(paginaFinalTexto(b), "");
  // Cableado en exportaciones EPUB/DOCX/PDF
  assert.match(html, /pagina_final\.xhtml/);
  assert.match(html, /paginaFinalDocx/);
  assert.match(html, /Antes de que te vayas/);
});

test("lector cero: comprobaciones, evaluación e informe que solo avisa", () => {
  const b = libro(["Thriller"]);
  const p = promptLectorCeroMercado(b, "ESCALETA: cap 1...");
  assert.match(p, /lector cero sin piedad/);
  assert.match(p, /dónde te aburriste/);
  assert.equal(comprobacionesMercado().length, 4);
  const r = evaluarMercado({
    puntosAburrimiento: { claro: false, nota: "capítulos 7-9 se arrastran" },
    ritmoSinCaida: { claro: true, nota: "bien" },
    promesaCumplida: { claro: "sí", nota: "cumple" },
    ganchoSiguiente: { claro: false, nota: "final cerrado sin puerta" },
  });
  assert.deepEqual(r.map(x => x.claro), [false, true, true, false]);
  const informe = textoInformeMercado(r);
  assert.match(informe, /2 de 4 bien/);
  assert.match(informe, /capítulos 7-9/);
  assert.match(informe, /no he reescrito ningún capítulo/);
});

test("cuota diaria: contador amable sin presión", () => {
  assert.match(textoCuotaDiaria(1000), /1\.000 de 1\.000 palabras \(100 %\) ✓ meta cumplida/);
  assert.match(textoCuotaDiaria(250), /250 de 1\.000 palabras \(25 %\)/);
  assert.match(textoCuotaDiaria(0), /70\.000 palabras sale en unos 2 meses/);
  assert.match(tarjetaMercadoHtml(libro(["Comedia"], [], [capPalabras(30000)])),
    /te faltan unos 40 días para las 70\.000/);
});

test("tarjeta: campos, ficha, paquete y aviso de no publicar", () => {
  const t = tarjetaMercadoHtml(libro(["Romance"], ["Dark romance"]));
  assert.match(t, /Mercado y venta/);
  assert.match(t, /data-mercado-modo="nicho"/);
  assert.match(t, /data-mercado-modo="declaracionIA"/);
  assert.match(t, /data-mercado-pagina-final="1"/);
  assert.match(t, /Ficha de lanzamiento \(orientativa, no publica nada ni promete ventas\)/);
  assert.match(t, /Paquete de publicación/);
  assert.match(t, /la app no publica en Amazon ni conecta cuentas/);
  assert.equal(MERCADO_CAMPOS.length, 14);
});
