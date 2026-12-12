// V532 — Los libros descargados se suben a la nube + rescate por
// historial. David (2026-12-12): «que los libros descargados se
// suban a la nuebe?» y, minutos después, captura de arranque con 2
// libros vacíos y la copia buena (31 libros) solo avisada en rojo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BACKUP_VERSION, CARPETA_EXPORTADOS, nombreExportadoConFecha,
  nombreLibreExportado, hayDestinoNube, guardarExportadoEnCarpetas,
  informeExportadoEnCarpetas,
} from "../src/backup.js";
import {
  decisionRescateHistorial, debeBloquearGuardadoPorRescate,
  debeSembrarAhora,
} from "../src/storage.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const glue = readFileSync(new URL("../src/glue.js", import.meta.url), "utf-8");

const libroConTexto = (titulo, palabras) => ({
  id: titulo, titulo,
  capitulos: [{ titulo: "Capítulo 1", texto: Array(palabras).fill("palabra").join(" ") }],
});
const libroVacio = (titulo) => ({
  id: titulo, titulo, capitulos: [{ titulo: "Capítulo 1", texto: "" }],
});

// Carpeta falsa con la API de archivos del navegador (solo memoria).
function carpetaFalsa(nombre, opts = {}) {
  const archivos = new Map(Object.entries(opts.previos || {}));
  const sub = {
    kind: "directory", name: CARPETA_EXPORTADOS,
    async *entries() { for (const n of archivos.keys()) yield [n, { kind: "file" }]; },
    async getFileHandle(n, o) {
      if (!archivos.has(n) && !(o && o.create)) throw new Error("no existe");
      if (!archivos.has(n)) archivos.set(n, null);
      return {
        async createWritable() {
          if (opts.fallaEscribir) throw new Error("disco lleno (simulado)");
          return {
            async write(datos) {
              archivos.set(n, datos && typeof datos.size === "number"
                ? datos.size : String(datos).length);
            },
            async close() {},
          };
        },
        async getFile() { return { size: archivos.get(n) || 0 }; },
      };
    },
  };
  return {
    archivos,
    handle: {
      kind: "directory", name: nombre,
      async getDirectoryHandle(n, o) {
        assert.equal(n, CARPETA_EXPORTADOS);
        assert.ok(o && o.create);
        return sub;
      },
    },
  };
}

test("V532 versión y textos en claro (nube y límite Descargas)", () => {
  assert.equal(BACKUP_VERSION, "V532");
  assert.match(html, /id="niaVersionBadge"[^>]*>V532<\/span>/);
  assert.match(html, /Libros descargados, a la nube/);
  assert.match(html, /subcarpeta <b>«Exportados»<\/b>/);
  assert.match(html, /no puede vigilar la carpeta Descargas de Windows/);
  assert.match(html, /id="niaExportadosStatus"/);
});

test("V532 importar guarda al momento en todas las carpetas, libro a libro", () => {
  assert.match(html, /Libro " \+ \(indiceArchivo \+ 1\) \+ " de " \+ lista\.length/);
  assert.match(html, /niaSubirLibrosANube\("Libro importado/);
  assert.match(glue, /async function niaSubirLibrosANube/);
  assert.match(glue, /☁ Subido a tus carpetas: " \+ informeDestinosCopia\(resultados\)/);
  assert.match(glue, /se reintenta solo cada minuto; no des por subido lo marcado ✗/);
  // Sin carpeta de nube: se dice y se ofrece añadir, sin bloquear.
  assert.match(glue, /no tienes ninguna carpeta de nube \(OneDrive\/Drive\) en la lista/);
  assert.match(glue, /Añadir carpeta de nube \(Manual → Copias\)/);
});

test("V532 exportar EPUB/DOCX/PDF/CBZ/JSON guarda en Exportados", () => {
  assert.match(html, /niaDescargarYGuardarExportado\(\(CUR_BOOK\.titulo \|\| "libro"\) \+ "\.epub", blob\)/);
  assert.match(html, /niaDescargarYGuardarExportado\(\(CUR_BOOK\.titulo \|\| "libro"\) \+ "\.docx", blob\)/);
  assert.match(html, /para imprimir a PDF\)\.html/);
  assert.match(html, /niaDescargarYGuardarExportado\(nombre, zip\)/); // CBZ
  assert.match(glue, /niaGuardarExportado\(nombre, blob, \{ estadoId: "niaBackupStatus" \}\)/); // copia .json/.zip
});

test("V532 nombre exportado con fecha y sin sobrescribir", () => {
  const fecha = new Date(2026, 11, 12, 10, 15);
  assert.equal(nombreExportadoConFecha("Mi libro.epub", fecha),
    "Mi libro - 20261212-1015.epub");
  assert.equal(nombreExportadoConFecha("copia.json", fecha),
    "copia - 20261212-1015.json");
  assert.equal(nombreLibreExportado("a.epub", []), "a.epub");
  assert.equal(nombreLibreExportado("a.epub", ["a.epub"]), "a (2).epub");
  assert.equal(nombreLibreExportado("a.epub", ["A.EPUB", "a (2).epub"]), "a (3).epub");
});

test("V532 guardar en Exportados verifica y un fallo no bloquea a las demás", async () => {
  const disco = carpetaFalsa("NOVELAIA", {
    previos: { "Libro - 20261212-1015.epub": 3 },
  });
  const nube = carpetaFalsa("Iris Alcázar", { fallaEscribir: true });
  const otra = carpetaFalsa("Copia extra");
  const datos = new Blob(["contenido epub"]);
  const resultados = await guardarExportadoEnCarpetas([
    { id: "principal", etiqueta: "Disco (NOVELAIA)", handle: disco.handle, disponible: true },
    { id: "segunda", etiqueta: "Segunda carpeta «Iris Alcázar» (la otra nube)", handle: nube.handle, disponible: true },
    { id: "extra1", etiqueta: "Carpeta de copia «Copia extra»", handle: otra.handle, disponible: true },
    { id: "extra2", etiqueta: "Carpeta de copia «Sin permiso»", handle: null, disponible: false, motivo: "carpeta pendiente de permiso" },
  ], "Libro - 20261212-1015.epub", datos);
  assert.equal(resultados[0].ok, true);
  assert.equal(resultados[0].archivo, "Libro - 20261212-1015 (2).epub"); // no sobrescribe
  assert.equal(disco.archivos.get("Libro - 20261212-1015.epub"), 3); // anterior intacto
  assert.equal(resultados[1].ok, false);
  assert.match(resultados[1].motivo, /disco lleno/);
  assert.equal(resultados[2].ok, true); // la siguiente sigue pese al fallo
  assert.equal(resultados[3].ok, false);
  const informe = informeExportadoEnCarpetas(resultados, "Libro.epub");
  assert.match(informe, /☁ Guardado también en «Exportados» de: ✓ Disco/);
  assert.match(informe, /✗ Segunda carpeta/);
});

test("V532 hayDestinoNube detecta nube sin inventarla", () => {
  assert.equal(hayDestinoNube({ principal: { nombre: "NOVELAIA" } }), false);
  assert.equal(hayDestinoNube({ principalEsNube: true }), true);
  assert.equal(hayDestinoNube({ segunda: { nombre: "Iris Alcázar" } }), false);
  assert.equal(hayDestinoNube({ extras: [{ etiqueta: "OneDrive personal" }] }), true);
  assert.equal(hayDestinoNube({ driveOAuth: { conectado: true } }), true);
  assert.equal(hayDestinoNube({ oneDriveOAuth: { conectado: false } }), false);
});

test("V532 arranque vacío + historial con libros = rescate bloqueante con botón", () => {
  const decision = decisionRescateHistorial({
    librosCargados: [libroVacio("El susurro del espejo"), libroVacio("Nueva novela")],
    librosCopia: [libroConTexto("El Banquete en las Nubes", 100),
      libroConTexto("Otro", 50)],
    copiaId: "copia1", copiaFecha: "12/12/2026, 10:04",
    copiaMotivo: "Antes de la revisión automática",
  });
  assert.equal(decision.mostrar, true);
  assert.equal(decision.tipo, "historial");
  assert.equal(decision.bloquearEscrituraDisco, true);
  assert.equal(decision.libros, 2);
  assert.equal(decision.palabras, 150);
  assert.match(glue, /📚 Recuperar mis " \+\s*decision\.libros \+ " libros/);
  assert.match(glue, /No trabajes ni guardes así: pulsa el botón/);
  // Con texto cargado no hay rescate; copia vacía tampoco.
  assert.equal(decisionRescateHistorial({
    librosCargados: [libroConTexto("A", 10)],
    librosCopia: [libroConTexto("B", 999)],
  }).mostrar, false);
  assert.equal(decisionRescateHistorial({
    librosCargados: [libroVacio("A")], librosCopia: [libroVacio("B")],
  }).mostrar, false);
});

test("V532 en rescate el vacío no se guarda encima de disco ni nubes", () => {
  const rescate = { tipo: "historial", bloquearEscrituraDisco: true };
  assert.equal(debeBloquearGuardadoPorRescate(rescate, [libroVacio("A")]), true);
  assert.equal(debeBloquearGuardadoPorRescate(rescate, [libroConTexto("A", 5)]), false);
  assert.equal(debeBloquearGuardadoPorRescate(null, [libroVacio("A")]), false);
  // Guardas en cada camino de guardado.
  assert.match(html, /debeBloquearGuardadoPorRescate\(window\.NIA_RESCATE_PENDIENTE, DB_BOOKS\.libros\)/);
  assert.match(glue, /en rescate con 0 palabras no se sube el vacío a la nube/);
  assert.match(glue, /motivo: "rescate-vacio"/);
  // Ni copia del vacío en el historial que pode la buena.
  assert.match(glue, /en rescate con 0 palabras no se crea copia del vacío/);
});

test("V532 semilla de ejemplo solo en primer uso real sin copias", () => {
  assert.equal(debeSembrarAhora("Ares Iriarte", false), true);
  assert.equal(debeSembrarAhora("Ares Iriarte", true), false);
  assert.match(html, /hayCopiaConTexto/);
  assert.match(html, /Recuperando tus libros…/);
});

test("V532 carpeta con permiso carga sola y retira el rescate", () => {
  // La fusión de carpeta ya existía; V532 no tapa el rescate por
  // historial con el aviso de permiso y lo retira si hay texto.
  assert.match(glue, /el rescate por historial \(con su botón de recuperar\) no se/);
  assert.match(html, /window\.NIA_LIBROS_CARGADOS = true/);
  assert.match(glue, /esperar a que los libros estén cargados \(loadStore\)/);
  assert.match(glue, /async function niaRecuperarDesdeHistorial/);
  assert.match(glue, /niaSubirLibrosANube\("Libros recuperados del historial"\)/);
});
