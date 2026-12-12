// V516 — Recuadro «💬 Dile a la IA qué hacer» (orden de David
// 2026-12-11 19:51) y rescate al arrancar (fallo real 19:52: reinicia
// y solo ve «Nueva novela 0/30 · 0 pal.» y «El susurro del espejo
// 0/30 · 0 pal.», carpeta NOVELAIA conectada y guardando cada minuto,
// sin aviso de rescate visible).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ORDENES_VERSION, interpretarPorPalabras, validarPlanIA,
  construirPromptOrden, planATrabajos, textoPlan,
  esOrdenDestructiva, MENSAJE_DESTRUCTIVA,
} from "../src/ordenes.js";
import { extraerJsonIA, pedirJsonEscalado } from "../src/jsonia.js";
import {
  decisionRescateArranque, resumenLibrosPorPerfil, debeSembrarAhora,
  hayLibrosReales, nombreArchivoPerfil, claveCopiasPerfil,
} from "../src/storage.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

const LIBROS = [
  { id: "a", titulo: "El jardín de las sombras", capsHechos: 30, capsTotal: 30, tieneCaratula: true, faltasBtns: ["btnRunAllThreeTotal"] },
  { id: "b", titulo: "El Banquete en las Nubes", capsHechos: 12, capsTotal: 30, tieneCaratula: false, faltasBtns: ["btnAutoWriteBook"] },
  { id: "c", titulo: "Nueva novela", capsHechos: 0, capsTotal: 30, tieneCaratula: false, faltasBtns: ["btnExtractBibleFull", "btnGenChaptersOutline", "btnAutoWriteBook"] },
];

// ---------- Órdenes: interpretación por palabras (respaldo) ----------
test("V516 respaldo: las cuatro órdenes de ejemplo de David", () => {
  assert.equal(ORDENES_VERSION, "V535");
  assert.deepEqual(interpretarPorPalabras("Revísame todos los libros", LIBROS, "a").acciones,
    [{ accion: "revisar", alcance: "todos" }]);
  assert.deepEqual(interpretarPorPalabras("Continúa con todos los capítulos que faltan", LIBROS, "a").acciones,
    [{ accion: "continuar", alcance: "todos" }]);
  assert.deepEqual(interpretarPorPalabras("Hazme la carátula de todos", LIBROS, "a").acciones,
    [{ accion: "caratula", alcance: "todos" }]);
  assert.deepEqual(interpretarPorPalabras("Revisa este libro", LIBROS, "a").acciones,
    [{ accion: "revisar", alcance: "este" }]);
  assert.deepEqual(interpretarPorPalabras("hazme la carátula de los que no tienen", LIBROS, "a").acciones,
    [{ accion: "caratula", alcance: "todos", soloSinCaratula: true }]);
  assert.deepEqual(interpretarPorPalabras("revisa El Banquete en las Nubes", LIBROS, "a").acciones,
    [{ accion: "revisar", alcance: "libro", libroId: "b" }]);
  assert.equal(interpretarPorPalabras("cuéntame un chiste", LIBROS, "a"), null);
});

test("V516 respaldo: orden combinada «revísame todos y hazme la carátula de todos»", () => {
  const plan = interpretarPorPalabras("revísame todos y hazme la carátula de todos", LIBROS, "a");
  assert.deepEqual(plan.acciones, [
    { accion: "revisar", alcance: "todos" },
    { accion: "caratula", alcance: "todos" },
  ]);
});

// ---------- Órdenes: plan del motor ----------
test("V516 motor simulado: prosa + ``` con el plan se valida y se encola tras confirmar", async () => {
  const prompt = construirPromptOrden("revísame todos y hazme la carátula de todos", LIBROS, "a");
  assert.match(prompt, /El jardín de las sombras/);
  assert.match(prompt, /12\/30 capítulos/);
  assert.match(prompt, /sin carátula/);
  assert.match(prompt, /"accion":"revisar"/);
  // Motor simulado que responde como Gemma a veces: prosa y bloque.
  const llamar = async () =>
    "Claro, este es el plan:\n```json\n{\"acciones\":[{\"accion\":\"revisar\",\"alcance\":\"todos\"}," +
    "{\"accion\":\"caratula\",\"alcance\":\"todos\",\"soloSinCaratula\":true},]}\n```\n¿Lo hago?";
  const r = await pedirJsonEscalado({ llamar });
  const plan = validarPlanIA(r.obj, LIBROS, "a");
  assert.deepEqual(plan.acciones, [
    { accion: "revisar", alcance: "todos" },
    { accion: "caratula", alcance: "todos", soloSinCaratula: true },
  ]);
  const trabajos = planATrabajos(plan, LIBROS, "a");
  const texto = textoPlan(plan, trabajos, LIBROS, "a");
  assert.match(texto, /He entendido: revisar todos los libros \(3\) y hacer la carátula de los 2 libro\(s\) que no tienen carátula/);
  assert.match(texto, /trabajo\(s\) para la cola/);
  // Revisar b y c encola antes lo que les falta; carátula solo sin ella.
  const claves = trabajos.map((t) => t.btnId + "|" + t.libroId);
  assert.ok(claves.includes("btnAutoWriteBook|b"));
  assert.ok(claves.indexOf("btnAutoWriteBook|b") < claves.indexOf("btnRunAllThreeTotal|b"));
  assert.ok(claves.includes("btnExtractBibleFull|c"));
  assert.ok(claves.includes("btnGenCoverArt|b"));
  assert.ok(claves.includes("btnGenCoverArt|c"));
  assert.ok(!claves.includes("btnGenCoverArt|a")); // a ya tiene carátula
  assert.equal(new Set(claves).size, claves.length); // sin duplicados
});

test("V516 motor: basura o acciones inventadas no dan plan (se pasa al respaldo)", () => {
  assert.equal(extraerJsonIA("no sé qué quieres decir"), null);
  assert.equal(validarPlanIA({ acciones: [{ accion: "borrar", alcance: "todos" }] }, LIBROS, "a"), null);
  assert.equal(validarPlanIA({ acciones: [] }, LIBROS, "a"), null);
  assert.equal(validarPlanIA(null, LIBROS, "a"), null);
  // Libro inventado por el motor: cae a «este», nunca a un libro falso.
  const plan = validarPlanIA(
    { acciones: [{ accion: "revisar", alcance: "libro", libro: "El libro que no existe" }] }, LIBROS, "a");
  assert.deepEqual(plan.acciones, [{ accion: "revisar", alcance: "este" }]);
});

test("V516 plan a trabajos: continuar solo donde faltan capítulos; completar solo lo que falta", () => {
  const cont = planATrabajos(
    interpretarPorPalabras("continúa con todos los capítulos que faltan", LIBROS, "a"), LIBROS, "a");
  assert.deepEqual(cont.map((t) => t.libroId), ["b", "c"]); // a está completo
  const comp = planATrabajos(
    { acciones: [{ accion: "completar", alcance: "todos" }] }, LIBROS, "a");
  assert.deepEqual(comp.map((t) => t.btnId + "|" + t.libroId), [
    "btnRunAllThreeTotal|a", "btnAutoWriteBook|b",
    "btnExtractBibleFull|c", "btnGenChaptersOutline|c", "btnAutoWriteBook|c",
  ]);
  const hum = planATrabajos(
    interpretarPorPalabras("humaniza este libro", LIBROS, "b"), LIBROS, "b");
  assert.deepEqual(hum.map((t) => t.btnId + "|" + t.libroId), ["niaHumanizarLocal|b"]);
});

test("V516 órdenes destructivas: rechazadas siempre, sin plan", () => {
  for (const orden of ["borra todos los libros", "elimina este libro",
                       "rehaz todos los capítulos", "vacía la carpeta"]) {
    assert.equal(esOrdenDestructiva(orden), true, orden);
    assert.equal(interpretarPorPalabras(orden, LIBROS, "a"), null, orden);
  }
  assert.equal(esOrdenDestructiva("quita los marcadores de IA de este libro"), false);
  assert.match(MENSAJE_DESTRUCTIVA, /nunca se borran libros ni texto/);
});

test("V516 integración recuadro: visible, ejemplos, plan antes de encolar, historial", () => {
  assert.match(html, /Dile a la IA qué hacer/);
  assert.match(html, /niaOrdenTexto/);
  assert.match(html, /Revísame todos los libros/);
  assert.match(html, /Continúa con todos los capítulos que faltan/);
  assert.match(html, /Hazme la carátula de todos/);
  assert.match(html, /niaOrdenHacerlo/);
  assert.match(html, /No se ha encolado nada/);
  assert.match(html, /nIA_studio_v5:ordenes_ia/);
  assert.match(html, /JOB_HANDLERS\.niaHumanizarLocal/);
  // Nada se encola al enviar: enqueueJob solo aparece en el ayudante
  // compartido que «Hacerlo» (y el buzón del móvil V527) invocan.
  const enviar = html.slice(html.indexOf("async function niaOrdenEnviar"),
                            html.indexOf("function niaEncolarTrabajosOrden"));
  assert.ok(!enviar.includes("enqueueJob("));
});

// ---------- Rescate al arrancar: el fallo exacto de David ----------
const libroReal = (id, titulo, perfil, palabras) => ({
  id, titulo, perfil, numCaps: 30,
  capitulos: [{ titulo: "Capítulo 1", texto: "palabra ".repeat(palabras).trim() }],
});
const libroVacio = (id, titulo, perfil) => ({
  id, titulo, perfil, numCaps: 30,
  capitulos: [{ titulo: "", texto: "" }],
});

test("V516 rescate exacto: carpeta con libros reales de A, perfil vacío B activo", () => {
  const carpeta = [
    libroReal("a1", "El jardín de las sombras", "Ares Iriarte", 5000),
    libroReal("a2", "El Banquete en las Nubes", "Ares Iriarte", 3000),
    libroVacio("s1", "Nueva novela", "Principal"),
    libroVacio("s2", "El susurro del espejo", "Principal"),
  ];
  const activos = carpeta.filter((b) => b.perfil === "Principal");
  const d = decisionRescateArranque({
    perfilActivo: "Principal", librosActivos: activos,
    librosCarpeta: carpeta, permiso: "granted",
  });
  assert.equal(d.mostrar, true);
  assert.equal(d.tipo, "otro-perfil");
  assert.equal(d.destino.perfil, "Ares Iriarte");
  assert.equal(d.destino.libros, 2);
  assert.equal(d.destino.palabras, 8000);
  assert.deepEqual(d.destino.titulos, ["El jardín de las sombras", "El Banquete en las Nubes"]);
  assert.equal(d.bloquearEscrituraDisco, true);
  // El guardado de cada minuto de B no toca los archivos de A:
  // índice/estado aislados por perfil (Principal ya no comparte).
  assert.equal(nombreArchivoPerfil("_indice.json", "Ares Iriarte"), "_indice.json");
  assert.equal(nombreArchivoPerfil("_estado.json", "Ares Iriarte"), "_estado.json");
  assert.equal(nombreArchivoPerfil("_indice.json", "Principal"), "_indice_Principal.json");
  assert.equal(nombreArchivoPerfil("_estado.json", "Principal"), "_estado_Principal.json");
  assert.notEqual(claveCopiasPerfil("Principal"), claveCopiasPerfil("Ares Iriarte"));
  // Y en la app: banner grande con botón de un clic + guardas de escritura.
  assert.match(html, /Aquí solo hay libros vacíos/);
  assert.match(html, /Ir a mi perfil con mis libros/);
  assert.match(html, /window\.nIAbrirPerfil/);
  assert.match(html, /rescate-perfil-vacio/);
  assert.match(html, /en la carpeta hay además/);
});

test("V516 rescate: perfil con texto no avisa; permiso y sin carpeta sí", () => {
  const conTexto = [libroReal("a1", "El jardín de las sombras", "Ares Iriarte", 100)];
  assert.equal(decisionRescateArranque({
    perfilActivo: "Ares Iriarte", librosActivos: conTexto,
    librosCarpeta: conTexto, permiso: "granted",
  }).mostrar, false);
  const vacios = [libroVacio("s1", "Nueva novela", "Principal")];
  const permiso = decisionRescateArranque({
    perfilActivo: "Principal", librosActivos: vacios, librosCarpeta: [], permiso: "prompt",
  });
  assert.deepEqual([permiso.mostrar, permiso.tipo, permiso.bloquearEscrituraDisco],
    [true, "permiso", true]);
  const sinCarpeta = decisionRescateArranque({
    perfilActivo: "Principal", librosActivos: vacios, librosCarpeta: [], permiso: "sin-carpeta",
  });
  assert.deepEqual([sinCarpeta.mostrar, sinCarpeta.tipo], [true, "sin-carpeta"]);
  assert.match(html, /Recargar desde la carpeta \(dar permiso\)/);
  // Primer uso de verdad (nada en ningún sitio): sin banner.
  assert.equal(decisionRescateArranque({
    perfilActivo: "Principal", librosActivos: vacios, librosCarpeta: vacios, permiso: "granted",
  }).mostrar, false);
});

test("V516 siembra: nunca libros de ejemplo si ya hay libros reales en algún sitio", () => {
  assert.equal(debeSembrarAhora("Principal", false), true);  // primer uso
  assert.equal(debeSembrarAhora("Principal", true), false);  // ya hay reales
  assert.equal(debeSembrarAhora("Ares Iriarte", true), false);
  assert.equal(debeSembrarAhora("np_nuevo", false), false);
  assert.equal(hayLibrosReales([libroVacio("s", "Nueva novela", "Principal")]), false);
  assert.equal(hayLibrosReales([libroReal("a", "Real", "Ares Iriarte", 10)]), true);
  assert.match(html, /debeSembrarAhora\(yoPerfil, hayRealesEnNavegador\)/);
});

test("V516 reinicio: el perfil recordado con libros gana al vacío; versión visible", () => {
  // En la cabecera de arranque: si el perfil que abriría está vacío y
  // el recordado tiene texto, se abre el recordado y se recuerda.
  assert.match(html, /__PERFIL_RESCATADO/);
  assert.match(html, /nIA_perfil_activo/);
  // Versión a la vista en cabecera y barra lateral.
  assert.match(html, /id="niaVersionBadge"[^>]*>V535<\/span> <span id="brandBook"/);
  assert.match(html, /Tus libros <span[^>]*>· V530<\/span>/);
  const resumen = resumenLibrosPorPerfil([
    libroReal("a", "Uno", "Ares Iriarte", 10),
    libroVacio("s", "Nueva novela", "Principal"),
  ]);
  assert.equal(resumen[0].perfil, "Ares Iriarte");
  assert.equal(resumen[0].palabras, 10);
});
