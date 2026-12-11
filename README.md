# Iris Alcázar — V499

App de un solo archivo para escribir novelas con IA local: idea → Biblia y
canon → escaleta → manuscrito → revisión editorial (continuidad, RAE,
lector 0) → publicación en EPUB, PDF y DOCX. También genera cómic (CBZ) y
traduce a inglés e italiano.

Se despliega tal cual en GitHub Pages: el artefacto es `index.html`
(abre `index.html` en el navegador o sirve la carpeta con cualquier
servidor estático).

## Cómo se usa

1. Abre LM Studio, carga un modelo de texto grande (7.000 M de parámetros
   o más) y activa el servidor (Developer → Start Server, con «Enable CORS»).
2. En la app, pulsa **☰ Motor IA** → **↻ Detectar**, elige el modelo y
   **▶ Probar IA**. Si sale «✓ Funciona», ya puedes escribir.
3. **+ Nuevo libro** → **Ideas** → **Biblia** → **Escribir** (escaleta y
   capítulos) → **Revisar** → **Publicar**.
4. En **Revisar** tienes el **Humanizador**: «Puntuar texto» muestra la
   puntuación estilo Turnitin (IA % / humano %, texto calificado) y
   «Humanizar en local (hasta 2%)» limpia los marcadores en una sola
   pasada del usuario, sin tocar hechos ni nombres.
5. En **Manual → Copias de seguridad** están las copias versionadas
   (últimas 10), con Restaurar, exportar e importar.

## Desarrollo

La fuente vive en `src/` y los tests en `tests/`. El `index.html` del
repo sigue siendo el artefacto desplegable de un solo archivo: se genera
con el build, que inyecta `src/` en los marcadores `/*__NIA_*__*/`.

```sh
node --test tests/   # tests (sin dependencias)
node build.mjs       # regenera index.html a partir de src/
node --check src/humanizador.js src/backup.js src/storage.js src/glue.js
```

- `src/humanizador.js` — puntuación y humanización puras (sin DOM):
  marcadores, texto calificado (frases ≥10 palabras), suelo IA 2%,
  «Repetir hasta 0» interno (hasta 10 pasadas).
- `src/backup.js` — snapshots versionados con crc32, rotación (10) y
  detección de arranque corrupto.
- `src/storage.js` — debounce de guardado y mensajes de cuota.
- `src/glue.js` — unión con la app (botones, paneles, copias, arranque).

No hay push automático: los cambios se revisan en local y se suben a
GitHub a mano cuando David lo pida.
