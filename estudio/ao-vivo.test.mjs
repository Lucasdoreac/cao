import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAoVivo } from './src/ao-vivo.js';

test('aplica com limites, expira e para', () => {
  let t = 0;
  const v = criarAoVivo(() => t);
  assert.equal(v.ler(), null);
  assert.deepEqual(v.enviar({ fonte: 'sintetica', boca: 3, ry: -9 }), { aplicado: { boca: 1, ry: -0.45 } });
  assert.deepEqual(v.ler(), { fonte: 'sintetica', boca: 1, ry: -0.45 });
  t = 0.6; assert.equal(v.ler(), null);
  v.enviar({ fonte: 'webcam', piscada: 1 }); v.parar(); assert.equal(v.ler(), null);
});

test('recusa fonte ausente, controle desconhecido e valor não numérico', () => {
  const v = criarAoVivo(() => 0);
  for (const d of [null, { boca: 1 }, { fonte: 'voz', olharX: 1 }, { fonte: 'voz', boca: '1' }, { fonte: 'voz', rx: NaN }, { fonte: 'voz', constructor: 1 }])
    assert.ok(v.enviar(d).error, JSON.stringify(d));
  assert.equal(v.ler(), null);
});
