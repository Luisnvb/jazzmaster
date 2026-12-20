import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { conEntrada, estiloDeCancion, ESTILOS_BANDA, RANGO_BAJO, secuenciaBanda, swingDe, type OpcionesBanda } from './banda.ts';
import { aplicarTexto } from './cifrado-texto.ts';
import { tiemposCifrado } from './cifrado-vista.ts';
import { cmbNuevo, validarCmb } from './cmb.ts';

const carpeta = new URL('../content/repertorio/', import.meta.url);
const canciones = readdirSync(carpeta)
  .filter((f) => f.endsWith('.cmb.json'))
  .map((f) => ({ f, cmb: validarCmb(JSON.parse(readFileSync(new URL(f, carpeta), 'utf8'))) }));
const cifrado = (texto: string) => aplicarTexto({ ...cmbNuevo(), bars: [] }, texto).cmb!;
const banda = (texto: string, op: Partial<OpcionesBanda> = {}, bpm = 60) => secuenciaBanda(cifrado(texto), bpm, {}, { estilo: 'swing', ...op });

test('todo el repertorio suena en todos los estilos, dentro de su duración', () => {
  for (const { f, cmb } of canciones) {
    for (const { id } of ESTILOS_BANDA) {
      const { eventos, tramos, duracion } = secuenciaBanda(cmb, 120, {}, { estilo: id });
      assert.ok(Math.abs(duracion - tiemposCifrado(cmb, 120).at(-1)!.fin) < 1e-6, f);
      assert.equal(tramos.length, cmb.bars.reduce((n, b) => n + b.cells.length, 0), f);
      for (const parte of ['acordes', 'bajo', 'bateria']) assert.ok(eventos.some((e) => e.parte === parte), `${f} ${id} ${parte}`);
      for (const e of eventos) {
        assert.ok(e.inicio >= 0 && e.inicio < duracion && e.duracion > 0, `${f} ${id}: ${e.inicio} ${e.duracion}`);
        if (e.parte === 'bajo') assert.ok(e.midi >= RANGO_BAJO.min && e.midi <= RANGO_BAJO.max, `${f} ${id}: bajo ${e.midi}`);
      }
    }
  }
});

test('cada acorde del cifrado se oye, en todos los estilos', () => {
  const { eventos } = banda('Cmaj7 Am7 | Dm7 G7 | Em7 A7 Dm7 G7 | C6');
  // A 60, un pulso por segundo: en cada tramo entra (o se adelanta media parte) algún acorde.
  for (const [a, b] of [[0, 2], [2, 4], [4, 6], [6, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 16]]) {
    assert.ok(eventos.some((e) => e.parte === 'acordes' && e.inicio >= a - 0.5 && e.inicio < b), `${a}–${b}`);
  }
});

test('walking: una nota por pulso y la raíz en cada cambio', () => {
  for (let semilla = 1; semilla < 20; semilla++) {
    const notas = banda('Cm7 | F7 | Bbmaj7 | C/E', { semilla }).eventos.filter((e) => e.parte === 'bajo' && Number.isInteger(e.inicio));
    assert.deepEqual(notas.map((e) => e.inicio), Array.from({ length: 16 }, (_, i) => i));
    assert.deepEqual([0, 4, 8, 12].map((i) => notas[i].midi % 12), [0, 5, 10, 4]);
    for (let i = 1; i < notas.length; i++) {
      assert.notEqual(notas[i].midi, notas[i - 1].midi, `nota repetida en ${i} (semilla ${semilla})`);
      assert.ok(Math.abs(notas[i].midi - notas[i - 1].midi) <= 12, `salto en ${i} (semilla ${semilla})`);
    }
  }
});

test('bajo a dos y bossa: raíz y 5; la bossa adelanta el acorde que viene', () => {
  const bajo = (op: Partial<OpcionesBanda>) =>
    banda('Dm7 | G7', op).eventos.filter((e) => e.parte === 'bajo').map((e) => [e.inicio, e.midi % 12]);
  assert.deepEqual(bajo({ bajo: 'dos' }), [[0, 2], [2, 9], [4, 7], [6, 2]]);
  assert.deepEqual(bajo({ estilo: 'bossa' }).slice(0, 5), [[0, 2], [1.5, 9], [2, 9], [3.5, 7], [4, 7]]);
});

test('swing: las corcheas se retrasan según el estilo, el tempo o lo elegido', () => {
  assert.equal(swingDe('bossa', 120), 0.5);
  assert.ok(swingDe('swing', 100) > swingDe('swing', 240));
  const contratiempos = (op: Partial<OpcionesBanda>) =>
    new Set(banda('C', op).eventos.filter((e) => e.percusion === 'ride' && e.inicio % 1 > 0.01).map((e) => Math.round((e.inicio % 1) * 100)));
  assert.deepEqual([...contratiempos({})], [67]);
  assert.deepEqual([...contratiempos({ swing: 0.5 })], [50]);
});

test('NC: sin acordes ni bajo, la batería sigue', () => {
  const { eventos } = banda('C6 | NC');
  assert.ok(!eventos.some((e) => e.inicio >= 4 && e.parte === 'bajo'));
  assert.ok(!eventos.some((e) => e.inicio >= 4 && e.parte === 'acordes'));
  assert.ok(eventos.some((e) => e.inicio >= 4 && e.parte === 'bateria'));
});

test('vals: pedal del charles en el 2', () => {
  const { eventos, duracion } = banda('3/4 C6 | F6');
  assert.equal(duracion, 6);
  assert.deepEqual(eventos.filter((e) => e.percusion === 'charles').map((e) => e.inicio), [1, 4]);
});

test('empezar en un compás y compás de entrada', () => {
  const entera = banda('C6 | F7 | G7');
  const desde = banda('C6 | F7 | G7', { desde: 1 });
  assert.equal(desde.duracion, 8);
  assert.deepEqual(desde.tramos.map((t) => [t.compas, t.inicio]), [[1, 0], [2, 4]]);
  const bajo = (r: typeof entera, t: number) => r.eventos.filter((e) => e.parte === 'bajo' && e.inicio >= t).map((e) => e.midi);
  assert.deepEqual(bajo(desde, 0), bajo(entera, 4));
  const r = conEntrada(desde, 4, 60);
  assert.equal(r.duracion, 12);
  assert.equal(r.tramos[0].inicio, 4);
  assert.deepEqual(r.eventos.filter((e) => e.clic).map((e) => e.inicio), [0, 1, 2, 3]);
});

test('con un instrumento sostenido los acordes se ligan; la semilla cambia la vuelta', () => {
  const pad = banda('C6 | C6', { sostenido: true }).eventos.filter((e) => e.parte === 'acordes');
  assert.ok(pad.every((e) => e.inicio === 0 && e.duracion > 7.9));
  assert.deepEqual(banda('C6 | F7', { semilla: 3 }), banda('C6 | F7', { semilla: 3 }));
  assert.notDeepEqual(banda('C6 | F7', { semilla: 3 }).eventos, banda('C6 | F7', { semilla: 4 }).eventos);
});

test('estilo de una canción', () => {
  assert.equal(estiloDeCancion('Bossa Nova'), 'bossa');
  assert.equal(estiloDeCancion('Ballad'), 'balada');
  assert.equal(estiloDeCancion('Even 8ths'), 'recto');
  assert.equal(estiloDeCancion('Rock Pop'), 'pop');
  assert.equal(estiloDeCancion('Waltz'), 'swing');
  assert.equal(estiloDeCancion(null), 'swing');
});
