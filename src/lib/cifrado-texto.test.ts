import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { leerCifrado } from './cifrado-acorde.ts';
import { aplicarTexto, cambiarCelda, celdaDeCifrado, textoDeCelda, textoDeCmb } from './cifrado-texto.ts';
import { clonar, cmbNuevo, formaDeCelda, lineas, simboloCelda, validarCmb, type Cmb } from './cmb.ts';
import { catalogoFormas } from './formas.ts';

const carpeta = new URL('../content/repertorio/', import.meta.url);
const leer = (f: string) => validarCmb(JSON.parse(readFileSync(new URL(f, carpeta), 'utf8')));
const vacio = (): Cmb => ({ ...cmbNuevo(), bars: [] });
const aplicar = (cmb: Cmb, texto: string) => {
  const r = aplicarTexto(cmb, texto);
  assert.deepEqual(r.errores, []);
  return { ...r, cmb: r.cmb! };
};
const errores = (texto: string) => aplicarTexto(vacio(), texto).errores.join(' ');
const simbolos = (texto: string) => aplicar(vacio(), texto).cmb.bars.map((b) => b.cells.map((c) => textoDeCelda(c)).join(' '));

test('todo el repertorio va a texto y vuelve sin cambiar nada', () => {
  for (const f of readdirSync(carpeta).filter((f) => f.endsWith('.cmb.json'))) {
    const cmb = leer(f);
    const r = aplicar(cmb, textoDeCmb(cmb));
    assert.equal(r.nuevos, 0, f);
    assert.deepEqual(r.cmb, cmb, f);
  }
});

test('todas las formas del catálogo tienen un nombre que se puede escribir', () => {
  for (const tipo of ['Major', 'Minor', 'Dominant', 'Half-Diminished', 'Diminished', 'Sus']) {
    for (const f of catalogoFormas(tipo)) {
      const s = simboloCelda({ id: 1, root: 'C', type: tipo }, f.grados.map((g) => g ?? ''));
      assert.ok(leerCifrado(s), s);
    }
  }
});

test('secciones, repeticiones, finales, compás y líneas', () => {
  const { cmb } = aplicar(vacio(), '[A] 4/4 Cm7 | F7 | Bbmaj7 | Ebmaj7\n[Puente] |: Am7 D7 | 1. Gmaj7 :| 2. 3/4 Gm6');
  assert.deepEqual(lineas(cmb).map((l) => l.length), [4, 3]);
  assert.deepEqual(cmb.bars.map((b) => b.section), ['A', null, null, null, 'Puente', null, null]);
  assert.deepEqual(cmb.bars.map((b) => b.ending), [null, null, null, null, null, 1, 2]);
  assert.equal(cmb.bars[4].repeatStart, true);
  assert.equal(cmb.bars[5].repeatEnd, true);
  assert.equal(cmb.bars[6].timeSig?.label, '3/4');
  assert.equal(textoDeCmb(cmb), '[A] 4/4 Cm7 | F7 | Bbmaj7 | Ebmaj7\n|: [Puente] Am7 D7 | 1. Gmaj7 :| 2. 3/4 Gm6');
  assert.deepEqual(aplicar(cmb, textoDeCmb(cmb)).cmb, cmb);
});

test('maneras de escribir: barras de más, sección sola, % y grafías', () => {
  assert.deepEqual(simbolos('| Dm7 G7 | % | Cmaj7 ||'), ['Dm7 G7', 'Dm7 G7', 'Cmaj7']);
  assert.deepEqual(simbolos('C-7 | FΔ7 | Bm7b5 | NC'), ['Cm7', 'Fmaj7', 'Bø7', 'NC']);
  const { cmb } = aplicar(vacio(), '[A]\n\n| Dm7 | G7 |\n[B] | C6 |');
  assert.deepEqual(cmb.bars.map((b) => b.section), ['A', null, 'B']);
  assert.deepEqual(lineas(cmb).map((l) => l.length), [2, 1]);
  assert.ok(aplicar(vacio(), '|: C6 :|: F6 :|').cmb.bars.every((b) => b.repeatStart && b.repeatEnd));
});

test('errores con su compás', () => {
  assert.match(errores(''), /al menos un acorde/);
  assert.match(errores('C | Hm7'), /Compás 2: no entiendo «Hm7»/);
  assert.match(errores('%'), /anterior/);
  assert.match(errores('C | F %'), /va solo/);
  assert.match(errores('C | % F'), /va solo/);
  assert.match(errores('C | [A]'), /Compás 2: faltan los acordes/);
  assert.match(errores('[A C | F'), /corchete/);
  assert.match(errores(':| C'), /no cierra/);
  assert.match(errores('0/4 C'), /compás válido/);
});

test('cambiar un acorde no toca los demás', () => {
  const cmb = leer('autumn-leaves.cmb.json');
  const original = clonar(cmb);
  const r = aplicar(cmb, textoDeCmb(cmb).replace('F7', 'B7alt'));
  assert.deepEqual(cmb, original, 'el original no se modifica');
  assert.equal(r.nuevos, 1);
  assert.equal(textoDeCelda(r.cmb.bars[1].cells[0]), 'B7alt');
  r.cmb.bars.forEach((b, i) => {
    if (i !== 1) assert.deepEqual(b, cmb.bars[i]);
  });
});

test('insertar y quitar compases conserva las formas a mano', () => {
  const base = aplicar(vacio(), 'Dm7 | G7 | Cmaj7 | Dm7').cmb;
  base.bars[3].cells[0].editFrets = [null, 5, 7, 5, 6, null];
  const mas = aplicar(base, 'Dm7 | Em7 A7 | G7 | Cmaj7 | Dm7').cmb;
  assert.deepEqual(mas.bars[4].cells[0], base.bars[3].cells[0]);
  const ids = mas.bars.flatMap((b) => [b.id, ...b.cells.map((c) => c.id)]);
  assert.equal(new Set(ids).size, ids.length, 'ids distintos');
  assert.deepEqual(aplicar(base, 'G7 | Cmaj7 | Dm7').cmb.bars[2].cells[0], base.bars[3].cells[0]);
});

test('un acorde repetido usa la misma forma', () => {
  const { cmb, nuevos } = aplicar(vacio(), 'Dm7 | G7 | Cmaj7 | Dm7');
  assert.equal(nuevos, 3);
  assert.deepEqual(cmb.bars[3].cells[0].vf, cmb.bars[0].cells[0].vf);
});

test('cualquier acorde habitual recibe una forma y se lee como se escribió', () => {
  const calidades =
    ' m 7 maj7 m7 6 m6 6/9 m6/9 9 maj9 m9 11 m11 13 maj13 m13 7b9 7#9 7b5 7#5 7#11 9#11 13#11 7b9#11 7#9b13 7b9b13 13b9 7alt m7b5 ø7 ø11 °7 dim + +7 maj7#5 maj7#11 sus4 sus2 7sus4 9sus4 13sus4 7sus4b9 add9 m(add9) m(maj7) 5 m7#5'.split(' ');
  for (const raiz of ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']) {
    for (const calidad of calidades) {
      for (const bajo of ['', '/G', '/Bb', '/E']) {
        const s = raiz + calidad + bajo;
        const celda = celdaDeCifrado(vacio(), s)!;
        assert.ok(formaDeCelda(celda), `${s}: sin forma`);
        const leido = leerCifrado(textoDeCelda(celda));
        const pedido = leerCifrado(s)!;
        assert.ok(leido, `${s} → ${textoDeCelda(celda)}`);
        assert.deepEqual([...leido.notas].sort(), [...pedido.notas].sort(), `${s} → ${textoDeCelda(celda)}`);
        if (bajo && pedido.bajo !== raiz) assert.equal(leido.bajo, pedido.bajo, `${s} → ${textoDeCelda(celda)}`);
      }
    }
  }
});

test('la forma inicial trae las notas propias del acorde', () => {
  const grados = (s: string) => formaDeCelda(celdaDeCifrado(vacio(), s)!)!.grados;
  for (const raiz of ['C', 'E', 'F#', 'A', 'Bb']) {
    assert.ok(grados(`${raiz}m7b5`).includes('b5'), raiz);
    assert.ok(grados(`${raiz}°7`).includes('b5'), raiz);
    assert.ok(grados(`${raiz}maj7`).includes('3'), raiz);
  }
});

test('escribir un acorde en una celda', () => {
  const cmb = vacio();
  const dm7 = celdaDeCifrado(cmb, 'Dm7')!;
  const em7 = cambiarCelda(cmb, dm7, 'Em7')!;
  assert.deepEqual(em7.vf, dm7.vf, 'misma calidad: misma forma');
  assert.equal(textoDeCelda(em7), 'Em7');
  assert.equal(textoDeCelda(cambiarCelda(cmb, dm7, 'G7b9')!), 'G7b9');
  assert.equal(cambiarCelda(cmb, dm7, 'Dm7'), dm7);
  assert.equal(cambiarCelda(cmb, dm7, 'hola'), null);
  // Trastes a mano: al cambiar la raíz se mueven con ella.
  const fm7 = cambiarCelda(cmb, { ...dm7, editFrets: [null, 5, 7, 5, 6, null] }, 'Fm7')!;
  assert.equal(fm7.editFrets, undefined);
  assert.deepEqual(formaDeCelda(fm7)!.trastes, ['x', 8, 10, 8, 9, 'x']);
});
