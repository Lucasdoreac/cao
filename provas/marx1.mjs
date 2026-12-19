// Confere as malhas reais. A pintura do mapa e os materiais são avaliados no Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Raycaster, Texture, Vector3 } from 'three';
import { abrir, criarCao, geometrias, materiais, CAPAS } from '../src/gl/cao.js';
import { criarEscudo, parteDoChapeu } from '../src/gl/escudo.js';
import { criarVoz } from '../src/gl/voz.js';
import { criarLeitura, criarVisao } from '../src/gl/visao.js';
import { criarFibras } from '../src/gl/fibras.js';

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
const atualizarFibras = criarFibras(cao, {
  X: x => (x - dados.origin[0]) * dados.px, Y: y => (dados.origin[1] - y) * dados.px,
  fundoZ: -.45, topo: -.17,
});
// O atlas das cargas é desenhado num canvas; aqui basta um contexto que não desenha nada.
const tela = { ...contexto, clearRect: vazio, fillText: vazio, measureText: (t) => ({ width: t.length * 12 }) };
globalThis.document = { createElement: () => ({ getContext: () => tela }) };
const escudo = criarEscudo(cao, { molde: {
  X: x => (x - dados.origin[0]) * dados.px, Y: y => (dados.origin[1] - y) * dados.px,
  fundoZ: -.45, topo: -.17, pocos: [],
} });
delete globalThis.document;
const fibras = cao.raiz.getObjectByName('fibras-opticas');
for (let i = 0; i <= 100; i++) {
  abrir(cao, i / 100, i / 30, 1);
  escudo(i / 30, i / 100);
  cao.raiz.updateMatrixWorld(true);
  atualizarFibras(i / 30);
  if (!i) assert(!fibras.visible);
  if (i === 100) assert(fibras.visible);
  for (const m of fibras.children) {
    if (m.isInstancedMesh) {
      if (i === 100) assert.equal(m.count, 16);
      assert(m.instanceMatrix.array.every(Number.isFinite));
    } else assert(m.geometry.attributes.position.array.every(Number.isFinite));
  }
  assert.equal(disco.visible, false);
  for (const bloco of blocos) {
    assert(bloco.visible && bloco.matrixWorld.elements.every(Number.isFinite));
    assert.equal(bloco.material[0], mats.capa);
    assert.equal(bloco.material[1], mats.capaBorda);
  }
}
const chapeu = cao.pecas.filter(p => parteDoChapeu.test(p.nome));
const pontas = () => chapeu.filter(p => p.nome.startsWith('chifre-')).map(p => {
  const v = p.mesh.geometry.attributes.position;
  let topo = 0;
  for (let i = 1; i < v.count; i++) if (v.getY(i) > v.getY(topo)) topo = i;
  p.mesh.updateMatrix();
  return Math.abs(new Vector3().fromBufferAttribute(v, topo).applyMatrix4(p.mesh.matrix).x);
});
const abertas = pontas();
escudo(1.95, 1);
assert(pontas().every((x,i) => x < abertas[i] - .7), "Os chifres devem fechar para dentro");
for (const [i, p] of chapeu.entries()) {
  const curso = p.mesh.position.distanceTo(p.casa);
  // A copa é o corpo do escudo e fica; o emblema, as placas e os chifres saem dela.
  if (p.nome === 'copa') assert(curso < 1e-6, p.nome);
  else assert(curso > .25, p.nome + ' deveria sair do poço');
}
const mecanismo = cao.raiz.getObjectByName('mecanismo-do-chapeu');
assert(mecanismo.visible);
for (const m of mecanismo.children) if (m.isInstancedMesh) assert(m.instanceMatrix.array.every(Number.isFinite), 'pistão inválido');
assert(cao.raiz.getObjectByName('cargas-maliciosas').visible);
abrir(cao, 0, 4, 1);
escudo(4, 0);
assert(!mecanismo.visible);
assert(!cao.raiz.getObjectByName('cargas-maliciosas').visible);
assert(chapeu.every(p => p.mesh.position.distanceTo(p.casa) < 1e-6));
atualizarFibras(4);
assert(!fibras.visible);
console.log('ok: 8 cabos, 64 peças, C e A luminosos, sete rebites do C e chapa sem disco em 101 posições');

let visao;
for (const [criar, nome] of [
  [criarLeitura, 'leitura-documento'], [criarVisao, 'varredura-optica'], [criarVoz, 'voz-da-trilha'],
]) {
  const animar = criar(cao);
  if (nome === 'varredura-optica') visao = animar;
  const sinal = cao.raiz.getObjectByName(nome);
  animar(0, 0);
  assert(!sinal.visible);
  animar(1, 1);
  assert(sinal.visible);
  const estado = () => sinal.isInstancedMesh ? Array.from(sinal.instanceMatrix.array)
    : Object.values(sinal.material.uniforms).map(u => u.value);
  const antes = estado();
  animar(1.25, 1);
  assert(estado().every(Number.isFinite));
  assert.notDeepEqual(estado(), antes);
  animar(2, 0);
  assert(!sinal.visible);
}
console.log('ok: leitura, varredura e voz aparecem, variam no tempo e se apagam');

const telaFarol = cao.raiz.getObjectByName('tela-farol');
const feixeFarol = cao.raiz.getObjectByName('feixe-farol');
assert(telaFarol && feixeFarol, 'tela-farol e feixe-farol ausentes');
for (const [indice, nome] of visao.modos.entries()) {
  visao.definirModo(nome);
  visao(1.5, 1, { focoX: 0.3, focoY: -0.2, feixe: nome === 'lanterna' ? 0.5 : 0, curto: nome === 'curto' ? 1 : 0 });
  assert.equal(cao.raiz.getObjectByName('varredura-optica').material.uniforms.modo.value, indice);
  assert(telaFarol.visible, `${nome}: tela-farol não acendeu`);
  assert.equal(feixeFarol.visible, nome === 'lanterna', `${nome}: feixe-farol em estado incorreto`);
}
visao.definirModo('auto');
visao(2, 0);
assert(!telaFarol.visible && !feixeFarol.visible);
console.log('ok: quatro modos do farol (vigilia, lanterna, varredura, curto) validados');
