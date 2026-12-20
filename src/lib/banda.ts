// Acompañamiento de una canción entera: las formas del cifrado con ritmo de comping, un bajo
// que camina de acorde en acorde y una batería, según el estilo. Trabaja en pulsos y pasa a
// segundos al final, con el swing elegido. Las variaciones salen de una semilla, para que
// cada vuelta pueda sonar distinta. Funciones puras, sin DOM.
import { leerCifrado } from './cifrado-acorde.ts';
import { textoDeCelda } from './cifrado-texto.ts';
import { alturas, analizarCelda } from './cifrado-vista.ts';
import { raizWeb, tiemposPorCompas, type CeldaCmb, type Cmb } from './cmb.ts';
import { aleatorio, CELULAS } from './comping.ts';
import type { Forma } from './formas.ts';
import { ligarRepetidos, type Evento, type Percusion } from './secuencias.ts';
import { parseNota, pitchClass, semitonosGrado } from './teoria.ts';

export type EstiloBanda = 'swing' | 'balada' | 'bossa' | 'recto' | 'pop';
export const ESTILOS_BANDA: { id: EstiloBanda; nombre: string }[] = [
  { id: 'swing', nombre: 'Swing' },
  { id: 'balada', nombre: 'Balada' },
  { id: 'bossa', nombre: 'Bossa' },
  { id: 'recto', nombre: 'Corcheas rectas' },
  { id: 'pop', nombre: 'Pop-rock' },
];

export type ModoBajo = 'estilo' | 'dos' | 'walking';

/** Estilo que pide una canción por el suyo («Medium Swing», «Bossa Nova», «Even 8ths»…). */
export function estiloDeCancion(estilo: string | null | undefined): EstiloBanda {
  const t = (estilo ?? '').toLowerCase();
  if (/bossa|samba|latin|choro/.test(t)) return 'bossa';
  if (/ballad|balada/.test(t)) return 'balada';
  if (/even|recta|ecm/.test(t)) return 'recto';
  if (/rock|pop|funk|soul/.test(t)) return 'pop';
  return 'swing';
}

/**
 * Parte del pulso que ocupa la primera corchea: 0.5 = rectas, 0.67 = tresillo. Al subir el
 * tempo el swing se aplana, como al tocar.
 */
export function swingDe(estilo: EstiloBanda, bpm: number): number {
  if (estilo !== 'swing' && estilo !== 'balada') return 0.5;
  return Math.min(0.667, Math.max(0.56, 0.667 - (bpm - 120) * 0.00067));
}

export interface OpcionesBanda {
  estilo: EstiloBanda;
  bajo?: ModoBajo;
  /** Primera corchea del pulso (0.5–0.75); sin él, la del estilo y el tempo. */
  swing?: number;
  metronomo?: boolean;
  /** El instrumento mantiene los acordes (pad, cuerdas): se ligan en vez de llevar ritmo. */
  sostenido?: boolean;
  semilla?: number;
  /** Compás por el que se empieza. */
  desde?: number;
}

export interface TramoCifrado {
  compas: number;
  celda: number;
  inicio: number;
  fin: number;
}

/** Un acorde del cifrado colocado en el tiempo (en pulsos desde el principio). */
interface Segmento {
  compas: number;
  celda: number;
  inicio: number;
  largo: number;
  /** Notas de la forma; vacío si no hay acorde. */
  voces: number[];
  nombre: string;
  /** Clases de altura del bajo y de las notas 1, 3, 5 y 7. Null si no hay acorde. */
  armonia: { bajo: number; tonos: number[]; quinta: number } | null;
}

const mod = (n: number) => ((n % 12) + 12) % 12;

function armoniaDe(celda: CeldaCmb, nombre: string): Segmento['armonia'] {
  if (celda.placeholder) return null;
  const raiz = pitchClass(parseNota(raizWeb(celda.root)));
  const leido = leerCifrado(nombre);
  const grados = leido?.grados ?? ['1', '5'];
  // Sin las tensiones (9, 11, 13…): el bajo camina por las notas del acorde.
  const tonos = grados.filter((g) => Number(g.replace(/\D/g, '')) <= 7).map((g) => mod(raiz + semitonosGrado(g)));
  const g5 = grados.find((g) => /^[b#]?5$/.test(g)) ?? '5';
  return { bajo: leido?.bajo ? pitchClass(parseNota(leido.bajo)) : raiz, tonos, quinta: mod(raiz + semitonosGrado(g5)) };
}

function segmentos(cmb: Cmb, personales: Record<string, Forma[]>): { lista: Segmento[]; compases: { inicio: number; pulsos: number }[] } {
  const tiempos = tiemposPorCompas(cmb);
  const lista: Segmento[] = [];
  const compases: { inicio: number; pulsos: number }[] = [];
  let t = 0;
  cmb.bars.forEach((b, i) => {
    const n = tiempos[i];
    const k = b.cells.length;
    // Los cambios caen en un pulso (tres acordes en 4/4: 1 + 2 + 1), salvo que haya más acordes que pulsos.
    const donde = (j: number) => (k > n ? (j * n) / k : Math.round((j * n) / k));
    b.cells.forEach((c, j) => {
      const nombre = textoDeCelda(c, personales, cmb.halfDimSymbol);
      lista.push({
        compas: i,
        celda: j,
        inicio: t + donde(j),
        largo: donde(j + 1) - donde(j),
        voces: alturas(analizarCelda(c, cmb, personales).forma),
        nombre,
        armonia: armoniaDe(c, nombre),
      });
    });
    compases.push({ inicio: t, pulsos: n });
    t += n;
  });
  return { lista, compases };
}

// --- Comping -------------------------------------------------------------------------

/** Golpes de un compás: pulso y duración en pulsos. */
type Celula = [pulso: number, dur: number][];

const deComping = (id: string): Celula => CELULAS.find((c) => c.id === id)!.golpes.map((g) => [g.corchea / 2, g.dur / 2]);

/** Células de cada estilo en 4/4 y en 3/4. En bossa van por parejas (dos compases). */
const RITMOS: Record<EstiloBanda, { cuatro: Celula[]; tres: Celula[] }> = {
  swing: {
    cuatro: ['charleston', 'charleston-inv', 'anticipacion', 'sincopa', 'redonda', 'dos-cuatro'].map(deComping),
    tres: [[[0, 2.5]], [[0, 0.5], [1.5, 0.5]], [[1, 0.5], [2, 0.5]], [[0, 1.4], [2.5, 1]]],
  },
  balada: {
    cuatro: [[[0, 3.9]], [[0, 1.9], [2, 1.9]], [[0, 2.4], [2.5, 1.4]]],
    tres: [[[0, 2.9]], [[0, 1.9], [2, 0.9]]],
  },
  bossa: {
    cuatro: [[[0, 0.9], [1.5, 0.9], [3, 0.9]], [[1, 0.9], [2.5, 1.4]]],
    tres: [[[0, 0.9], [1.5, 1]], [[1, 0.9], [2.5, 0.5]]],
  },
  recto: {
    cuatro: [[[0, 1.4], [1.5, 1.9], [3.5, 1]], [[0, 2.4], [2.5, 1.4]], [[0, 3.9]]],
    tres: [[[0, 1.4], [1.5, 1.4]], [[0, 2.9]]],
  },
  pop: {
    cuatro: [[[0, 1.4], [1.5, 0.5], [2, 1.4], [3.5, 0.5]], [[0, 1.9], [2, 0.9], [3, 0.9]]],
    tres: [[[0, 0.9], [1, 0.9], [2, 0.9]], [[0, 1.9], [2, 0.9]]],
  },
};

interface Nota {
  pulso: number;
  dur: number;
  midi: number;
  volumen: number;
  /** Segundos de retraso dentro del rasgueo. */
  retraso?: number;
}

function notasAcordes(lista: Segmento[], compases: { inicio: number; pulsos: number }[], op: OpcionesBanda, azar: () => number): Nota[] {
  if (op.sostenido) return lista.flatMap((s) => s.voces.map((midi) => ({ pulso: s.inicio, dur: s.largo, midi, volumen: 0.9 })));
  const ritmos = RITMOS[op.estilo];
  const golpes: { pulso: number; dur: number; seg: number }[] = [];
  const segEn = (p: number) => {
    let k = 0;
    while (k + 1 < lista.length && lista[k + 1].inicio <= p) k++;
    return k;
  };
  let anterior = -1;
  compases.forEach(({ inicio, pulsos }, i) => {
    const celulas = pulsos === 3 ? ritmos.tres : ritmos.cuatro;
    let k = i % celulas.length;
    if (op.estilo !== 'bossa') {
      k = Math.floor(azar() * celulas.length);
      if (k === anterior) k = (k + 1) % celulas.length;
    }
    anterior = k;
    const propios: typeof golpes = [];
    for (const [p, dur] of celulas[k]) {
      if (p >= pulsos) continue;
      const pulso = inicio + p;
      const actual = segEn(pulso);
      // Media parte antes de un cambio, se adelanta el acorde que viene.
      const anticipa = lista[actual + 1]?.inicio === pulso + 0.5;
      propios.push({ pulso, dur, seg: anticipa ? actual + 1 : actual });
    }
    if (pulsos > 4) propios.push({ pulso: inicio + 4, dur: pulsos - 4, seg: segEn(inicio + 4) });
    // Todo acorde suena: si el ritmo se salta uno, se toca donde empieza.
    lista.forEach((s, j) => {
      const sonado = propios.some((g) => g.seg === j) || golpes.at(-1)?.seg === j;
      if (s.compas === i && !sonado) propios.push({ pulso: s.inicio, dur: Math.min(s.largo, 2), seg: j });
    });
    propios.sort((a, b) => a.pulso - b.pulso);
    // Un acorde adelantado no se repite en el 1: queda ligado.
    const previo = golpes.at(-1);
    if (previo && propios[0]?.seg === previo.seg && previo.pulso < lista[previo.seg].inicio && propios[0].pulso === inicio) {
      previo.dur = Math.max(previo.dur, 1.5);
      propios.shift();
    }
    golpes.push(...propios);
  });
  const total = compases.reduce((s, c) => s + c.pulsos, 0);
  return golpes.flatMap((g, j) => {
    const hasta = Math.min(golpes[j + 1]?.pulso ?? total, lista[g.seg + 1]?.inicio ?? total);
    const dur = Math.max(0.2, Math.min(g.dur, hasta - g.pulso));
    const volumen = (g.pulso % 1 === 0 ? 0.85 : 0.95) - azar() * 0.1;
    return lista[g.seg].voces.map((midi, k) => ({ pulso: g.pulso, dur, midi, volumen, retraso: k * 0.012 }));
  });
}

// --- Bajo ------------------------------------------------------------------------------

/** Tesitura del contrabajo: E1–D3. */
export const RANGO_BAJO = { min: 28, max: 50 };
const CENTRO = 38;

const enRango = (m: number) => m >= RANGO_BAJO.min && m <= RANGO_BAJO.max;

/** La nota de esa clase más cercana a otra, sin irse a los extremos. */
function cercana(clase: number, a: number): number {
  let mejor = RANGO_BAJO.min;
  let puntos = Infinity;
  for (let m = RANGO_BAJO.min; m <= RANGO_BAJO.max; m++) {
    const p = Math.abs(m - a) + Math.abs(m - CENTRO) * 0.2;
    if (mod(m) === clase && p < puntos) [mejor, puntos] = [m, p];
  }
  return mejor;
}

/** Una nota por pulso: raíz en el cambio, notas del acorde y una aproximación al siguiente. */
function walking(lista: Segmento[], azar: () => number): Nota[] {
  const notas: Nota[] = [];
  let primera: number | null = null;
  lista.forEach((s, i) => {
    if (!s.armonia) {
      primera = null;
      return;
    }
    const { bajo, tonos, quinta } = s.armonia;
    let actual: number = primera ?? cercana(bajo, CENTRO);
    const tocar = (p: number, midi: number, dur = 0.92) =>
      notas.push({ pulso: s.inicio + p, dur, midi, volumen: (s.inicio + p) % 2 === 1 ? 1 : 0.9 });
    // Adónde va: la raíz del siguiente; si es el mismo acorde, a veces su 3 o su 5.
    const sig = lista[i + 1] ?? lista[0];
    let destino: number | null = null;
    if (sig.armonia) {
      const repite = sig.nombre === s.nombre && i + 1 < lista.length;
      const clase = repite && azar() < 0.6 ? (azar() < 0.5 ? quinta : (tonos[1] ?? quinta)) : sig.armonia.bajo;
      destino = cercana(clase, actual + (azar() - 0.5) * 10);
    }
    primera = destino;
    if (s.largo < 1 || !Number.isInteger(s.largo)) {
      tocar(0, actual, s.largo * 0.92);
      return;
    }
    tocar(0, actual);
    for (let p = 1; p < s.largo; p++) {
      const quedan = s.largo - p;
      const previa = actual;
      let candidatas: number[];
      let ideal = previa;
      if (quedan === 1 && destino !== null) {
        // Aproximación: medio tono por arriba o por abajo, o la 5 del que viene.
        candidatas = [destino - 1, destino + 1, destino + 7, destino - 5];
      } else {
        candidatas = [];
        for (let m = previa - 7; m <= previa + 7; m++) if (tonos.includes(mod(m))) candidatas.push(m);
        ideal = previa + ((destino ?? previa) - previa) / (quedan + 1) + (azar() - 0.5) * 8;
      }
      const puntuadas = candidatas
        .filter((m) => enRango(m) && m !== previa)
        .map((m) => ({ m, puntos: Math.abs(m - ideal) + azar() * 3 }))
        .sort((a, b) => a.puntos - b.puntos);
      actual = puntuadas[0]?.m ?? cercana(quinta, previa);
      tocar(p, actual);
      // De vez en cuando, una corchea apagada antes del pulso siguiente.
      if (azar() < 0.08) notas.push({ pulso: s.inicio + p + 0.5, dur: 0.3, midi: actual, volumen: 0.45 });
    }
  });
  return notas;
}

/** Bajos de patrón: a dos, bossa, corcheas rectas y pop. */
function bajoDePatron(lista: Segmento[], patron: 'dos' | 'bossa' | 'recto' | 'pop'): Nota[] {
  const notas: Nota[] = [];
  lista.forEach((s, i) => {
    if (!s.armonia) return;
    const raiz = cercana(s.armonia.bajo, CENTRO - 3);
    // La 5 por encima; si se sale, por debajo.
    const arriba = raiz + mod(s.armonia.quinta - raiz);
    const quinta = enRango(arriba) ? arriba : arriba - 12;
    const sig = lista[i + 1]?.armonia;
    const proxima = sig ? cercana(sig.bajo, CENTRO - 3) : raiz;
    const poner = (p: number, dur: number, midi: number, volumen = 0.95) => {
      if (p < s.largo) notas.push({ pulso: s.inicio + p, dur: Math.min(dur, s.largo - p) * 0.94, midi, volumen });
    };
    if (patron === 'pop') {
      for (let p = 0; p < s.largo; p += 0.5) poner(p, 0.5, raiz, p % 1 === 0 ? 0.95 : 0.75);
      return;
    }
    // Se repite cada cuatro pulsos (o cada tres, en un compás de tres).
    const paso = s.largo % 4 !== 0 && s.largo % 3 === 0 ? 3 : 4;
    for (let p = 0; p < s.largo; p += paso) {
      const ultimo = p + paso >= s.largo;
      if (patron === 'dos') {
        poner(p, 2, raiz);
        poner(p + 2, paso - 2, quinta, 0.9);
      } else if (patron === 'bossa') {
        poner(p, 1.5, raiz);
        poner(p + 1.5, 0.5, quinta, 0.8);
        poner(p + 2, paso === 4 ? 1.5 : 1, quinta);
        // La corchea final ya es del acorde que viene.
        if (paso === 4) poner(p + 3.5, 0.5, ultimo ? proxima : raiz, 0.8);
      } else {
        poner(p, 1.5, raiz);
        poner(p + 1.5, 1, quinta, 0.85);
        poner(p + 2.5, paso - 2.5, raiz, 0.9);
      }
    }
  });
  return notas;
}

// --- Batería ------------------------------------------------------------------------------

type Golpe = [pulso: number, percusion: Percusion, volumen: number];

/** Batería de un compás. Lo que cae fuera (compases de 2 o de 3) no se toca. */
function golpesBateria(estilo: EstiloBanda, pulsos: number, i: number, total: number, azar: () => number): Golpe[] {
  const g: Golpe[] = [];
  const cada = (paso: number, percusion: Percusion, volumen: (p: number) => number) => {
    for (let p = 0; p < pulsos; p += paso) g.push([p, percusion, volumen(p)]);
  };
  const tres = pulsos === 3;
  // Tiempos débiles, donde va el pedal del charles: 2 y 4 (en vals, el 2).
  const debil = (p: number) => (tres ? p === 1 : p % 2 === 1);
  const finFrase = i % 8 === 7 && i < total - 1 && pulsos === 4;
  switch (estilo) {
    case 'swing':
      cada(1, 'ride', (p) => (debil(p) ? 1 : 0.8));
      for (let p = 1; p < pulsos; p += tres ? 3 : 2) g.push([p + 0.5, 'ride', 0.6]);
      cada(1, 'bombo', (p) => (p === 0 ? 0.45 : 0.25));
      for (let p = 0; p < pulsos; p++) if (debil(p)) g.push([p, 'charles', 0.9]);
      if (finFrase) g.push([2.5, 'caja', 0.5], [3, 'caja', 0.6], [3.5, 'caja', 0.75]);
      else if (azar() < 0.3) g.push([[0.5, 1.5, 2.5, 3.5][Math.floor(azar() * 4)], 'caja', 0.35]);
      break;
    case 'balada':
      cada(1, 'escobilla', (p) => (debil(p) ? 1 : 0.65));
      for (let p = 0; p < pulsos; p++) if (debil(p)) g.push([p, 'charles', 0.6], [p + 0.5, 'escobilla', 0.35]);
      g.push([0, 'bombo', 0.35]);
      break;
    case 'bossa':
      cada(0.5, 'charles', (p) => (p % 1 === 0 ? 0.6 : 0.4));
      g.push([0, 'bombo', 0.7], [1.5, 'bombo', 0.4], [2, 'bombo', 0.7], [3.5, 'bombo', 0.4]);
      // Clave de bossa en el aro, en dos compases.
      for (const p of i % 2 === 0 ? [0, 1.5, 3] : [1, 2.5]) g.push([p, 'aro', 0.8]);
      break;
    case 'recto':
      cada(0.5, 'ride', (p) => (p % 1 === 0 ? 0.7 : 0.4));
      for (let p = 0; p < pulsos; p++) if (debil(p)) g.push([p, 'charles', 0.7]);
      g.push([0, 'bombo', 0.5], [2.5, 'bombo', 0.35]);
      if (azar() < 0.5) g.push([3, 'aro', 0.5]);
      break;
    case 'pop':
      cada(0.5, 'charles', (p) => (p % 1 === 0 ? 0.8 : 0.5));
      g.push([0, 'bombo', 1], [2, 'bombo', 0.9], [2.5, 'bombo', 0.6]);
      for (let p = 0; p < pulsos; p++) if (debil(p)) g.push([p, 'caja', 0.9]);
      if (finFrase) g.push([3.5, 'caja', 0.7]);
      break;
  }
  return g.filter(([p]) => p < pulsos);
}

// --- Todo junto ------------------------------------------------------------------------------

/** La canción entera (o desde un compás) con el grupo. Cada evento lleva su `parte`. */
export function secuenciaBanda(
  cmb: Cmb,
  bpm: number,
  personales: Record<string, Forma[]>,
  op: OpcionesBanda,
): { eventos: Evento[]; tramos: TramoCifrado[]; duracion: number } {
  const azar = aleatorio(op.semilla ?? 1);
  const { lista, compases } = segmentos(cmb, personales);
  if (!lista.length) return { eventos: [], tramos: [], duracion: 0 };
  const pulso = 60 / bpm;
  const s = op.swing ?? swingDe(op.estilo, bpm);
  const momento = (p: number) => {
    const x = p - Math.floor(p);
    return (Math.floor(p) + (x < 0.5 ? x * 2 * s : s + (x - 0.5) * 2 * (1 - s))) * pulso;
  };
  const evento = (n: Nota, parte: Evento['parte']): Evento => {
    const inicio = momento(n.pulso) + (n.retraso ?? 0);
    return { midi: n.midi, inicio, duracion: Math.max(0.08, momento(n.pulso + n.dur) - inicio), volumen: n.volumen, parte };
  };

  const acordes = notasAcordes(lista, compases, op, azar).map((n) => evento(n, 'acordes'));
  const patron = op.estilo === 'balada' || op.estilo === 'swing' ? 'dos' : op.estilo;
  const conWalking = op.bajo === 'walking' || (op.bajo !== 'dos' && op.estilo === 'swing');
  const bajo = conWalking ? walking(lista, azar) : bajoDePatron(lista, op.bajo === 'dos' ? 'dos' : patron);
  const eventos = [...(op.sostenido ? ligarRepetidos(acordes) : acordes), ...bajo.map((n) => evento(n, 'bajo'))];
  compases.forEach(({ inicio, pulsos }, i) => {
    for (const [p, percusion, volumen] of golpesBateria(op.estilo, pulsos, i, compases.length, azar)) {
      eventos.push({ midi: 0, inicio: momento(inicio + p), duracion: 0.1, percusion, volumen, parte: 'bateria' });
    }
    if (op.metronomo) {
      for (let p = 0; p < pulsos; p++) eventos.push({ midi: 0, inicio: (inicio + p) * pulso, duracion: 0.05, clic: p === 0 ? 'fuerte' : 'debil' });
    }
  });

  // Desde un compás: lo anterior se quita y lo que venía sonando entra ya empezado.
  const t0 = (compases[op.desde ?? 0]?.inicio ?? 0) * pulso;
  const fin = compases.reduce((t, c) => t + c.pulsos, 0) * pulso;
  return {
    eventos: eventos
      .filter((e) => e.inicio >= t0 - 1e-9 || (e.parte === 'acordes' && e.inicio + e.duracion > t0 + 0.1))
      .map((e) => {
        const inicio = Math.max(0, e.inicio - t0);
        return { ...e, inicio, duracion: e.inicio + e.duracion - t0 - inicio };
      })
      .sort((a, b) => a.inicio - b.inicio || a.midi - b.midi),
    tramos: lista
      .filter((x) => x.compas >= (op.desde ?? 0))
      .map((x) => ({ compas: x.compas, celda: x.celda, inicio: x.inicio * pulso - t0, fin: (x.inicio + x.largo) * pulso - t0 })),
    duracion: fin - t0,
  };
}

/** Un compás de clics delante, y todo lo demás detrás. */
export function conEntrada<T extends { eventos: Evento[]; tramos: TramoCifrado[]; duracion: number }>(r: T, pulsos: number, bpm: number): T {
  const pulso = 60 / bpm;
  const d = pulsos * pulso;
  const clics: Evento[] = Array.from({ length: pulsos }, (_, p) => ({
    midi: 0,
    inicio: p * pulso,
    duracion: 0.05,
    clic: p === 0 ? 'fuerte' : 'debil',
  }));
  return {
    ...r,
    eventos: [...clics, ...r.eventos.map((e) => ({ ...e, inicio: e.inicio + d }))],
    tramos: r.tramos.map((t) => ({ ...t, inicio: t.inicio + d, fin: t.fin + d })),
    duracion: r.duracion + d,
  };
}
