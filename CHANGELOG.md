# CHANGELOG

## V543 — 2026-12-14

### Guardar todo, actualizar y buscar TODO lo pendiente

David pidió: «cuando se actualice la App se guarde todo antes,
se actualice, y busque todo todo lo pendiente y se ponga con
las tareas pendientes», y aclaró: «que me cree las novelas que
puse a trabajar en pendiente, las que le había dicho que
creará». El guardado completo verificado antes de actualizar
ya existía (V528) y no se toca; se refuerza guardando también
el **inventario de pendientes** en la marca de reanudación.

- **Inventario visible al arrancar** (tras actualizar y al
  reabrir): «🔎 Buscando pendientes… X encontrados: N novela(s)
  por crear de las M que mandaste crear, la novela del lote en
  curso, trabajos en cola, pasos que faltan, ciclos parados,
  promoción, carátulas a medias, órdenes del móvil, guardado…».
  El número de novelas por crear es el **guardado en su PC**,
  tal cual: la app no lo cambia nunca.
- **Fuentes auditadas (9)**: cola de trabajos, novelas por
  crear del lote, libro del lote en curso, saltados del lote,
  faltas por libro (Biblia/escaleta/redactar/revisión) en
  libros automáticos, ciclos parados por fallo, pack de
  promoción pendiente, carátula a medias, buzón móvil y
  guardado en carpetas pendiente.
- **Huecos cerrados**: la promoción pendiente de libros fuera
  del lote ahora se encola y se reintenta sola (antes solo la
  reintentaba el lote); la carátula a medias y las faltas se
  encolan al arrancar sin duplicar lo ya en cola; el buzón
  móvil se revisa al momento, no a los 8 segundos; el guardado
  pendiente se reintenta al arrancar; y los trabajos que no se
  pueden reanudar solos quedan **anotados y guardados** (antes
  solo en una copia que la cola sobrescribía), contados en el
  inventario y vueltos a mirar en cada arranque.
- Sin duplicar (lo que ya está en cola no se cuenta como
  falta; las novelas ya creadas no se recrean: el lote sigue
  creando una a una desde donde iba) y sin tocar lo cancelado
  por David ni los libros en modo manual.

## V542 — 2026-12-14

### Todo en automático tras actualizar o reabrir

David pidió: «Quiero que si se actualice, se ponga todo en
automático y continúe todo a terminar lo pendiente». Ya existía
(V528-V541): cuenta atrás de 15 s, pausa de todas las tareas,
guardado verificado releyendo y reanudación de la cola tras
actualizar. Huecos que quedaban y se cierran:

- **Al reabrir sin actualización ya no sale ningún diálogo**:
  antes un `confirm()` bloqueaba el arranque y «Cancelar»
  descartaba la cola guardada. Ahora todo lo pendiente reanudable
  arranca solo, igual que tras actualizar.
- **Nada se queda en pausa**: cola pausada, trabajos en pausa
  (`hold`/`autoHold` esperando reintento), hora de inicio
  programada, piloto automático apagado y lote pausado se ponen en
  automático al arrancar y continúan hasta terminar lo pendiente.
  Lo cancelado por David (lote o ciclo) no se reactiva.
- **Sin duplicar**: misma tarea+libro solo entra una vez, en el
  orden guardado; cada trabajo por partes, revisión y fase del
  lote continúa desde su última parte guardada, como ya hacía.
- **Ciclos parados por fallo** (sin IA, JSON inválido) se
  reactivan solos al reabrir, recuperando su intento automático.
- **Fallos de IA/red sin descarte**: fuera el tope de 100
  reintentos que tiraba el trabajo; espera escalonada (5 s, 15 s,
  60 s, 5 min) y sigue solo, sin bloquear a los demás ni repetir
  el aviso de error.
- **La cola guardada conserva** pausa y reintentos de cada
  trabajo, y en la barra se ve «🤖 Continuando en automático:
  X pendientes…» con el recuento. Si la actualización no puede
  guardar, tampoco se queda nada parado: todo sigue en automático.

## V541 — 2026-12-13

### Pack de promoción para redes (@johanna.48)

David pidió otra vez analizar el perfil @johanna.48. Su oficio
de escritura ya entró en V539 y mercado/venta en V540, sin
publicaciones nuevas desde la revisión de hoy; lo que quedaba
sin aplicar era su forma de presentar y vender sus libros en
redes. Nuevo módulo `src/promocion.js`, datos en
`bible.promocion` + `bible.promocionModo` (manual/automático
como contrato/oficio/mercado; lo manual de David es canon).
Libros antiguos sin esos campos siguen igual («sin definir»).
La app prepara textos listos para copiar; nunca publica en
redes ni inventa enlaces.

- **Frase gancho de una línea** con el tropo claro, **etiquetas
  de género y tropos** visibles y **«si amas…, este libro es
  para ti»** con comparables de vibra/género en genérico, sin
  copiar títulos ni marcas ajenas.
- **Tarjetas de personaje**: una por protagonista, 3-4 rasgos
  con gancho, su conflicto y una frase suya si consta.
- **Estética y vibra coherentes** por libro (paleta, ambiente,
  reclamo visual con los personajes) para que todas las piezas
  se reconozcan como del mismo libro.
- **Textos cortos listos para redes**: presentar el libro,
  presentar un personaje y gancho de capítulo, con llamada a
  la acción simple editable (sin inventar enlaces) pegada al
  copiar. Copiar cada texto o el pack entero con un toque.
- **Tarjeta «Promoción»** en la Biblia, tras Mercado y venta,
  con botón «Generar pack de promoción». El pack también nace
  con la Biblia (manual y lote) reutilizando nicho, promesa y
  sinopsis de venta de V540 como contexto, sin duplicarlos.
- **Lote**: al terminar cada libro se genera el pack solo, sin
  pedir nada; si falla no bloquea el lote, queda pendiente y
  se reintenta cuando el libro vuelva a pasar por la fase.

## V540 — 2026-12-13

### Mercado y venta (estrategia comercial)

David pegó un texto de estrategia para vender novelas y pidió
aplicarlo a la app. Nuevo módulo `src/mercado.js`, datos en
`bible.mercado` + `bible.mercadoModo` (manual/automático como
contrato V538 y oficio V539; lo manual de David es canon).
Libros antiguos sin esos campos siguen igual («sin definir»).
Sin promesas de ventas y sin publicar nada: la cuenta de KDP,
los datos fiscales/bancarios y el botón Publicar son de David.

- **Nicho antes de escribir**: la Biblia define nicho
  hambriento concreto, lector voraz objetivo, género exacto de
  venta y promesa comercial («si escribes para todo el mundo,
  no le vendes a nadie»). Las ideas manuales y las del lote
  nacen ya con nicho y promesa.
- **Serie/universo**: plan de serie y gancho de continuidad en
  la Biblia; la escaleta cierra cada capítulo tirando del
  siguiente y el último deja la puerta al siguiente libro sin
  dejar el final cojo. Las trilogías del lote (~15 %, como ya
  existían) nacen enlazadas con su plan de serie y comparten
  nicho y promesa entre partes.
- **Portada y sinopsis que venden**: sinopsis de venta con
  gancho en 3 segundos, género claro, conflicto y promesa sin
  destripar el final; el prompt de portada exige gritar el
  género exacto en miniatura de móvil (título enorme, contraste
  brutal, pocos elementos) con los códigos visuales del nicho
  como los más vendidos de la categoría, sin copiar ninguna
  portada concreta ni marcas.
- **Edición profesional / lector cero sin piedad**: la revisión
  final añade una comprobación ✓/⚠ con caché por huella
  (puntos de aburrimiento con capítulos concretos, ritmo sin
  caídas, promesa de venta cumplida, gancho al siguiente
  libro). Solo avisa: nunca reescribe capítulos terminados.
- **Lista de correo**: página final del libro («Antes de que
  te vayas») con invitación a la lista a cambio de un relato
  corto o el primer capítulo del siguiente libro. Texto y
  enlace editables a mano (canon); si David no pone nada, texto
  genérico sin inventar direcciones. Entra en las
  exportaciones EPUB, DOCX y PDF, con interruptor en la
  tarjeta para apagarla. Regenerar la Biblia ya no borra el
  mercado, para no perder su enlace puesto a mano.
- **Números KDP (verificados 2026-12-13)**: ficha de
  lanzamiento orientativa con precio digital en la banda
  2,69–12,99 € de Amazon.es (70 % de regalías; el tope subió
  en julio de 2026, ya no 9,99), Kindle+ (antes Kindle
  Unlimited, renombrado en octubre de 2026) con cobro por
  página leída KENP, aviso de exclusividad de KDP Select
  (90 días renovables, hasta 5 días gratis por periodo),
  categorías, 7 palabras clave y declaración obligatoria del
  contenido generado por IA (texto/portada). Incluye el
  **paquete de publicación** listo para subir a mano: EPUB,
  portada, sinopsis, categorías, 7 palabras clave, precio y
  declaración IA, con ✓/○ de qué pieza falta.
- **Cuota diaria**: contador amable de palabras de hoy frente
  a la meta orientativa de 1.000/día (borrador de 70.000 en
  unos 2 meses) en la evolución del lote, y en la tarjeta las
  palabras del libro y los días que faltan para 70.000. Sin
  presión ni avisos.
- **UI**: tarjeta «Mercado y venta» en la pestaña Biblia con
  los 14 campos manual/automático, la ficha de lanzamiento y
  el paquete visibles, y el resumen del último lector cero.

## V539 — 2026-12-13

### Oficio de escritura (@johanna.48)

David pidió revisar el perfil de Instagram @johanna.48
(autora/ilustradora, consejos de escritura en carruseles) y
aplicar sus ideas a la app. Nuevo módulo `src/oficio.js`, datos en
`bible.oficio` + `bible.oficioModo` (manual/automático como el
contrato V538; lo manual de David es canon y la IA solo completa
el resto). Libros antiguos sin esos campos siguen igual («sin
definir», sin tocar nada). En el lote todo automático.

- **Biblia**: personajes a fondo (herida, contradicciones,
  motivación en su descripción, para que actúen por sí mismos y
  no como marionetas); protagonista memorable y activo (deseo y
  miedo profundos, defectos y manías, evolución obligatoria);
  deuteragonista espejo/confidente/rival con contraste que genera
  conflicto cotidiano. Solo donde aplica el género: mundo
  inventado (fantasía/ciencia ficción/distopía…) con reglas de
  límites/coste/consecuencias, historia y cicatrices y entorno
  que moldea a su gente; misterio/thriller con plan de pistas
  (clave escondida a plena vista, falsas por mala interpretación
  de un hecho real con sospechosos que ocultan por motivos
  válidos) y giro final que duele, cambia al protagonista y trae
  sus pistas plantadas desde el principio.
- **Escaleta**: puntos clave por capítulo en el campo «que»,
  ritmo equilibrado (ni arrastrarse ni acelerar todo), contraste
  del deuteragonista y evolución repartida; en misterio ritmo
  dos pasos adelante y uno atrás (cada respuesta abre una
  pregunta) y pistas del giro sembradas en capítulos tempranos
  como detalle mundano; en romance, tensión por obstáculo
  sostenido sin declararse pronto.
- **Redacción de capítulos**: base breve siempre (personajes
  desde sus heridas, protagonista activo que paga consecuencias,
  ritmo equilibrado) y reglas de escena solo cuando el plan las
  pide: beso sin clase de anatomía (pulso, nervios, tensión
  antes del contacto, imperfecciones reales), acción con frases
  cortas, entorno a favor/en contra y precio corporal/emocional,
  tensión romántica por querer y no poder. Reglas del mundo con
  coste recordadas en cada capítulo si constan.
- **Revisión final**: comprobación ligera nueva ✓/⚠ (pistas del
  giro plantadas en misterio, protagonista activo con evolución,
  deuteragonista con contraste, ritmo de capítulos y reglas con
  coste en mundo inventado), con caché por huella de escaleta y
  primer/último capítulo. Solo avisa: nunca reescribe capítulos
  terminados por esto.
- **UI**: tarjeta «Oficio de escritura» en la pestaña Biblia,
  solo con los campos que aplican al género, cada uno «✏️ Lo
  pongo yo» o «🤖 Automático», y resumen ✓/⚠ de la última
  revisión.
- **Escritores reconocidos** (artículo de consejos de Zafón,
  García Márquez, Rosa Montero, Redondo, Adón, Ferrero, Clara
  Sánchez, Care Santos, Almudena Grandes, Maruja Torres, Chirbes,
  Allende…), sin duplicar lo anterior: «huevecillo» de Rosa
  Montero (idea nuclear/germen definida en la Biblia antes de
  escalar, manual o automática en la tarjeta), reflexión previa
  (mapa de relaciones, puntos de giro, qué mostrar y qué no,
  dosificación de la intriga en Biblia/escaleta), lector objetivo
  y conversación con el lector (claridad sin explicar intenciones
  fuera del texto), atmósfera al servicio de acción/personajes y
  espacio que moldea cómo sienten y actúan, emoción central y
  tema que importa/asusta definidos en la Biblia y comprobados
  en revisión ✓/⚠ sin reescribir, y estilo con simplicidad con
  significado, «escribe como hablas» y ritmo de la puntuación que
  marca la respiración (el estilo se perfila en la revisión). Lo
  de años de maduración/trabajo diario humano no se aplica tal
  cual: en la app son las fases reflexión→borrador→revisión, sin
  esperas reales.
- Tests nuevos en `tests/oficio-johanna.test.mjs` (géneros,
  libro antiguo, prompt Biblia, manual/automático/mixto,
  escaleta, escenas, revisión y tarjeta) con fixtures limpios.

## V538 — 2026-12-13

### Contrato del primer capítulo

David pasó un reel de Instagram (@virginiaargumosa) y pidió
«utiliza esto en la App de novelas ia»: en el primer capítulo
deben quedar claros 4 elementos — protagonista y su deseo, tono
de la historia, voz del narrador (quién narra, desde dónde, qué
voz) y conflicto (qué se opone a que consiga su deseo). El primer
capítulo es un contrato de expectativas con el lector.

- **Biblia**: al generar la Biblia (manual y lote automatizado,
  mismo botón) el prompt exige definir los 4 elementos y los
  guarda en `bible.contrato` {protagonistaDeseo, tono,
  vozNarrador, conflicto}. La idea del lote y las ideas manuales
  ya nacen pidiendo los 4 elementos. Libros antiguos sin ese
  campo siguen igual: se aprovechan equivalentes (género → tono,
  voz/POV/tiempo → voz del narrador) y lo que no conste sale
  «sin definir», sin inventar nada ni tocar libros existentes.
- **Capítulo 1**: al redactarlo (y al reescribirlo conservando
  hechos) el prompt ordena dejar los 4 elementos establecidos en
  ese capítulo, con los valores de la Biblia, mostrados en escena
  y nunca como una ficha, sin romper estilo ni género. Si algún
  elemento no consta, la IA lo establece de forma coherente.
- **Revisión final**: comprobación ligera nueva al terminar los
  cuatro auditores: ¿el capítulo 1 deja claros los 4 elementos?
  Informe con ✓/⚠ por elemento y nota breve. Solo avisa: nunca
  reescribe el capítulo 1 por esto. Caché por huella del capítulo
  1: si no cambió, no se gasta IA en repetirla.
- **UI**: tarjeta «Contrato del primer capítulo» en la pestaña
  Biblia, con los 4 elementos de un vistazo («sin definir» si no
  constan) y ✓/⚠ cuando la revisión ya lo comprobó.
- **Manual o automático, elemento a elemento** (David, 2026-12-13:
  «Pero que pueda yo poner las ideas o que sean automáticas»): en
  la tarjeta, cada elemento se elige «✏️ Lo pongo yo» o
  «🤖 Automático (lo pone la IA)», con modo mixto. Lo que David
  escriba es canon: el prompt de la Biblia lo lleva como intocable
  y la IA solo completa los automáticos/vacíos, sin pisar los
  suyos nunca. Editar a mano en un libro existente se guarda con
  el guardado verificado de siempre y manda en adelante; volver a
  automático no borra el texto. En el lote todo sigue automático
  sin pedirle nada.
- Tests nuevos en `tests/contrato-cap1.test.mjs` (prompt Biblia,
  prompt capítulo 1, comprobación de revisión, tarjeta y libro
  antiguo sin contrato, manual/automático/mixto) con fixtures
  limpios.

## V537 — 2026-12-12

### Editar a mano en el modo lectura

David, ya en Tenerife: «Quiere en el modo lectura, poder editar la
novela a mano, para cambiar pequeñas cosas».

- **Botón «✏️ Editar a mano» en el lector**: abre un editor con el
  texto completo del capítulo que se está leyendo y su título,
  contador de palabras antes → después, y botones «💾 Guardar
  cambios» y «Cancelar» bien visibles. Cancelar no toca nada.
  Pensado para corregir una palabra, una frase o un nombre sin
  salir de la lectura. El texto es plano (párrafos y «§§» para
  subtítulos) y se edita tal cual, sin conversión que pierda
  estructura; solo se normalizan saltos Windows y espacios finales.
- **Copia previa automática**: antes de aplicar, el capítulo tal
  como estaba se guarda en «Exportados» de cada carpeta de copia
  (disco y nubes, con fecha, sin sobrescribir) y la versión
  anterior queda en el historial del propio capítulo (máx. 5
  versiones, con fecha y título), así viaja en todas las copias.
- **Guardado verificado**: tras aplicar solo a ese capítulo, se
  guarda en disco primero y demás carpetas/nubes conectadas con el
  sistema existente y se pinta el informe por destino. Nunca se da
  por guardado solo en el navegador: si ninguna carpeta confirma,
  el editor se queda abierto con el texto y botón «Reintentar
  guardar», sin perder la edición.
- **Sin pisarse con la IA**: si ese libro está siendo generado o
  reescrito (trabajo en marcha o en cola), la edición manual se
  bloquea con aviso claro hasta que termine; editar otro libro no
  se impide y el lote sigue con lo suyo. Si el capítulo cambió
  desde que se abrió el editor, tampoco se pisa: la edición queda
  en el cuadro para aplicarla sobre el texto actual.
- Tests nuevos en `tests/edicion-lectura.test.mjs` (editar,
  cancelar/sin cambios, historial máx. 5, formato, libro ocupado
  por la IA, copia previa y fallo de guardado) con fixtures
  limpios. Suite completa: 272/272.
- Nota (sin cambio de código): el informe de las 20:00 del
  2026-12-12 dice que en Drive no se ve avance del lote ni
  `_lote_estado.json` (contenido congelado desde las 11:31, última
  llamada IA 08:41, guardados hasta las 19:58). Sin ver el estado
  real de su PC no hay causa segura que corregir a ciegas; queda
  documentado para mirarlo con la pantalla de Iris delante.

## V536 — 2026-12-12

### Evolución visible del lote e informe diario de las 20:00

David confirmó en su PC la V535 con la suspensión de Windows
desactivada y el lote en marcha: 10000 libros y «Vuelvo el
20/12/2026». Su petición: «PERO QUIERO QUE SE VEA EVOLUCIÓN» y un
informe todos los días a las 20:00 de cómo va la cosa.

- **Evolución en vivo en la tarjeta del lote**: barra de progreso
  grande (libro X de Y, terminados y %), libro actual con título y
  fase (idea/Biblia y personajes/escaleta/escribiendo capítulos
  N de M/revisión/carátula), últimos libros terminados con sus
  títulos y contador, palabras escritas en el lote y hoy, palabras
  de la biblioteca entera, ritmo real (libros/día y palabras/hora),
  estimación de cuántos llevará al volver en la fecha puesta,
  tiempo trabajando, saltados con motivo y diario de a bordo. Se
  refresca sola cada 20 s si la pestaña se ve, con el cálculo de
  palabras cacheado por firma para no robar CPU al motor (V508).
- **Registro de terminados**: cada libro que el lote termina queda
  apuntado con título, hora y palabras (sin duplicar si se reanuda
  tras recarga/actualización). Un lote venido de V535 deduce los
  terminados de los creados, sin inventar horas. «Palabras hoy»
  usa una base fijada al empezar el día (0 si el lote arrancó hoy).
- **`_lote_estado.json` para el informe de Cuqui**: la app lo
  escribe en todas las carpetas de copia (disco/OneDrive/Drive,
  cadena de reserva V535) en el guardado de cada minuto —también
  cuando los libros no cambian— y tras cada fase o libro
  terminado. Lleva fecha/hora, versión, lote activo sí/no,
  pedidos/terminados/saltados, libro y fase actuales, títulos
  terminados, palabras del lote/hoy/totales, ritmo, estimación a
  la fecha de vuelta, último guardado correcto por destino y
  últimas líneas del diario. Sin claves ni textos de capítulos.
  Cuqui lo lee en Drive y manda el informe diario a las 20:00 en
  el chat «novela ia» aunque David esté de viaje.
- La actualización a V536 llega sola (cuenta atrás V528) y el lote
  de 10000 continúa donde iba: mismo libro en curso, mismo
  progreso, sin duplicar libros ni terminados (verificado en tests
  con fixture sintético).
- Tests 264/264 (7 nuevos en `tests/lote-evolucion.test.mjs`).

## V535 — 2026-12-12

### «Lote de libros automatizado» en modo desatendido

David, con captura de la tarjeta del lote (200 libros): él elige el
número de libros, «ya sean diez, veinte, cien, mil, diez mil, los
que sea»; «en el título pon lote de libros automatizado, porque si
no aparece ahí el libro, por ejemplo, treinta y dos y no sé qué
está haciendo»; crear la idea, los libros independientes y de cada
uno Biblia, escaleta, personajes, escribir, carátula, todo:
«quiero que todo esté automatizado». Y añadido clave: se va de
viaje y deja el ordenador funcionando; si dice que en diez días
escriba mil libros, al volver quizá no sean mil pero que lleve
quinientos, sin encontrarse todo lleno de fallos ni que le pida
ayuda.

- **Nombre claro**: la tarjeta, la barra de trabajo, Pendientes y el
  libro de control se titulan «Lote de libros automatizado» (con
  número si ya existe otro). Nunca un «Libro 32» opaco. Los libros
  generados son independientes, con su título real sin repetir.
- **Número libre**: sin tope artificial (antes 300). Confirmación
  previa con estimación honesta de tiempo/espacio y, desde 100
  libros, segunda confirmación con el número exacto. Los libros se
  crean y completan uno a uno, nunca miles de vacíos de golpe.
- **Automatización completa por libro**: idea → libro independiente
  → Biblia y personajes → escaleta → escribir capítulos → revisión
  → carátula (prompt con título y autor impresos, V519; imagen
  generada si hay motor conectado, si no «carátula: prompt listo»
  en la ficha sin bloquear). Géneros/formatos/orientaciones
  variados y ~15 % de trilogías, como antes.
- **Estado siempre visible**: pedidos, terminados, libro X de Y y
  fase actual, títulos creados, ritmo real en libros/día y, si
  David pone su fecha de vuelta, cuántos llevará para entonces.
  Pausa y cancelar; al terminar, informe con títulos y saltados.
- **Modo desatendido**: ningún diálogo bloquea a mitad (las
  confirmaciones son solo antes de arrancar; lo destructivo no se
  hace). Diario de a bordo visible: qué hizo, qué falló y qué
  decidió sin David delante.
- **Cadena de guardado de reserva**: disco principal → demás
  carpetas (segunda, OneDrive, Drive, extras) → nubes conectadas →
  copia en «Exportados» → archivo listo en Drive para el correo
  automático de Cuqui → descarga del navegador como último recurso.
  Antes, si la carpeta principal fallaba, las demás ni se
  intentaban; ahora cada destino se intenta por su lado y solo se
  pausa la generación si ninguno puede guardar, reintentando cada
  minuto y reanudando solo.
- **Libros resistentes**: motor caído, JSON inválido o atasco: tras
  3 fallos el libro se salta, se anota en el diario, se sigue con
  el siguiente y se reintenta al final del lote. Vigilante: 45
  minutos sin progreso reinicia la tarea desde la última parte
  guardada. Reanudable tras recarga/actualización sin duplicar.
- Límite honesto en la tarjeta: si se va la luz, se cierra el
  navegador o Windows reinicia, la app no resucita sola; al
  reabrirla continúa donde iba. Recomendado desactivar la
  suspensión de Windows y dejar LM Studio e Iris abiertos.
- Tests 257/257 (15 nuevos en `tests/lote-automatizado.test.mjs`).

## V534 — 2026-12-12

### Fuera el botón «Borrar libro» de la cabecera

David, con captura del botón junto a «Guardando todo…»: «quita ese
boton de quitar libro de alli». El botón «🗑 Borrar libro» vivía en
la cabecera pegado a Guardar y se podía pulsar por accidente;
también había una ✕ de eliminar en cada tarjeta de la lista
lateral. Las dos cosas desaparecen.

- Borrar un libro queda en sitio seguro y deliberado: **Biblioteca →
  ficha del libro → zona apartada al final** («🗑 Borrar este
  libro…»). Un único camino de borrado en toda la app.
- Confirmación **en dos pasos dentro de la app** (sin diálogos del
  navegador): el primer paso nombra el libro, sus palabras y
  capítulos; el segundo es la última confirmación.
- Antes de borrar, **copia de seguridad previa automática en todas
  las carpetas** (disco, OneDrive y Drive, con el informe por
  destino de siempre) y la foto de esa copia queda también como
  archivo en «Exportados» de cada carpeta, para poder restaurarla
  desde Manual → Copias de seguridad.
- Si la copia previa falla en alguna carpeta que David tenga
  conectada (o una carpeta elegida está pendiente de permiso), **no
  se borra nada** y se dice el motivo. Destinos nunca elegidos o
  cuentas no conectadas no bloquean.
- Tests 242/242 (10 nuevos en `tests/borrar-libro-seguro.test.mjs`:
  cabecera sin botón en el index construido, lista lateral sin ✕,
  borrado solo desde la ficha con doble confirmación y copia previa
  antes de quitar el libro, decisión pura de copia previa).

## V533 — 2026-12-12

### Verificación de disco sin falsos rojos (la cola no es un array)

David, ya en V531 con sus libros de vuelta y 15 trabajos en cola:
aviso persistente «💾 Disco ✗ NO guardado en «Iris Alcázar»:
verificación del disco: al releer la carpeta no se pudo comprobar
la cola guardada». Causa: la cola se escribe en `_estado.json` como
objeto `{ jobs, startAt }` y la verificación de V530 exigía un
array, así que fallaba siempre que el guardado escribía de verdad,
aunque los libros estuvieran bien guardados. El mismo fallo
bloqueaba la verificación previa a actualizar.

- Verificación contra la foto exacta escrita en ese guardado
  (libros y cola de esa foto), no contra el estado vivo posterior:
  si la cola cambió legítimamente durante el guardado (trabajos en
  curso, autopilot), no es fallo de disco.
- Libros verificados + cola un ciclo por detrás = aviso ámbar
  claro («💾 Disco ✓ libros guardados y verificados a las HH:MM ·
  ⚠ la cola cambió mientras se guardaba… Permiso de carpeta ✓. No
  hace falta reconectar nada»), no «NO guardado» en rojo. La nueva
  foto de cola se guarda en el siguiente ciclo de un minuto.
- Relectura con reintento corto (3 intentos) por si la carpeta es
  OneDrive/Drive sincronizando y tarda en reflejar lo escrito;
  `_estado.json` se escribe el último, tras libros e índice.
- Fallo real (índice que no coincide, escritura que falla) sigue
  avisando en rojo como antes.
- Tests 232/232 (5 nuevos en
  `tests/disco-verificacion-cola.test.mjs`: cola objeto verifica,
  cola mutando no da falso rojo, ámbar con libros ✓, fallo real
  rojo, arreglo también en la verificación de actualización).

## V532 — 2026-12-12

### Los libros descargados se suben a la nube; rescate con botón

David: «que los libros descargados se suban a la nuebe?» y, minutos
después, captura de arranque con 2 libros vacíos (0 palabras) y la
copia buena del historial (31 libros, 1.387.216 palabras) solo
avisada en rojo: «ve a Manual → Copias y restaura esa copia (dos
clics)», sin botón y sin bloquear el guardado.

- **Importados, a la nube al momento:** los libros que sube o
  importa a la biblioteca (.epub/.docx/.txt/.md/.pdf, arrastrar y
  soltar, JSON) se guardan al entrar, libro a libro («libro X de
  Y»), en todas las carpetas de copia —disco primero verificado,
  OneDrive/Drive incluidas— sin esperar al guardado de cada minuto,
  con informe «☁ Subido a tus carpetas: ✓/✗ por destino». Lo que
  falla se dice y se reintenta cada minuto; nunca se da por subido
  lo no verificado.
- **Exportados, también a la nube:** al descargar un libro (.epub,
  .docx, .cbz, copia .json/.zip; el PDF guarda su versión
  imprimible .html, porque el PDF nace al imprimir) se guarda
  además en la subcarpeta «Exportados» de cada carpeta, con fecha
  en el nombre y sufijo si ya existe: nunca sobrescribe
  exportaciones anteriores. Cada escritura se verifica releyendo
  el tamaño y el fallo de una carpeta no bloquea a las demás. Sin
  carpeta de nube en la lista se dice en claro y se ofrece añadir
  una (botón a Manual → Copias), sin bloquear la descarga.
- **Límite honesto:** la app no puede vigilar la carpeta Descargas
  de Windows ni subir libros descargados fuera de Iris; solo sube
  lo que entra o sale por la app. Dicho en Biblioteca, Publicar y
  Manual → Copias.
- **Rescate por historial con botón:** causa del arranque vacío: el
  historial de copias (IndexedDB) no se consultaba al sembrar ni al
  decidir el rescate, y el aviso V510 no marcaba rescate pendiente.
  Ahora, si lo cargado tiene 0 palabras y la mejor copia tiene
  texto, aviso grande bloqueante en sencillo con botón «📚
  Recuperar mis N libros» (un clic: restaura y guarda al momento en
  todas las carpetas) y botón de recargar desde la carpeta. Si la
  carpeta carga con texto, el rescate se retira solo.
- **El vacío no pisa nada:** mientras haya rescate pendiente, el
  guardado de cada minuto, Drive/OneDrive y los botones de copia no
  guardan el estado vacío encima del disco ni de las nubes, y no se
  crea copia del vacío que pueda podar la buena. Sin libros de
  ejemplo si ya existe una copia con contenido.
- Tests 227/227 (10 nuevos en `tests/libros-nube-rescate.test.mjs`:
  importación inmediata con informe, Exportados sin sobrescribir
  con carpetas falsas, fallo de un destino no bloquea a las demás,
  sin nube avisa, arranque vacío + historial = botón y sin guardado
  que pise, semilla solo en primer uso real). Build idempotente con
  la guardia anti-duplicados.

## V531 — 2026-12-12

### En tu ordenador, no en la memoria del navegador; trabajos poco a poco, por partes

David: «que se guarde en el ordenador, no en la memoria del
explorador, que vaya haciendo de a poco todos los trabajos o los
divida por partes las que necesite».

- **Ordenador primero, navegador solo caché:** libros, cola,
  configuración, tokens e historial ya vivían en las carpetas
  (V510–V530). Lo que aún quedaba solo en el navegador —correo
  confirmado, historial de órdenes, Client ID de Drive/OneDrive,
  aviso ignorado y perfil— se guarda ahora también en
  `_ajustes.json` dentro de todas tus carpetas, en el mismo
  guardado de cada minuto y al cambiar cada ajuste. Sin claves ni
  tokens. Al conectar la carpeta, sus ajustes se fusionan con la
  caché (manda el más reciente, el historial se une sin duplicar):
  si el navegador se limpia, todo sigue en tu ordenador. Texto en
  claro en Manual → Copias.
- **Trabajos por partes, guardando cada una:** redactar pendientes,
  rehacer capítulos y humanizar el libro entero van ahora capítulo
  a capítulo («parte X de Y» en la barra de trabajo), cediendo el
  hilo entre partes para que la app responda y guardando cada parte
  en tu ordenador (disco primero, verificado) antes de seguir. Si
  cierras, recargas o se actualiza a mitad, continúa desde la
  última parte guardada sin repetir ni duplicar lo ya hecho; si una
  parte falla, se para ahí con lo anterior guardado y lo dice. La
  revisión (V511) y la escaleta ya iban por trozos/bloques.
- **Memoria del navegador ligera:** el guardado de cada minuto ya
  no copia en profundidad todos los libros con sus carátulas ni
  serializa todo de golpe para la huella: huella libro a libro
  cediendo el hilo, y solo se reescribe lo que cambió. Las
  carátulas no se duplican en cada copia del navegador (caché
  mínima desde V510).
- Tests 217/217 (13 nuevos en `tests/ordenador-partes.test.mjs`:
  progreso por partes guardado y reanudado tras «recarga» simulada,
  parte repetida no duplica, ajustes leídos desde carpeta sin
  depender del navegador, guardado por trozos). Build idempotente
  con la guardia anti-duplicados de V529.

## V530 — 2026-12-12

### El disco sí o sí, verificado, y varias carpetas de copia por si acaso

David, tras probar la V528: «que sí o sí se haga copia al disco
duro» y «poder crear varias carpetas en disco y en OneDrive por si
acaso». (La V529 ya estaba subida cuando llegaron estos dos
añadidos, por eso van como V530: así su app los detecta sola.)

- **Disco prioritario y verificado:** en cada guardado —cada minuto
  si cambió, botones de copia/correo, Guardar y antes de
  actualizar— se escribe **primero en la carpeta principal del
  disco** y se **verifica releyéndola** (índice con todos los
  libros + estado con la cola) antes de darlo por bueno. El estado
  visible dice siempre «💾 Disco ✓ guardado a las HH:MM:SS (X
  libros, Y palabras), verificado releyendo la carpeta» o el fallo
  exacto.
- **Aviso grande persistente:** si la carpeta no está elegida,
  perdió el permiso o la escritura/verificación falla, sale un
  aviso grande que no se va, con botón directo «💾 Elegir carpeta
  de libros» / «💾 Reconectar carpeta», reintento automático cada
  minuto y la frase sencilla de que la app no puede escribir en el
  disco sin que David elija la carpeta y dé permiso (límite del
  navegador). Nunca se dice «guardado» si solo quedó en el
  navegador. Desaparece solo cuando el disco vuelve a guardar
  verificado.
- **Varias carpetas de copia:** en Manual → Copias, lista visible
  de carpetas («💾 Disco (principal): nombre — ✓ guardado HH:MM»,
  segunda y extras con su estado) y botón «➕ Añadir otra carpeta
  de copia» para elegir otra en disco, OneDrive o Drive, una a
  una con su permiso y el nombre que David le ponga. Al añadirla,
  copia completa inmediata ahí con confirmación de
  libros/palabras, sin borrar nada de lo que hubiera. Quitar una
  de la lista solo deja de escribir ahí (su contenido queda
  intacto); reconectar si pierde permiso. Sin límite práctico: en
  cada guardado solo se escribe lo que cambió, y si una carpeta
  falló o es nueva se reescribe todo para que no le falte nada.
- **Migración sin pérdida:** principal y segunda actuales entran
  solas en la lista tal cual; handles de las extra recordados en
  IndexedDB como hasta ahora. Cada guardado escribe lo mismo en
  todas, disco primero; cada destino con su ✓/✗ y hora en el
  informe (disco primero, sin ⏳ colgando) y el fallo de una no
  bloquea a las demás. La verificación previa a actualizar
  también relee cada carpeta extra con permiso.
- **Tests:** `tests/disco-prioritario-carpetas.test.mjs` —
  estado del disco en claro, aviso persistente sin carpeta/permiso,
  verificación índice/estado, migración principal+segunda, lista
  y plan con 3+ destinos, informe con el disco primero, escritura
  real del bundle con handles falsos (principal primero; fallan la
  segunda y una extra y las demás siguen), añadir copia todo al
  momento y quitar no borra.

## V529 — 2026-12-12

### La copia de correo ya comprime: dos funciones con el mismo nombre se pisaban

David probó la V528 en su PC: la casilla «✓ Confirmo este correo,
guárdalo en memoria» funcionó («✓ Guardado en memoria:
irisalcazarescritora@gmail.com») y la copia completa se guardó
(20,2 MB con carátulas), pero al preparar la copia de correo salió
«⚠ Falló preparando la copia de correo sin carátulas: Cannot read
properties of undefined (reading '132')», y el informe por destino
quedó en «⏳ Disco: ya hay una copia en curso en este destino ·
⏳ Segunda carpeta: ya hay una copia en curso».

- **Causa raíz:** en el `index.html` construido había DOS
  `function crc32Bytes`: la de `src/backup.js` (tabla en
  `crc32Bytes._t`) y la del MiniZip EPUB del script principal (usa
  `_CRC32_TABLE`). En un solo `<script>` clásico gana la segunda
  por hoisting, `crc32BytesAsync` llamaba a esa —que no crea
  `_t`—, la tabla quedaba `undefined` y `table[132]` explotaba.
  Los tests importan `src/` por módulos y no veían el duplicado.
- **Arreglo:** la CRC de copia se llama ahora `crc32BytesCopia` /
  `crc32BytesCopiaAsync`, con tabla propia `TABLA_CRC32_COPIA`, sin
  depender de propiedades de función. Colisión imposible.
- **Auditoría completa del bundle:** ninguna otra declaración
  top-level (function/const/let/var/class a columna 0) está
  duplicada entre los módulos `src/`, el código previo y el script
  principal, ni en los demás `<script>`.
- **Guardia permanente:** `build.mjs` falla si el `index.html`
  construido declara dos veces la misma declaración top-level, y
  `tests/bundle-sin-duplicados.test.mjs` reproduce el caso
  `crc32Bytes` duplicada, exige cero duplicados en el bundle real
  y prueba el camino de correo en contexto bundle (bloque backup
  inyectado + MiniZip del script principal, mismo ámbito): payload
  sin carátulas → `comprimirCopiaZip` → `leerCopiaZip` → restaurar
  conservando carátulas, con fixture sintético grande.
- **«Ya hay una copia en curso» ya no es resultado final:** si al
  pulsar hay un guardado de cada minuto en curso en un destino
  (disco/segunda carpeta o nubes OAuth), la copia manual espera a
  que termine —pintando «⏳ esperando a que termine el guardado en
  curso en …»—, reintenta y entonces guarda o confirma «ya estaba
  al día». Espera máxima 90 s por destino (timeout total 180 s);
  si vence, el informe final es ✗ en claro («seguía habiendo un
  guardado en curso tras esperar 90 s; no lo doy por guardado en
  este intento, el guardado de cada minuto lo recogerá»), igual
  que el timeout: ningún ⏳ colgando como resultado.

## V528 — 2026-12-12

### Los botones de copia reaccionan, correo ligero sin carátulas, casilla de confirmación y actualización con cuenta atrás

David pulsó los botones de copia de la V527 y «algo falla, no
reacciona» (su copia real: 77,23 MB solo en carátulas). Causas:
trabajo enorme y repetido en silencio (serializar la copia completa
varias veces y reescribir todos los libros en cada destino), errores
sin pintar en pantalla, y Gmail/compartir abiertos tras esperas
largas, que el navegador bloquea. Además pidió: correo sin
carátulas, casilla de confirmación del correo guardada en memoria,
comprobación de versión cada minuto y actualización automática con
aviso, cuenta atrás, pausa total, guardado extremadamente fiable
verificado y continuación de todo.

- **Reacción inmediata y ningún error en silencio:** al pulsar
  «Hacer copia ahora», «Exportar todo (.json)» o «✉ Enviarme la copia
  por correo», el botón cambia a «⏳ …» y la línea de estado pinta el
  paso actual antes del trabajo pesado, con progreso por destino y
  botones restaurados siempre. Catch global: cualquier fallo se
  pinta en español claro con el paso y qué sí quedó guardado.
- **Trabajo aligerado sin perder integridad:** el payload se
  serializa una vez y se reutiliza para crc, tamaño, descarga y
  compresión; los destinos ya al día no se reescriben («✓ ya estaba
  al día, sin cambios»); timeout de 90 s por destino con informe
  honesto, sin bloquear los demás ni el correo.
- **Correo en dos pasos fiables y sin carátulas:** primer clic
  guarda la copia completa **con carátulas** en carpeta local,
  OneDrive y Drive, y prepara/descarga el .zip de correo **sin
  carátulas** (marcado `sinCaratulas`, con tamaños antes/después y
  aviso si supera los 25 MB de Gmail). Después aparecen acciones
  grandes listas para su clic: enlace real «✉ Abrir Gmail con
  destinatario y asunto puestos» y, si el navegador lo acepta,
  «Compartir el archivo». Nada de `window.open` tras esperas ni
  afirmar que Gmail se abrió sin abrirse.
- **Restaurar no borra carátulas:** al importar/restaurar una copia
  de correo sin carátulas, cada libro conserva la carátula que ya
  tuviera en la app (mismo id); los libros nuevos entran sin
  carátula y se nombran en el informe.
- **Casilla de confirmación del correo:** «✓ Confirmo este correo,
  guárdalo en memoria» bajo el campo. Al marcarla valida y guarda la
  dirección confirmada («✓ Guardado en memoria: …»); al abrir la app
  sale rellena y marcada; editar el campo desmarca sin pisar la
  confirmada anterior; sin confirmación no se prepara ni envía nada
  y lo dice, llevando el foco a la casilla.
- **Actualización automática cada minuto con cuenta atrás:** al
  detectar versión nueva, aviso grande «🔄 Nueva versión Vxxx.
  Actualizando en 15… 14… 13…» (botón «Actualizar ahora» opcional,
  ningún paso obligatorio). Al llegar a cero se pausan todas las
  tareas —cola, piloto automático y tarea en ejecución, volcando
  antes el texto ya recibido del capítulo en curso y lo tecleado a
  mano—, se guarda todo en navegador, carpeta principal, segunda
  carpeta y nubes OAuth conectadas (todo destino conectado debe
  guardar bien), se **verifica releyendo** índice, estado y cada
  libro de la carpeta (y la segunda) comparando libros, capítulos,
  palabras y huella, y solo entonces se recarga. Al volver: «✓
  Actualizada a Vxxx. Todo continúa donde iba» con el recuento
  verificado; cola, tarea interrumpida y piloto siguen como
  estaban. Si el guardado o la verificación fallan: no se actualiza,
  aviso con el motivo una vez por versión/fallo, tareas reanudadas
  como estaban y reintento en la siguiente comprobación, sin bucle
  de recargas ni de avisos. Misma versión: silencio.
- Tests: nuevo `tests/copia-reacciona.test.mjs` (feedback inmediato,
  catch que pinta, Gmail por enlace, timeout, correo sin carátulas
  con fixture grande sintético y zip restaurable que conserva
  carátulas, casilla de confirmación) y flujo de actualización en
  `tests/actualizacion.test.mjs` (máquina de estados, cuenta atrás,
  huella/verificación, aviso de fallo una vez). Suite completa:
  **193/193**. Sin navegador disponible en este entorno: la prueba
  de clics en el PC de David queda pendiente de su confirmación.

## V527 — 2026-12-12

### Control desde el móvil con Muse: buzón de órdenes en Drive

David: «Querría poder controlar la web de Iris Alcázar con Muse
desde el móvil, para poder crear algún libro y demás mientras estoy
de viaje». Muse no puede entrar en la pestaña de su PC, así que
las órdenes viajan por la carpeta sincronizada que la app ya guarda
cada minuto.

- Cuqui deja las órdenes en `_ordenes_movil.json` dentro de la
  carpeta «Iris Alcázar» de Google Drive de David (formato
  `{"version":1,"ordenes":[{"id","creada","texto","origen"}]}`; se
  aceptan variantes razonables y un archivo mal formado no ejecuta
  nada, queda registrado el error).
- La app revisa el buzón cada minuto (y al cargar la carpeta) en la
  carpeta principal y en la segunda/espejo —la de Drive puede ser
  cualquiera de las dos—, fusiona por id sin duplicar y no ejecuta
  nada si la carpeta aún no está cargada/fusionada o hay rescate de
  perfil pendiente. Sin carpeta o sin permiso no pide permiso sola:
  espera al minuto siguiente.
- Ejecución sin confirmación en el PC (la confirmación es el
  mensaje de David a Muse desde el móvil), solo con acciones no
  destructivas: crear un libro nuevo (título, idea en la Biblia y
  nº de capítulos parseados de la orden; si el título ya existe no
  se duplica), revisar, continuar, carátula, humanizar, completar,
  escaleta y Biblia. Borrar/reescribir se rechaza y se registra.
  Interpretación primero por palabras y luego con el motor activo;
  si no se entiende, no se encola nada inventado.
- Idempotencia: ids procesados en el navegador y en
  `_ordenes_movil_estado.json`, que la app escribe en principal y
  espejo con el resultado de cada orden (encolada/hecha/rechazada/
  no-entendida/error/ya-existía, trabajos y libro creado) para que
  Cuqui lo lea desde Drive y se lo cuente a David. El archivo de
  órdenes nunca se sobrescribe desde la app; límites de 50 órdenes,
  4.000 caracteres por orden y 256 KB por archivo.
- UI: línea «📱 Órdenes desde el móvil» en la tarjeta «💬 Dile a la
  IA qué hacer» (activa/en espera/qué falta y última orden con su
  resultado) y pasos de activación en Manual → Copias, tarjeta
  «La forma fácil». La carga de carpeta ya no trata los archivos
  del buzón como libros.
- Pendiente de David una sola vez: conectar Google Drive a Muse,
  crear la carpeta «Iris Alcázar» en Drive y elegirla en la app
  como principal o segunda; dejar PC encendido con Iris abierta y
  LM Studio si quiere ejecución durante el viaje (si el PC está
  apagado, las órdenes esperan en Drive).
- Nuevo test `tests/ordenes-movil.test.mjs`.

### Copia en los tres sitios y copia por correo comprimida

David, con captura de «Hacer copia ahora» y «Exportar todo
(.json)»: «cuando le dé a estos botones, que haga copia en los tres
sitios». Y su idea de la copia por correo a una dirección ya
puesta, con compresor automático («¿no se podrían comprimir con
WinRAR automáticamente o lo podrías hacer tú?»).

- Ambos botones fuerzan guardado inmediato en todos los destinos
  conectados: carpeta principal (disco o dentro de OneDrive/Drive),
  segunda carpeta espejo (la otra nube) y las cuentas OAuth de
  Drive (V509) y OneDrive (V517) si están conectadas.
  «Exportar todo (.json)» sigue descargando su archivo, además.
  Informe honesto por destino (✓/✗ con motivo en claro); si un
  destino falla, los demás se guardan igual; lo no elegido/conectado
  sale como pendiente, sin fingir éxito. Con rescate de perfil no
  se toca ningún destino (`planDestinosCopia`/`informeDestinosCopia`
  en `src/backup.js`).
- Botón nuevo «✉ Enviarme la copia por correo» junto a los otros,
  con destinatario ya puesto (davidfernandezespes@gmail.com,
  editable y recordado en local, sin claves). Una web estática no
  puede enviar correo con adjunto por sí sola sin un servicio
  detrás, y la copia completa no debe pasar por un tercero
  desconocido: el botón guarda en los tres sitios, comprime la
  copia y abre su correo con destinatario y asunto puestos
  (panel de compartir con el archivo si el navegador lo acepta; si
  no, descarga + Gmail redactar, con enlace mailto equivalente).
  Solo queda adjuntar y pulsar Enviar. Cancelar el panel se dice
  sin tratarlo como error.
- Compresor automático dentro de la app, sin WinRAR ni CDN:
  `.json` → `.zip` en el navegador (CompressionStream deflate-raw +
  escritor ZIP mínimo propio con CRC32, en la línea del MiniZip del
  Humanizador v2.1). Formato .zip, no .rar (propietario): lo abre
  Windows sin instalar nada y también WinRAR; dentro va el .json
  con su nombre de siempre, intacto. Informe con tamaños reales
  («Copia: X → comprimida Y (.zip)»); aviso de Gmail solo si el
  .zip supera ~20 MB. Si el navegador no deja comprimir, se entrega
  el .json tal cual y se dice. «Importar / restaurar» acepta ahora
  también ese .zip directamente, sin descomprimir a mano.
- Nuevo test `tests/copia-tres-sitios-correo.test.mjs`.

## V526 — 2026-12-12

### Tokens guardados para siempre, entre versiones

David, con captura de «Tokens usados» (hoy 15.301 tokens en 2
llamadas con Gemma): «esto estaría bien que se guardaran en versión
para continuar, para ver cuánto gasto realmente con la app
siempre». Antes el historial vivía solo en el navegador, por
perfil y con tope de 3.000 llamadas que borraba las antiguas.

- Cada llamada se registra con id único y versión de la app.
- El historial se guarda también en la carpeta de libros
  (`_tokens.json`, espejo en OneDrive y Drive) en el guardado de
  cada minuto y a los 2 segundos de cada llamada; al abrir se
  fusiona con el del navegador sin duplicar
  (`fusionarTokens`/`resumenTokens` en `src/storage.js`).
- Sin tope que borre llamadas antiguas.
- El modal de Tokens abre en «Siempre (todo el historial)» y
  enseña en grande el gasto total con la app, desde cuándo, por
  modelo y por versión; el selector por día sigue estando.
- Nuevo test `tests/tokens-siempre.test.mjs`.

## V525 — 2026-12-12

### OneDrive y Drive a la vez: segunda carpeta espejo

David: «¿no puedo seleccionar una carpeta en onedrive y que cada
minuto guarde en onedrive y en drive lo mismo?». Sí.

- Segunda carpeta espejo (`DIR_HANDLE_2`, recordada en IndexedDB):
  todo lo que la app escribe en la carpeta principal (libros,
  índice, estado, biblioteca de referencias) se escribe igual en la
  segunda, en el mismo guardado de cada minuto. Si la segunda
  falla, se avisa en claro y se reintenta; no se da por bueno en
  silencio.
- En Manual → Copias, la tarjeta «La forma fácil» tiene ahora dos
  botones: «☁ Elegir carpeta principal en OneDrive o Drive» y
  «☁☁ Elegir segunda carpeta (la otra nube)». Al elegir la
  segunda se copia todo ahí en el momento, confirmando libros y
  palabras, sin borrar nada de ninguna carpeta.
- El estado de disco dice «☁☁ dos nubes» cuando ambas guardan, y
  avisa si la segunda queda pendiente de permiso al reiniciar.
- Nuevo test `tests/dos-nubes.test.mjs`.

## V524 — 2026-12-12

### Un solo perfil, todos los libros guardados juntos, sin borrar nada

David: «dejame un solo perfil, yo me apaño, pero quiero todos los
libros que se hayan guardado, que revise cual es la mejor version,
mas terminada y los junte todos, no quiero que se borren, la unica
copia fiable la cree yo antesdeayer».

- La app arranca siempre en el único perfil «Iris Alcázar» y el
  selector de perfiles desaparece: ya no hay perfiles vacíos que
  tapen los libros ni avisos de rescate por perfil.
- Al cargar la carpeta se juntan los libros guardados en cualquier
  perfil (`fusionarTodosLosPerfiles` en `src/storage.js`). Si el
  mismo título está guardado en varios perfiles, se enseña la
  versión más terminada (más capítulos con texto, más palabras,
  revisión hecha, más reciente) y las demás versiones quedan en la
  carpeta tal cual, sin borrarse ni tocarse; el aviso de recarga
  dice cuántas versiones duplicadas quedan guardadas así.
- La copia fiable que David creó anteayer no se toca: la fusión es
  solo de lectura sobre la carpeta, no elimina ni reescribe los
  libros descartados.
- Nuevo test `tests/un-solo-perfil.test.mjs`.

## V523 — 2026-12-12

### El botón «Ir a mi perfil con mis libros» ya carga los libros

David, con capturas en «Principal» y en «np_mxhpb89w»: el aviso de
rescate salía «todo el rato» y pulsar el botón no cargaba sus 31
libros (1.441.297 palabras) del perfil «Iris Alcázar».

- El perfil histórico se renombró a «Iris Alcázar» en V502
  conservando el id «Ares Iriarte», pero nombre e id se trataban
  como dos perfiles distintos según dónde se mirara (dueño de los
  libros, destino del banner, arranque). Ahora
  `normalizarIdPerfil` los unifica en todas partes.
- La elección explícita de perfil de la pestaña (la que pone ese
  botón) ya no la pisa el rescate de arranque: si ese perfil no
  tiene palabras en el navegador porque los libros están en la
  carpeta, antes se volvía al perfil vacío en bucle.
- El botón da señal visible («Abriendo tu perfil con tus libros…»)
  y tiene camino directo si el selector de perfiles aún no se ha
  montado; `nIAbrirPerfil` resuelve el destino por id o por nombre.
- `libro__undefined.json` (un libro guardado una vez sin id, que
  avisaba de «archivo dañado» en cada arranque) se rescata con un
  id estable y al guardar va a su archivo correcto; nunca se vuelve
  a escribir un libro sin id.
- Nuevo test `tests/rescate-perfil.test.mjs`.

## V522 — 2026-12-12

### Humanizador completo en Escribir y subir libros anteriores a la Biblioteca

David, con captura del espacio Humanizador: «integrame este
humanizador tal cual en la pestaña de escribir al final, quita ese
boton de humanizar y pon este». Y enseguida: «quiero poder subir a la
biblioteca libros creados con anterioridad que no me dejan subirlos».

- Fuera la tarjeta con el botón suelto «✍ Humanizar en local» y
  «📊 Puntuar texto». Al final de Escribir va ahora el Humanizador
  completo, tal cual (modo Reglas / IA local LM Studio, Repetir hasta
  0, intensidad Suave/Profundo/Total, cambio de nombres de los
  protagonistas, desglose por frases, estadísticas y exportación),
  como archivo propio `humanizador.html` incrustado en un marco para
  que su diseño sea exactamente el suyo sin chocar con Iris Alcázar.
- Puente con el libro encima del marco: «📥 Cargar capítulo actual»,
  «📚 Cargar libro completo» (con cabecera «# Capítulo N» por
  capítulo), «✍ Aplicar resultado al capítulo actual» y «📖 Aplicar
  resultado a todo el libro». Aplicar siempre hace copia de
  seguridad antes, confirma palabras antes → después y, en el libro
  completo, no aplica nada si las cabeceras de capítulo no cuadran
  en número y orden (`unirLibroParaHumanizar` /
  `partirLibroHumanizado` en `src/humanizador.js`).
- Biblioteca: botón «⬆ Subir libros anteriores a la biblioteca»,
  varios archivos a la vez o soltándolos en la pestaña
  (.epub/.docx/.txt/.md/.pdf). Cada archivo entra como libro nuevo de
  este perfil con sus capítulos detectados; si no se detectan
  capítulos entra como un solo capítulo (antes se rechazaba). EPUB y
  DOCX se leen con el lector ZIP integrado, sin librerías externas.
  Si ya hay un libro con ese título, pregunta antes de añadir otro.
  Los subidos se guardan como los demás (disco/nube cada minuto).
- Nuevos tests `tests/humanizador-integrado.test.mjs` y
  `tests/biblioteca-subir.test.mjs`.

## V521 — 2026-12-12

### La forma fácil de guardar en la nube: carpeta dentro de OneDrive/Drive

David: «me es muy difícil lograr conectar con OneDrive o Drive, si
creo una carpeta en ellos y la selecciono desde la app ¿no sería más
fácil?». Sí, y es mejor que la copia por correo que se estaba
preparando (cada minuto y sin límite de tamaño, frente a adjuntos de
~25 MB): OneDrive viene con Windows y Google Drive tiene programa
para el ordenador; ambos sincronizan una carpeta normal del disco.

- Nueva tarjeta en Manual → Copias de seguridad, antes que las de
  Drive/OneDrive con Client ID: «☁ La forma fácil: carpeta dentro de
  OneDrive o Google Drive (sin conectar nada)», con los pasos en
  claro (crear la carpeta dentro de OneDrive, «Conservar siempre en
  este dispositivo», elegirla desde la app, comprobar el tic de
  sincronizado en el Explorador).
- Botón «☁ Elegir carpeta dentro de OneDrive o Drive»: bloqueado si
  hay rescate pendiente (nunca cambiar de carpeta desde un perfil
  vacío/equivocado), confirma antes cuántos libros y palabras del
  perfil activo se van a copiar, la carpeta anterior no se borra
  (queda como copia congelada), fuerza el primer guardado completo
  en la nueva y anuncia libros/palabras resultantes.
- La app recuerda que esa carpeta es sincronizada (el navegador no
  deja ver la ruta completa, solo el nombre): el estado de disco dice
  «☁ nube sincronizada» y la comprobación de guardado al arrancar
  (V520) la cuenta como nube conectada.
- Nuevo test `tests/carpeta-nube.test.mjs`. La copia por correo queda
  aparcada: solo haría falta si ni disco ni carpeta sincronizada
  guardaran, y aun así solo puede salir con la app abierta.

## V520 — 2026-12-12

### Lo primero al arrancar: el guardado configurado y tus libros visibles

David, con captura: en el perfil «Principal» solo se veía 1 libro y
el aviso de los otros 31 libros con texto (1.441.297 palabras) del
perfil «Iris Alcázar» en la carpeta NOVELAIA quedaba en una línea
pequeña del menú. «Lo primero que tiene que hacer es configurar para
guardar los datos, tengo muchos libros no los quiero perder.» El
rescate V516 solo saltaba si el perfil activo tenía cero palabras;
con un libro visible ya no avisaba en grande.

- Nueva decisión pura `decisionGuardadoArranque` en `src/storage.js`,
  comprobada al arrancar tras leer la carpeta y en los caminos sin
  carpeta o sin permiso (sin duplicar el rescate V516).
- Si en la carpeta hay libros con texto de otro perfil que pesan más
  que todo lo visible aquí: banner grande «🛡 Primero, tus libros a
  salvo» con los números de los dos perfiles, «No se ha borrado ni
  sobrescrito nada», el estado de guardado (disco/nube) y botón de un
  clic «Ir a mi perfil con mis libros».
- Si no hay disco ni nube conectados: banner «Primero configura dónde
  se guardan tus libros» con el paso 1 (conectar NOVELAIA, guardado
  cada minuto) y el paso 2 opcional (OneDrive/Drive), y botón directo
  «💾 Conectar carpeta NOVELAIA».
- Si la carpeta está pendiente de permiso y no hay nube: banner con
  el botón de dar permiso.
- «Seguir así (no avisar de esto)» recuerda la firma de la situación
  y no repite el aviso hasta que cambien los libros/palabras ocultos.
- Nuevo test `tests/guardado-arranque.test.mjs` con la captura exacta
  de David (1 libro visible, 31 ocultos).

## V519 — 2026-12-12

### El prompt de carátula exige título y autores impresos en la imagen

David, con la portada de «El Elixir de la Confesión Inevitable»:
«falta titulo y autires en el promp o chatgpt no hace caso nunca».
Tenía razón: el prompt pedía «espacio libre en la parte superior para
el título y el nombre del autor», así que la IA de imagen entregaba la
ilustración sin texto, dejando el hueco vacío para rellenar después.

- `buildEditorialCoverPromptText` ahora incluye un bloque «TEXTO
  OBLIGATORIO IMPRESO EN LA PORTADA»: título arriba en letras grandes
  y autor abajo, entre comillas españolas y «exactamente así, letra a
  letra y con sus acentos».
- Prohíbe dejar hueco vacío para añadir el texto después, prohíbe
  cualquier otro texto (subtítulos, editorial, logos, marcas de agua)
  y cierra con una comprobación final: si el título o el autor faltan
  o están mal escritos, corregir y regenerar.
- El cuadro del prompt copiado crece de 3 a 10 filas para poder leer
  el prompt completo de un vistazo.
- Nuevo test `tests/portada-prompt.test.mjs` que ejecuta el constructor
  real extraído de `index.html` con el título y los autores de David.

## V518 — 2026-12-11

### La escaleta dice por qué capítulo va

- En la tarjeta «Escaleta y capítulos», mientras se crea la escaleta se ve en
  grande «Creando la escaleta del capítulo 23 de 30… (bloque 21 a 30) · van 22
  de 30 planificadas», con barra de progreso. Avanza capítulo a capítulo con
  las escenas que van llegando en la respuesta, no solo por bloques, y el
  mismo texto sale junto al botón y en la barra de trabajo.
- El progreso sobrevive a pausa, guardado de cada minuto y actualización
  automática: la marca guardada en el libro solo cuenta escenas ya guardadas
  y al reanudar sigue por el capítulo que iba, sin regenerar desde el 1.
  Cancelar borra la marca y el progreso; pausar lo conserva y la tarjeta dice
  «Escaleta en pausa: van X de Y planificadas; seguirá por el capítulo Z».
- Cancelar o pausar a mitad de bloque ya no rellena los huecos con escenas de
  relleno: la cancelación se respeta en el acto.
- Nuevo módulo puro `src/progreso.js` con tests (`tests/progreso.test.mjs`).

## V517 — 2026-12-11

### Copia en OneDrive cada minuto y Client IDs validados en claro

David: «que se conecte mejor a onedrive». OneDrive pasa a ser
destino de primera clase junto al disco y Drive (disco + OneDrive,
disco + Drive, o los tres), con las mismas garantías: cada minuto
solo si algo cambió (hash), todos los libros con el capítulo en
streaming, cola y configuración sin claves API, mismo formato
importable y rotación 10 + 1/hora 24 h + 1/día 14 días borrando
solo copias de la app.

- Conexión Microsoft Graph desde el navegador con OAuth código +
  PKCE en ventana emergente (sin secreto, PWA estática), ámbito
  mínimo Files.ReadWrite.AppFolder: la app solo ve su carpeta de
  aplicación en OneDrive. Token solo en memoria, renovación
  silenciosa mientras la página esté abierta y estado claro
  «Reconectar con OneDrive» al recargar.
- Tarjeta «☁ Copia en OneDrive» en Manual con los pasos exactos de
  Azure en español (registro SPA, cuentas personales, URI de
  redirección calculada y copiable, permiso delegado) y campo para
  el Id. de aplicación (cliente). Estado también en la barra
  lateral y Guardar informa disco / OneDrive / Drive por separado.
  La autoactualización guarda en disco y en la nube conectada antes
  de recargar, como hasta ahora.
- Validación de Client IDs antes de conectar, en los dos campos:
  si pegas el nombre del proyecto («My Project 53721») o el ID del
  otro servicio, la app lo dice en claro y te dice qué copiar, en
  vez de fallar sin explicar nada.

## V516 — 2026-12-11

### Recuadro «💬 Dile a la IA qué hacer» y rescate al arrancar

David pidió un recuadro para escribirle directamente a la IA
(LM Studio o la que esté puesta): «revísame todos», «continúa con
todos los capítulos que faltan», «hazme la carátula de todos». Y
segundos después, el fallo de arranque: reinicia y solo ve «Nueva
novela 0/30 · 0 pal.» y «El susurro del espejo 0/30 · 0 pal.», con
la carpeta NOVELAIA conectada y guardando cada minuto, sin aviso.

- Recuadro visible arriba del área principal, con ejemplos
  tocables. La orden la interpreta el motor activo como un plan
  JSON validado contra el catálogo real de acciones (revisar,
  seguir escribiendo, carátula, humanizar, completar, escaleta,
  Biblia) y los libros del perfil activo (`src/ordenes.js`), con la
  reparación/escalada JSON de V515. Si el motor no responde o no
  devuelve un plan válido, respaldo por palabras, diciéndolo.
- El plan se enseña en español claro («He entendido: …») con
  «Hacerlo» / «Cancelar»: nada se encola sin confirmar. Al hacerlo,
  todo entra en la cola de siempre (pausa, hora programada,
  guardado cada minuto, reanudación tras actualizar) y queda un
  historial corto de órdenes. Órdenes destructivas rechazadas:
  desde el recuadro nunca se borra ni se rehace texto.
- Rescate al arrancar: si el perfil activo solo tiene libros
  vacíos y en la carpeta hay libros con texto de otro perfil, sale
  un banner grande con el perfil, cuántos libros/palabras tiene y
  botón de un clic «Ir a mi perfil con mis libros». Igual si falta
  el permiso de la carpeta o no hay carpeta conectada. El resultado
  de «Recargar desde la carpeta» también lo dice en claro.
- Un perfil vacío ya no puede pisar al de verdad: «Principal» deja
  de compartir `_indice.json`/`_estado.json` e historial de copias
  con el perfil histórico, y con el rescate pendiente no se escribe
  nada en disco desde el perfil vacío.
- Los libros de ejemplo solo se siembran en un primer uso de
  verdad; si ya hay libros con texto en algún perfil, no se
  siembran. Al reiniciar, si el perfil que abriría está vacío y el
  recordado tiene libros con texto, se abre el recordado.
- Versión bien visible en cabecera y barra lateral (V516).

## V515 — 2026-12-11

### La revisión ya no se atasca si la IA no devuelve JSON válido

Fallo real de David: en la revisión automática, etapa 2/4 RAE
cap. 4, el modelo local respondió pero no como JSON válido; el
ciclo entero se paró y reintentaba la misma petición cada 5
minutos, pudiendo fallar para siempre.

- Extracción/reparación robusta del JSON del modelo en toda la app
  (`src/jsonia.js`): bloques ```, prosa antes/después, comas
  sobrantes, comillas tipográficas o simples, claves sin comillas,
  saltos de línea sin escapar y salida truncada cortada en el
  último valor completo.
- Escalada al momento, con tope de intentos: reparar → reintento
  inmediato con instrucción correctiva («responde SOLO con el
  JSON») → trozos más pequeños. Nunca la petición idéntica ni
  esperas de minutos.
- Un capítulo o bloque que se resista se salta: la revisión sigue
  con el resto, lo reintenta una vez al final de la etapa y, si
  sigue sin salir, queda listado en el informe sin marcarse como
  revisado. El progreso no se para.
- Una tarea antigua parada por este error se reanuda sola una vez
  ya con la escalada nueva; nunca en bucle. Los errores de motor
  caído siguen reanudándose solos cuando vuelve la IA.
- Avisos en claro: qué falló, qué está haciendo la app y que no
  hay que hacer nada. Fuera el mensaje sin salida de los 5 minutos.

## V514 — 2026-12-11

### Guardar la tarea pendiente, actualizar y seguir casi sin darse cuenta

Confirmación de David: «Que se suban a GitHub automáticamente las
nuevas versiones y que la página web se autoactualice también, o sea,
guarde todo lo que está, ¿vale? La tarea pendiente la guarde, ¿vale?
Actualice la versión y siga continuando, casi sin yo darme cuenta.»

- Antes de autoactualizarse, la app guarda TODO: libros, capítulo en
  curso (streaming incluido), cola de trabajos pendientes **y en
  ejecución** y configuración, en disco NOVELAIA y en Drive si está
  conectado. Solo recarga si ese guardado fue bien.
- Una tarea en ejecución reanudable ya no bloquea la actualización: se
  guarda en la marca de reanudación con la cola (respetando pausa,
  trabajos en pausa y hora programada), se actualiza y al volver
  recarga los libros desde la carpeta, restaura la cola y sigue donde
  estaba. Solo un aviso breve: «✓ Actualizada a V514, todo guardado y
  reanudado».
- Si algo no se puede guardar o reanudar con seguridad (trabajo sin
  reanudación automática, operación directa en curso, guardado
  fallido), no se actualiza sola: espera o pide un clic con «Guardar y
  actualizar». Nunca pierde trabajo por actualizar.

## V513 — 2026-12-11

### Actualización automática y botón «↻ Recargar desde la carpeta»

David: «NO LOS PUEDES SUBIR AUTOMATICAMENTE A GITHUB??? SIN PEDIR
PERMISO» y «debería haber algún botoncito para recargar, que se guarden
en la carpeta NOVELAIA pero algún botoncito para recargar y que se
recarguen automáticamente, siendo que no se están recargando ahora al
iniciar».

Las versiones ya se subían a GitHub directamente y así seguirá, sin
pedir permiso cada vez, por autorización permanente de David. Lo que
faltaba era que la app instalada recibiera cada versión sin recargar a
mano:

- **Actualización automática segura:** la app comprueba `version.json`
  al arrancar (8 s), cada 5 minutos y al volver a la pestaña. Si hay
  una versión nueva, espera a que no haya trabajo en curso ni
  streaming (y a que dejes de teclear), guarda TODO en la carpeta
  NOVELAIA y en Drive si está conectado, y solo recarga si ese guardado
  fue bien. Al volver anuncia «✓ Actualizada a V…» y reanuda sola los
  trabajos que estaban en cola (respetando pausa y hora programada).
  Si el guardado falla, no recarga para no perder nada y enseña un
  botón de un clic «Guardar y actualizar». Protección anti-bucle si una
  recarga no llega a la versión nueva.
- **Service worker:** caché por versión, borra las cachés viejas al
  activarse, red primero y la comprobación de versión nunca sale de
  caché ni la llena con copias únicas.
- **↻ Recargar desde la carpeta** en la barra lateral («Libro activo y
  copias»): vuelve a leer NOVELAIA y fusiona los libros del perfil
  activo sin perder lo más nuevo de memoria, diciendo cuántos libros
  hay y cuáles son nuevos o actualizados desde el disco. Si hay un
  trabajo en curso, no fusiona a mitad: queda pendiente y se recarga
  sola al terminar.
- **Recarga automática al iniciar:** con el permiso de carpeta
  concedido, la app carga y fusiona sola al arrancar, y la cola y la
  revisión de coherencia esperan a que esa fusión termine (antes la
  cola podía arrancar a los 1,2 s sobre los libros viejos). Si Chrome
  exige reconceder el permiso, la app lo dice claramente al arrancar y
  el botón «↻ Recargar desde la carpeta (dar permiso)» es el gesto de
  un clic que lo concede y carga los libros; ya no se queda con los
  libros viejos en silencio. Mientras se lee/fusiona la carpeta no se
  escribe nada en disco: nunca pisar NOVELAIA con un estado incompleto.
- Lógica pura nueva en `src/actualizacion.js` y
  `resumenRecargaCarpeta` en `src/storage.js`; tests nuevos
  `tests/actualizacion.test.mjs` y `tests/recarga-carpeta.test.mjs`.

## V512 — 2026-12-11

### Perfiles aislados, revisión al arrancar sin falsos avisos y reinicio que carga tus libros

David creó un perfil nuevo («que no debería haber nada») y le salió
«Revisión al arrancar» con «El susurro del espejo» y «Nueva novela»
(«Tiene 1 capítulos en la lista, pero se han pedido 30»). Y al
reiniciar, su perfil solo cargaba esos dos libros: «REINICIO Y NO ME
CARGA EN EL PERFIL LOS QUE TENIA, ME SIGUE CARGANDO ESTO».

**Causa raíz.** Tres cosas a la vez: (1) `loadStore` sembraba los dos
libros de ejemplo en cualquier perfil sin libros guardados, también en
uno recién creado vacío (`esPerfilVacio` existía pero no se usaba);
(2) el diagnóstico trataba como error un libro en curso (1 capítulo en
la lista de 30 pedidos), que es lo normal al empezar, y «Ahora no» no
se recordaba, así que salía en cada arranque; (3) el perfil elegido
vivía solo en `sessionStorage`, que se pierde al cerrar: al reiniciar
la app arrancaba en «Principal», que no ve los libros cuyo dueño es
«Ares Iriarte» (id interno conservado desde V502), cargaba solo los de
ejemplo y guardaba ese estado incompleto en disco a los pocos segundos.

- **Perfil nuevo vacío de verdad:** sin libros sembrados, sin cola y
  sin avisos de otros perfiles; estado vacío claro con «+ Nuevo
  libro». Solo el perfil histórico siembra los de ejemplo la primera
  vez. Ningún perfil ve ni toca los libros de otro: carga, disco,
  copias (historial por perfil; el histórico conserva su clave) y
  restauración filtran por dueño. `_indice`/`_estado` por perfil en la
  carpeta compartida; el histórico conserva los nombres de siempre.
- **Reinicio con tus libros:** el último perfil elegido se recuerda en
  `localStorage` y es el que abre al reiniciar. Hasta leer y fusionar
  la carpeta no se escribe nada en disco (nunca pisar NOVELAIA con un
  estado incompleto); la fusión memoria↔disco trae todos los libros
  del perfil y retira los de ejemplo vacíos sembrados en ese arranque.
  Si en la carpeta hay libros de otro perfil y este tiene pocos o
  ninguno, aviso visible de rescate (no se borran ni se tocan; cambia
  de perfil con el botón 👤).
- **Revisión al arrancar solo con inconsistencias reales:** huecos en
  medio de la lista, capítulos duplicados, datos dañados, capítulos
  con contenido por encima de los pedidos, escaleta más larga que el
  libro y revisión que quedó «en marcha». Un libro en curso no avisa.
  Texto correcto («1 capítulo») y cada aviso explica qué hará la
  corrección. «Ahora no» se recuerda por aviso y firma (solo reavisa
  si la situación cambia); «Aplicar las marcadas» aplica y guarda en
  disco en el momento, diciendo la verdad por destino.
- Lógica pura nueva en `src/storage.js` (`diagnosticarCoherencia`,
  `aplicarCorreccionCoherencia`, `librosDelPerfil`, avisos ignorados,
  nombres por perfil) y tests nuevos
  `tests/perfiles-coherencia.test.mjs`: perfil nuevo vacío sin
  diálogo, aislamiento entre perfiles, libro en curso sin aviso,
  «Ahora no» recordado, aplicar persiste y no reaparece, reinicio con
  libros en disco y estado por defecto que no pisa los reales.
  Tests 91/91 en verde, build idempotente.

## V511 — 2026-12-11

### Revisión automática: cuatro auditores, fiable y rápido

David: «PUEDES MEJORAR ESTO, VA MUY LENTO Y CREO QUE MAL» y «cada
capítulo ya hacía una auditoría. Quiero que se audite todo bien, que
los capítulos tengan coherencia y que no parezca IA, que parezca
hecho por mí y auditado por varios auditores y lectores, pero tiene
que ser fiable y rápido». Además, en uso real la V510 falló con
«el texto enviado es demasiado largo para el contexto del modelo
(25370 tokens)».

**Por qué iba lento y mal.** RAE repetía TODOS los capítulos en cada
ronda (hasta 5) si uno solo cambiaba; el lector 0 reescribía el
capítulo entero (hasta 4 rondas) y, como el modelo nunca devuelve el
texto idéntico, siempre hacía el máximo; la auditoría repetía hasta
6 rondas y el modelo inventaba fallos nuevos en cada una, sin
deduplicar ni verificar la evidencia; las correcciones reescribían
el capítulo entero sin comprobar nada. Y los prompts sumaban el
capítulo entero más el sistema completo del libro (guías,
referencias, canon): 25.370 tokens, por encima del contexto cargado
del Gemma 4 12B.

- **Cuatro auditores con roles y lista de comprobación:** 1/4
  continuidad/coherencia ENTRE capítulos (cada capítulo ya tuvo su
  auditoría al escribirse; el pase final busca lo que solo se ve con
  el libro entero: personajes, nombres, cronología, lugares, hilos,
  objetos), 2/4 estilo y RAE, 3/4 lector 0 (primera lectura: qué se
  entiende, qué aburre, qué chirría) y 4/4 voz humana con el
  Humanizador en local, sin gastar IA (marcadores, ritmo, diálogos;
  puntuación IA antes→después por capítulo, nombres protegidos).
- **Incremental y parada temprana:** caché por hash por capítulo y
  por bloque de auditoría; solo se re-revisa lo que cambió desde la
  auditoría por capítulo o desde la ronda anterior; en cuanto un
  auditor no encuentra nada real, para. Rondas máximas 4/3/2 sin
  forzarlas.
- **Fiable:** cada fallo se verifica antes de aplicarse (la evidencia
  citada tiene que estar en el capítulo); deduplicación entre rondas
  para que converja; lo dudoso (Duda/HIPÓTESIS o sin evidencia) se
  enseña en el informe y NO se aplica. Correcciones por fragmentos
  exactos verificados (ambiguos, ausentes o desproporcionados se
  rechazan), nunca reescritura completa del capítulo.
- **Contexto:** ningún prompt supera el contexto del modelo cargado
  (se lee `loaded_context_length` de LM Studio; defecto 16.384): se
  calcula el tamaño antes de enviar dejando margen para la
  respuesta y, si no cabe, se recorta el sistema y el centro del
  prompt sin enseñar error. Capítulos grandes troceados por párrafos
  y, si el motor devuelve error de contexto, se divide en partes
  más pequeñas y se reintenta. Coherencia con fichas compactas por
  capítulo, no con el libro entero. La auditoría suelta usa la misma
  auditoría por bloques con caché.
- **Control e informe:** progreso por auditor, ronda, capítulo
  hecho/total, % y tiempo transcurrido; pausar/reanudar y cancelar
  sin perder lo hecho (caché, progreso e informe parcial quedan
  guardados y se puede continuar); copia previa automática e
  informe final de cambios capítulo a capítulo con botón
  «↩ Deshacer revisión» (dos clics). No bloquea escritura ni cola.
- Nuevo módulo puro `src/revision.js` (caché, deduplicación,
  verificación, presupuesto de contexto, troceo, informe).

**Tests y límites**
- 12 tests nuevos (`tests/revision.test.mjs`): parada temprana,
  deduplicación/convergencia, verificación y dudosos, incremental
  solo-lo-cambiado, correcciones verificadas, cancelar sin perder
  datos, presupuesto de contexto con el caso de 25.370 tokens y
  troceo por párrafos. **83/83 en verde**; build idempotente y
  sintaxis de los 12 scripts inline verificada.
- Sin probar en real: el navegador y los datos de David (tenía una
  revisión en marcha; no se tocaron) ni una revisión completa con su
  LM Studio. Al actualizar, la revisión en curso de la V510 se
  pierde como proceso, pero lo ya corregido y guardado en disco
  (V510, cada minuto) no: conviene actualizar cuando termine o la
  cancele, y relanzar la revisión ya con la V511.

## V510 — 2026-12-11

### Urgente: parar la pérdida de datos — disco + Drive cada minuto

David: «AHORA MISMO POR MUCHO QUE LE DE A GUARDAR Y LUEGO CIERRO O
ACTUALIZO, ABRO DE NUEVO Y NO SE ME HA GUARDADO NI LA MITAD. QUIERO QUE
CADA MINUTO SE HAGA UNA COPIA DE SEGURIDAD DE TODOS LOS LIBROS
EMPEZADOS, TERMINADOS, A MEDIAS, TODO EN DRIVE» y a la vez en el disco
duro. El navegador no hace falta como almacén: solo caché.

**Causa raíz exacta.** Los libros y hasta **10 copias completas** (con
las carátulas en base64 repetidas en cada copia) vivían en
`localStorage`, cuya cuota ronda los 5 MB: guardar fallaba por cuota o
a medias (el aviso de su captura) y Guardar aun así decía «✓ Guardado
todo… guardado en este navegador». Al reabrir se cargaba ese estado
viejo/parcial, y al conectar la carpeta el disco **pisaba la memoria
tal cual** (aunque lo de memoria fuera más nuevo); los archivos de
libro dañados o a medias se ignoraban en silencio. La cola y la
configuración solo vivían en el navegador, y Drive (V509) aún no estaba
conectado (falta el Client ID de David).

- **Cada minuto, a los dos destinos a la vez** y solo si algo cambió
  (hash): carpeta del disco NOVELAIA (un archivo por libro verificado
  tras escribir + `_indice.json` + `_estado.json` con cola y
  configuración sin claves) y Google Drive (V509). Todos los libros
  empezados, terminados y a medias, incluido el capítulo en streaming.
  El fallo de un destino no bloquea el otro ni la escritura ni la cola.
  Estado visible de cada destino por separado (barra lateral y Manual →
  Copias de seguridad): último guardado en disco, última copia en
  Drive, error claro si alguno falla. OneDrive queda fuera.
- **Guardar ya no finge:** informa por destino (💾 disco ✓/✗ motivo ·
  ☁ Drive ✓/✗ motivo · caché) y si no guarda ni en disco ni en Drive
  lo dice en mayúsculas y pide no cerrar la pestaña.
- **Al arrancar gana lo más nuevo:** fusión libro a libro entre memoria
  y disco (fecha y texto), sin perder ningún libro; lo más nuevo de
  memoria se vuelca a disco. Archivos de libro dañados en la carpeta:
  aviso visible con sus nombres, sin borrarlos. Si la copia más
  reciente tiene más contenido que lo cargado, se ofrece rescatarla.
- **Navegador como caché que no alarma:** historial de copias (10) en
  IndexedDB con migración segura (primero IndexedDB, después poda);
  en `localStorage` solo 1 copia si el disco guarda (3 si no), con poda
  automática y reintento ante cuota. Indicador de uso del navegador por
  categorías (libros, copias, cola, configuración, carátulas) y error
  de cuota con ese detalle y qué hacer.
- **Carátulas:** compresión al subir/generar (lado máximo 800 px, JPEG,
  bajando calidad/tamaño hasta ~135 KB) y compresión de las ya
  guardadas si pesan, solo si el resultado es más pequeño.

**Tests y límites**
- 8 tests nuevos (`tests/disco-cuota.test.mjs`), incluida la simulación
  de cuota llena + reapertura sin perder datos (10 copias no caben, la
  poda libera la caché, el payload disco/Drive lleva los 3 libros y la
  fusión al reabrir conserva todo el texto). **71/71 en verde**;
  build idempotente y sintaxis de los scripts inline verificada.
- Sin probar en real: el navegador y los datos de David (no se tocaron
  mientras pierde trabajo), su carpeta NOVELAIA con permiso concedido
  y la conexión de Drive (sigue necesitando su Client ID y su clic de
  autorización; hasta entonces el estado de Drive dirá «sin conectar»
  y el disco es el guardado que le protege).


## V509 — 2026-12-11

### Copia automática en Google Drive cada minuto (petición de David, 17:34)
«Quiero que se guarde una copia automática cada minuto en drive».

- **Sección «☁ Copia en Drive»** en Manual, bajo Copias de seguridad, y
  acceso con estado en la barra lateral («Libro activo y copias»).
  David pega su Client ID de Google una vez (se guarda solo en su
  navegador, no en el código; la tarjeta explica cómo crearlo en
  Google Cloud Console con el origen de la app ya calculado) y pulsa
  «Conectar con Google»: autoriza su cuenta una sola vez con el ámbito
  mínimo **drive.file** (la app solo ve los archivos que ella crea).
- **Cada 60 segundos** se comprueba si algo ha cambiado (hash SHA-256
  del payload) y solo entonces se sube, en segundo plano, sin pausar la
  cola ni la redacción y sin subidas solapadas. Si falla (sin conexión,
  permiso caducado), el estado lo dice en español y se reintenta solo
  en el siguiente minuto, sin molestar. Botón «Guardar en Drive ahora»
  y «Desconectar Drive». El token vive solo en memoria.
- **Contenido:** lo mismo que «Guardar» — todos los libros (incluido el
  capítulo en streaming, volcado solo en el clon con la guardia V505),
  libro activo, cola y configuración — reutilizando la forma de las
  copias existentes (`payload.libros`, crc32), así que el archivo
  descargado de Drive se importa con «Importar / restaurar (.json)».
  La configuración sube **sin claves API** (se filtran los campos de
  clave/token/secreto).
- **Destino y rotación:** carpeta «Iris Alcázar — copias» creada por la
  app; archivos `iris-alcazar-copia-AAAA-MM-DD_HH-MM-SS.json` marcados
  con appProperties. Se conservan las 10 últimas + una por hora de las
  últimas 24 h + una por día de los últimos 14 días. Solo se borran
  archivos con la marca de la app y nombre exacto de copia: nunca
  archivos de David. Subida reanudable (vale con carátulas pesadas).
- **Estado visible:** última copia en Drive (hora y archivo), al día /
  sin cambios, o error claro, en la tarjeta y en la barra lateral.

**Tests y límites**
- `src/drive.js` puro nuevo + 14 tests (`tests/drive.test.mjs`):
  nombres, marca segura, rotación (hora/día, nunca ajenos, proteger la
  recién subida), detección de cambios, hash, configuración sin
  secretos, payload importable, errores y UI. **63/63 en verde**
  (49 anteriores + 14 nuevos); build idempotente y sintaxis de los 12
  scripts inline de index.html verificada.
- Simulación en Node del flujo completo con Drive/GIS simulados: sube
  la primera vez (libros+cola+config sin secretos, streaming incluido),
  sin cambios no sube, con cambios sube, la rotación borra la antigua
  marcada y no toca la sin marca, y tras un fallo de red el estado lo
  dice y el siguiente intento sube.
- Sin probar en real: la autorización de la cuenta de Google de David
  y la primera subida a su Drive (necesita su Client ID y su clic de
  autorización; no se tocó su navegador ni sus datos mientras escribe).

## V508 — 2026-12-11

### Reaccionar antes, lo más rápido posible (petición de David, 09:34)
La app comparte PC con LM Studio: todo trabajo de CPU/DOM en segundo
plano compite con la inferencia. Esta versión quita esperas artificiales
y trabajo de fondo sin cambiar la calidad por defecto.

**Latencias antes → después**
- Forzar la cola («Forzar trabajo en IA» y vigilante): espera artificial
  de 1500 ms → arranque en el acto. El trabajo apartado queda marcado
  como zombie (su limpieza ya no toca la cola ni el contexto nuevos).
  Entre trabajo y trabajo normal ya no había espera y sigue sin haberla.
- Vigilante de cola: comprobación cada 300 s → cada 15 s. Solo actúa si
  de verdad no hay progreso (marca de última actividad: encolar,
  empezar/terminar trabajo o llamada, streaming): llamada colgada
  >10 min (igual que antes) o trabajo sin llamada y sin actividad
  durante 75 s. Con pausa o inicio programado nunca actúa. Avisar solo
  si actúa, cambia el estado o como latido cada 5 min: comprobar no
  pisa los mensajes de trabajo ni guarda la cola sin motivo.
- Reintento de trabajos fallidos: siempre 5 min → 5 s, 15 s, 60 s y
  después 5 min, por trabajo (cada uno con su vencimiento). Si LM Studio
  sigue caído, sondea como mucho cada 30 s y avisa como mucho cada
  60 s. Comprobación de fondo cada 300 s → 15 s.
- Reintento del motor local ante error 5xx/corte: 15/30/60 s → 5/15/30 s.
- Piloto automático: ronda cada 60 s y primera a los 90 s → reacción en
  el acto al quedar la cola libre (y al activarlo o volver a la
  pestaña), comprobación cada 15 s y primera al 1 s. Las rondas
  anti-atasco se cuentan por tiempo real (≥50 s), no por comprobación,
  y la misma firma recién encolada no se re-encola en bucle. Si un
  trabajo espera su reintento por fallo, el piloto no duplica pasos.
- Hora programada de la cola: revisión cada 30 s → 5 s.
- Escritura pendiente en carpeta NOVELAIA: reintento cada 120 s → 20 s.
- Al reanudar una cola pausada, la llamada frenada reacciona en
  400 ms → 100 ms.
- Streaming de capítulo: contador y texto cada 400 ms → ~100 ms, y ya
  no se cuentan las palabras de todo el texto en cada trozo recibido.
- Cada llamada a LM Studio hacía dos consultas previas de modelos antes
  del primer token; la lista se cachea 30 s (se invalida si ningún
  modelo responde).

**Menos trabajo en segundo plano**
- Los intervalos de pintado no hacen trabajo DOM con el documento
  oculto; los de Ideas/Referencias, Escribir, Biblioteca solo pintan si
  su pestaña está activa (al entrar en la pestaña se refrescan).
- La barra lateral no se reconstruye si una firma barata dice que nada
  visible cambió (antes cada guardado contaba las palabras de todos los
  libros); igual con el widget de libros y la barra «Siguiente paso».
- Los botones IA no se recorren en cada mensaje de streaming: solo se
  actualiza el detalle activo; la revisión completa pasa de 1 s a 2 s y
  se salta con la pestaña oculta.
- Comprobación de versión y refresco de biblioteca desde disco se
  saltan con el documento oculto (al volver visible se refresca).

**Velocidad de verdad (antes era un control muerto)**
- **Ahorro** (defecto, sin cambio): exactamente el contexto anterior
  (20 referencias × 600, 3 guías × 1200, canon y sinopsis completos y
  duplicados como antes, diario 6000, final anterior 1400, salida 100 %).
- **Rápido**: contexto compacto para que el primer token llegue antes
  con cualquier motor: 6 referencias × 300, 1 guía × 600, canon ≤5000
  conservando principio y final y sin duplicarlo en el prompt del
  capítulo (ya va en el sistema), sinopsis ≤1400, diario 2600, final
  anterior 750, 1 referencia de biblioteca × 350 y límites de salida
  explícitos al 85 % (también en nube, que antes los ignoraba). Sin
  límite explícito no se inventa ninguno: un capítulo no se trunca.
- **Calidad**: contexto completo y topes ampliados (referencias × 900,
  6 guías × 1800, diario 9000, final anterior 2400, biblioteca × 1000,
  salida explícita al 120 %).
- Los botones de velocidad del modal Motor IA ahora guardan la elección
  (antes solo la pintaban). El defecto de David no cambia: sigue Ahorro
  hasta que él elija otro modo.
- La descripción «pausa de 3 min ante fallos» era solo texto: la cascada
  ya pasaba al siguiente motor sin esa pausa; el texto ahora dice
  «reintentos cortos escalonados ante fallos».

**Tests y límites**
- Helpers puros nuevos en `src/storage.js` (`configVelocidad`,
  `truncarContexto`, `ajustarMaxTokens`, `esperaReintentoLocal`,
  `esperaReintentoTrabajo`, `colaParada`, `debePintarIntervalo`) con
  8 tests nuevos: 49/49 en verde.
- Sin probar en navegador real: la reacción con el LM Studio y la cola
  reales de David (no se interrumpió su redacción); debe verla él o
  probarse después en la nube sin tocar su sesión.

## V507 — 2026-12-11

### «+ Nuevo libro» al final de la lista de libros
- A petición de David: el botón «+ Nuevo libro» sale de la cabecera y va al final de la lista de libros (tras la última tarjeta, antes de «Libro activo y copias»), a todo el ancho de la lista.
- Los scripts que recolocaban la cabecera ya no lo arrastran de vuelta arriba; «Borrar libro» se queda en la cabecera, junto a Guardar.
- Tests 41/41 en verde.


## V506 — 2026-12-11

### Humanizar en local ya no espera a que el libro esté terminado
- Encontrado en la prueba de navegador: al pulsar «Humanizar en local» con capítulos sin terminar, la app pedía confirmación («debe hacerse cuando la novela esté terminada… ¿Lo haces igualmente ahora?») y, si no se aceptaba, quedaba en espera sin humanizar.
- Humanizar en local es instantáneo, trabaja sobre los capítulos que haya (los vacíos se saltan), protege los nombres de la Biblia y hace copia de seguridad antes. Ya no pasa por `bloqueoIncompletos`: un clic y humaniza lo que haya, también a mitad de libro.
- Las revisiones finales (Pasada de estilo, Lector 0, auditoría, RAE) siguen pidiendo confirmación si faltan capítulos, como antes.
- Tests 41/41 en verde.


## V505 — 2026-12-11

### Guardar guarda todo lo que hay en ese momento
- Petición de David (2026-12-11 09:19, con captura): «que ese botón de
  guardar, guarde todo lo que hay en ese momento de todos los libros en
  los que se esté ejecutando algo». Ejemplo real de la captura: capítulo
  15 de «El jardín de las sombras» en redacción, con trabajos de
  «Libro 2» en cola.
- Antes, Guardar solo guardaba el libro activo y dejaba la escritura en
  la carpeta NOVELAIA programada con debounce; el texto en streaming de
  un capítulo en redacción ni siquiera estaba en el objeto libro.
- Ahora el botón de cabecera y los Guardar de cada pestaña usan una
  función común (`guardarTodoAhora`) que, **sin pausar ni cancelar la
  cola ni ningún trabajo**:
  1. vuelca el texto en streaming en curso a su libro/capítulo, solo si
     el capítulo está vacío o lo recibido ya es más largo que lo
     guardado (una reescritura a medias no machaca un capítulo completo);
  2. guarda **todos** los libros, la cola, la configuración y las ideas
     en memoria;
  3. con la carpeta conectada, cancela el debounce y escribe en disco
     **ahora**, esperando a que termine; si falla, avisa y queda
     pendiente como antes;
  4. mientras guarda, los botones dicen «⏳ Guardando todo…» y no se
     pueden pulsar dos veces;
  5. al final, la barra dice la hora, cuántos libros se han guardado,
     cuáles tenían trabajo en ejecución o en cola, si se incluyó el
     capítulo en redacción y si se escribió en la carpeta. Sin caminos
     silenciosos.
- Helpers puros testeables en `src/storage.js`:
  `debeVolcarStreaming` y `titulosLibrosConTrabajo`, con tests nuevos.

### Botón Humanizar grande y visible al final de Escribir
- A petición de David (2026-12-11 09:21): «pon el botón de humanizar al
  máximo ahí, al lado del resto». La tarjeta del Humanizador queda en la
  pila del final de Escribir, entre «Cambiar un dato en todo el libro» y
  «Revisión automática del libro», con «✍ Humanizar en local (hasta
  2%)» como botón primario ancho y grande, imposible de pasar por alto,
  y «📊 Puntuar texto» visible junto a él, algo menor. La lógica no
  cambia: sigue dejando IA 2% (3% como mucho).

- Versión visible V505, caché `novela-ia-v505`, copias nuevas V505.
  Tests 41/41 en verde (32 anteriores + 9 nuevos de Guardar todo y del botón Humanizar).
  Pendiente: clic real de Guardar con un capítulo en streaming en la
  app desplegada, sin interrumpir la redacción en curso de David.


## V504 — 2026-12-11

### El Humanizador ahora se ve (estaba en una pestaña oculta)
- Bug real encontrado en la prueba de navegador: no había pestaña «Revisar» visible ni botones «Puntuar texto» / «Humanizar en local». Causa: desde V422 la pestaña Revisar (tab-manuscrito) se oculta con `display:none` y solo la tarjeta de revisión automática se mueve a Escribir; en V499 la tarjeta del Humanizador se puso dentro de esa sección oculta, así que existía en el código pero no se veía.
- Arreglo: la tarjeta del Humanizador (`niaScoreCard`, con «Puntuar texto» y «Humanizar en local (hasta 2%)») se mueve a la pestaña **Escribir**, al final, junto a la revisión automática. La pestaña Revisar sigue oculta como en V422; el resto no cambia.
- Tests 32/32 en verde. Pendiente: clic real de Humanizar y de Restaurar en dos clics en la app desplegada.


## V503 — 2026-12-11

### Restaurar sin diálogos del navegador: confirmación en dos clics
- Caso real (prueba de navegador 2026-12-11, 08:55-09:05): al pulsar
  «Restaurar» no pasaba **nada**, sin ningún mensaje. Causa:
  `niaRestaurarCopia` dependía de `window.confirm()`, y en ese navegador
  los diálogos nativos se descartaban solos (`confirm` devolvía
  `false`), así que la restauración se cancelaba en silencio. En el
  Chrome normal de David el diálogo sí sale, pero un no-op silencioso
  es un fallo real en cualquier caso.
- Arreglo: confirmación en **dos clics dentro de la app**. El primer
  clic en «Restaurar» arma el botón («¿Seguro? Pulsa otra vez para
  restaurar») y avisa en la barra de qué copia es; el segundo clic en la
  misma copia dentro de ~6 s restaura. Si no se pulsa otra vez, el botón
  se desarma solo y vuelve a decir «Restaurar». Pulsar otra copia arma
  esa otra, nunca confirma la anterior.
- La lógica de armado es una máquina de estados pura
  (`crearArmadorRestaurar` en `src/backup.js`) con tests propios.
  `niaRestaurarCopia(id, opts)` acepta `opts.skipConfirm` para llamadas
  programáticas; sin confirmación previa no restaura y avisa de forma
  visible (nunca en silencio).
- Importar una copia ya no pregunta con `window.confirm`: tras importar,
  avisa de que la copia está en la lista y se aplica con el Restaurar de
  dos clics, como las demás. Solo la verificación de arranque dañado
  conserva su `window.confirm` (usuario presente al abrir la app).
- Sin cambios en el humanizador, la puntuación de modelos ni el perfil.
  Versión visible V503, caché `novela-ia-v503`, copias nuevas V503.
  Tests 32/32 en verde (24 anteriores + 8 nuevos de Restaurar).


## V502 — 2026-12-11

### Renombre del perfil «Ares Iriarte» → «Iris Alcázar»
- El perfil se ve ahora como «Iris Alcázar» en el botón 👤, en la lista de perfiles y en los avisos de «Pasar este libro a otro perfil».
- Migración con cuidado: solo cambia el **nombre visible**. El **id interno «Ares Iriarte» no se toca**, porque es la clave de guardado (`nIA_studio_v5@Ares Iriarte:...`), el dueño de los libros viejos (`duenoDe`) y la clave de la biblioteca de referencias. Cambiar el id dejaría huérfanos los libros, las colas y las copias.
- La migración se ejecuta una sola vez por navegador (marca `nIA_migracion_perfil_v502`) y renombra la lista guardada en local y, si la carpeta NOVELAIA está conectada, también en `_perfiles.json`. Aunque la carpeta traiga el nombre viejo al conectar, se normaliza al leer, así no vuelve a aparecer.
- La firma de autor ya terminaba en «& Iris Alcázar», sin cambios.
- Sin más cambios de funcionamiento respecto a V501. Tests 24/24 en verde (20 anteriores + 4 nuevos del renombre).


## V501 — 2026-12-11

### Renombre de la app a Iris Alcázar
- `manifest.json`: `name` y `short_name` pasan de "Ares Iriarte" a "Iris Alcázar". Es lo que Windows / el navegador enseña en la barra de la app instalada, que es donde David veía "Ares Iriarte". La cabecera de la app ya decía "Iris Alcázar".
- Versión visible V501 y caché del service worker `novela-ia-v501`; las copias nuevas llevan versión V501.
- NO se renombra el perfil "Ares Iriarte" dentro de la app (dueño de los libros, claves de guardado `nIA_studio_v5@Ares Iriarte:...`): cambiarlo dejaría huérfanos los libros ya guardados. Si David también quiere cambiar el nombre del perfil, hay que migrarlo aparte.
- Sin más cambios de funcionamiento respecto a V500. Tests 20/20 en verde.


## V500 — 2026-12-11

### 1. Humanizador afinado: queda en IA 2% (3% como mucho)
- Bug: los símiles en predicado no bajaban nunca. «Toñi era como un
  faro», «su voz era como una campana» o «era como una sombra» se
  quedaban tal cual y la puntuación se atascaba en IA 11% (3 marcadores,
  0 cambios en 4 pasadas). Causa: el pase fuerte no tocaba el predicado.
  Ahora «era como un faro» → «era igual que un faro» (igual para es /
  son / fue / eran / fueron), sin tocar el sentido ni los nombres, y los
  chistes protegidos («santo grial», «trofeo de guerra») se respetan.
- «como si» y «como un/una» restantes ya se convierten desde la 2ª
  pasada, no solo en el pase fuerte: el caso «muchos como si» baja a 2%
  en 2 pasadas, sin pasadas a 0 cambios.
- Techo de puntuación: con densidad baja (<=2 marcadores por cada 1000
  palabras calificadas) la IA queda en 3% como mucho (antes el ritmo
  regular la subía a 11-12% aunque apenas quedara un resto). Suelo 2%
  (nunca 0% ni 1%), asterisco 1-20%.
- Pase de rescate: si tras las 10 pasadas internas queda algún «como
  si» / «como un» (salvo chistes protegidos), se convierte directamente
  y queda registrado en el log. El bucle ya no se rinde con marcadores
  >0 mientras quede una conversión posible.
- Tests nuevos: símil predicativo (11% → 2%), «muchos como si» (2% en
  <=4 pasadas), rescate, techo 3% con un resto no eliminable, y backup.

### 2. Restaurar blindado
- `validateSnapshot` rechaza copias cuyo payload no trae libros (array):
  antes, restaurar una copia malformada dejaba `DB_BOOKS.libros` en
  undefined y rompía la app. El mismo chequeo se hace en
  `niaRestaurarCopia` y en `niaVerificarArranque` antes de asignar.
- La copia «Antes de restaurar» ya no puede podar la copia que se está
  restaurando (o importando): `pruneSnapshots` acepta `keepId(s)` y
  `niaCrearCopia` lo usa al restaurar e importar.
- Tras restaurar, la lista de copias se repinta, se comprueba que el
  libro restaurado exista (si la copia no trae libros, avisa y no deja
  `CUR_BOOK` indefinido) y el mensaje dice qué libro y qué fecha se
  restauró.
- `niaVerificarArranque` hace copia del estado actual antes de
  restaurar por arranque dañado, y valida los libros.
- La clave de almacenamiento de copias sigue siendo `nia_backups_v499`
  a propósito: renombrarla dejaría huérfanas las copias de la V499.
  La versión de cada copia va dentro del snapshot (V500).

### 3. Motor LM Studio: Gemma 4 12B QAT primera, Nemotron último recurso
- Bug: `scoreForWriting` sumaba `min(tamaño, 40) * 2`, así el Nemotron
  253B sacaba ~80 puntos (86 cargado) frente a Gemma 12B (~37) y la app
  cambiaba sola al Nemotron si estaba cargado; en el chat de LM Studio
  el Nemotron tarda 6-11 s solo en responder «hola» (muy lento,
  probablemente descarga a CPU/RAM), así que escribir capítulos se
  arrastraba o daba timeouts.
- Ahora el tamaño solo suma hasta 12B (máx. 24 puntos), los modelos de
  más de 20B penalizan -20 («demasiado grande para este PC») y la
  cuantización Q3/IQ1-3 penaliza -10 (antes -6). Puntuación cargados:
  Gemma 4 12B QAT 35, Llama 3.1 8B 29, Nemotron 253B Q3 4.
- Recomendación: usar **google/gemma-4-12b-qat** en Iris (Motor IA →
  Detectar → Probar IA), con el servidor en http://localhost:1234/v1
  y CORS activados, como ya los tiene David. La carga bajo demanda
  también está bien.
- Test nuevo `tests/model-scoring.test.mjs`: extrae `scoreForWriting`
  del `index.html` generado y comprueba el orden (Gemma > Llama 8B >
  Nemotron, 70B por debajo de Gemma, embeddings/código descartados).
- Caso real verificado por David (11 dic 2026): Detectar + Probar IA
  con el Nemotron dieron «✓ Funciona. Respondió en 41.5 s con
  llama-3_1-nemotron-ultra-253b-v1: "[object Object]"». 41,5 s para
  responder «OK» confirma que el Nemotron es demasiado lento para
  escribir capítulos; con Gemma debe ser cuestión de segundos.
- Bug Probar IA: `callOpenAICompatible` devuelve un OBJETO
  {text, model, ...} y el botón hacía `String(texto)` → se veía
  «[object Object]» aunque el modelo sí había respondido. Ahora muestra
  el texto y el modelo que REALMENTE respondió (puede ser otro si el
  elegido no pudo cargar y se probó el siguiente candidato).
- Bug Detectar: machacaba `AI_CFG.localModel` (y el campo) con el mejor
  puntuado aunque estuviera «no cargado» y en Q3 (el Nemotron). Ahora,
  si el mejor no está cargado, solo lo sugiere en el desplegable, sin
  tocar el campo ni el modelo guardado, y lo avisa. La recomendación
  ya no dice «cargado y con cuantización Q4 o superior» cuando no es
  verdad: dice el estado real (cargado / no cargado) y avisa si es Q3
  («lenta e imprecisa; mejor Q4 o superior»).
- Test nuevo `tests/motor-ui.test.mjs`: regresión estática de ambos
  arreglos sobre el `index.html` generado.

### 4. Build repetible
- `build.mjs` no podía regenerar `index.html` a partir del archivo
  guardado en el repo (ya generado, sin marcadores `/*__NIA_*__*/`):
  fallaba con «Marcador no encontrado». Ahora restaura primero los
  marcadores desde los bloques inyectados, así `node build.mjs` se
  puede repetir siempre. Comprobado: restaurar + construir reproduce
  el `index.html` V499 byte a byte antes de aplicar los cambios V500.

### Pendiente / riesgos (honesto)
- No se ha probado en navegador real: sintaxis, tests e IDs
  verificados, pero el clic real de «Humanizar» y «Restaurar», el
  cambio automático de modelo y el Probar IA con Gemma (debe responder
  «OK» en segundos y mostrar `google/gemma-4-12b-qat`, no
  «[object Object]») deben probarse una vez en la app desplegada
  antes de fiarse del todo.
- La puntuación es una estimación heurística, no un detector real de IA
  ni Turnitin: no certifica el origen de un texto.
- No se ha hecho push a GitHub.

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
