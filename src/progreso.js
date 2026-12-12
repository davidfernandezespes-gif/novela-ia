// src/progreso.js — V528
// Progreso visible de la escaleta (orden de David 2026-12-11 20:01:
// «aqui tiene que poner por que capitulo va creando la escaleta»).
// La escaleta se genera por bloques (una llamada al motor por bloque
// de 10 capítulos), así que el capítulo en curso se deduce de las
// escenas que van llegando en la respuesta en streaming y de las ya
// guardadas. Este módulo es puro: estado normalizado, texto en
// español claro, conteo de escenas en una respuesta parcial, bloque
// siguiente al reanudar y validación de la marca de progreso que se
// guarda en el libro (sobrevive a pausa, guardado de cada minuto y
// actualización automática con reanudación). La parte de navegador
// (tarjeta, barra y pintado) vive en index.html.
export const PROGRESO_VERSION = "V528";

function enteroSeguro(v, defecto) {
  const n = Math.floor(+v);
  return Number.isFinite(n) ? n : defecto;
}

// Estado normalizado del progreso de la escaleta. `hechas` son las
// escenas ya planificadas (guardadas o llegadas en la respuesta en
// curso); `desde`/`hasta` es el bloque que se está creando ahora.
// El capítulo en curso es el siguiente a las hechas, dentro del
// bloque: nunca un número congelado ni fuera de rango.
export function estadoProgresoEscaleta(entrada) {
  const e = entrada || {};
  const total = Math.max(1, enteroSeguro(e.total, 30));
  const hechas = Math.min(total, Math.max(0, enteroSeguro(e.hechas, 0)));
  let desde = Math.min(total, Math.max(1, enteroSeguro(e.desde, hechas + 1)));
  let hasta = Math.min(total, Math.max(desde, enteroSeguro(e.hasta, desde)));
  if (hechas >= hasta && hechas < total) { desde = hechas + 1; hasta = Math.max(desde, hasta); }
  const actual = hechas >= total ? total : Math.min(hasta, Math.max(desde, hechas + 1));
  return {
    total, desde, hasta, hechas, actual,
    porcentaje: Math.round((hechas / total) * 100),
    terminada: hechas >= total,
  };
}

// Texto que ve David en la tarjeta y junto al botón, en claro:
// por qué capítulo va, el bloque si es de varios y cuántas van.
export function textoProgresoEscaleta(entrada, opciones) {
  const s = estadoProgresoEscaleta(entrada);
  const op = opciones || {};
  if (s.terminada) return "Escaleta completa: " + s.total + " de " + s.total + " capítulos planificados.";
  if (op.enPausa) {
    return "Escaleta en pausa: van " + s.hechas + " de " + s.total +
      " planificadas; seguirá por el capítulo " + s.actual + " de " + s.total + ".";
  }
  let txt = "Creando la escaleta del capítulo " + s.actual + " de " + s.total + "…";
  if (s.hasta > s.desde) txt += " (bloque " + s.desde + " a " + s.hasta + ")";
  txt += " · van " + s.hechas + " de " + s.total + " planificadas";
  return txt;
}

// Escenas ya llegadas dentro de una respuesta parcial en streaming.
// Cada escena del JSON empieza con su «capitulo»: cuando aparece el
// siguiente, el anterior ya está entero. Devuelve el total de
// escenas hechas contando las de bloques anteriores (desde - 1).
export function hechasDesdeParcial(textoParcial, desde, hasta) {
  const d = Math.max(1, enteroSeguro(desde, 1));
  const h = Math.max(d, enteroSeguro(hasta, d));
  const txt = String(textoParcial || "");
  const vistos = new Set();
  const re = /"?capitulo"?\s*:\s*(\d+)/g;
  let m;
  while ((m = re.exec(txt)) !== null) {
    const n = +m[1];
    if (n >= d && n <= h) vistos.add(n);
  }
  if (!vistos.size) return d - 1;
  const mayor = Math.max(...vistos);
  // El mayor visto se está escribiendo ahora; los anteriores ya están.
  return Math.min(h, Math.max(d - 1, mayor - 1));
}

// Bloque siguiente a partir de las escenas ya hechas (reanudar tras
// pausa o actualización sigue donde iba, no desde el capítulo 1).
export function siguienteBloqueEscaleta(hechas, total, tamBloque) {
  const t = Math.max(1, enteroSeguro(total, 30));
  const h = Math.min(t, Math.max(0, enteroSeguro(hechas, 0)));
  if (h >= t) return null;
  const tam = Math.max(1, enteroSeguro(tamBloque, 10));
  const desde = h + 1;
  return { desde, hasta: Math.min(t, desde + tam - 1) };
}

// La marca guardada en el libro (_escProgreso) solo vale para
// continuar si cuadra con el objetivo actual y con las escenas que
// de verdad están guardadas; si no, se regenera desde cero como
// siempre. Cancelar borra la marca, así que no se continúa.
export function debeContinuarEscaleta(marca, total, escenasGuardadas) {
  if (!marca || typeof marca !== "object") return false;
  const t = Math.max(1, enteroSeguro(total, 30));
  if (enteroSeguro(marca.total, 0) !== t) return false;
  const hechas = enteroSeguro(marca.hechas, 0);
  if (hechas <= 0 || hechas >= t) return false;
  return enteroSeguro(escenasGuardadas, 0) >= hechas;
}
