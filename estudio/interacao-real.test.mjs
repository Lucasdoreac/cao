// Interação V3 com three de verdade: malhas, câmera, pai transformado, abrir() e criarFibras()
// reais, e eventos despachados num EventTarget. Sem navegador e sem GPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BoxGeometry, MeshStandardMaterial, Mesh, PerspectiveCamera, Vector3, Group } from 'three';
import { criarCao, abrir } from '../src/gl/cao.js';
import { criarFibras } from '../src/gl/fibras.js';
import { criarInteracao, CURSO_MAXIMO } from '../src/gl/interacao.js';

const dados = JSON.parse(readFileSync(new URL('../public/arte/cao.json', import.meta.url)));
const material = () => new MeshStandardMaterial();
const mats = Object.fromEntries(['face', 'borda', 'bordaChapeu', 'aro', 'faceLuz', 'bordaLuz', 'lampada', 'capa', 'capaBorda'].map((k) => [k, material()]));
const L = 800, A = 600;

/** CAO mínimo com as peças pedidas: nome -> [x, y, z]. Raiz girada, escalada e dentro de outro grupo. */
function montar(posicoes, { transformar = true } = {}) {
  const geos = Object.entries(posicoes).map(([nome, [x, y, z]], id) => {
    const geo = new BoxGeometry(1, 1, 0.2);
    geo.clearGroups(); geo.addGroup(0, 36, 0); // como a extrusão: grupos dentro dos 2 materiais
    geo.computeBoundingBox();
    return { nome, id: id + 1, geo, centro: new Vector3(x, y, 0), z };
  });
  const cao = criarCao(geos, mats, dados);
  const mundo = new Group();
  if (transformar) {
    mundo.position.set(1, -0.5, -2);
    cao.raiz.rotation.set(0.2, -0.35, 0.1);
    cao.raiz.scale.setScalar(0.6);
  }
  mundo.add(cao.raiz);
  mundo.updateMatrixWorld(true);
  const camera = new PerspectiveCamera(30, L / A, 1, 60);
  camera.position.set(2, 1, 14);
  camera.lookAt(0, 0, 0);
  camera.setViewOffset(L, A, -L * 0.2, 0, L, A); // como no site
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const peca = (nome) => cao.pecas.find((p) => p.nome === nome);
  return { cao, camera, peca };
}

function tela(ponto, camera) {
  const p = ponto.clone().project(camera);
  return { clientX: (p.x + 1) / 2 * L, clientY: (1 - p.y) / 2 * A };
}

function ligar(cena, extra = {}) {
  const area = new EventTarget();
  area.getBoundingClientRect = () => ({ left: 0, top: 0, width: L, height: A });
  const janela = new EventTarget();
  let atual = cena;
  const reacoes = [];
  const interacao = criarInteracao({ area, janela, cena: () => atual, aoArrastar: (v) => reacoes.push(v), ...extra });
  interacao.ativar();
  const mandar = (alvo, type, dado = {}) => {
    const ev = new Event(type, { cancelable: true });
    for (const [k, v] of Object.entries({ isPrimary: true, button: 0, buttons: 1, pointerId: 1, ...dado })) Object.defineProperty(ev, k, { value: v });
    alvo.dispatchEvent(ev);
    return ev;
  };
  const meio = (peca) => { peca.mesh.updateWorldMatrix(true, false); return tela(peca.mesh.getWorldPosition(new Vector3()), cena.camera); };
  const puxar = (peca, dx, dy) => {
    const de = meio(peca);
    const ev = mandar(area, 'pointerdown', de);
    const para = { clientX: de.clientX + dx, clientY: de.clientY + dy };
    mandar(area, 'pointermove', para);
    return { ev, de, para };
  };
  return { interacao, area, janela, mandar, meio, puxar, reacoes, trocarCena: (c) => { atual = c; } };
}

const quadro = (t, cao, dt = 1 / 60, escrever) => { t.interacao.restaurar(cao); escrever?.(); t.interacao.aplicar(dt, cao); };
const perto = (a, b, folga = 1e-6) => assert.ok(a.distanceTo(b) <= folga, `${a.toArray()} difere de ${b.toArray()}`);

test('pega a peça sob o ponteiro e ela fica sob o ponteiro, com pai girado e escalado', () => {
  const c = montar({ 'martelo-cabeca': [-1.5, 1, 0], 'foice-lamina': [1.5, 1, 0] });
  const t = ligar(c);
  const m = c.peca('martelo-cabeca'), casa = m.mesh.position.clone(), outra = c.peca('foice-lamina').mesh.position.clone();
  // Ponto pego: centro da face da frente.
  const frente = () => m.mesh.localToWorld(new Vector3(0, 0, m.mesh.geometry.boundingBox.max.z));
  m.mesh.updateWorldMatrix(true, false);
  const de = tela(frente(), c.camera);
  const ev = t.mandar(t.area, 'pointerdown', de);
  assert.equal(t.interacao.estado().peca, 'martelo-cabeca');
  assert.equal(ev.defaultPrevented, true);
  const para = { clientX: de.clientX + 15, clientY: de.clientY - 10 };
  t.mandar(t.area, 'pointermove', para);
  quadro(t, c.cao);
  const agora = tela(frente(), c.camera);
  assert.ok(Math.abs(agora.clientX - para.clientX) < 0.5 && Math.abs(agora.clientY - para.clientY) < 0.5, JSON.stringify([agora, para]));
  assert.ok(m.mesh.position.distanceTo(casa) > 0.05);
  assert.ok(m.aberto > 0.15);
  perto(c.peca('foice-lamina').mesh.position, outra);
  assert.deepEqual(t.reacoes, [true]);
});

test('o curso tem limite e vários quadros não acumulam', () => {
  const c = montar({ 'martelo-cabeca': [0, 0, 0] });
  const t = ligar(c);
  const m = c.peca('martelo-cabeca'), casa = m.mesh.position.clone();
  t.puxar(m, 4000, 0);
  quadro(t, c.cao);
  const um = m.mesh.position.clone();
  for (let i = 0; i < 30; i++) quadro(t, c.cao);
  perto(m.mesh.position, um);
  assert.ok(Math.abs(um.distanceTo(casa) - CURSO_MAXIMO) < 1e-6);
});

test('o deslocamento acompanha a pose do quadro e o retorno cai na pose atual, não na casa', () => {
  const c = montar({ 'martelo-cabeca': [0, 1, 0] });
  const t = ligar(c);
  const m = c.peca('martelo-cabeca');
  const pose = () => { abrir(c.cao, 0.5, 0); c.cao.raiz.updateMatrixWorld(true); };
  pose();
  const aberta = m.mesh.position.clone(), aberto = m.aberto;
  assert.ok(aberta.distanceTo(m.casa) > 0.5, 'abrir() precisa ter movido a peça');
  t.puxar(m, 40, 30);
  quadro(t, c.cao, 1 / 60, pose);
  assert.ok(m.mesh.position.distanceTo(aberta) > 0.05);
  t.mandar(t.janela, 'pointerup');
  assert.equal(t.interacao.estado().peca, null);
  quadro(t, c.cao, 1 / 60, pose);
  const voltando = m.mesh.position.distanceTo(aberta);
  assert.ok(voltando > 0 && voltando < CURSO_MAXIMO);
  for (let i = 0; i < 120; i++) quadro(t, c.cao, 1 / 30, pose);
  perto(m.mesh.position, aberta);
  assert.equal(m.aberto, aberto);
  assert.deepEqual(t.interacao.estado().voltando, []);
});

test('sem quem reescreva a pose (rig do apresentador) também não acumula, e dt negativo não explode', () => {
  const c = montar({ 'martelo-cabeca': [0, 0, 0] });
  const t = ligar(c);
  const m = c.peca('martelo-cabeca'), casa = m.mesh.position.clone();
  t.puxar(m, 50, 0);
  for (let i = 0; i < 10; i++) quadro(t, c.cao);
  t.mandar(t.janela, 'pointerup');
  const antes = [];
  for (const dt of [-5, 0]) { quadro(t, c.cao, dt); antes.push(m.mesh.position.distanceTo(casa)); }
  assert.ok(antes.every((d) => d <= CURSO_MAXIMO + 1e-9));
  for (let i = 0; i < 120; i++) quadro(t, c.cao, 1 / 30);
  perto(m.mesh.position, casa);
});

test('o rosto e as chapas fixas não saem, e nada atrás deles é pego', () => {
  for (const frente of ['O-lente', 'C-inserto-1', 'dente-1', 'nariz', 'placa']) {
    const c = montar({ 'martelo-cabeca': [0, 0, 0], [frente]: [0, 0, 0] }, { transformar: false });
    const f = c.peca(frente);
    f.mesh.position.set(0, 0, 1);
    c.peca('martelo-cabeca').mesh.position.set(0, 0, 0);
    const t = ligar(c);
    const ev = t.mandar(t.area, 'pointerdown', t.meio(f));
    assert.equal(t.interacao.estado().peca, null, frente);
    assert.equal(ev.defaultPrevented, false);
  }
});

test('malha visível que não é peça tapa; invisível ou brilho transparente não tapa', () => {
  const c = montar({ 'martelo-cabeca': [0, 0, 0] }, { transformar: false });
  const capa = new Mesh(new BoxGeometry(2, 2, 0.1), material());
  capa.position.z = 1;
  c.cao.raiz.add(capa);
  const t = ligar(c);
  const p = t.meio(c.peca('martelo-cabeca'));
  assert.equal(t.interacao.pecaEm(p.clientX, p.clientY), null);
  capa.material.transparent = true; capa.material.depthWrite = false;
  assert.equal(t.interacao.pecaEm(p.clientX, p.clientY), 'martelo-cabeca');
  capa.material.transparent = false; capa.material.depthWrite = true; capa.visible = false;
  assert.equal(t.interacao.pecaEm(p.clientX, p.clientY), 'martelo-cabeca');
});

test('segundo ponteiro, botão direito, controle da página, fora do canvas e modo desligado não pegam', () => {
  const c = montar({ 'martelo-cabeca': [0, 0, 0] });
  const t = ligar(c);
  const p = t.meio(c.peca('martelo-cabeca'));
  t.mandar(t.area, 'pointerdown', { ...p, isPrimary: false });
  t.mandar(t.area, 'pointerdown', { ...p, button: 2 });
  t.mandar(t.area, 'pointerdown', { clientX: -5, clientY: p.clientY });
  assert.equal(t.interacao.estado().peca, null);
  const link = Object.assign(new EventTarget(), { closest: () => ({}) });
  const interacao = criarInteracao({ area: t.area, eventos: link, janela: t.janela, cena: () => c });
  interacao.ativar();
  t.mandar(link, 'pointerdown', p);
  assert.equal(interacao.estado().peca, null);
  interacao.descartar();
  t.interacao.desativar();
  t.mandar(t.area, 'pointerdown', p);
  assert.equal(t.interacao.estado().peca, null);
});

test('toque: só o segurar de uma peça impede a rolagem', () => {
  const c = montar({ 'martelo-cabeca': [0, 0, 0] });
  const t = ligar(c);
  assert.equal(t.mandar(t.area, 'touchmove').defaultPrevented, false);
  t.mandar(t.area, 'pointerdown', t.meio(c.peca('martelo-cabeca')));
  assert.equal(t.mandar(t.area, 'touchstart').defaultPrevented, true);
  assert.equal(t.mandar(t.area, 'touchmove').defaultPrevented, true);
});

for (const [nome, encerrar] of [
  ['Escape', (t) => t.mandar(t.janela, 'keydown', { key: 'Escape' })],
  ['blur da janela', (t) => t.mandar(t.janela, 'blur')],
  ['pointercancel', (t) => t.mandar(t.janela, 'pointercancel')],
  ['lostpointercapture', (t) => t.mandar(t.area, 'lostpointercapture')],
  ['botão solto fora', (t) => t.mandar(t.area, 'pointermove', { buttons: 0, clientX: 1, clientY: 1 })],
  ['desativar o modo', (t) => t.interacao.desativar()],
  ['transição de cena', (t, c) => { t.trocarCena(null); quadro(t, c.cao); }],
]) {
  test(`cancela o arrasto: ${nome}`, () => {
    const c = montar({ 'martelo-cabeca': [0, 0, 0] });
    const t = ligar(c);
    const m = c.peca('martelo-cabeca'), casa = m.mesh.position.clone();
    t.puxar(m, 40, 0);
    quadro(t, c.cao);
    encerrar(t, c);
    assert.equal(t.interacao.estado().peca, null);
    assert.deepEqual(t.reacoes, [true, false]);
    for (let i = 0; i < 150; i++) quadro(t, c.cao, 1 / 30);
    perto(m.mesh.position, casa);
  });
}

test('pegar de novo no meio do retorno continua de onde a peça está', () => {
  const c = montar({ 'martelo-cabeca': [0, 0, 0] });
  const t = ligar(c);
  const m = c.peca('martelo-cabeca');
  t.puxar(m, 60, 0);
  quadro(t, c.cao);
  t.mandar(t.janela, 'pointerup');
  quadro(t, c.cao);
  const meio = m.mesh.position.clone();
  t.mandar(t.area, 'pointerdown', t.meio(m));
  quadro(t, c.cao);
  perto(m.mesh.position, meio);
});

test('a fibra aparece quando a peça é puxada e a ponta acompanha', () => {
  const c = montar({ 'martelo-cabeca': [0, 0, 0] });
  const fibras = criarFibras(c.cao, { X: () => 0, Y: () => 0, fundoZ: -0.4, topo: -0.1 });
  const raiz = c.cao.raiz.getObjectByName('fibras-opticas');
  const t = ligar(c);
  const m = c.peca('martelo-cabeca');
  // Centro do último anel do cabo (o raio e o giro do anel não entram na conta).
  const ponta = () => {
    const p = raiz.children[0].geometry.attributes.position, soma = new Vector3();
    for (let j = 0; j < 8; j++) soma.add(new Vector3().fromBufferAttribute(p, p.count - 9 + j));
    return soma.divideScalar(8);
  };
  quadro(t, c.cao); fibras(0);
  assert.equal(raiz.visible, false);
  const { para } = t.puxar(m, 12, 0);
  quadro(t, c.cao); fibras(0);
  assert.equal(raiz.visible, true);
  const a = ponta(), pa = m.mesh.position.clone();
  t.mandar(t.area, 'pointermove', { clientX: para.clientX + 8, clientY: para.clientY });
  quadro(t, c.cao); fibras(0);
  const passo = m.mesh.position.clone().sub(pa);
  assert.ok(passo.length() > 0.02);
  perto(ponta().sub(a), passo, 1e-5);
});

test('a cabeça acompanha o ponteiro com limite e volta ao sair', () => {
  const c = montar({ 'martelo-cabeca': [0, 0, 0] });
  const t = ligar(c);
  t.mandar(t.area, 'pointermove', { clientX: L, clientY: 0 });
  assert.deepEqual(t.interacao.cabeca(), { yaw: 0.6, pitch: -0.35 });
  t.mandar(t.area, 'pointerleave');
  assert.deepEqual(t.interacao.cabeca(), { yaw: 0, pitch: 0 });
});

test('descartar tira os ouvintes', () => {
  const c = montar({ 'martelo-cabeca': [0, 0, 0] });
  const t = ligar(c);
  t.interacao.descartar();
  t.mandar(t.area, 'pointerdown', t.meio(c.peca('martelo-cabeca')));
  assert.equal(t.interacao.estado().peca, null);
});
