import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARES } from '../../lib/pares-triadas.ts';
import { PARES_TRIADAS } from './pares-triadas.ts';

test('cada par elegido tiene su escala y su nota en inglés', () => {
  for (const p of PARES) {
    const en = PARES_TRIADAS.en.pares[p.id];
    assert.ok(en?.escala && en.nota, p.id);
  }
  assert.deepEqual(Object.keys(PARES_TRIADAS.en.pares).sort(), PARES.map((p) => p.id).sort());
});
