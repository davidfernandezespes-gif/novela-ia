// V533 — Verificación de disco sin falsos rojos. Fallo real de
// David (2026-12-12 10:20): «💾 Disco ✗ NO guardado en «Iris
// Alcázar»: verificación del disco: al releer la carpeta no se pudo
// comprobar la cola guardada» con los libros bien y 15 trabajos en
// cola. Causa: la cola se escribe como objeto { jobs, startAt } y la
// verificación exigía un array; además la cola cambia legítimamente
// mientras se guarda.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  verificarIndiceEstadoDisco, colaGuardadaJobs, estadoDiscoPrioritario,
} from "../src/storage.js";
import { construirPayloadDrive } from "../src/drive.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

const jobs = [
  { label: "Redactar pendientes", bookId: "b1", btnId: "btnAutoWriteBook" },
  { label: "Carátula", bookId: "b1", btnId: "btnGenCoverArt" },
];

test("V533 la cola escrita como objeto {jobs} verifica bien (el fallo de David)", () => {
  const payload = construirPayloadDrive({ libros: [], colaJobs: jobs });
  assert.equal(Array.isArray(payload.cola), false); // objeto, no array
  const estado = { cola: payload.cola };
  assert.deepEqual(colaGuardadaJobs(estado), jobs);
  const v = verificarIndiceEstadoDisco(
    { orden: ["b1"] }, estado, ["b1"], { colaJobs: payload.cola.jobs });
  assert.equal(v.ok, true);
  assert.equal(v.librosOk, true);
  assert.equal(v.colaOk, true);
  // Formato antiguo (array) sigue valiendo.
  assert.equal(verificarIndiceEstadoDisco(
    { orden: ["b1"] }, { cola: jobs }, ["b1"], { colaJobs: jobs }).ok, true);
});

test("V533 cola mutando durante guardar/verificar no es falso «NO guardado»", () => {
  // Foto escrita con 2 trabajos; al releer, la carpeta refleja el
  // ciclo anterior (1 trabajo) porque la cola cambió en curso.
  const v = verificarIndiceEstadoDisco(
    { orden: ["b1", "b2"] },
    { cola: { jobs: [jobs[0]], startAt: 1 } },
    ["b1", "b2"], { colaJobs: jobs });
  assert.equal(v.librosOk, true);
  assert.equal(v.colaOk, false);
  assert.equal(v.colaDesfasada, true);
  assert.match(v.motivo, /libros verificados; la cola va un ciclo por detrás/);
});

test("V533 libros verificados + cola desfasada = ámbar claro, no rojo", () => {
  const estado = estadoDiscoPrioritario({
    soportado: true, carpeta: "Iris Alcázar", permiso: "granted",
    hora: "10:20:05", libros: 32, palabras: 1387216,
    verificada: true, librosVerificados: true, colaDesfasada: true,
    ultimoError: "",
  });
  assert.equal(estado.nivel, "aviso");
  assert.equal(estado.persistente, false);
  assert.match(estado.texto, /💾 Disco ✓ libros guardados y verificados a las 10:20:05/);
  assert.match(estado.texto, /cola cambió mientras se guardaba/);
  assert.match(estado.texto, /Permiso de carpeta ✓/);
  assert.doesNotMatch(estado.texto, /NO guardado/);
});

test("V533 fallo real sí avisa en rojo: índice que no coincide", () => {
  const v = verificarIndiceEstadoDisco(
    { orden: ["b1"] }, { cola: { jobs, startAt: 0 } },
    ["b1", "b2"], { colaJobs: jobs });
  assert.equal(v.ok, false);
  assert.equal(v.librosOk, false);
  assert.match(v.motivo, /índice no coincide/);
  const estado = estadoDiscoPrioritario({
    soportado: true, carpeta: "Iris Alcázar", permiso: "granted",
    hora: "10:19:00", libros: 32, palabras: 100,
    ultimoError: "verificación del disco: al releer la carpeta el índice no coincide",
  });
  assert.equal(estado.nivel, "error");
  assert.match(estado.texto, /💾 Disco ✗ NO guardado/);
});

test("V533 en el bundle: foto escrita, reintento corto y mismo arreglo al actualizar", () => {
  assert.match(html, /const fotoEscrita = \{/);
  assert.match(html, /for \(let intento = 0; intento < 3; intento\+\+\)/);
  assert.match(html, /DISCO_COLA_DESFASADA = !!verificacion\.colaDesfasada/);
  assert.match(html, /libros ✓, cola un ciclo por detrás/);
  // La verificación previa a actualizar ya no exige cola array.
  assert.doesNotMatch(html, /if \(!estado \|\| !Array\.isArray\(estado\.cola\)\)/);
  assert.doesNotMatch(html, /if \(!estado2 \|\| !Array\.isArray\(estado2\.cola\)\)/);
  assert.match(html, /colaGuardadaJobs\(estado\)/);
});
