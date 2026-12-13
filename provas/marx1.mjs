// Confere as malhas reais. A pintura do mapa e os materiais são avaliados no Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Raycaster, Texture, Vector3 } from 'three';
import { abrir, criarCao, geometrias, materiais, CAPAS } from '../src/gl/cao.js';

const dados = JSON.parse(readFileSync('public/arte/cao.json'));
const vazio = () => {};
const contexto = { beginPath: vazio, moveTo: vazio, lineTo: vazio, closePath: vazio, fill: vazio, stroke: vazio };
globalThis.document = { createElement: () => ({ getContext: () => contexto }) };
const geos = geometrias(dados);
delete globalThis.document;
const mats = materiais(new Texture(), geos.donos, geos.capa);
const cao = criarCao(geos, mats, dados);
assert.equal(cao.pecas.length, 64);
assert.equal(new Set(cao.pecas.map(p => p.id)).size, 64);
const blocos = cao.pecas.filter(p => CAPAS.test(p.nome)).map(p => p.mesh);
assert.equal(blocos.length, 5);
const nariz = cao.raiz.getObjectByName('nariz');
assert(blocos.includes(nariz));
const placa = cao.raiz.getObjectByName('placa');
const disco = cao.raiz.getObjectByName('C-disco');
cao.raiz.updateMatrixWorld(true);

function atinge(malhas, x, y) {
  const origem = new Vector3((x - dados.origin[0]) * dados.px, (dados.origin[1] - y) * dados.px, 10);
  return new Raycaster(origem, new Vector3(0, 0, -1)).intersectObjects(malhas, false).length > 0;
}
assert(!atinge([nariz], 514, 754), 'O centro do A ficou fechado');
assert(atinge([nariz], 514, 740), 'A ponta do A desapareceu');
for (const x of [380, 402, 430, 454, 472]) {
  assert(atinge([placa], x, 671), 'A chapa ficou vazada no meio do C');
  assert(!atinge(blocos, x, 671), 'A abertura do C ficou obstruída');
}
for (const [x,y] of [[402,607],[444,620],[357,623],[339,671],[356,719],[401,734],[444,720]]) {
  assert(atinge(blocos, x, y), 'Furo no rebite em ' + [x, y]);
  assert(!atinge([placa], x, y), 'A placa cobre o circuito em ' + [x, y]);
}
for (let i = 0; i <= 100; i++) {
  abrir(cao, i / 100, i / 30, 1);
  cao.raiz.updateMatrixWorld(true);
  assert.equal(disco.visible, false);
  for (const bloco of blocos) {
    assert(bloco.visible && bloco.matrixWorld.elements.every(Number.isFinite));
    assert.equal(bloco.material[0], mats.capa);
    assert.equal(bloco.material[1], mats.capaBorda);
  }
}
console.log('ok: 64 peças, C e A luminosos, sete rebites do C e chapa sem disco em 101 posições');
