import { test } from "node:test";
import assert from "node:assert/strict";
import { nombrePerfilVisible } from "../src/storage.js";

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
