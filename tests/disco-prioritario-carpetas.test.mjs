// V530 — El disco sí o sí + varias carpetas de copia por si acaso
// (David, 2026-12-12: «que sí o sí se haga copia al disco duro» y
// «poder crear varias carpetas en disco y en OneDrive por si acaso»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  estadoDiscoPrioritario, verificarIndiceEstadoDisco,
  listaCarpetasCopia, quitarCarpetaCopia,
} from "../src/storage.js";
import {
  planDestinosCopia, informeDestinosCopia, ordenarResultadosCopia,
} from "../src/backup.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const glue = readFileSync(new URL("../src/glue.js", import.meta.url), "utf-8");

test("V530 disco prioritario: estado en claro con libros/palabras y verificado", () => {
  const ok = estadoDiscoPrioritario({
    soportado: true, carpeta: "NOVELAIA", permiso: "granted",
    hora: "09:55:31", libros: 31, palabras: 1441297, verificada: true,
  });
  assert.equal(ok.nivel, "ok");
  assert.equal(ok.persistente, false);
  assert.match(ok.texto, /💾 Disco ✓ guardado a las 09:55:31 \(31 libros, 1\.441\.297 palabras\)/);
  assert.match(ok.texto, /verificado releyendo la carpeta/);
});

test("V530 sin carpeta o sin permiso: aviso persistente con botón, nunca «guardado»", () => {
  const sin = estadoDiscoPrioritario({ soportado: true, carpeta: "" });
  assert.equal(sin.persistente, true);
  assert.equal(sin.boton, "💾 Elegir carpeta de libros");
  assert.match(sin.texto, /NO se están guardando en el disco duro/);
  assert.match(sin.texto, /límite del navegador/);
  assert.doesNotMatch(sin.texto, /✓ guardado/);

  const permiso = estadoDiscoPrioritario({
    soportado: true, carpeta: "Iris Alcázar", permiso: "prompt",
    hora: "09:40:00", libros: 31, palabras: 100,
  });
  assert.equal(permiso.persistente, true);
  assert.equal(permiso.boton, "💾 Reconectar carpeta");
  assert.match(permiso.texto, /perdió el permiso: NO se está guardando en el disco/);
  assert.match(permiso.texto, /Último guardado bueno en disco: 09:40:00/);

  const fallo = estadoDiscoPrioritario({
    soportado: true, carpeta: "NOVELAIA", permiso: "granted",
    ultimoError: "verificación del disco: el índice no coincide",
    hora: "09:40:00", libros: 31, palabras: 100,
  });
  assert.equal(fallo.nivel, "error");
  assert.equal(fallo.persistente, true);
  assert.match(fallo.texto, /💾 Disco ✗ NO guardado/);
  assert.match(fallo.texto, /Se reintenta solo cada minuto/);
});

test("V530 verificación tras escribir: índice y estado releídos deben cuadrar", () => {
  assert.equal(verificarIndiceEstadoDisco(
    { orden: ["b", "a"] }, { cola: [] }, ["a", "b"]).ok, true);
  const malIndice = verificarIndiceEstadoDisco(
    { orden: ["a"] }, { cola: [] }, ["a", "b"]);
  assert.equal(malIndice.ok, false);
  assert.match(malIndice.motivo, /índice no coincide/);
  // V533: estado sin cola releíble con libros bien = ámbar
  // (colaDesfasada), no fallo de disco.
  const malEstado = verificarIndiceEstadoDisco(
    { orden: ["a", "b"] }, {}, ["a", "b"]);
  assert.equal(malEstado.ok, false);
  assert.equal(malEstado.librosOk, true);
  assert.equal(malEstado.colaDesfasada, true);
  assert.match(malEstado.motivo, /cola guardada no se pudo releer/);
  // En el bundle: niaDiscoGuardar verifica releyendo antes del ✓.
  assert.match(html, /verificacion = verificarIndiceEstadoDisco\(/);
  assert.match(html, /DISCO_VERIFICADO = true/);
});

test("V530 migración: principal y segunda entran solas; lista con 3+ destinos", () => {
  const lista = listaCarpetasCopia({
    principal: { nombre: "NOVELAIA", permiso: "granted", hora: "09:55:31" },
    segunda: { nombre: "Iris Alcázar", permiso: "granted", hora: "09:55:31" },
    extras: [
      { id: "extra-1", nombre: "Iris Alcázar", etiqueta: "OneDrive", permiso: "granted", hora: "09:55:31" },
      { id: "extra-2", nombre: "Copia externa", etiqueta: "Disco externo", permiso: "prompt" },
    ],
  });
  assert.deepEqual(lista.map((c) => c.id), ["principal", "segunda", "extra-1", "extra-2"]);
  assert.match(lista[0].etiqueta, /💾 Disco \(principal\): NOVELAIA/);
  assert.equal(lista[0].disponible, true);
  assert.equal(lista[3].disponible, false);
  assert.equal(lista[3].motivo, "pendiente de permiso");

  const plan = planDestinosCopia({
    principal: { nombre: "NOVELAIA", permiso: "granted" },
    segunda: { nombre: "Iris Alcázar", permiso: "granted" },
    extras: [
      { id: "extra-1", nombre: "Iris Alcázar", etiqueta: "OneDrive", permiso: "granted" },
      { id: "extra-2", nombre: "Copia externa", etiqueta: "Disco externo", permiso: "prompt" },
    ],
    driveOAuth: { conectado: false }, oneDriveOAuth: { conectado: false },
  });
  assert.deepEqual(plan.map((d) => d.id),
    ["principal", "segunda", "extra-1", "extra-2", "driveOAuth", "oneDriveOAuth"]);
  assert.equal(plan[2].disponible, true);
  assert.equal(plan[3].disponible, false);
});

test("V530 informe: disco primero, fallo de una carpeta no tapa a las demás", () => {
  const resultados = [
    { id: "driveOAuth", etiqueta: "Google Drive (cuenta conectada)", ok: false, motivo: "cuenta no conectada en la app" },
    { id: "extra-1", etiqueta: "Carpeta de copia «OneDrive»", ok: false, motivo: "sin espacio" },
    { id: "segunda", etiqueta: "Segunda carpeta «Iris Alcázar» (la otra nube)", ok: true },
    { id: "principal", etiqueta: "Disco (NOVELAIA)", ok: true },
  ];
  assert.deepEqual(ordenarResultadosCopia(resultados).map((r) => r.id),
    ["principal", "segunda", "extra-1", "driveOAuth"]);
  const informe = informeDestinosCopia(resultados);
  assert.ok(informe.startsWith("✓ Disco (NOVELAIA) · ✓ Segunda carpeta"), informe);
  assert.match(informe, /✗ Carpeta de copia «OneDrive»: sin espacio/);
  assert.doesNotMatch(informe, /⏳/);
});

test("V530 escritura real del bundle: principal primero y un fallo no bloquea a las demás", async () => {
  const ini = html.indexOf("async function writeWithRetry(");
  const fin = html.indexOf("async function removeEntryEspejo(");
  assert.ok(ini >= 0 && fin > ini);
  const orden = [];
  const handleFalso = (nombre, falla) => ({
    name: nombre,
    async getFileHandle(archivo) {
      return {
        async createWritable() {
          return {
            async write() {
              orden.push(nombre + ":" + archivo);
              if (falla) throw new Error("sin espacio en " + nombre);
            },
            async close() {},
          };
        },
      };
    },
  });
  const ctx = vm.createContext({ console, setTimeout, Promise });
  ctx.DIR_HANDLE = handleFalso("NOVELAIA", false);
  ctx.DIR_HANDLE_2 = handleFalso("Drive", true); // la segunda falla
  ctx.ESPEJO_OK = true;
  ctx.ESPEJO_ERROR = "";
  ctx.CARPETAS_EXTRA = [
    { id: "extra-1", nombre: "Iris Alcázar", etiqueta: "OneDrive", handle: handleFalso("OneDrive", false), permiso: "granted", error: "" },
    { id: "extra-2", nombre: "Externo", etiqueta: "Disco externo", handle: handleFalso("Externo", true), permiso: "granted", error: "" },
    { id: "extra-3", nombre: "SinPermiso", etiqueta: "Sin permiso", handle: handleFalso("SinPermiso", false), permiso: "prompt", error: "" },
  ];
  vm.runInContext(html.slice(ini, fin), ctx);
  // No lanza aunque fallen la segunda y una extra.
  await vm.runInContext('writeFileIn("_indice.json", "{}")', ctx);
  // writeWithRetry reintenta 3 veces la que falla; importa el orden
  // de primera escritura en cada carpeta.
  assert.deepEqual([...new Set(orden)], [
    "NOVELAIA:_indice.json", // disco principal primero
    "Drive:_indice.json",
    "OneDrive:_indice.json", // la siguiente sigue pese al fallo anterior
    "Externo:_indice.json",
  ]);
  assert.match(ctx.ESPEJO_ERROR, /pero NO en la segunda carpeta/);
  assert.equal(ctx.CARPETAS_EXTRA[0].error, "");
  assert.match(ctx.CARPETAS_EXTRA[1].error, /sin espacio en Externo/);
});

test("V530 añadir copia todo al momento; quitar no borra; aviso y lista visibles", () => {
  // Añadir: selector, confirmación libros/palabras y copia forzada.
  assert.match(html, /id="btnAnadirCarpetaCopia">➕ Añadir otra carpeta de copia</);
  assert.match(html, /id="niaCarpetasCopiaLista"/);
  const iniAnadir = html.indexOf("btnAnadirCarpetaCopia.onclick");
  const bloqueAnadir = html.slice(iniAnadir, iniAnadir + 4000);
  assert.match(bloqueAnadir, /showDirectoryPicker\(\{ mode: "readwrite" \}\)/);
  assert.match(bloqueAnadir, /resumen\.libros \+ " libro\(s\)/);
  assert.match(bloqueAnadir, /No se borra nada de lo que ya hubiera en esa carpeta/);
  assert.match(bloqueAnadir, /niaDiscoGuardar\(\{ forzar: true \}\)/);
  assert.match(bloqueAnadir, /niaPersistirCarpetasExtra\(\)/);

  // Quitar: solo deja de escribir; ningún removeEntry en esa función.
  const iniQuitar = html.indexOf("async function niaQuitarCarpetaCopia(");
  const bloqueQuitar = html.slice(iniQuitar, html.indexOf("async function niaReconectarCarpetaCopia("));
  assert.doesNotMatch(bloqueQuitar, /removeEntry/);
  assert.match(bloqueQuitar, /su contenido queda intacto como copia congelada/);
  assert.deepEqual(
    quitarCarpetaCopia([{ id: "principal" }, { id: "extra-1" }], "extra-1").map((c) => c.id),
    ["principal"]);

  // Aviso grande persistente con botón y handles recordados.
  assert.match(html, /id="niaDiscoAviso" role="alert"/);
  assert.match(html, /id="btnNiaDiscoAviso"/);
  assert.match(html, /idbGet\("carpetasCopiaExtra"\)/);
  assert.match(html, /idbSet\("carpetasCopiaExtra"/);
  // El glue informa cada extra con su ✓/✗.
  assert.match(glue, /extrasPlan/);
  assert.match(glue, /CARPETAS_EXTRA/);
});
