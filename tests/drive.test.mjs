// tests/drive.test.mjs — V510
// Copia automática en Google Drive: lógica pura (src/drive.js) y
// comprobaciones estáticas de la integración en index.html/glue.
// Uso: node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  DRIVE_SCOPE, DRIVE_INTERVAL_MS, DRIVE_FOLDER_NAME,
  driveFileName, esCopiaDrive, planRotacionDrive, debeSubirDrive,
  hashTextoDrive, sanitizarConfigDrive, construirPayloadDrive,
  mensajeErrorDrive, clientIdValido,
} from "../src/drive.js";
import { makeSnapshot, validateSnapshot } from "../src/backup.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const html = readFileSync(path.join(root, "index.html"), "utf-8");
const glue = readFileSync(path.join(root, "src/glue.js"), "utf-8");

function copia(id, fecha) {
  return {
    id, name: driveFileName(fecha),
    createdTime: new Date(fecha).toISOString(),
    appProperties: { irisAlcazar: "copia-drive" },
  };
}

test("ámbito mínimo drive.file y copia cada 60 segundos", () => {
  assert.equal(DRIVE_SCOPE, "https://www.googleapis.com/auth/drive.file");
  assert.equal(DRIVE_INTERVAL_MS, 60000);
  assert.match(DRIVE_FOLDER_NAME, /Iris Alcázar/);
});

test("driveFileName: nombre legible, ordenable y con segundos", () => {
  const n = driveFileName(new Date(2026, 11, 11, 17, 35, 2));
  assert.equal(n, "iris-alcazar-copia-2026-12-11_17-35-02.json");
});

test("esCopiaDrive exige marca de la app Y nombre exacto", () => {
  const buena = copia("a", new Date(2026, 11, 11, 17, 0, 0));
  assert.equal(esCopiaDrive(buena), true);
  // Archivo de David con el mismo nombre pero sin marca: nunca se toca.
  assert.equal(esCopiaDrive({ ...buena, appProperties: {} }), false);
  assert.equal(esCopiaDrive({ ...buena, appProperties: undefined }), false);
  // Marcada pero con otro nombre: tampoco.
  assert.equal(esCopiaDrive({ ...buena, name: "mi novela.json" }), false);
  assert.equal(esCopiaDrive(null), false);
});

test("rotación: últimas 10 + una por hora (24 h) + una por día (14 días)", () => {
  const ahora = new Date(2026, 11, 11, 18, 0, 0).getTime();
  const files = [];
  // 30 copias en la última media hora (una por minuto).
  for (let i = 0; i < 30; i++) files.push(copia("min" + i, ahora - i * 60000));
  // Una por hora durante el día anterior.
  for (let h = 1; h <= 23; h++) files.push(copia("hora" + h, ahora - h * 3600000 - 30 * 60000));
  // Una por día durante 20 días.
  for (let d = 1; d <= 20; d++) files.push(copia("dia" + d, ahora - d * 24 * 3600000));
  const { keep, drop } = planRotacionDrive(files, { ahora });
  const keepIds = new Set(keep.map((f) => f.id));
  // Las 10 más recientes se quedan.
  for (let i = 0; i < 10; i++) assert.ok(keepIds.has("min" + i), "min" + i);
  // De la última media hora solo sobrevive además la de su hora (ya en las 10).
  assert.ok(drop.some((f) => f.id === "min29"));
  // Una por hora del último día se conserva.
  assert.ok(keepIds.has("hora5") && keepIds.has("hora23"));
  // Una por día hasta 14 días; el día 20 se borra.
  assert.ok(keepIds.has("dia14"));
  assert.ok(drop.some((f) => f.id === "dia20"));
  // Nada se pierde ni se duplica.
  assert.equal(keep.length + drop.length, files.length);
});

test("rotación: nunca borra archivos que no creó la app", () => {
  const ahora = Date.now();
  const ajeno = { id: "ajeno", name: "iris-alcazar-copia-2020-01-01_00-00-00.json", createdTime: "2020-01-01T00:00:00Z", appProperties: {} };
  const otro = { id: "otro", name: "factura.pdf", createdTime: "2020-01-01T00:00:00Z" };
  const { keep, drop } = planRotacionDrive([ajeno, otro, copia("nueva", ahora)], { ahora, protegerId: "nueva" });
  assert.deepEqual(drop, []);
  assert.deepEqual(keep.map((f) => f.id), ["nueva"]);
});

test("rotación: la copia recién subida se protege siempre", () => {
  const ahora = new Date(2026, 11, 11, 18, 0, 0).getTime();
  const files = [];
  for (let i = 0; i < 15; i++) files.push(copia("c" + i, ahora - i * 60000));
  files.push(copia("vieja", ahora - 40 * 24 * 3600000));
  const { keep } = planRotacionDrive(files, { ahora, protegerId: "vieja" });
  assert.ok(keep.some((f) => f.id === "vieja"));
});

test("detección de cambios: solo sube si el hash cambió (o se fuerza)", () => {
  assert.equal(debeSubirDrive("abc", "abc", false), false);
  assert.equal(debeSubirDrive("abc", "xyz", false), true);
  assert.equal(debeSubirDrive("abc", null, false), true);
  assert.equal(debeSubirDrive("abc", "abc", true), true);
  assert.equal(debeSubirDrive("", null, false), false);
});

test("hashTextoDrive: estable y sensible a cualquier cambio", async () => {
  const a = await hashTextoDrive('{"libros":[1]}');
  const b = await hashTextoDrive('{"libros":[1]}');
  const c = await hashTextoDrive('{"libros":[2]}');
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test("la configuración sube sin claves API ni secretos", () => {
  const cfg = {
    provider: "lmstudio", localModel: "gemma", velocidad: "equilibrada",
    geminiKeys: ["secreto1"], groqKey: "secreto2", orKey: "secreto3",
    claves: { gemini: "secreto4" }, models: { lmstudio: "gemma", apiToken: "secreto5" },
  };
  const limpia = sanitizarConfigDrive(cfg);
  const txt = JSON.stringify(limpia);
  assert.ok(!/secreto/.test(txt), "ningún secreto en la copia");
  assert.equal(limpia.localModel, "gemma");
  assert.equal(limpia.models.lmstudio, "gemma");
});

test("payload Drive: libros, activo, cola y configuración; importable como copia", () => {
  const payload = construirPayloadDrive({
    libros: [{ id: "b1", titulo: "Libro" }], activo: "b1",
    colaJobs: [{ label: "Capítulo 3", bookId: "b1", btnId: "btnX", fn: () => {} }],
    colaStartAt: 123, config: { localModel: "gemma", groqKey: "secreto" },
    ideas: { lista: [] }, perfil: "Principal",
  });
  assert.equal(payload.libros.length, 1);
  assert.equal(payload.activo, "b1");
  assert.deepEqual(payload.cola.jobs, [{ label: "Capítulo 3", bookId: "b1", btnId: "btnX" }]);
  assert.equal(payload.cola.startAt, 123);
  assert.equal(payload.config.localModel, "gemma");
  assert.ok(!JSON.stringify(payload).includes("secreto"));
  // Misma forma que las copias existentes: se puede importar/restaurar.
  const snap = makeSnapshot("Copia automática en Drive", payload, {});
  assert.equal(validateSnapshot(snap).ok, true);
});

test("mensajes de error claros en español", () => {
  assert.match(mensajeErrorDrive({ status: 401 }), /volver a autorizar/);
  assert.match(mensajeErrorDrive({ status: 403 }), /Sin permiso/);
  assert.match(mensajeErrorDrive(new Error("Failed to fetch")), /Sin conexión/);
  assert.match(mensajeErrorDrive({ status: 500 }), /reintentará solo/);
});

test("clientIdValido reconoce un Client ID de Google", () => {
  assert.equal(clientIdValido("123456-abc.apps.googleusercontent.com"), true);
  assert.equal(clientIdValido(""), false);
  assert.equal(clientIdValido("no-es-un-client-id"), false);
});

// Integración: la sección existe, es visible y el intervalo es de 1 minuto.
test("V510 UI: sección Copia en Drive con conectar, guardar ahora y estado", () => {
  for (const id of ["btnDriveConectar", "btnDriveGuardarAhora", "niaDriveStatus", "inpDriveClientId", "btnSideDrive"]) {
    assert.ok(html.includes('id="' + id + '"'), "falta #" + id + " en index.html");
  }
  assert.match(html, /Copia en Drive/);
  assert.match(html, /cada minuto/);
  assert.match(html, /V510/);
});

test("V510 glue: intervalo de 60 s, sin bloquear y reintento al siguiente minuto", () => {
  assert.match(glue, /setInterval\(.*DRIVE_INTERVAL_MS/);
  assert.match(glue, /niaDriveEnCurso/); // sin subidas solapadas
  assert.match(glue, /debeSubirDrive/);
  assert.match(glue, /planRotacionDrive/);
  assert.match(glue, /drive\.file|DRIVE_SCOPE/);
  // Nunca pausa la cola ni los trabajos para copiar.
  assert.ok(!/QUEUE_PAUSED\s*=\s*true/.test(glue));
});
