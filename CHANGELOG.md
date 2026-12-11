# CHANGELOG

## V499 — 2026-12-11

### 1. Humanizador integrado (en Revisar)
- Puntuación estilo Turnitin en el panel nuevo de Revisar y en la
  Pasada de estilo: IA % / humano % antes y después, «Texto calificado:
  X palabras de Y totales», y asterisco * cuando IA% está entre 1% y
  20% (poco fiable, más falsos positivos), explicado en la UI.
- Desglose por frase: barra con un segmento por frase, intensidad según
  marcadores; pulsar un segmento muestra la frase y salta a ella en el
  editor.
- Marcadores que cuentan: «parecía» (+ adjetivo, ej. «parecía eterno»),
  «como si», símiles «como un/una», «finalmente», adverbios en -mente,
  «sintió que», «En ese momento», etiquetas de diálogo con cola, y
  regularidad de la longitud de las frases (medida sobre TODAS las
  frases, no solo las ≥10 palabras).
- «Repetir hasta 0» interno: una sola pasada del usuario («Humanizar en
  local (hasta 2%)» o al final de la Pasada de estilo) deja el libro en
  IA 2% (suelo, nunca se promete 0% ni 1%), con hasta 10 pasadas
  internas, rotación determinista de sinónimos y pase fuerte final.
  Log por pasada (pasada nº, marcadores restantes) y por capítulo.
- No toca hechos ni nombres: si un nombre de la Biblia desapareciera al
  humanizar, ese capítulo se revierte. Reglas reutilizadas del
  Humanizador de David (mismo diccionario de adverbios en -mente y
  misma fórmula de puntuación).

### 2. Blindaje de datos y copias
- Copia de seguridad automática y versionada antes de borrar capítulo /
  escaleta / libro, rehacer capítulos, vaciar, reiniciar historia,
  regenerar la Biblia desde cero, humanizar y restaurar. Snapshot con
  fecha, versión V499 y crc32, en localStorage + espejo en IndexedDB,
  con descarga .json opcional.
- Rotación: se conservan las últimas 10 copias. Panel «Copias de
  seguridad» en Manual (y en la barra lateral no, para no tocar la
  navegación): última copia, hacer copia ahora, exportar todo,
  importar/restaurar, lista de puntos de restauración con botón
  Restaurar. La restauración valida el crc32 y rechaza copias corruptas.
- Confirmación explícita añadida donde faltaba: borrar capítulo,
  vaciar capítulos, reiniciar historia y regenerar la Biblia desde cero.
  (Borrar libro y rehacer capítulos ya confirmaban; ahora además hacen
  copia.)
- Verificación al arrancar: si el índice de libros está corrupto o la
  lista sale vacía habiendo copias buenas, ofrece restaurar la última
  copia buena en vez de arrancar con los libros de ejemplo.
- Aviso claro de cuota: si el guardado falla por falta de espacio, dice
  qué pasó y qué hacer (copia .json, quitar/reducir carátulas); la copia
  de seguridad también avisa si no se pudo guardar.
- No se toca el guardado en disco NOVELAIA ni el export .json existente.

### 3. Limpieza y aceleración (sin romper GitHub Pages)
- `src/` con módulos: `humanizador.js` (puro/testeable), `backup.js`,
  `storage.js` y `glue.js`; `build.mjs` genera el `index.html` final de
  un solo archivo (los marcadores `/*__NIA_*__*/` se sustituyen por el
  código de `src/`, sin `export`). El despliegue no cambia.
- Tests mínimos sin dependencias (`node --test tests/`): 7 tests, todos
  en verde — puntuación baja tras humanizar, suelo 2%, texto calificado
  solo ≥10 palabras, «parecía eterno» eliminado, backup/crc32/rotación
  y mensaje de cuota.
- Debounce (400 ms) en el guardado al teclear en el editor de capítulo:
  antes cada tecla guardaba y re-renderizaba la barra lateral.
- Revisado código duplicado: las funciones con el mismo nombre
  (`mostrar`, `pintar`, `boton`, `personajesTxt`) están en ámbitos
  distintos (IIFE/bloques separados), no son código muerto: no se
  eliminaron para no romper nada.
- Versión V499 en `index.html`, `sw.js` (caché `novela-ia-v499`) y
  snapshots. Añadidos `README.md` y este `CHANGELOG.md`.

### Pendiente / riesgos (honesto)
- No se ha probado en navegador real (sin acceso a navegador en esta
  tarea): la sintaxis de los 12 bloques `<script>` está verificada con
  `node --check`, los tests pasan y los IDs/botones existen, pero el
  clic real de «Humanizar» y «Restaurar» debe probarse una vez en la
  app desplegada antes de fiarse del todo.
- La puntuación es una estimación heurística, no un detector real de IA
  ni Turnitin: no certifica el origen de un texto.
- No se ha hecho push a GitHub (sin credenciales, a propósito).
