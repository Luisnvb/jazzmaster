// El cifrado de una canción como texto editable, y al revés:
//
//   [A] 4/4 Cm7 | F7 | Bbmaj7 | %
//   [B] |: Am7 D7 | 1. Gmaj7 :| 2. Gm6
//
// Un renglón por línea del cifrado y los compases separados por |. Al aplicar un texto,
// los acordes que no cambian conservan su forma en el mástil (la diferencia se busca
// acorde a acorde) y los nuevos reciben una. Funciones puras, sin DOM.
import { leerCifrado, partesCifrado } from './cifrado-acorde.ts';
import {
  celdaConForma,
  clonar,
  compasDeTexto,
  compasVacio,
  formaDeCelda,
  gradoCmb,
  lineas,
  nuevoId,
  raizCmb,
  raizWeb,
  semitonosPresentes,
  simboloCelda,
  type CeldaCmb,
  type Cmb,
  type CompasCmb,
} from './cmb.ts';
import { catalogoFormas, generarFormas, gradoSuperior, trastesDeGrados, type Forma, type GradosCuerdas } from './formas.ts';
import { parseNota, pitchClass, semitonosGrado } from './teoria.ts';

type Personales = Record<string, Forma[]>;

// --- Del cifrado al texto ------------------------------------------------------

const SIN_ACORDE = 'NC';
const esSinAcorde = (t: string) => /^(?:N\.?C\.?|–)$/i.test(t);
/** Finales que se pueden escribir: 1, 2, «1,2», «1-3». */
const FINAL = /^\d+(?:[,-]\d+)*$/;

/** Un acorde tal como se escribe en el texto. */
export function textoDeCelda(celda: CeldaCmb, personales: Personales = {}, semidisminuido?: string): string {
  if (celda.placeholder) return SIN_ACORDE;
  const forma = formaDeCelda(celda, personales[celda.type] ?? []);
  return simboloCelda(celda, forma?.grados ?? [], semidisminuido).replace(/\s+/g, '');
}

/** El cifrado entero como texto; `aplicarTexto` lo devuelve idéntico. */
export function textoDeCmb(cmb: Cmb, personales: Personales = {}): string {
  return lineas(cmb)
    .map((linea) =>
      linea
        .map((b, i) => {
          const seccion = b.section?.replace(/[[\]\n]/g, '').trim();
          const barra = b.repeatStart ? '|:' : i > 0 && !linea[i - 1].repeatEnd ? '|' : '';
          return [
            barra,
            seccion ? `[${seccion}]` : '',
            b.ending != null && FINAL.test(String(b.ending)) ? `${b.ending}.` : '',
            b.timeSig && compasDeTexto(b.timeSig.label) ? b.timeSig.label : '',
            ...b.cells.map((c) => textoDeCelda(c, personales, cmb.halfDimSymbol)),
            b.repeatEnd ? ':|' : '',
          ]
            .filter(Boolean)
            .join(' ');
        })
        .join(' '),
    )
    .join('\n');
}

// --- Del texto a los compases ----------------------------------------------------

interface CompasLeido {
  acordes: string[];
  seccion: string | null;
  final: number | string | null;
  metrica: string | null;
  repIni: boolean;
  repFin: boolean;
  /** Empieza renglón. */
  salto: boolean;
}

const compasLeido = (): CompasLeido => ({
  acordes: [],
  seccion: null,
  final: null,
  metrica: null,
  repIni: false,
  repFin: false,
  salto: false,
});

/** Lee el texto. Los errores van con el número de compás y no cortan la lectura. */
function leerTexto(texto: string, conocidos: ReadonlySet<string>): { compases: CompasLeido[]; errores: string[] } {
  const compases: CompasLeido[] = [];
  const errores: string[] = [];
  let actual = compasLeido();
  let conRepetido = false; // el compás actual es un %
  let salto = true;
  const conMarcas = () => actual.seccion !== null || actual.final !== null || actual.metrica !== null || actual.repIni;
  const error = (mensaje: string) => errores.push(`Compás ${compases.length + 1}: ${mensaje}`);
  const cerrar = () => {
    if (actual.acordes.length === 0) {
      if (!conMarcas()) return;
      error('faltan los acordes.');
    }
    compases.push({ ...actual, salto });
    salto = false;
    conRepetido = false;
    actual = compasLeido();
  };

  for (const renglon of texto.split(/\r?\n/)) {
    for (const [pieza] of renglon.matchAll(/\[[^\]]*\]?|\|:|:\|:?|\||:|[^\s|[:]+/g)) {
      if (pieza === '|') {
        // «[A] | Cm7»: la barra que sigue a la sección abre el compás, no lo cierra.
        if (actual.acordes.length) cerrar();
      } else if (pieza === '|:') {
        if (actual.acordes.length) cerrar();
        actual.repIni = true;
      } else if (pieza.startsWith(':|')) {
        if (actual.acordes.length) {
          actual.repFin = true;
          cerrar();
        } else if (compases.length && !conMarcas()) compases[compases.length - 1].repFin = true;
        else error('«:|» no cierra ningún compás.');
        if (pieza === ':|:') actual.repIni = true;
      } else if (pieza.startsWith('[')) {
        const nombre = pieza.replace(/[[\]]/g, '').trim();
        // Una sección siempre empieza compás, aunque falte la barra.
        if (actual.acordes.length) cerrar();
        if (!pieza.endsWith(']')) error('falta cerrar el corchete de la sección.');
        else if (!nombre) error('la sección no tiene nombre.');
        actual.seccion = nombre || null;
      } else if (/^\d+(?:[,-]\d+)*\.$/.test(pieza)) {
        if (actual.acordes.length) cerrar();
        const n = pieza.slice(0, -1);
        actual.final = /^\d+$/.test(n) ? Number(n) : n;
      } else if (/^\d+\/\d+$/.test(pieza)) {
        if (actual.acordes.length) error(`«${pieza}» va antes de los acordes del compás.`);
        else if (!/^[1-9]\d?\/[1-9]\d?$/.test(pieza)) error(`«${pieza}» no es un compás válido.`);
        else actual.metrica = pieza;
      } else if (conRepetido || (pieza === '%' && actual.acordes.length)) {
        error('«%» repite el compás anterior entero: va solo en su compás.');
      } else if (pieza === '%') {
        const anterior = compases.at(-1);
        if (!anterior) error('«%» no tiene un compás anterior que repetir.');
        actual.acordes.push(...(anterior?.acordes.length ? anterior.acordes : ['%']));
        conRepetido = true;
      } else {
        if (!esSinAcorde(pieza) && !leerCifrado(pieza) && !conocidos.has(pieza)) error(`no entiendo «${pieza}».`);
        actual.acordes.push(pieza);
      }
    }
    // Una marca sola en su renglón («[A]») vale para el siguiente.
    if (actual.acordes.length) cerrar();
    if (renglon.trim()) salto = true;
  }
  if (conMarcas()) cerrar();
  if (!compases.length && !errores.length) errores.push('Escribe al menos un acorde.');
  return { compases, errores };
}

// --- Acordes ---------------------------------------------------------------------

const conjunto = (grados: readonly string[]) => [...semitonosPresentes(grados)].sort((a, b) => a - b).join(',');
const pc = (nota: string) => pitchClass(parseNota(nota));

/** Identidad de un acorde sin importar la grafía: C-7 = Cm7, F#7 = Gb7. */
function firma(simbolo: string): string {
  if (esSinAcorde(simbolo)) return SIN_ACORDE;
  const a = leerCifrado(simbolo);
  return a ? `${pc(a.raiz)}:${conjunto(a.grados)}:${pc(a.bajo ?? a.raiz)}` : simbolo;
}

/** Calidad del Builder (Major, Dominant…) de un acorde dado por sus grados. */
function tipoDeGrados(grados: readonly string[]): string {
  const tiene = (g: string) => grados.includes(g);
  if (tiene('bb7')) return 'Diminished';
  if (tiene('b3')) return tiene('b5') ? 'Half-Diminished' : 'Minor';
  return tiene('b7') ? 'Dominant' : 'Major';
}

/** 9 → 2, b13 → b6: los grados de las formas van dentro de la octava. */
const simple = (g: string) => g.replace(/\d+$/, (n) => String(Number(n) > 7 ? Number(n) - 7 : Number(n)));

/** Grado del bajo respecto a la raíz, con su letra: (C, Bb) → b7. */
function gradoDeBajo(raiz: string, bajo: string): string {
  const LETRAS = 'CDEFGAB';
  const numero = ((LETRAS.indexOf(bajo[0]) - LETRAS.indexOf(raiz[0]) + 7) % 7) + 1;
  const dif = ((pc(bajo) - pc(raiz) - semitonosGrado(String(numero)) + 30) % 12) - 6;
  return (dif < 0 ? 'b'.repeat(-dif) : '#'.repeat(dif)) + numero;
}

/** Nombre que la web daría a una forma, sin la raíz. */
const calidadDeForma = (tipo: string, grados: GradosCuerdas) =>
  simboloCelda({ id: 0, root: 'C', type: tipo }, grados.map((g) => g ?? '')).slice(1);

/** ¿La calidad escrita describe esos grados? */
const mismoAcorde = (calidad: string, grados: readonly string[]) => {
  const leido = leerCifrado(`C${calidad}`);
  return leido !== null && conjunto(leido.grados) === conjunto(grados);
};

/** Importancia de cada nota al reducir un acorde: 3 (o sus), 7, colores, raíz y, la última, la 5. */
function peso(g: string): number {
  if (g === '5') return 9;
  if (g === '1') return 5;
  if (/^(?:b?3|[24])$/.test(g)) return 0;
  return /^(?:b{0,2}7|6)$/.test(g) ? 1 : 2;
}

/** Grupos de n elementos, empezando por los primeros de la lista. */
function combinaciones<T>(lista: readonly T[], n: number): T[][] {
  if (n === 0) return [[]];
  return lista.flatMap((x, i) => combinaciones(lista.slice(i + 1), n - 1).map((c) => [x, ...c]));
}

/** Formas posibles de un acorde: las del catálogo con ese nombre o, si no hay, hechas a medida. */
function formasPara(tipo: string, grados: readonly string[], bajo: string | null, personales: Personales): GradosCuerdas[] {
  if (!bajo) {
    const iguales = catalogoFormas(tipo, personales[tipo] ?? [])
      .map((f) => f.grados)
      .filter((g) => mismoAcorde(calidadDeForma(tipo, g), grados));
    if (iguales.length) return iguales;
  }
  const primero = bajo ?? '1';
  const resto = grados
    .filter((g) => (semitonosGrado(g) - semitonosGrado(primero)) % 12 !== 0)
    .sort((a, b) => peso(a) - peso(b))
    .map(simple);
  // Quintas (C5) y acordes de dos notas: se dobla el bajo.
  if (resto.length < 2) resto.push(primero);
  for (let n = Math.min(4, resto.length); n >= 2; n--) {
    // Primero con las n notas más importantes; si no caben en la mano, con otras.
    for (const notas of combinaciones(resto, n)) {
      const formas = generarFormas([[primero, ...notas]]);
      if (formas.length) return formas;
    }
  }
  return [];
}

const media = (trastes: number[]) => trastes.reduce((s, t) => s + t, 0) / trastes.length;

/** Traste medio de una celda, para que el acorde siguiente caiga cerca. */
function posicionDe(celda: CeldaCmb | null, personales: Personales): number {
  const forma = celda && formaDeCelda(celda, personales[celda.type] ?? []);
  const pisados = (forma?.trastes ?? []).filter((t): t is number => t !== 'x');
  return pisados.length ? media(pisados) : 5;
}

/** Celda nueva para un acorde escrito, con una forma cercana a la del anterior. Null si no se entiende. */
export function celdaDeCifrado(
  cmb: Cmb,
  simbolo: string,
  personales: Personales = {},
  anterior: CeldaCmb | null = null,
): CeldaCmb | null {
  if (esSinAcorde(simbolo)) {
    return { ...celdaConForma(cmb, 'C', 'Major', catalogoFormas('Major')[0].grados), placeholder: true };
  }
  const leido = leerCifrado(simbolo);
  if (!leido) return null;
  const { raiz, grados } = leido;
  const bajo = leido.bajo && pc(leido.bajo) !== pc(raiz) ? gradoDeBajo(raiz, leido.bajo) : null;
  const tipo = tipoDeGrados(grados);
  const cerca = posicionDe(anterior, personales);
  let elegida: GradosCuerdas = catalogoFormas(tipo)[0].grados;
  let mejor = Infinity;
  formasPara(tipo, grados, bajo, personales).forEach((forma, i) => {
    const trastes = trastesDeGrados(raiz, forma)?.filter((t): t is number => t !== 'x');
    if (!trastes) return;
    // Cerca del anterior; mejor con cuatro notas, con su bajo, sin que falte ninguna nota
    // propia (la b5 de un ø; la 5 justa da igual) y de las primeras del catálogo.
    const conBajo = forma.find(Boolean) === (bajo ?? '1');
    const suenan = semitonosPresentes(forma.map((g) => g ?? ''));
    const faltan = grados.filter((g) => g !== '5' && !suenan.has(semitonosGrado(g) % 12)).length;
    const puntos = Math.abs(media(trastes) - cerca) + (trastes.length < 4 ? 2 : 0) + (conBajo ? 0 : 4) + faltan * 4 + i * 0.05;
    if (puntos < mejor) {
      mejor = puntos;
      elegida = forma;
    }
  });
  const celda = celdaConForma(cmb, raizCmb(raiz), tipo, elegida);
  if (bajo) celda.showBass = true;
  // Si la forma no da el nombre escrito (7alt, dim, 7#5…), se guarda la calidad.
  if (!mismoAcorde(calidadDeForma(tipo, elegida), grados)) {
    celda.calidad = partesCifrado(simbolo)!.calidad.replace(/♭/g, 'b').replace(/♯/g, '#');
  }
  return celda;
}

/** La misma forma en otra raíz (los trastes a mano pasan a grados y se colocan en la nueva). */
function conRaiz(celda: CeldaCmb, raiz: string, personales: Personales): CeldaCmb {
  if (raizWeb(celda.root) === raiz) return celda;
  const nueva: CeldaCmb = { ...clonar(celda), root: raizCmb(raiz) };
  // Si solo cambia la grafía (Gb → F#), los trastes siguen valiendo.
  if (pc(raizWeb(celda.root)) === pc(raiz) || !celda.editFrets) return nueva;
  const grados = (formaDeCelda(celda, personales[celda.type] ?? [])?.grados ?? []).map((g) => g || null);
  const arriba = gradoSuperior(grados);
  delete nueva.editFrets;
  nueva.vf = { v: grados.map((g) => (g ? gradoCmb(g) : null)), p: 0 };
  nueva.interval = arriba ? gradoCmb(arriba) : null;
  return nueva;
}

/**
 * Cambia el acorde de una celda por el escrito. Si es el mismo, se queda como está; si solo
 * cambia la raíz, se mantiene la forma. Null si no se entiende.
 */
export function cambiarCelda(cmb: Cmb, celda: CeldaCmb, simbolo: string, personales: Personales = {}): CeldaCmb | null {
  const escrito = simbolo.trim();
  const antes = textoDeCelda(celda, personales, cmb.halfDimSymbol);
  if (escrito === antes) return celda;
  const a = leerCifrado(antes);
  const b = leerCifrado(escrito);
  if (a && b && !a.bajo && !b.bajo && conjunto(a.grados) === conjunto(b.grados)) return conRaiz(celda, b.raiz, personales);
  const nueva = celdaDeCifrado(cmb, escrito, personales, celda.placeholder ? null : celda);
  return nueva && { ...nueva, id: celda.id };
}

// --- Aplicar el texto ---------------------------------------------------------------

interface Puesto {
  firma: string;
  /** Lugar en su compás: «0/2», el primero de dos. */
  sitio: string;
}

/**
 * Empareja los acordes viejos con los nuevos que son iguales, en orden y con el mayor
 * acierto posible (a igualdad, los que ocupan el mismo sitio en su compás).
 * Devuelve, para cada nuevo, el índice del viejo o -1.
 */
function emparejar(viejos: Puesto[], nuevos: Puesto[]): number[] {
  const n = viejos.length;
  const m = nuevos.length;
  const puntos = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const valor = (i: number, j: number) => (viejos[i].firma !== nuevos[j].firma ? 0 : viejos[i].sitio === nuevos[j].sitio ? 3 : 2);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const v = valor(i, j);
      puntos[i][j] = Math.max(puntos[i + 1][j], puntos[i][j + 1], v ? v + puntos[i + 1][j + 1] : 0);
    }
  }
  const pares = new Array<number>(m).fill(-1);
  for (let i = 0, j = 0; i < n && j < m; ) {
    const v = valor(i, j);
    if (v && puntos[i][j] === v + puntos[i + 1][j + 1]) pares[j++] = i++;
    else if (puntos[i][j] === puntos[i + 1][j]) i++;
    else j++;
  }
  return pares;
}

export interface ResultadoTexto {
  /** El cifrado nuevo (el original no se toca); null si hay errores. */
  cmb: Cmb | null;
  errores: string[];
  /** Acordes que no estaban en el cifrado y reciben una forma. */
  nuevos: number;
}

export function aplicarTexto(original: Cmb, texto: string, personales: Personales = {}): ResultadoTexto {
  const cmb = clonar(original);
  const viejas = cmb.bars.flatMap((compas) =>
    compas.cells.map((celda, j) => {
      const escrito = textoDeCelda(celda, personales, cmb.halfDimSymbol);
      return { celda, compas, texto: escrito, firma: firma(escrito), sitio: `${j}/${compas.cells.length}` };
    }),
  );
  const { compases, errores } = leerTexto(texto, new Set(viejas.map((v) => v.texto)));
  if (errores.length) return { cmb: null, errores, nuevos: 0 };

  const escritos = compases.flatMap((b) => b.acordes.map((a, j) => ({ firma: firma(a), sitio: `${j}/${b.acordes.length}` })));
  const pares = emparejar(viejas, escritos);

  // Forma ya elegida para cada acorde: la última puesta o, si no, la primera que hubiera.
  const usadas = new Map<string, CeldaCmb>();
  for (const v of viejas) if (!usadas.has(v.firma)) usadas.set(v.firma, v.celda);
  const compasesUsados = new Set<CompasCmb>();
  let nuevos = 0;
  let k = 0;
  let anterior: CeldaCmb | null = null;

  const bars: CompasCmb[] = [];
  for (const leido of compases) {
    let viejo: CompasCmb | null = null;
    const cells: CeldaCmb[] = [];
    for (const simbolo of leido.acordes) {
      const vieja = viejas[pares[k]];
      const f = escritos[k++].firma;
      const raiz = leerCifrado(simbolo)?.raiz;
      const base = vieja?.celda ?? usadas.get(f);
      let celda: CeldaCmb;
      if (base) {
        celda = raiz ? conRaiz(base, raiz, personales) : base;
        if (!vieja) celda = { ...clonar(celda), id: nuevoId(cmb) };
        else if (!viejo && !compasesUsados.has(vieja.compas)) viejo = vieja.compas;
      } else {
        celda = celdaDeCifrado(cmb, simbolo, personales, anterior)!;
        nuevos++;
      }
      usadas.set(f, celda);
      if (!celda.placeholder) anterior = celda;
      cells.push(celda);
    }
    // Un compás que sigue ahí conserva su id y los campos que esta web no usa.
    if (viejo) compasesUsados.add(viejo);
    const compas: CompasCmb = { ...(viejo ?? compasVacio(cmb, [])), cells };
    compas.section = leido.seccion;
    // Un final que no se puede escribir en el texto se deja como estaba.
    const finalRaro = viejo?.ending != null && !FINAL.test(String(viejo.ending)) ? viejo.ending : null;
    compas.ending = leido.final ?? finalRaro;
    if ((compas.timeSig?.label ?? null) !== leido.metrica) compas.timeSig = leido.metrica ? compasDeTexto(leido.metrica) : null;
    compas.repeatStart = leido.repIni;
    compas.repeatEnd = leido.repFin;
    bars.push(compas);
  }
  cmb.bars = bars;

  // Los renglones mandan; si coinciden con el reparto automático, se deja automático.
  const porLinea = Math.max(1, cmb.barsPerLine ?? 4);
  if (cmb.lineBreaksExplicit || compases.some((b, i) => b.salto !== (i % porLinea === 0))) {
    cmb.lineBreaksExplicit = true;
    // El primer compás siempre empieza línea: su marca no importa y se deja como estaba.
    for (let i = 1; i < bars.length; i++) bars[i].lineBreakBefore = compases[i].salto;
  }
  return { cmb, errores: [], nuevos };
}
