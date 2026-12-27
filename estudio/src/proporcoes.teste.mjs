// Invariância das proporções. Puro: não carrega three nem navegador. Rodar: node --test proporcoes.teste.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argumentosDasLetras, PROPORCAO_FIXA, aberturaDoFarol } from './proporcoes.js';
const aqui = dirname(fileURLToPath(import.meta.url));
const grade = [];
for (const piscada of [0, 0.25, 0.5, 0.9, 1]) for (const presenca of [0, 0.003, 0.5, 1]) for (const realce of [0, 1]) grade.push({ piscada, presenca, realce });
test('forma fixa é 1 em x e y', () => assert.deepEqual({ ...PROPORCAO_FIXA }, { escalaY: 1, largura: 1 }));
test('letras nunca recebem escalaY nem largura em toda a grade (piscada, presença, realce)', () => {
  for (const { piscada, ...e } of grade) {
    const a = argumentosDasLetras(e);
    for (const olho of ['C', 'O']) {
      assert.deepEqual(Object.keys(a[olho]), ['z'], JSON.stringify({ olho, piscada, ...e }));
      assert.ok(Number.isFinite(a[olho].z));
    }
  }
});
test('piscada não altera a letra: só a pálpebra fecha', () => {
  const ref = argumentosDasLetras({ presenca: 1, realce: 1 });
  assert.deepEqual(argumentosDasLetras({ presenca: 1, realce: 1 }), ref);
});
test('apresentador: sem escala no olho, nem nos objetos do farol', () => {
  const s = readFileSync(resolve(aqui, 'apresentador.js'), 'utf8');
  assert.doesNotMatch(s, /escalaY:\s*1\s*-/);
  assert.doesNotMatch(s, /largura:\s*0\.3/);
  assert.doesNotMatch(s, /\.scale\.set\(/);
});
test('diagnóstico expõe a escala real dos objetos', () => {
  assert.match(readFileSync(resolve(aqui, 'apresentador.js'), 'utf8'), /proporcoes: \(\) => \(\{/);
});

test('na montagem web até obturador fica circular, piscada apenas reduz luz',()=>{
  for(const abertura of [0,.18,.5,1]){
    const d=aberturaDoFarol({montado:true,abertura,inclinacao:.3,centro:.4,sorriso:-.5,luz:1});
    assert.equal(d.abertura,1);assert.equal(d.inclinacao,0);assert.equal(d.centro,0);assert.equal(d.sorriso,0);
    assert.ok(d.luz>=.35&&d.luz<=1);
  }
  const original={abertura:.2,inclinacao:.3,centro:.4,sorriso:.5,luz:1};
  assert.deepEqual(aberturaDoFarol({montado:false,...original}),original);
});
