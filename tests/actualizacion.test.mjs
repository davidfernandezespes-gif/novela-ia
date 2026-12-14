// V514 — Actualización automática segura: detectar la versión nueva,
// guardar antes de recargar, guardar y reanudar el trabajo en curso y
// reanudar la cola tras actualizar.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACTUALIZACION_VERSION,
  CUENTA_ATRAS_ACTUALIZACION_S,
  compararHuellaBiblioteca,
  debeAvisarFalloActualizacion,
  flujoActualizacion,
  huellaBiblioteca,
  textoCuentaAtrasActualizacion,
  crearMarcaActualizacion,
  decisionActualizacion,
  estadoMarcaActualizacion,
  hayVersionNueva,
  numeroVersion,
  trabajosReanudablesTrasActualizacion,
  versionDesdeHtml,
} from "../src/actualizacion.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");

test("V514 detección: solo una versión publicada mayor cuenta como nueva", () => {
  assert.equal(ACTUALIZACION_VERSION, "V542");
  assert.equal(numeroVersion("V514"), 514);
  assert.equal(numeroVersion("sin versión"), 0);
  assert.equal(versionDesdeHtml('<div>Iris Alcázar <span>V515</span> <span id="brandBook"></span></div>'), "V515");
  assert.equal(hayVersionNueva("V514", "V515"), true);
  assert.equal(hayVersionNueva("V514", "V514"), false);
  assert.equal(hayVersionNueva("V514", "V512"), false);
});

test("V514 seguridad: con trabajo no reanudable espera y nunca recarga sin guardar", () => {
  assert.deepEqual(
    decisionActualizacion({ actual: "V514", nueva: "V515", ocupado: true }),
    { accion: "esperar", motivo: "trabajo-en-curso" },
  );
  assert.equal(decisionActualizacion({ actual: "V514", nueva: "V515" }).accion, "guardar");
  assert.equal(decisionActualizacion({ actual: "V514", nueva: "V515", guardando: true }).accion, "esperar");
  assert.equal(decisionActualizacion({ actual: "V514", nueva: "V515", guardadoOk: true }).accion, "recargar");
});

test("V514 si el guardado falla no recarga: botón de un clic que reintenta guardar", () => {
  assert.equal(
    decisionActualizacion({ actual: "V514", nueva: "V515", falloGuardado: true }).accion,
    "mostrar-boton",
  );
  assert.equal(
    decisionActualizacion({ actual: "V514", nueva: "V515", falloGuardado: true, intentoManual: true }).accion,
    "guardar",
  );
});

test("V514 marca de reanudación: solo vale tras guardar y anuncia al llegar", () => {
  const ahora = 1_800_000_000_000;
  const marca = crearMarcaActualizacion({
    desde: "V514",
    hasta: "V515",
    guardadoOk: true,
    ahora,
    trabajos: [
      { label: "Redactar pendientes", bookId: "libro-1", btnId: "btnAutoWriteBook", secreto: "no" },
      { label: "", bookId: null, btnId: null },
    ],
  });
  assert.deepEqual(marca.trabajos, [
    { label: "Redactar pendientes", bookId: "libro-1", btnId: "btnAutoWriteBook", hold: false, autoHold: false, nextRetryAt: 0 },
  ]);
  assert.equal(estadoMarcaActualizacion(marca, "V514", ahora + 1000), "pendiente");
  assert.equal(estadoMarcaActualizacion(marca, "V515", ahora + 1000), "actualizada");
  assert.equal(estadoMarcaActualizacion({ ...marca, guardadoOk: false }, "V515", ahora), "invalida");
  assert.equal(estadoMarcaActualizacion(marca, "V515", ahora + 8 * 24 * 60 * 60 * 1000), "caducada");
});

test("V514 reanudación: solo los trabajos de la marca se reanudan solos", () => {
  const marca = crearMarcaActualizacion({
    desde: "V514",
    hasta: "V515",
    guardadoOk: true,
    ahora: 1000,
    trabajos: [{ label: "Revisión RAE", bookId: "b1", btnId: "btnRaeFixAllBook" }],
  });
  const guardados = [
    { label: "Revisión RAE", bookId: "b1", btnId: "btnRaeFixAllBook" },
    { label: "Carátula", bookId: "b2", btnId: "btnGenCoverArt" },
  ];
  assert.deepEqual(trabajosReanudablesTrasActualizacion(marca, guardados), [guardados[0]]);
});

test("V514 integración: comprueba al arrancar y periódicamente, guarda y recarga sola", () => {
  assert.match(html, />V542<\/span> <span id="brandBook"/);
  assert.match(html, /comprobarVersionNueva\(\)/);
  assert.match(html, /setTimeout\(comprobarVersionNueva, 8000\)/);
  assert.match(html, /setInterval\(\(\) => \{ if \(!document\.hidden\) comprobarVersionNueva\(\); \}, 60 \* 1000\)/);
  // V528: David pidió «cada minuto»; texto visible acorde y sin
  // recarga si version.json devuelve la misma versión.
  assert.match(html, /versión nueva al arrancar y cada minuto/);
  assert.equal(hayVersionNueva("V530", "V530"), false);
  assert.match(html, /guardarTodoAhora\("actualización automática", \{ driveInteractivo:/);
  assert.match(html, /decisionActualizacion\(/);
  assert.match(html, /Actualizada a /);
  assert.match(html, /Guardar y actualizar/);
  assert.doesNotMatch(html, /Pulsa <b>F5<\/b>/);
  // V514: la tarea en ejecución reanudable se guarda en la marca con la
  // cola pendiente y se relanza sola; la no reanudable hace esperar.
  assert.match(html, /trabajoReanudableActualizacion\(JOB_RUNNING\)/);
  assert.match(html, /\.\.\.\(JOB_RUNNING \? \[JOB_RUNNING\] : \[\]\),\s*\n\s*\.\.\.JOB_QUEUE/);
  assert.match(html, /Continuando en automático/); // V542
});

test("V514 service worker: caché nueva y activación sin quedarse con la vieja", () => {
  assert.match(sw, /novela-ia-v518/);
  assert.match(sw, /skipWaiting\(\)/);
  assert.match(sw, /clients\.claim\(\)/);
  assert.match(sw, /caches\.delete/);
});

// V528: David pidió pausa de todas las tareas, guardado extremadamente
// fiable con verificación, actualización y continuación automática,
// con aviso y cuenta atrás, todo automático.
test("V528 flujo: detectada -> cuenta atrás -> pausa -> guardado -> verificación -> recarga", () => {
  assert.equal(CUENTA_ATRAS_ACTUALIZACION_S, 15);
  let paso = flujoActualizacion("sin-version", "version-detectada");
  assert.deepEqual(paso, { fase: "cuenta-atras", acciones: ["avisar", "cuenta-atras"] });
  paso = flujoActualizacion(paso.fase, "cuenta-terminada");
  assert.deepEqual(paso, { fase: "pausando", acciones: ["pausar-todo"] });
  paso = flujoActualizacion(paso.fase, "pausado");
  assert.deepEqual(paso, { fase: "guardando", acciones: ["guardar-todo"] });
  paso = flujoActualizacion(paso.fase, "guardado-ok");
  assert.deepEqual(paso, { fase: "verificando", acciones: ["verificar"] });
  paso = flujoActualizacion(paso.fase, "verificacion-ok");
  assert.deepEqual(paso, { fase: "recargando", acciones: ["dejar-marca", "recargar"] });
  paso = flujoActualizacion(paso.fase, "actualizada");
  assert.deepEqual(paso, { fase: "actualizada", acciones: ["reanudar-tareas", "avisar-actualizada"] });
  // Botón «Actualizar ahora»: salta la cuenta, mismo camino seguro.
  assert.equal(flujoActualizacion("cuenta-atras", "actualizar-ahora").fase, "pausando");
  // Misma versión: nada, sin recargas en bucle.
  assert.deepEqual(flujoActualizacion("sin-version", "misma-version"), { fase: "sin-version", acciones: [] });
});

test("V528 flujo: si el guardado o la verificación fallan no recarga y reanuda las tareas", () => {
  for (const [fase, evento] of [["guardando", "guardado-fallo"], ["verificando", "verificacion-fallo"]]) {
    const paso = flujoActualizacion(fase, evento);
    assert.equal(paso.fase, "fallo");
    assert.deepEqual(paso.acciones, ["avisar-fallo-una-vez", "reanudar-tareas"]);
    assert.ok(!paso.acciones.includes("recargar"));
  }
  // Reintento en la siguiente comprobación, otra vez con cuenta atrás.
  assert.equal(flujoActualizacion("fallo", "reintento").fase, "cuenta-atras");
  // Aviso una sola vez por versión/fallo.
  assert.equal(debeAvisarFalloActualizacion(null, "V529", "disco"), true);
  assert.equal(debeAvisarFalloActualizacion({ version: "V529", motivo: "disco" }, "V529", "disco"), false);
  assert.equal(debeAvisarFalloActualizacion({ version: "V529", motivo: "disco" }, "V529", "Drive"), true);
  assert.equal(debeAvisarFalloActualizacion({ version: "V529", motivo: "disco" }, "V530", "disco"), true);
});

test("V528 cuenta atrás y huella: texto visible y verificación por recuentos/huella", () => {
  assert.match(textoCuentaAtrasActualizacion("V529", 15), /🔄 Nueva versión V529\. Actualizando en 15…/);
  assert.match(textoCuentaAtrasActualizacion("V529", 3), /Actualizando en 3…/);
  assert.match(textoCuentaAtrasActualizacion("V529", 3), /No tienes que hacer nada/);
  const libros = [
    { id: "a", titulo: "Uno", caratulaDataUrl: "data:image/png;base64,AAAA", capitulos: [{ titulo: "1", texto: "hola mundo" }, { titulo: "2", texto: "" }] },
    { id: "b", titulo: "Dos", capitulos: [{ titulo: "1", texto: "tres palabras aquí" }] },
  ];
  const huella = huellaBiblioteca(libros);
  assert.equal(huella.libros, 2);
  assert.equal(huella.capitulosConTexto, 2);
  assert.equal(huella.palabras, 5);
  // Releer lo mismo (copia JSON, como desde la carpeta) verifica bien.
  assert.deepEqual(compararHuellaBiblioteca(huella, huellaBiblioteca(JSON.parse(JSON.stringify(libros)))), { ok: true, diferencias: [] });
  // Si lo releído pierde texto o un libro, la verificación falla.
  const danado = JSON.parse(JSON.stringify(libros));
  danado[0].capitulos[0].texto = "hola";
  const comparacion = compararHuellaBiblioteca(huella, huellaBiblioteca(danado));
  assert.equal(comparacion.ok, false);
  assert.ok(comparacion.diferencias.some(d => /palabras/.test(d)));
  assert.equal(compararHuellaBiblioteca(huella, huellaBiblioteca(libros.slice(1))).ok, false);
});

test("V528 integración: aviso grande con cuenta atrás, pausa total, verificación releyendo y continuación", () => {
  assert.match(html, /textoCuentaAtrasActualizacion\(ACTUALIZACION_NUEVA, segundos\)/);
  assert.match(html, /"Actualizar ahora"/);
  assert.match(html, /CUENTA_ATRAS_ACTUALIZACION_S/);
  // Pausa de todo: cola y piloto (QUEUE_PAUSED lo bloquea) y tarea en
  // ejecución pausada de forma reanudable tras volcar el streaming.
  assert.match(html, /QUEUE_PAUSED = true; LOOP_PAUSED = true;\s*\n\s*renderBusyBar\(\);\s*\n\s*try \{\s*\n\s*const volcado = volcarStreamingEnCurso\(\);/);
  assert.match(html, /pausarTrabajoActual\(\)/);
  assert.match(html, /capturarEstadoPrevioActualizacion\(\)/);
  // Guardado fiable: todo destino conectado debe guardar bien.
  assert.match(html, /onResultado: d => \{ detalle = d; \}/);
  assert.match(html, /fallosDestino/);
  // Verificación releyendo índice, estado y cada libro de la carpeta
  // (y la segunda carpeta espejo), comparando la huella.
  assert.match(html, /verificarGuardadoActualizacion\(\)/);
  assert.match(html, /compararHuellaBiblioteca\(esperada, huellaBiblioteca\(releidos\)\)/);
  assert.match(html, /DIR_HANDLE_2 && ESPEJO_OK/);
  // Fallo: no recarga, reanuda como estaba, avisa una vez.
  assert.match(html, /reanudarTareasTrasFalloActualizacion\(\)/);
  assert.match(html, /debeAvisarFalloActualizacion\(ACTUALIZACION_ULTIMO_FALLO/);
  assert.match(html, /NO me actualizo/);
  // Al volver: mensaje con recuento verificado y todo continúa.
  assert.match(html, /Todo continúa donde iba/);
  assert.match(html, /palabras guardados y comprobados/);
  // Texto visible del flujo completo.
  assert.match(html, /aviso grande con cuenta atrás \(15 segundos/);
  assert.match(html, /se pausan todas las tareas, se guarda todo de forma fiable/);
  assert.match(html, /se comprueba releyendo lo guardado que coincide/);
});
