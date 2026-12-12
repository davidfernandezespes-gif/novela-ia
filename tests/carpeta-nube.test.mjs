// V521 — La forma fácil de guardar en la nube (idea de David,
// 2026-12-12): «me es muy difícil lograr conectar con OneDrive o
// Drive, si creo una carpeta en ellos y la selecciono desde la app
// ¿no sería más fácil?». Sí: OneDrive/Drive para ordenador
// sincronizan una carpeta normal del disco; basta elegir como carpeta
// de libros una dentro de OneDrive/Drive. Sin Client ID ni registros.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

test("V521 tarjeta de la forma fácil, antes que las de conectar cuentas", () => {
  const facil = html.indexOf('id="niaCarpetaNubeCard"');
  const drive = html.indexOf('id="niaDriveCard"');
  const onedrive = html.indexOf('id="niaOneDriveCard"');
  assert.ok(facil >= 0 && drive > facil && onedrive > facil,
    "la tarjeta fácil va antes que Drive/OneDrive con Client ID");
  assert.match(html, /La forma fácil: carpeta dentro de OneDrive o Google Drive \(sin conectar nada\)/);
  assert.match(html, /Conservar siempre en este dispositivo/);
  assert.match(html, /no se borra.*queda como copia congelada/s);
  assert.match(html, /id="btnCarpetaNube"/);
});

test("V521 cambio de carpeta seguro: confirma libros/palabras y bloquea en rescate", () => {
  assert.match(html, /btnCarpetaNube.*onclick/s);
  assert.match(html, /NIA_RESCATE_PENDIENTE/);
  assert.match(html, /No cambies de carpeta desde un perfil vacío o equivocado/);
  assert.match(html, /Se van a copiar .* libro\(s\) \(/s);
  assert.match(html, /Comprueba que esos .* libros son todos los tuyos/s);
  assert.match(html, /carpetaNubeSincronizada/);
  assert.match(html, /niaDiscoGuardar\(\{ forzar: true \}\)/);
});

test("V521 estado: disco y nube a la vez cuando la carpeta es sincronizada", () => {
  assert.match(html, /niaCarpetaEsNubeSincronizada/);
  assert.match(html, /la nube se actualiza sola/);
  assert.match(html, /☁ nube sincronizada/);
  // La comprobación de guardado al arrancar cuenta la carpeta
  // sincronizada como nube conectada.
  assert.match(html, /niaCarpetaEsNubeSincronizada\(\)\) \|\|/);
});
