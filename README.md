# Iris Alcázar — V532

App de un solo archivo para escribir novelas con IA local: idea → Biblia y
canon → escaleta → manuscrito → revisión editorial (continuidad, RAE,
lector 0) → publicación en EPUB, PDF y DOCX. También genera cómic (CBZ) y
traduce a inglés e italiano.

Se despliega tal cual en GitHub Pages: el artefacto es `index.html`
(abre `index.html` en el navegador o sirve la carpeta con cualquier
servidor estático).

## Cómo se usa

1. Abre LM Studio, carga el modelo recomendado **google/gemma-4-12b-qat**
   (12B, rápido en este PC) y activa el servidor (Developer → Start Server,
   con «Enable CORS»). Evita modelos de más de 20B como el Nemotron 253B:
   tardan 6-11 s solo en responder «hola» y la app ya no los elige sola
   (la puntuación de modelos topa el tamaño en 12B).
2. En la app, pulsa **☰ Motor IA** → **↻ Detectar**, elige el modelo y
   **▶ Probar IA**. Si sale «✓ Funciona», ya puedes escribir.
3. **+ Nuevo libro** → **Ideas** → **Biblia** → **Escribir** (escaleta y
   capítulos) → **Revisar** → **Publicar**.
4. Al final de **Escribir** tienes el **Humanizador**, con el botón
   grande «✍ Humanizar en local (hasta 2%)» junto al resto de acciones:
   limpia los marcadores en una sola pasada del usuario, sin tocar hechos
   ni nombres. «📊 Puntuar texto» muestra la puntuación estilo Turnitin
   (IA % / humano %, texto calificado).
5. **💾 Guardar** guarda en ese instante **todos los libros** —incluido el
   capítulo que se esté redactando en streaming—, la cola y la
   configuración, sin parar los trabajos; con la carpeta NOVELAIA
   conectada escribe en ella al momento, sin esperar.
6. **Velocidad** (barra lateral o Motor IA): **Ahorro** es el
   comportamiento de siempre y el defecto; **Rápido** envía un contexto
   compacto (canon recortado conservando principio y final, sin duplicarlo
   en el capítulo, diario y final anterior más cortos, menos referencias
   y guías, límites de salida explícitos al 85 %) para que el primer
   token llegue antes con cualquier motor; **Calidad** envía el contexto
   completo y amplía los topes (diario, final anterior, guías y límites
   de salida al 120 %).
7. En **Manual → Copias de seguridad** están las copias versionadas
   (últimas 10), con Restaurar (confirmación en dos clics dentro de la app, sin diálogos del navegador), exportar e importar.
8. **☁ Copia en Drive (automática cada minuto):** en Manual, bajo las
   copias, pega tu Client ID de Google (la propia app explica cómo
   crearlo en Google Cloud Console, con el origen ya calculado) y pulsa
   **Conectar con Google** una sola vez. A partir de ahí, cada minuto la
   app comprueba si algo ha cambiado (hash) y solo entonces sube una
   copia a la carpeta «Iris Alcázar — copias» de tu Drive, en segundo
   plano y sin parar la escritura ni la cola. La copia lleva todos los
   libros, el libro activo, la cola y la configuración (sin claves
   API), con la misma forma que las copias locales: descargada de Drive
   se puede importar con «Importar / restaurar (.json)». Rotación: 10
   últimas + una por hora del último día + una por día de las últimas
   dos semanas; solo se borran copias creadas por la app (permiso
   mínimo drive.file: la app solo ve lo que ella crea). El estado
   (última copia, al día o error) se ve en la barra lateral y en la
   tarjeta de Drive, con botón «Guardar en Drive ahora».
9. **📱 Órdenes desde el móvil con Muse (V527):** Muse deja las
   órdenes en `_ordenes_movil.json` dentro de la carpeta «Iris
   Alcázar» de Google Drive; la app lo revisa cada minuto en la
   carpeta principal y en la segunda/espejo y ejecuta solo acciones
   no destructivas (crear un libro nuevo, revisar, continuar,
   carátula, humanizar, completar, escaleta, Biblia). El resultado
   se devuelve en `_ordenes_movil_estado.json`. Requiere conectar
   Google Drive a Muse una vez y elegir la carpeta de Drive en la
   app como principal o segunda; para que trabaje durante un viaje,
   el PC debe quedar encendido con Iris abierta y LM Studio en
   marcha (si está apagado, las órdenes esperan en Drive).
10. **Copia en los tres sitios y por correo (V527, arreglada en
    V528):** «Hacer copia ahora» y «Exportar todo (.json)» reaccionan
    al instante (etiqueta ⏳ y progreso por destino), guardan a la vez
    en la carpeta principal, la segunda carpeta (la otra nube) y las
    cuentas OAuth conectadas —completas, con carátulas; sin reescribir
    si ya estaban al día— con informe ✓/✗/⏳ por destino y ningún
    error en silencio. «✉ Enviarme la copia por correo» va en dos
    pasos: primero guarda la copia completa con carátulas en los tres
    sitios y prepara/descarga un .zip ligero **sin carátulas** (las
    carátulas quedan en tu carpeta local y en OneDrive/Drive); después
    aparecen los botones grandes «Abrir Gmail con destinatario y
    asunto puestos» y «Compartir el archivo» para adjuntar y enviar.
    Junto al campo de correo hay una casilla «✓ Confirmo este correo,
    guárdalo en memoria»: solo se envía a un correo confirmado, y al
    abrir la app sale relleno y marcado. «Importar / restaurar»
    acepta ese .zip y conserva las carátulas que ya tengas.
11. **Actualización automática con cuenta atrás (V528):** la app
    comprueba si hay versión nueva al arrancar y cada minuto. Si la
    hay, aviso grande con cuenta atrás de 15 segundos (botón
    «Actualizar ahora» opcional, ningún paso obligatorio): se pausan
    todas las tareas, se guarda todo de forma fiable en navegador,
    carpeta principal, segunda carpeta y nubes conectadas, se
    verifica releyendo lo guardado (libros, palabras y huella) y
    solo entonces se actualiza; al volver, «✓ Actualizada a V….
    Todo continúa donde iba» y la cola/tarea interrumpida/piloto
    siguen como estaban. Si el guardado o la verificación fallan, no
    se actualiza: aviso con el motivo (una vez por versión/fallo),
    tareas reanudadas y reintento al minuto siguiente.

## Desarrollo

La fuente vive en `src/` y los tests en `tests/`. El `index.html` del
repo sigue siendo el artefacto desplegable de un solo archivo: se genera
con el build, que inyecta `src/` en los marcadores `/*__NIA_*__*/`.

```sh
node --test tests/*.test.mjs   # tests (sin dependencias)
node build.mjs       # regenera index.html a partir de src/
node --check src/humanizador.js src/backup.js src/drive.js src/storage.js src/revision.js src/actualizacion.js src/glue.js
```

- `src/humanizador.js` — puntuación y humanización puras (sin DOM):
  marcadores, texto calificado (frases ≥10 palabras), suelo IA 2% (techo
  3% con un resto mínimo), «Repetir hasta 0» interno (hasta 10 pasadas
  + pase de rescate). Los símiles en predicado («era como un faro» →
  «era igual que un faro») también se convierten.
- `tests/model-scoring.test.mjs` — la puntuación de modelos de LM Studio
  (`scoreForWriting`, en `index.html`): Gemma 4 12B QAT queda primera,
  Nemotron 253B Q3 queda como último recurso.
- `src/backup.js` — snapshots versionados con crc32, rotación (10) y
  detección de arranque corrupto.
- `src/storage.js` — debounce de guardado, mensajes de cuota, helpers
  puros de Guardar todo y de reacción V508 (configuración por velocidad,
  recorte de contexto, esperas de reintento y detección de cola parada).
- `src/drive.js` — copia en Google Drive pura (nombres, hash de
  cambios, rotación segura, payload sin claves, mensajes de error).
- `src/actualizacion.js` — actualización automática segura (detección
  de versión, máquina de estados cuenta atrás/pausa/guardado/
  verificación/recarga, huella de la biblioteca y marca de
  reanudación de la cola).
- `src/ordenes.js` — órdenes en lenguaje natural y buzón del móvil
  V527 (parseo, fusión sin duplicar, crear libro, estado) puros.
- `src/glue.js` — unión con la app (botones, paneles, copias, Drive,
  buzón del móvil, arranque).

Las versiones se suben a GitHub directamente, sin pedir permiso cada
vez, por autorización permanente de David (2026-12-11). La app instalada
se actualiza sola (V528): comprueba `version.json` al arrancar y cada
minuto; si hay versión nueva, aviso grande con cuenta atrás de 15 s,
pausa de todas las tareas, guardado fiable en navegador, carpeta
principal, segunda carpeta y nubes conectadas —libros, capítulo en
curso, cola y configuración—, verificación releyendo lo guardado
(libros, palabras y huella) y solo entonces recarga; al volver anuncia
«✓ Actualizada a V…. Todo continúa donde iba» con el recuento
verificado y sigue donde estaba. Si algo no se puede reanudar con
seguridad, espera. Si el guardado o la verificación fallan, no
recarga: avisa del motivo una vez por versión/fallo, reanuda las
tareas como estaban y reintenta al minuto siguiente.

En la barra lateral, **↻ Recargar desde la carpeta** vuelve a leer
NOVELAIA y fusiona los libros del perfil activo sin perder lo más nuevo
de memoria, diciendo cuántos libros hay y cuáles son nuevos o
actualizados. Al iniciar, si el permiso de carpeta sigue concedido, esa
recarga es automática y la cola espera a que termine la fusión; si
Chrome pide reconceder el permiso, la app lo dice claramente y ese
botón es el gesto de un clic que lo concede y carga los libros.
