import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { FORMULA_TRIADA, PARES, encajesPar, letrasTriada, lineaPar, nombreTriada, notasComunes, notasPar, parLibre, type EscalaPar } from './pares-triadas.ts';
import { semitonosGrado } from './teoria.ts';

const pc = (g: string) => ((semitonosGrado(g) % 12) + 12) % 12;

test('cada par: dos tríadas bien formadas y sin notas comunes', () => {
  for (const p of PARES) {
    for (const t of [p.a, p.b]) {
      // Los grados de la tríada respecto al acorde coinciden con su fórmula desde su raíz.
      const esperado = FORMULA_TRIADA[t.tipo].map((g) => (pc(t.grado) + pc(g)) % 12);
      assert.deepEqual(t.notas.map(pc), esperado, `${p.id}: ${t.grado}${t.tipo}`);
    }
    const a = new Set(p.a.notas.map(pc));
    assert.ok(p.b.notas.every((g) => !a.has(pc(g))), `${p.id}: notas comunes`);
  }
});

test('nombres y letras con ortografía de la tríada', () => {
  const alt = PARES.find((p) => p.id === 'alterado')!;
  assert.equal(nombreTriada('C', alt.a), 'Gb');
  assert.deepEqual(letrasTriada('C', alt.b), ['Ab', 'C', 'Eb']);
  const lidio = PARES.find((p) => p.id === 'lidio')!;
  assert.deepEqual(letrasTriada('C', lidio.a), ['D', 'F#', 'A']);
});

test('línea alternada en una posición', () => {
  const p = PARES.find((x) => x.id === 'lidio')!;
  const n = notasPar('C', p);
  assert.equal(new Set(n.map((x) => x.midi % 12)).size, 6);
  const linea = lineaPar(n, { tipo: 'posicion', desde: 7 });
  assert.ok(linea.length >= 12 && linea.length % 3 === 0);
  // Grupos de tres de la misma tríada, alternando A y B.
  for (let k = 0; k < 4; k++) {
    const g = linea.slice(k * 3, k * 3 + 3);
    assert.ok(g.every((x) => x.triada === (k % 2 === 0 ? 'a' : 'b')));
    assert.ok(g[0].midi < g[1].midi && g[1].midi < g[2].midi);
  }
  // Acaba en el primer grupo, de bajada.
  assert.equal(linea.at(-1)!.midi, linea[0].midi);
  const alterna = lineaPar(n, { tipo: 'posicion', desde: 7 }, 'alterna');
  assert.ok(alterna[3].midi > alterna[4].midi);
});

// --- Par libre ---------------------------------------------------------------------

const grupos = parse(readFileSync(new URL('../data/grupos.yaml', import.meta.url), 'utf8')) as { id: string; simbolo: string }[];
const ESCALAS: EscalaPar[] = (parse(readFileSync(new URL('../data/escalas.yaml', import.meta.url), 'utf8')) as { id: string; nombre: string; grupo: string; formula: string[] }[]).map(
  (e) => ({ id: e.id, nombre: e.nombre, simbolo: grupos.find((g) => g.id === e.grupo)!.simbolo, formula: e.formula }),
);
const clave = (x: { raiz: string; escala: { id: string } }) => `${x.raiz} ${x.escala.id}`;

test('par libre: C y D caben en los modos de G mayor y G menor melódica', () => {
  const r = encajesPar('C', '', 'D', '', ESCALAS);
  const claves = r.map(clave);
  for (const k of ['G jonico', 'C lidio', 'A dorico', 'E eolico', 'B frigio', 'D mixolidio', 'F# locrio', 'G menor-melodica', 'C lidio-dominante', 'D mixolidio-b6', 'F# superlocrio', 'E locrio-s2', 'Bb lidio-aumentado'])
    assert.ok(claves.includes(k), k);
  // Sin repetidos aunque el diccionario tenga escalas con la misma fórmula (mixolidio-sus).
  assert.equal(new Set(claves).size, claves.length);
  assert.ok(!claves.includes('D mixolidio-sus'));
  // Grados sobre el acorde, con nombre de tensión, y la nota que completa la escala.
  const lidio = r.find((x) => clave(x) === 'C lidio')!;
  assert.deepEqual(lidio.a.notas, ['1', '3', '5']);
  assert.deepEqual(lidio.b.notas, ['9', '#11', '13']);
  assert.deepEqual(lidio.faltan, ['7']);
  assert.equal(lidio.b.grado, '2');
});

test('par libre: dos aumentadas a un tono son los tonos enteros, sin nota que falte', () => {
  const r = encajesPar('C', '+', 'D', '+', ESCALAS);
  const tonos = r.filter((x) => x.escala.id === 'tonos-enteros');
  assert.ok(tonos.length >= 1);
  assert.ok(tonos.every((x) => x.faltan.length === 0));
});

test('par libre: tríadas con notas comunes no son un par', () => {
  assert.deepEqual(notasComunes('C', '', 'A', 'm'), ['C', 'E']);
  assert.deepEqual(encajesPar('C', '', 'A', 'm', ESCALAS), []);
  assert.deepEqual(notasComunes('C', '', 'D', ''), []);
});

test('par libre: sin encaje, grados cromáticos sobre la raíz de A', () => {
  const { raiz, par } = parLibre('C', '', 'Db', '', undefined);
  assert.equal(raiz, 'C');
  assert.deepEqual(par.b.notas, ['b9', '11', 'b13']);
  assert.equal(par.b.grado, 'b2');
  // Y con encaje, el del acorde elegido.
  const lidio = encajesPar('C', '', 'D', '', ESCALAS).find((x) => clave(x) === 'C lidio')!;
  assert.equal(parLibre('C', '', 'D', '', lidio).par.acorde, 'maj7');
  assert.equal(notasPar(raiz, par).length > 0, true);
});
