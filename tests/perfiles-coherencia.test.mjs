// V512 — Perfiles aislados, revisión al arrancar sin falsos avisos y
// reinicio que carga los libros reales de David.
// David creó un perfil nuevo («que no debería haber nada») y le salió
// «Revisión al arrancar» con «El susurro del espejo» y «Nueva novela»
// («Tiene 1 capítulos en la lista, pero se han pedido 30»). Y al
// reiniciar, su perfil solo cargaba esos dos: el perfil elegido vivía
// en sessionStorage, se perdía al cerrar y la app arrancaba en
// «Principal», que no ve los libros del dueño «Ares Iriarte».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  duenoLibro, librosDelPerfil, esPerfilNuevoVacio, debeSembrarLibrosEjemplo,
  nombreArchivoPerfil, claveCopiasPerfil, textoCapitulos,
  diagnosticarCoherencia, aplicarCorreccionCoherencia,
  filtrarAvisosIgnorados, registrarAvisosIgnorados, fusionarLibros,
} from "../src/storage.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

function libro(id, titulo, perfil, numCaps, textos) {
  return {
    id, titulo, perfil, numCaps, actualizado: 1000,
    escenas: [],
    capitulos: (textos || [""]).map((t) => ({ titulo: "", texto: t, resumen: "", resumenLen: -1 })),
  };
}
const TEXTO = "palabra ".repeat(60).trim();

test("V512 perfil nuevo: vacío de verdad, sin sembrar libros de ejemplo", () => {
  assert.equal(esPerfilNuevoVacio("np_abc123"), true);
  assert.equal(esPerfilNuevoVacio("Ares Iriarte"), false);
  assert.equal(debeSembrarLibrosEjemplo("np_abc123"), false);
  assert.equal(debeSembrarLibrosEjemplo("Otro perfil"), false);
  assert.equal(debeSembrarLibrosEjemplo("Principal"), true);
  assert.equal(debeSembrarLibrosEjemplo("Ares Iriarte"), true);
  // En la app: la siembra está condicionada y el arranque sin libros
  // no revienta (CUR_BOOK puede ser null, estado vacío).
  assert.match(html, /debeSembrarAhora\(yoPerfil, hayRealesEnNavegador\)/);
  assert.match(html, /CUR_BOOK = DB_BOOKS\.libros\.find\(x => x\.id === DB_BOOKS\.activo\) \|\| DB_BOOKS\.libros\[0\] \|\| null/);
  assert.match(html, /function pintarSinLibros\(\)/);
});

test("V512 aislamiento: cada perfil solo ve sus libros; el legado es de Ares Iriarte", () => {
  const libros = [
    libro("a", "El jardín de las sombras", "Ares Iriarte", 30, [TEXTO]),
    libro("b", "El Banquete en las Nubes", undefined, 30, [TEXTO]), // sin dueño: legado
    libro("c", "Libro del perfil nuevo", "np_xyz", 30, [TEXTO]),
    libro("d", "Libro de Principal", "Principal", 30, [TEXTO]),
  ];
  assert.equal(duenoLibro(libros[1]), "Ares Iriarte");
  assert.deepEqual(librosDelPerfil(libros, "Ares Iriarte").map((b) => b.id), ["a", "b"]);
  assert.deepEqual(librosDelPerfil(libros, "np_xyz").map((b) => b.id), ["c"]);
  assert.deepEqual(librosDelPerfil(libros, "Principal").map((b) => b.id), ["d"]);
  // Cambiar de perfil carga solo lo suyo: la revisión tampoco mira otros.
  assert.equal(diagnosticarCoherencia(libros, "np_xyz").length, 0);
});

test("V512 archivos de estado y copias por perfil, sin huérfanos del histórico", () => {
  assert.equal(nombreArchivoPerfil("_indice.json", "Ares Iriarte"), "_indice.json");
  assert.equal(nombreArchivoPerfil("_estado.json", "Principal"), "_estado_Principal.json"); // V516: Principal ya no comparte índice/estado con el histórico
  assert.equal(nombreArchivoPerfil("_indice.json", "Principal"), "_indice_Principal.json");
  assert.equal(nombreArchivoPerfil("_indice.json", "np_xyz"), "_indice_np_xyz.json");
  assert.equal(nombreArchivoPerfil("_estado.json", "np_xyz"), "_estado_np_xyz.json");
  assert.equal(claveCopiasPerfil("Ares Iriarte"), "nia_backups_v499");
  assert.equal(claveCopiasPerfil("np_xyz"), "nia_backups_v499@np_xyz");
});

test("V512 libro en curso no avisa: 1 capítulo en la lista de 30 pedidos es normal", () => {
  const enCurso = libro("a", "El susurro del espejo", "Ares Iriarte", 30, [""]);
  const empezado = libro("b", "Nueva novela", "Ares Iriarte", 30, [TEXTO]);
  empezado.escenas = [{ titulo: "Cap 1", que: "Empieza" }]; // escaleta más corta: normal
  assert.deepEqual(diagnosticarCoherencia([enCurso, empezado], "Ares Iriarte"), []);
  assert.equal(textoCapitulos(1), "1 capítulo");
  assert.equal(textoCapitulos(30), "30 capítulos");
});

test("V512 inconsistencias reales sí avisan, con corrección explicada", () => {
  const sobran = libro("a", "Sobran", "Ares Iriarte", 2, [TEXTO, TEXTO + " dos", TEXTO + " tres"]);
  const hueco = libro("b", "Hueco", "Ares Iriarte", 30, [TEXTO, "", TEXTO + " tres"]);
  const dup = libro("c", "Duplicado", "Ares Iriarte", 30, [TEXTO, TEXTO]);
  const danado = libro("d", "Dañado", "Ares Iriarte", 0, [TEXTO]);
  danado.capitulos.push(null);
  const avisos = diagnosticarCoherencia([sobran, hueco, dup, danado], "Ares Iriarte");
  const tipos = avisos.map((a) => a.tipo).sort();
  assert.deepEqual(tipos, ["capitulos-duplicados", "datos-danados", "hueco-en-medio", "sobran-con-texto"]);
  const s = avisos.find((a) => a.tipo === "sobran-con-texto");
  assert.match(s.texto, /subir el número pedido a 3 \(no se borra ningún texto\)/);
  assert.equal(aplicarCorreccionCoherencia(sobran, s.fix), true);
  assert.equal(sobran.numCaps, 3);
  assert.equal(sobran.capitulos.length, 3); // no se borra texto
  const d = avisos.find((a) => a.tipo === "datos-danados");
  assert.equal(aplicarCorreccionCoherencia(danado, d.fix), true);
  assert.ok(danado.numCaps >= 1);
  assert.ok(danado.capitulos.every((c) => c && typeof c === "object"));
  // Tras aplicar, el aviso desaparece: al reabrir no vuelve a salir.
  const despues = diagnosticarCoherencia([sobran, danado], "Ares Iriarte");
  assert.equal(despues.filter((a) => a.fix).length, 0);
});

test("V512 «Ahora no» se recuerda; solo reavisa si la situación cambia", () => {
  const hueco = libro("b", "Hueco", "Ares Iriarte", 30, [TEXTO, "", TEXTO + " tres"]);
  const avisos = diagnosticarCoherencia([hueco], "Ares Iriarte");
  assert.equal(avisos.length, 1);
  const ignorados = registrarAvisosIgnorados({}, avisos);
  assert.deepEqual(filtrarAvisosIgnorados(diagnosticarCoherencia([hueco], "Ares Iriarte"), ignorados), []);
  // La situación cambia (otro hueco más): la firma cambia y reavisa.
  hueco.capitulos.push({ titulo: "", texto: "", resumen: "", resumenLen: -1 });
  hueco.capitulos.push({ titulo: "", texto: TEXTO + " cinco", resumen: "", resumenLen: -1 });
  assert.equal(filtrarAvisosIgnorados(diagnosticarCoherencia([hueco], "Ares Iriarte"), ignorados).length, 1);
  // En la app, «Ahora no» guarda la decisión en la clave por perfil.
  assert.match(html, /coherIgnoradosGuardar\(registrarAvisosIgnorados\(coherIgnoradosLeer\(\), lista\)\)/);
});

test("V512 reinicio: el perfil recuerda quién era y carga todos sus libros del disco", () => {
  // El perfil elegido se recuerda en localStorage (sessionStorage se
  // pierde al reiniciar y la app caía en «Principal»).
  assert.match(html, /localStorage\.getItem\("nIA_perfil_activo"\)/);
  assert.match(html, /localStorage\.setItem\("nIA_perfil_activo", id\)/);
  // Fusión memoria↔disco: el estado incompleto de dos libros de
  // ejemplo no tapa los libros reales que hay en la carpeta.
  const semillas = [
    libro("s1", "El susurro del espejo", "Ares Iriarte", 30, [""]),
    libro("s2", "Nueva novela", "Ares Iriarte", 30, [""]),
  ];
  const enDisco = [
    libro("a", "El jardín de las sombras", "Ares Iriarte", 30, [TEXTO]),
    libro("b", "El Banquete en las Nubes", "Ares Iriarte", 30, [TEXTO]),
    libro("c", "Otro libro real", undefined, 30, [TEXTO]),
  ];
  const fusion = fusionarLibros(semillas, librosDelPerfil(enDisco, "Ares Iriarte"));
  const titulos = fusion.libros.map((b) => b.titulo);
  assert.ok(titulos.includes("El jardín de las sombras"));
  assert.ok(titulos.includes("El Banquete en las Nubes"));
  assert.ok(titulos.includes("Otro libro real"));
});

test("V512 nunca pisar el disco con un estado sin fusionar; rescate visible", () => {
  // Hasta leer y fusionar la carpeta, no se escribe en disco.
  assert.match(html, /let DISCO_CARGADO = false;/);
  assert.match(html, /if \(DIR_HANDLE && !FILE_PENDING && !DISCO_CARGADO\) return; {3}\/\/ V512: primero leer y fusionar/);
  assert.match(html, /if \(DIR_HANDLE && !FILE_PENDING && !DISCO_CARGADO\) return \{ ok: false, motivo: "cargando-carpeta" \};/);
  // Libros de otro perfil en la carpeta: aviso de rescate, no silencio.
  assert.match(html, /DISCO_LIBROS_OTROS_PERFILES/);
  assert.match(html, /niaMostrarRescate/); // V516: banner grande de rescate, no el aviso cerrable
  assert.match(html, /Ir a mi perfil con mis libros/);
  // Aplicar correcciones guarda en disco en el momento.
  assert.match(html, /await writeToDisk\(\); discoOk = true;/);
});
