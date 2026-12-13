// V538 — Editar a mano en el modo lectura. David (2026-12-12):
// «Quiere en el modo lectura, poder editar la novela a mano, para
// cambiar pequeñas cosas». Fixtures limpios, nunca libros reales.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  EDICION_VERSION, EDICION_HISTORIAL_MAX, contarPalabrasEdicion,
  normalizarTextoEdicion, libroOcupadoEdicion, aplicarEdicionManual,
  nombreCopiaCapituloAntes, contenidoCopiaCapituloAntes,
  guardadoEdicionConfirmado,
} from "../src/edicion.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const capFixture = () => ({
  titulo: "La llegada",
  texto: "Loli entró en la residencia.\n\n§§ El pasillo\n\nOlía a sopa y a cera.",
  resumen: "resumen viejo", resumenLen: 42,
});

test("V541: versión, botón y panel de edición en el lector", () => {
  assert.equal(EDICION_VERSION, "V541");
  assert.match(html, /id="niaVersionBadge"[^>]*>V541<\/span>/);
  assert.match(html, /id="btnReaderEdit"[^>]*>✏️ Editar a mano<\/button>/);
  assert.match(html, /id="readerEditPanel"/);
  assert.match(html, /id="readerEditTexto"/);
  assert.match(html, /id="readerEditTitulo"/);
  assert.match(html, /id="btnReaderEditSave"[^>]*>💾 Guardar cambios<\/button>/);
  assert.match(html, /id="btnReaderEditCancel"[^>]*>Cancelar<\/button>/);
  assert.match(html, /id="readerEditCount"/);
  assert.match(html, /id="readerEditStatus"/);
  // El módulo va inyectado en el bundle y la UI enganchada.
  assert.match(html, /\/\/ src\/edicion\.js — V541/);
  assert.match(html, /function niaReaderEditarGuardar\(\)/);
  assert.match(html, /niaReaderEditInit\(\); \/\/ V537/);
});

test("editar: aplica solo ese capítulo y guarda la versión anterior", () => {
  const cap = capFixture();
  const otro = { titulo: "Otro", texto: "No tocar." };
  const res = aplicarEdicionManual(cap,
    "Loli entró en la residencia Deus lo vol.\n\n§§ El pasillo\n\nOlía a sopa, a cera y a miedo.",
    { fecha: "2026-12-12T21:10:00.000Z", nuevoTitulo: "La llegada a Deus lo vol" });
  assert.equal(res.ok, true);
  assert.match(cap.texto, /Deus lo vol/);
  assert.equal(cap.titulo, "La llegada a Deus lo vol");
  assert.equal(cap.resumenLen, -1);
  assert.equal(cap.editadoAMano, "2026-12-12T21:10:00.000Z");
  assert.equal(cap.historialManual.length, 1);
  assert.equal(cap.historialManual[0].titulo, "La llegada");
  assert.match(cap.historialManual[0].texto, /Olía a sopa y a cera\./);
  assert.equal(otro.texto, "No tocar.");
  assert.ok(res.palabrasDespues > res.palabrasAntes);
});

test("cancelar / sin cambios: no se toca nada ni se gasta historial", () => {
  const cap = capFixture();
  const antes = JSON.stringify(cap);
  const res = aplicarEdicionManual(cap, cap.texto, { nuevoTitulo: cap.titulo });
  assert.equal(res.ok, false);
  assert.equal(res.sinCambios, true);
  assert.equal(JSON.stringify(cap), antes);
});

test("historial del capítulo: máximo 5 versiones, las más recientes", () => {
  const cap = capFixture();
  for (let i = 1; i <= 7; i++) {
    aplicarEdicionManual(cap, "Versión " + i + " del texto.", { fecha: "2026-12-12T21:0" + i + ":00.000Z" });
  }
  assert.equal(cap.historialManual.length, EDICION_HISTORIAL_MAX);
  assert.match(cap.historialManual[0].texto, /Versión 2/);
  assert.match(cap.historialManual.at(-1).texto, /Versión 6/);
  assert.equal(cap.texto, "Versión 7 del texto.");
});

test("formato: párrafos y §§ se conservan; solo se normaliza lo imprescindible", () => {
  assert.equal(normalizarTextoEdicion("Uno.\r\n\r\n§§ Dos  \r\nTres.\n\n"),
    "Uno.\n\n§§ Dos\nTres.");
  assert.equal(contarPalabrasEdicion("  una  dos\n\ntres "), 3);
  assert.equal(contarPalabrasEdicion(""), 0);
});

test("capítulo ocupado por la IA: ese libro se bloquea, otro no", () => {
  const cola = [{ bookId: "lote-1", label: "Escribir capítulos" }];
  const enMarcha = { bookId: "lote-2", label: "Revisión total" };
  assert.equal(libroOcupadoEdicion("lote-1", cola, enMarcha, {}).ocupado, true);
  assert.equal(libroOcupadoEdicion("lote-2", cola, enMarcha, {}).ocupado, true);
  assert.equal(libroOcupadoEdicion("lote-3", cola, enMarcha,
    { "lote-3": { msg: "Humanizando" } }).ocupado, true);
  assert.equal(libroOcupadoEdicion("libro-libre", cola, enMarcha, {}).ocupado, false);
  assert.equal(libroOcupadoEdicion("", cola, enMarcha, {}).ocupado, false);
  // La UI avisa y no aplica si la IA trabaja en ese libro.
  assert.match(html, /La IA está trabajando en/);
  assert.match(html, /tu texto se queda en el cuadro/);
});

test("copia previa para Exportados: nombre y contenido con el texto anterior", () => {
  const cap = capFixture();
  assert.equal(nombreCopiaCapituloAntes("365 días para no matar a nadie", 0),
    "antes-de-editar-365-dias-para-no-matar-a-nadie-capitulo-1.txt");
  const contenido = contenidoCopiaCapituloAntes("Libro de prueba", 2, cap, "2026-12-12T21:10:00.000Z");
  assert.match(contenido, /ANTES de editarlo a mano/);
  assert.match(contenido, /Capítulo: 3 — La llegada/);
  assert.match(contenido, /Olía a sopa y a cera\./);
});

test("fallo de guardado: sin destino que confirme no se da por guardado", () => {
  assert.equal(guardadoEdicionConfirmado([
    { id: "principal", ok: false }, { id: "driveOAuth", ok: "timeout" },
  ]).ok, false);
  assert.equal(guardadoEdicionConfirmado([]).ok, false);
  assert.equal(guardadoEdicionConfirmado([
    { id: "principal", ok: true }, { id: "segunda", ok: false },
  ]).ok, true);
  assert.equal(guardadoEdicionConfirmado([
    { id: "principal", ok: "sin-cambios" },
  ]).ok, true);
  // La UI deja el editor abierto con el texto y botón de reintento.
  assert.match(html, /NINGUNA carpeta ha confirmado el guardado/);
  assert.match(html, /Reintentar guardar/);
  assert.match(html, /guardado verificado/);
});
