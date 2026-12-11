import { test } from "node:test";
import assert from "node:assert/strict";
import { nombrePerfilVisible, debeVolcarStreaming, titulosLibrosConTrabajo } from "../src/storage.js";

// V502: el perfil "Ares Iriarte" pasa a verse como "Iris Alcázar".
// El id interno no cambia (es la clave de guardado); solo el nombre visible.
test("nombrePerfilVisible: Ares Iriarte -> Iris Alcázar", () => {
  assert.equal(nombrePerfilVisible("Ares Iriarte"), "Iris Alcázar");
});

test("nombrePerfilVisible: otros nombres no cambian", () => {
  assert.equal(nombrePerfilVisible("Principal"), "Principal");
  assert.equal(nombrePerfilVisible("Iris Alcázar"), "Iris Alcázar");
  assert.equal(nombrePerfilVisible("np_abc123"), "np_abc123");
});

test("nombrePerfilVisible: valores vacíos no rompen", () => {
  assert.equal(nombrePerfilVisible(""), "");
  assert.equal(nombrePerfilVisible(null), null);
  assert.equal(nombrePerfilVisible(undefined), undefined);
});

test("nombrePerfilVisible: no toca parecidos ni mayúsculas distintas", () => {
  assert.equal(nombrePerfilVisible("Ares"), "Ares");
  assert.equal(nombrePerfilVisible("ares iriarte"), "ares iriarte");
});

// V505: Guardar vuelca el capítulo en streaming sin machacar texto completo.
test("debeVolcarStreaming: capítulo vacío y texto en curso -> vuelca", () => {
  assert.equal(debeVolcarStreaming("", "La puerta se abrió despacio."), true);
  assert.equal(debeVolcarStreaming("   \n", "La puerta se abrió despacio."), true);
  assert.equal(debeVolcarStreaming(null, "Texto nuevo"), true);
});

test("debeVolcarStreaming: streaming más largo que lo guardado -> vuelca", () => {
  assert.equal(debeVolcarStreaming("Texto corto.", "Texto corto. Y bastante más texto recibido."), true);
});

test("debeVolcarStreaming: reescritura a medias no machaca un capítulo completo", () => {
  assert.equal(debeVolcarStreaming("Un capítulo completo y largo ya guardado.", "Reescritura corta"), false);
  assert.equal(debeVolcarStreaming("Mismo tamaño.", "Mismo tamaño!"), false);
});

test("debeVolcarStreaming: sin texto en streaming no vuelca", () => {
  assert.equal(debeVolcarStreaming("", ""), false);
  assert.equal(debeVolcarStreaming("Texto guardado", "   "), false);
  assert.equal(debeVolcarStreaming("Texto guardado", null), false);
});

// V505: títulos de libros con trabajo, para el mensaje de Guardar.
test("titulosLibrosConTrabajo: ejecución y cola, únicos y en orden", () => {
  const libros = [
    { id: "a", titulo: "El jardín de las sombras" },
    { id: "b", titulo: "Libro 2" },
    { id: "c", titulo: "Sin trabajo" }
  ];
  const jobs = [{ bookId: "a" }, { bookId: "b" }, { bookId: "a" }, { bookId: "desconocido" }];
  assert.deepEqual(titulosLibrosConTrabajo(libros, jobs), ["El jardín de las sombras", "Libro 2"]);
});

test("titulosLibrosConTrabajo: acepta el mapa de trabajos por libro", () => {
  const libros = [
    { id: "a", titulo: "El jardín de las sombras" },
    { id: "b", titulo: "El jardín de las sombras" },
    { id: "c", titulo: "" }
  ];
  assert.deepEqual(
    titulosLibrosConTrabajo(libros, { a: { msg: "Redactando" }, b: { msg: "Revisando" }, c: { msg: "En cola" } }),
    ["El jardín de las sombras", "Sin título"]
  );
});

test("titulosLibrosConTrabajo: entradas vacías o inválidas -> []", () => {
  assert.deepEqual(titulosLibrosConTrabajo(null, null), []);
  assert.deepEqual(titulosLibrosConTrabajo([], [{ bookId: "a" }]), []);
  assert.deepEqual(titulosLibrosConTrabajo([{ id: "a", titulo: "A" }], []), []);
});

// V505: cableado en el index.html generado (Guardar todo + botón Humanizar).
import { readFileSync } from "node:fs";
const INDEX_HTML = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V505: Guardar usa guardarTodoAhora y fuerza el disco sin debounce", () => {
  assert.match(INDEX_HTML, /async function guardarTodoAhora\(origen\)/);
  assert.match(INDEX_HTML, /\$\("#btnGuardarManual"\)\.onclick = \(\) => \{ guardarTodoAhora\("cabecera"\); \};/);
  assert.match(INDEX_HTML, /function guardarSeccion\(nombre\) \{ return guardarTodoAhora\(nombre\); \}/);
  assert.match(INDEX_HTML, /window\.NIA_STREAM_ACTUAL = \{ bookId: targetBook\.id, chapterIdx: idx, titulo: resolvedTitle, texto: acum \};/);
  assert.match(INDEX_HTML, /clearTimeout\(DISK_TIMER\);/);
  assert.match(INDEX_HTML, /await writeToDisk\(\);/);
  assert.match(INDEX_HTML, /Guardando todo…/);
});

test("V505: botón Humanizar grande al final de Escribir, antes de la revisión automática", () => {
  const pos = (s) => INDEX_HTML.indexOf(s);
  assert.ok(pos('id="cardSustituirLibro"') < pos('id="niaScoreCard"'));
  assert.ok(pos('id="niaScoreCard"') < pos('id="goToEscribirPublicarBtn"'));
  // La revisión automática (msMasterPipelineCard) se inserta en Escribir
  // justo antes del enlace siguiente, es decir, después del Humanizador.
  assert.match(INDEX_HTML, /sec\.insertBefore\(card, siguiente\)/);
  const boton = INDEX_HTML.match(/<button[^>]*id="btnHumanizarLocal"[^>]*>/);
  assert.ok(boton, "existe btnHumanizarLocal");
  assert.match(boton[0], /flex:1 1 520px/);
  assert.match(boton[0], /min-height:68px/);
  assert.match(boton[0], /font-size:1\.28rem/);
  assert.equal(INDEX_HTML.split('id="btnHumanizarLocal"').length - 1, 1);
  assert.equal(INDEX_HTML.split('id="btnPuntuarIA"').length - 1, 1);
  assert.equal(INDEX_HTML.split('id="btnGuardarManual"').length - 1, 1);
});
