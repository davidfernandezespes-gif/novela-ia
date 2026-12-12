// V517 — OneDrive cada minuto (David: «que se conecte mejor a
// onedrive») y validación de Client IDs (pegó «My Project 53721»,
// el nombre del proyecto, en el campo del Client ID de Google).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ONEDRIVE_VERSION, ONEDRIVE_SCOPE, validarClientIdGoogle,
  validarClientIdMicrosoft, construirUrlAutorizacionOneDrive,
  generarAleatorioOneDrive, desafioPkceOneDrive, esCopiaOneDrive,
  planRotacionOneDrive, debeSubirOneDrive, mensajeErrorOneDrive,
} from "../src/onedrive.js";
import { driveFileName, debeSubirDrive } from "../src/drive.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
const GUID = "12345678-1234-4abc-8def-123456789abc";

test("V517 validación Google: «My Project 53721» se explica en claro", () => {
  const r = validarClientIdGoogle("My Project 53721");
  assert.equal(r.ok, false);
  assert.match(r.mensaje, /nombre del proyecto/);
  assert.match(r.mensaje, /\.apps\.googleusercontent\.com/);
  assert.equal(validarClientIdGoogle("1234567890-abc123.apps.googleusercontent.com").ok, true);
  assert.match(validarClientIdGoogle(GUID).mensaje, /ID de Microsoft/);
  assert.equal(validarClientIdGoogle("").ok, false);
});

test("V517 validación Microsoft: GUID sí, nombre y Client ID de Google no", () => {
  assert.equal(ONEDRIVE_VERSION, "V531");
  assert.equal(validarClientIdMicrosoft(GUID).ok, true);
  const nombre = validarClientIdMicrosoft("My Project 53721");
  assert.equal(nombre.ok, false);
  assert.match(nombre.mensaje, /parece un nombre/);
  assert.match(nombre.mensaje, /Id\. de aplicación \(cliente\)/);
  assert.match(validarClientIdMicrosoft("123-abc.apps.googleusercontent.com").mensaje,
    /Client ID de Google/);
  assert.equal(validarClientIdMicrosoft("IrisAlcazar").ok, false);
});

test("V517 PKCE: URL de autorización con ámbito mínimo y desafío S256", async () => {
  const verificador = generarAleatorioOneDrive(64);
  assert.equal(verificador.length, 64);
  const desafio = await desafioPkceOneDrive(verificador);
  assert.match(desafio, /^[A-Za-z0-9_-]+$/);
  const url = new URL(construirUrlAutorizacionOneDrive({
    clientId: GUID,
    redirectUri: "https://davidfernandezespes-gif.github.io/novela-ia/",
    codeChallenge: desafio, state: "estado123",
  }));
  assert.equal(url.origin + url.pathname,
    "https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize");
  assert.equal(url.searchParams.get("client_id"), GUID);
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), desafio);
  assert.match(url.searchParams.get("scope"), /Files\.ReadWrite\.AppFolder/);
  assert.ok(!/Files\.ReadWrite\.All|Files\.Read\.All/.test(ONEDRIVE_SCOPE));
});

test("V517 rotación OneDrive: 10 + hora/día, solo copias de la app", () => {
  const ahora = new Date(2026, 11, 11, 20, 0, 0).getTime();
  const copia = (id, fecha) => ({
    id, name: driveFileName(new Date(fecha)),
    createdDateTime: new Date(fecha).toISOString(), file: {},
  });
  const files = [];
  for (let i = 0; i < 15; i++) files.push(copia("m" + i, ahora - i * 60000));
  files.push(copia("ayer", ahora - 25 * 3600 * 1000));
  files.push(copia("hace20d", ahora - 20 * 24 * 3600 * 1000));
  files.push({ id: "de-david", name: "mis-cosas.json", file: {} });
  files.push({ id: "carpeta", name: driveFileName(new Date(ahora)), folder: {} });
  const plan = planRotacionOneDrive(files, { ahora, protegerId: "m14" });
  const dropIds = plan.drop.map((f) => f.id);
  assert.ok(!dropIds.includes("de-david"));   // nunca archivos de David
  assert.ok(!dropIds.includes("carpeta"));
  assert.ok(!dropIds.includes("m14"));        // protegida / por hora
  assert.ok(!dropIds.includes("ayer"));       // una por día (14 días)
  assert.ok(dropIds.includes("hace20d"));     // fuera de ventana
  assert.equal(esCopiaOneDrive(files[0]), true);
  assert.equal(esCopiaOneDrive({ name: "otra-cosa.json", file: {} }), false);
});

test("V517 cambio por hash: solo sube si cambió (como Drive)", () => {
  assert.equal(debeSubirOneDrive("sha256:a", "sha256:a", false), false);
  assert.equal(debeSubirOneDrive("sha256:b", "sha256:a", false), true);
  assert.equal(debeSubirOneDrive("sha256:a", "sha256:a", true), true);
  assert.equal(debeSubirDrive("sha256:a", "sha256:a", false), false);
});

test("V517 Graph simulado: subida a approot, lista y rotación sin tocar lo ajeno", async () => {
  // Simulación del flujo del glue contra un Graph falso en memoria.
  const carpeta = new Map();
  carpeta.set("ajeno", { id: "ajeno", name: "presupuesto.xlsx", file: {} });
  const graph = {
    async subir(nombre, contenido) {
      const id = "id-" + nombre;
      carpeta.set(id, {
        id, name: nombre, file: {}, size: contenido.length,
        createdDateTime: new Date().toISOString(),
      });
      return carpeta.get(id);
    },
    async listar() { return [...carpeta.values()]; },
    async borrar(id) { carpeta.delete(id); },
  };
  const nombre = driveFileName(new Date(2026, 11, 11, 19, 57, 0));
  const subido = await graph.subir(nombre, JSON.stringify({ payload: { libros: [] } }));
  assert.match(subido.name, /^iris-alcazar-copia-2026-12-11_19-57-00\.json$/);
  const plan = planRotacionOneDrive(await graph.listar(), { protegerId: subido.id });
  for (const f of plan.drop) await graph.borrar(f.id);
  assert.ok(carpeta.has("ajeno"));
  assert.ok(carpeta.has(subido.id));
});

test("V517 token caducado y errores: mensajes claros en español", () => {
  assert.match(mensajeErrorOneDrive({ status: 401, message: "invalid_grant" }),
    /Reconectar con OneDrive/);
  assert.match(mensajeErrorOneDrive({ message: "AADSTS50011 redirect uri mismatch" }),
    /URI de redirección/);
  assert.match(mensajeErrorOneDrive({ status: 507, message: "quota" }), /OneDrive está lleno/);
  assert.match(mensajeErrorOneDrive({ message: "popup closed" }), /ventana de Microsoft/);
});

test("V517 integración: tarjeta, pasos Azure, Guardar por destino, retorno OAuth", () => {
  assert.match(html, /niaOneDriveCard/);
  assert.match(html, /Copia en OneDrive \(automática cada minuto\)/);
  assert.match(html, /inpOneDriveClientId/);
  assert.match(html, /Registros de aplicaciones/);
  assert.match(html, /Solo cuentas personales de Microsoft/);
  assert.match(html, /Aplicación de página única \(SPA\)/);
  assert.match(html, /niaOneDriveRedirectUri/);
  assert.match(html, /Files\.ReadWrite\.AppFolder/);
  assert.match(html, /nia-onedrive-codigo/);
  assert.match(html, /special\/approot/);
  assert.match(html, /☁ OneDrive ✓/);
  assert.match(html, /☁ OneDrive ✗/);
  assert.match(html, /niaOneDriveSideStatus/);
  // Drive sigue como opción y su validación también explica el nombre.
  assert.match(html, /niaDriveCard/);
  assert.match(html, /validarClientIdGoogle\(clientId\)/);
  assert.match(html, /validarClientIdMicrosoft\(clientId\)/);
});
