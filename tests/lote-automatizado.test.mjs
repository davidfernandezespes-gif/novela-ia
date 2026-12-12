// V535 — Lote de libros automatizado. David elige el número de
// libros (10, 20, 100, 1000, 10000, los que sea), el trabajo se
// titula «Lote de libros automatizado» y cada libro se hace entero
// solo: idea → Biblia y personajes → escaleta → escribir →
// revisión → carátula, uno detrás de otro y reanudable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LOTE_VERSION, LOTE_TITULO, LOTE_FASES, LOTE_GRANDE,
  nombreLoteAutomatizado, validarNumeroLote, estimacionLote,
  specLoteEn, tituloUnicoLote, estadoLote, textoEstadoLote, faseDeBtnLote,
} from "../src/lote.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V535: versión y título del lote en la tarjeta", () => {
  assert.equal(LOTE_VERSION, "V536");
  assert.equal(LOTE_TITULO, "Lote de libros automatizado");
  assert.match(html, /id="niaVersionBadge"[^>]*>V536<\/span>/);
  assert.match(html, /<strong>Lote de libros automatizado<\/strong>/);
  // El trabajo en curso se nombra así en barra y cola, no «Libro 32»
  assert.match(html, /mostrarEnBarra\("📚 " \+ LOTE_TITULO/);
  assert.match(html, /" \(" \+ LOTE_TITULO \+ "\)"/);
});

test("nombre del libro de control: exacto, y numerado si ya existe otro", () => {
  assert.equal(nombreLoteAutomatizado([]), "Lote de libros automatizado");
  assert.equal(nombreLoteAutomatizado(["Otro libro"]), "Lote de libros automatizado");
  assert.equal(nombreLoteAutomatizado(["Lote de libros automatizado"]), "Lote de libros automatizado 2");
  assert.equal(
    nombreLoteAutomatizado(["Lote de libros automatizado", "lote de libros automatizado 2"]),
    "Lote de libros automatizado 3");
});

test("número libre: 10, 20, 100, 1000, 10000 sin tope; grande pide confirmación", () => {
  for (const n of [10, 20, 100, 1000, 10000]) {
    const v = validarNumeroLote(n);
    assert.equal(v.ok, true, String(n));
    assert.equal(v.total, n);
  }
  assert.equal(validarNumeroLote(10).grande, false);
  assert.equal(validarNumeroLote(LOTE_GRANDE).grande, true);
  assert.equal(validarNumeroLote(10000).grande, true);
  assert.equal(validarNumeroLote(0).ok, false);
  assert.equal(validarNumeroLote("").ok, false);
  assert.equal(validarNumeroLote("abc").ok, false);
  // La tarjeta ya no capa a 300 y la confirmación extra nombra el número exacto
  assert.doesNotMatch(html, /id="loteTotalInp"[^>]*max=/);
  assert.doesNotMatch(html, /loteTotalInp"\)\.value[\s\S]{0,80}Math\.min\(300/);
  assert.match(html, /Confirmación extra: son " \+ v\.total \+ " libros/);
});

test("estimación honesta de tiempo y espacio antes de empezar", () => {
  const e10 = estimacionLote(10);
  assert.match(e10.texto, /10 libro\(s\)/);
  assert.match(e10.texto, /horas|días/);
  const e10000 = estimacionLote(10000);
  assert.match(e10000.texto, /años/);
  assert.match(e10000.texto, /GB/);
  assert.match(e10000.texto, /pausar o cancelar/);
});

test("specs progresivas: ~15% trilogías sin construir miles de libros", () => {
  const gens = ["Fantasía", "Romance", "Terror"];
  // 200 libros → 10 trilogías (30 libros, el 15%)
  const partes = [];
  for (let i = 0; i < 200; i++) { const sp = specLoteEn(i, 200, gens); if (sp.parte) partes.push(sp); }
  assert.equal(partes.length, 30);
  assert.deepEqual(partes.slice(0, 3).map(s => s.parte), [1, 2, 3]);
  assert.equal(partes[0].gen, partes[1].gen);   // la trilogía comparte género
  assert.equal(specLoteEn(30, 200, gens).parte, 0);
  // 10000: la spec del último se calcula igual de barata, sin lista
  const ultima = specLoteEn(9999, 10000, gens);
  assert.equal(ultima.indice, 9999);
  assert.ok(gens.includes(ultima.gen));
  // Variedad de orientación/formato/intensidad/pov
  const orients = new Set(Array.from({ length: 20 }, (_, i) => specLoteEn(i, 20, gens).orient));
  assert.ok(orients.size >= 3);
});

test("títulos sin repetir contra la biblioteca y dentro del lote", () => {
  assert.equal(tituloUnicoLote("La casa azul", []), "La casa azul");
  assert.equal(tituloUnicoLote("La casa azul", ["la casa azul"]), "La casa azul (2)");
  assert.equal(tituloUnicoLote("La casa azul", ["La casa azul", "La casa azul (2)"]), "La casa azul (3)");
  assert.equal(tituloUnicoLote("El niño", ["EL NINO"]), "El niño (2)");   // sin acentos
  assert.equal(tituloUnicoLote("", []), "Libro sin título");
});

test("fases completas por libro, en orden, incluida carátula", () => {
  assert.deepEqual(LOTE_FASES.map(f => f.id),
    ["idea", "biblia", "escaleta", "escribir", "revision", "caratula"]);
  assert.equal(faseDeBtnLote("btnExtractBibleFull"), "Biblia y personajes");
  assert.equal(faseDeBtnLote("btnGenCoverArt"), "Carátula");
  // El orquestador encola lo que falta y después la carátula, con
  // prompt guardado en la ficha y estado según motor de imagen
  assert.match(html, /async function completarLibroLote/);
  assert.match(html, /libro\.caratulaPrompt = buildEditorialCoverPromptText\(libro\)/);
  assert.match(html, /caratulaEstado = hayMotorImagen \? "generando con motor de imagen" : "prompt listo"/);
  assert.match(html, /enqueueJob\("Carátula · " \+ libro\.titulo/);
});

test("estado y progreso X de Y, con fase y libro en curso", () => {
  const s = estadoLote({
    total: 200, siguiente: 3, completados: 2,
    actual: { indice: 2, bookId: "b3", titulo: "La casa azul", fase: "Escribiendo capítulos" },
    creados: [{ id: "b1", titulo: "Uno" }, { id: "b2", titulo: "Dos" }, { id: "b3", titulo: "La casa azul" }],
  });
  assert.equal(s.terminado, false);
  const t = textoEstadoLote(s);
  assert.match(t, /Lote de libros automatizado: 2 de 200/);
  assert.match(t, /libro 3 de 200 «La casa azul» — Escribiendo capítulos/);
  assert.match(textoEstadoLote({ total: 10, completados: 10 }), /terminado ✓ 10 de 10/);
  assert.match(textoEstadoLote({ total: 10, completados: 3, cancelado: true }), /cancelado/);
  assert.match(textoEstadoLote({ total: 10, completados: 3, pausado: true }), /en pausa/);
});

test("reanudación sin duplicados: el libro en curso se continúa", () => {
  // Estado guardado a mitad: siguiente ya avanzó y actual apunta al
  // libro creado; al reanudar no se crea otro ni se repite el índice
  const s = estadoLote({
    total: 10000, siguiente: 1, completados: 0,
    actual: { indice: 0, bookId: "b1", titulo: "Primero", fase: "Revisión" },
    creados: [{ id: "b1", titulo: "Primero" }],
  });
  assert.equal(s.siguiente, 1);
  assert.equal(s.actual.bookId, "b1");
  assert.match(html, /Reanudar el libro en curso/);
  assert.match(html, /function reanudarLoteAutomatizado/);
  assert.match(html, /resumeSavedQueue\(\); if \(typeof reanudarLoteAutomatizado/);
  // No re-encolar fases ni carátula ya en cola al reanudar
  assert.match(html, /yaEnCola/);
  assert.match(html, /caratulaYaEnCola/);
  // Pausa y cancelar desde la tarjeta, guardando el estado
  assert.match(html, /id="btnLotePausa"/);
  assert.match(html, /id="btnLoteCancelar"/);
  assert.match(html, /guardarEstadoLote\(control\)/);
});

test("creación progresiva: un libro cada vez, guardando tras cada parte", () => {
  // El orquestador crea el libro solo cuando le toca y guarda el
  // estado en el libro de control (ordenador) antes de completarlo
  assert.match(html, /const sp = specLoteEn\(i, s\.total/);
  assert.match(html, /DB_BOOKS\.libros\.push\(libro\)/);
  assert.match(html, /scheduleDiskSave\(\[libro\.id\]\)/);
  // El libro de control es el activo al empezar: David ve el título
  assert.match(html, /switchToBook\(control\)/);
  // Y no se completa como novela ni entra en «lo que falta»
  assert.match(html, /if \(b && b\.loteAutomatizado\) return f;/);
});

// ---------- Modo desatendido (V535) ----------
import {
  CADENA_RESERVA_GUARDADO, cadenaReservaDestinos, esperaReintentoDestino,
  anotarDiarioLote, textoDiarioLote, decisionDesatendido,
  registrarFalloLibroLote, ritmoLote, LOTE_MAX_FALLOS_LIBRO,
} from "../src/lote.js";

test("desatendido: un destino que falla no para el lote, se usa el siguiente", () => {
  const cadena = cadenaReservaDestinos([
    { id: "principal", etiqueta: "Disco", ok: false, motivo: "permiso perdido" },
    { id: "segunda", etiqueta: "Segunda carpeta", ok: true },
    { id: "driveOAuth", etiqueta: "Drive", ok: false, motivo: "sin conexión" },
  ]);
  assert.equal(cadena.hayDondeGuardar, true);
  assert.equal(cadena.pararGeneracion, false);
  assert.deepEqual(cadena.okEn, ["Segunda carpeta"]);
  assert.equal(cadena.fallidos.length, 2);
  // La cadena escrita en la app, en orden
  assert.match(CADENA_RESERVA_GUARDADO[0], /disco principal/);
  assert.match(CADENA_RESERVA_GUARDADO.at(-1), /descarga automática/);
  // writeFileIn intenta cada carpeta por su lado, no para en la principal
  assert.match(html, /cadena de reserva: disco principal/);
  assert.match(html, /if \(!okEn\.length\) throw/);
  assert.doesNotMatch(html, /sin carpeta principal con permiso no se puede escribir/);
});

test("desatendido: todos los destinos caídos = pausa con reintento y reanudación", () => {
  const cadena = cadenaReservaDestinos([
    { id: "principal", ok: false }, { id: "segunda", ok: false }, { id: "driveOAuth", ok: "timeout" },
  ]);
  assert.equal(cadena.hayDondeGuardar, false);
  assert.equal(cadena.pararGeneracion, true);
  assert.match(html, /async function esperarGuardadoLote/);
  assert.match(html, /pauso la generación \(no escribo en el vacío\) y reintento en 1 minuto/);
  assert.match(html, /comprobarGuardadoLote\(control\)/);
  // Exportados/correo y descarga como últimos recursos, una vez por corte
  assert.match(html, /niaGuardarExportado\(nombre, datos/);
  assert.match(html, /LOTE_DESCARGA_HECHA/);
  // Espera creciente con tope, sin bucles infinitos
  assert.equal(esperaReintentoDestino(0), 60000);
  assert.ok(esperaReintentoDestino(3) > esperaReintentoDestino(1));
  assert.equal(esperaReintentoDestino(99), 60 * 60000);
});

test("desatendido: libro resistente se salta, se anota y se sigue", () => {
  let estado = { total: 1000, siguiente: 1, creados: [{ id: "b1", titulo: "Atascado" }] };
  let reg;
  for (let i = 0; i < LOTE_MAX_FALLOS_LIBRO; i++) {
    reg = registrarFalloLibroLote(estado, "b1", "Atascado", "JSON inválido");
    estado = reg.estado;
  }
  assert.equal(reg.saltar, true);
  assert.equal(estado.saltados.length, 1);
  assert.equal(estado.saltados[0].titulo, "Atascado");
  // No termina hasta reintentarlo al final
  assert.equal(estadoLote({ ...estado, completados: 999 }).terminado, false);
  assert.equal(estadoLote({ ...estado, completados: 999, reintentoFinal: true }).terminado, true);
  assert.match(html, /lo salto, sigo con el siguiente y lo reintento al final del lote/);
  assert.match(html, /Reintento final de los libros saltados/);
  // Vigilante sin progreso
  assert.match(html, /45 minutos sin progreso; reinicio la tarea/);
});

test("desatendido: ningún diálogo bloquea a mitad; diario registra decisiones", () => {
  assert.equal(decisionDesatendido("borrar el libro").accion, "no-hacer");
  assert.equal(decisionDesatendido("confirmación del usuario").accion, "seguir-seguro");
  // Los confirm del lote son solo antes de arrancar y al cancelar a mano
  const lote = html.slice(html.indexOf("async function prepararLote"), html.indexOf("function reanudarLoteAutomatizado"));
  assert.match(lote, /window\.confirm/);
  const ejecutor = html.slice(html.indexOf("async function ejecutarLoteAutomatizado"), html.indexOf("async function prepararLote"));
  assert.doesNotMatch(ejecutor, /window\.confirm|confirm\(/);
  // Diario de a bordo con tope y texto con hora
  let diario = [];
  for (let i = 0; i < 250; i++) diario = anotarDiarioLote(diario, "paso " + i, 1700000000000 + i * 60000);
  assert.equal(diario.length, 200);
  assert.match(textoDiarioLote(diario, 2), /paso 249/);
  assert.match(html, /Diario de a bordo/);
  assert.match(html, /No pediré ayuda a mitad/);
});

test("desatendido: ritmo real y estimación al volver; límites honestos", () => {
  const ahora = 1700000000000;
  const r = ritmoLote(
    { total: 1000, completados: 100, creadoEl: ahora - 2 * 86400000 },
    ahora, ahora + 8 * 86400000);
  assert.equal(r.librosPorDia, 50);
  assert.equal(r.alVolver, 500);   // «quizá no sean mil, pero que lleve quinientos»
  assert.match(r.texto, /al volver llevará unos 500 de 1000/);
  assert.match(html, /id="loteVueltaInp"/);
  assert.match(html, /desactiva la suspensión de Windows/);
  assert.match(html, /si se va la luz, se cierra el navegador o Windows reinicia, la app no puede resucitar sola/);
});
