// V536 — Evolución visible del lote e informe diario. David, con
// el lote de 10000 en marcha y vuelta el 20/12/2026: «PERO QUIERO
// QUE SE VEA EVOLUCIÓN» y un informe todos los días a las 20:00.
// La tarjeta enseña barra, libro/fase, terminados, palabras, ritmo
// y estimación; la app deja `_lote_estado.json` en las carpetas de
// copia para que Cuqui lo lea en Drive y mande el informe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LOTE_VERSION, LOTE_ESTADO_FILE, estadoLote, evolucionLote,
  lineasEvolucionLote, estadoLoteParaInforme, actualizarBaseDiaLote,
  formatoDuracionLote, anotarDiarioLote,
} from "../src/lote.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

const DIA = 86400000;
const AHORA = new Date("2026-12-12T11:22:00").getTime();
const VUELTA = new Date("2026-12-20T12:00:00").getTime();
const palabras = (n) => Array(n).fill("palabra").join(" ");
const libro = (id, titulo, caps) => ({
  id, titulo,
  capitulos: caps.map((p) => ({ texto: p ? palabras(p) : "" })),
});
// Fixture sintético: lote de 10000, 2 terminados, 1 en curso
// escribiendo (3 de 30 capítulos), 1 saltado, biblioteca con un
// libro ajeno y el libro de control (no cuenta en el total).
function fixture() {
  const libros = [
    { id: "control", titulo: "Lote de libros automatizado", loteAutomatizado: {}, capitulos: [{ texto: "" }] },
    libro("a", "Cenas de prueba", [100, 100]),
    libro("b", "Banquete de prueba", [150]),
    libro("c", "El libro en curso", [80, 80, 80, 0, 0]),
    libro("d", "El resistente", [10]),
    libro("z", "Libro ajeno al lote", [500]),
  ];
  const estado = estadoLote({
    total: 10000, siguiente: 4, completados: 2, fallos: 1,
    creadoEl: AHORA - 2 * DIA, fechaVuelta: VUELTA,
    creados: [
      { id: "a", titulo: "Cenas de prueba" },
      { id: "b", titulo: "Banquete de prueba" },
      { id: "c", titulo: "El libro en curso" },
      { id: "d", titulo: "El resistente" },
    ],
    actual: { indice: 2, bookId: "c", titulo: "El libro en curso", fase: "Escribiendo capítulos" },
    terminados: [
      { id: "a", titulo: "Cenas de prueba", cuando: AHORA - DIA, palabras: 200 },
      { id: "b", titulo: "Banquete de prueba", cuando: AHORA - 3600000, palabras: 150 },
    ],
    saltados: [{ id: "d", titulo: "El resistente", motivo: "se resistió en la fase «Revisión»" }],
    baseDia: { fecha: "2026-12-12", palabras: 500, desde: AHORA - 3600000 },
    diario: anotarDiarioLote([], "Libro terminado: «Banquete de prueba» (2 de 10000).", AHORA - 3600000),
  });
  return { libros, estado };
}

test("V536: versión y barra de progreso en la tarjeta del lote", () => {
  assert.equal(LOTE_VERSION, "V536");
  assert.match(html, /id="niaVersionBadge"[^>]*>V536<\/span>/);
  assert.match(html, /id="loteProgresoBarra"/);
  assert.match(html, /id="loteEvolucion"/);
  // Refresco en vivo sin recargar, ligero (V508: no si está oculta)
  assert.match(html, /setInterval\(\(\) => \{\s*if \(document\.hidden\) return;\s*if \(loteActivo\(\)\) pintarEstadoLote\(\);/);
});

test("evolución calculada: %, libro y fase, terminados, palabras, ritmo y vuelta", () => {
  const { libros, estado } = fixture();
  const ev = evolucionLote(estado, libros, AHORA);
  assert.equal(ev.activo, true);
  assert.equal(ev.pedidos, 10000);
  assert.equal(ev.completados, 2);
  assert.equal(ev.porcentaje, 0); // 2 de 10000 = 0,0 % redondeado a un decimal
  assert.equal(ev.actual.numero, 3);
  assert.equal(ev.actual.titulo, "El libro en curso");
  assert.equal(ev.actual.fase, "Escribiendo capítulos");
  assert.equal(ev.actual.capitulosConTexto, 3);
  assert.equal(ev.actual.capitulosTotal, 5);
  assert.deepEqual(ev.ultimosTerminados.map((x) => x.titulo),
    ["Cenas de prueba", "Banquete de prueba"]);
  assert.equal(ev.palabrasLote, 200 + 150 + 240 + 10);
  assert.equal(ev.palabrasHoy, 100); // 600 del lote − 500 de base de hoy
  assert.equal(ev.palabrasTotales, 600 + 500); // sin el libro de control
  assert.equal(ev.librosBiblioteca, 5);
  assert.equal(ev.librosPorDia, 1); // 2 libros en 2 días
  assert.ok(ev.palabrasPorHora > 0);
  assert.equal(ev.estimacionVuelta.libros, 2 + 8); // ~8 días hasta el 20/12
  assert.equal(formatoDuracionLote(ev.tiempoTrabajandoMs), "2 día(s)");
  const lineas = lineasEvolucionLote(ev).join("\n");
  assert.match(lineas, /Evolución: 2 de 10\.000 libros terminados/);
  assert.match(lineas, /Ahora: libro 3 de 10\.000 «El libro en curso» — Escribiendo capítulos · capítulos con texto 3 de 5/);
  assert.match(lineas, /Palabras del lote: 600 · hoy: 100/);
  assert.match(lineas, /Ritmo real: 1 libro\(s\)\/día/);
  assert.match(lineas, /Al volver el 20\/12\/2026: a este ritmo llevará unos 10 de 10\.000/);
  assert.match(lineas, /Últimos terminados \(2 en total\): «Cenas de prueba», «Banquete de prueba»/);
  assert.match(lineas, /Saltados por resistentes \(1/);
});

test("lote venido de V535 sin registro de terminados: se deducen sin inventar", () => {
  const { libros, estado } = fixture();
  const viejo = estadoLote({ ...estado, terminados: [], baseDia: null });
  const ev = evolucionLote(viejo, libros, AHORA);
  assert.deepEqual(ev.ultimosTerminados.map((x) => x.titulo),
    ["Cenas de prueba", "Banquete de prueba"]);
  assert.equal(ev.palabrasHoy, null); // sin base de hoy no se inventa
});

test("base de «palabras hoy»: lote nuevo hoy = 0; al cambiar el día se refija", () => {
  const nuevo = actualizarBaseDiaLote(
    estadoLote({ total: 10, creadoEl: AHORA }), 0, AHORA);
  assert.equal(nuevo.baseDia.palabras, 0);
  const manana = AHORA + DIA;
  const refijado = actualizarBaseDiaLote(nuevo, 1234, manana);
  assert.equal(refijado.baseDia.palabras, 1234);
  assert.equal(refijado.baseDia.fecha, "2026-12-13");
  // Mismo día: no se mueve
  assert.equal(actualizarBaseDiaLote(refijado, 9999, manana + 3600000).baseDia.palabras, 1234);
});

test("_lote_estado.json: contenido legible para el informe, sin textos ni claves", () => {
  const { libros, estado } = fixture();
  const destinos = [
    { destino: "disco principal", carpeta: "NOVELAIA", ultimoGuardadoOk: "2026-12-12T10:21:00.000Z", error: "" },
    { destino: "segunda carpeta", carpeta: "Iris Alcázar", ultimoGuardadoOk: "2026-12-12T10:21:00.000Z", error: "" },
  ];
  const datos = estadoLoteParaInforme(estado, libros, AHORA, destinos, "V536");
  const releido = JSON.parse(JSON.stringify(datos)); // legible tal cual
  assert.equal(LOTE_ESTADO_FILE, "_lote_estado.json");
  assert.equal(releido.versionApp, "V536");
  assert.equal(releido.loteActivo, true);
  assert.equal(releido.pedidos, 10000);
  assert.equal(releido.completados, 2);
  assert.equal(releido.libroActual.titulo, "El libro en curso");
  assert.equal(releido.libroActual.fase, "Escribiendo capítulos");
  assert.deepEqual(releido.titulosTerminados, ["Cenas de prueba", "Banquete de prueba"]);
  assert.equal(releido.palabrasLote, 600);
  assert.equal(releido.palabrasHoy, 100);
  assert.equal(releido.ritmo.librosPorDia, 1);
  assert.equal(releido.estimacionVuelta.libros, 10);
  assert.equal(releido.ultimosGuardados.length, 2);
  assert.equal(releido.diarioUltimas.length, 1);
  assert.ok(releido.resumen.length >= 5);
  const texto = JSON.stringify(releido);
  assert.doesNotMatch(texto, /palabra palabra/); // ningún texto de capítulos
  assert.doesNotMatch(texto, /apiKey|clave|password/i);
});

test("la app escribe _lote_estado.json en cada minuto y tras cada fase/libro", () => {
  // Escritor único por la cadena de reserva (todas las carpetas)
  assert.match(html, /async function niaEscribirEstadoLoteInforme\(\)/);
  assert.match(html, /await writeFileIn\(LOTE_ESTADO_FILE, JSON\.stringify\(datos, null, 1\)\)/);
  // Guardado de cada minuto: camino con cambios y sin cambios
  const disco = html.slice(html.indexOf("async function niaDiscoGuardar"));
  assert.ok((disco.match(/niaEscribirEstadoLoteInforme/g) || []).length >= 2);
  // Tras cada fase/libro: guardarEstadoLote → scheduleDiskSave → writeDirtyNow
  const sucio = html.slice(html.indexOf("async function writeDirtyNow"), html.indexOf("function marcarCarpetaPendiente"));
  assert.match(sucio, /niaEscribirEstadoLoteInforme/);
});

test("reanudación tras actualización a V536 sin perder progreso ni duplicar", () => {
  const { libros, estado } = fixture();
  // Estado guardado por V535 (sin terminados/baseDia) → V536 lo lee,
  // sigue con el libro en curso y no crea otro ni repite terminados.
  const guardadoV535 = JSON.parse(JSON.stringify({ ...estado, terminados: undefined, baseDia: undefined }));
  const releido = estadoLote(guardadoV535);
  assert.equal(releido.total, 10000);
  assert.equal(releido.completados, 2);
  assert.equal(releido.siguiente, 4);
  assert.equal(releido.actual.bookId, "c");
  assert.equal(releido.creados.length, 4);
  // Al terminar el libro en curso se registra una sola vez aunque
  // la finalización se repita tras una recarga.
  const registrar = (s) => estadoLote({
    ...s, completados: s.completados + 1, actual: null,
    terminados: s.terminados.some((x) => x.id === "c")
      ? s.terminados
      : [...s.terminados, { id: "c", titulo: "El libro en curso", cuando: AHORA, palabras: 240 }],
  });
  const una = registrar(releido);
  assert.equal(una.terminados.filter((x) => x.id === "c").length, 1);
  // El orquestador reanuda el actual y registra terminados sin duplicar
  assert.match(html, /Reanudar el libro en curso \(recarga\/actualización\/pausa\)/);
  assert.match(html, /terminados: \(s\.terminados \|\| \[\]\)\.some\(x => x\.id === libro\.id\)/);
  // La evolución tras reanudar sigue contando lo mismo
  const ev = evolucionLote(releido, libros, AHORA);
  assert.equal(ev.completados, 2);
  assert.equal(ev.actual.numero, 3);
});
