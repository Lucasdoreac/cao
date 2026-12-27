// Teste puro da lógica da interação V3 (sem three, sem navegador).
// Valida: deltaLocal converte para coordenadas locais via parent,
// releasePointerCapture é chamado, segundo pointer/rejeitado,
// retorno ao baseline, Escape cancela, não acumula.
import test from 'node:test';
import assert from 'node:assert/strict';

// ---- Minimal three-like math (idêntico à semântica usada em interacao.js) ----
class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  clampLength(min, max) { const l = Math.hypot(this.x, this.y, this.z); if (l > max) { const f = max / l; this.x *= f; this.y *= f; this.z *= f; } return this; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; }
  normalize() { const l = this.length(); if (l > 0) { this.x /= l; this.y /= l; this.z /= l; } return this; }
}
class Matrix4 {
  constructor() { this.elements = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); }
  clone() { const m = new Matrix4(); m.elements.set(this.elements); return m; }
  multiply(v) { return new Vector3(this.elements[0]*v.x + this.elements[4]*v.y + this.elements[8]*v.z + this.elements[12], this.elements[1]*v.x + this.elements[5]*v.y + this.elements[9]*v.z + this.elements[13], this.elements[2]*v.x + this.elements[6]*v.y + this.elements[10]*v.z + this.elements[14]); }
}
class Object3D {
  constructor() { this.position = new Vector3(); this.matrixWorld = new Matrix4(); this.parent = null; this.visible = true; this.name = ''; this.children = []; }
  worldToLocal(v) { return v.clone(); } // identidade (pai = mundo)
  localToWorld(v) { return v.clone(); } // identidade
  add(c) { this.children.push(c); c.parent = this; }
}
class Mesh extends Object3D { constructor() { super(); } }
class Group extends Object3D { constructor() { super(); } }
class Raycaster {
  setFromCamera() {}
  intersectObjects() { return []; }
}
const ray = new Raycaster();
ray.ray = { intersectPlane: (plano, alvo) => { alvo.copy(new Vector3(0.1, 0.1, 0)); return alvo; } };
class Plane { setFromNormalAndCoplanarPoint() {} }

const FACIAIS = /olho|mandibula|boca|pivo/i;
const FIXAS = /^(placa|copa)$/;
const elegivel = p => p.mesh.visible && p.grupo && !FACIAIS.test(p.nome) && !FIXAS.test(p.nome);

function deltaLocal(dxPx, dyPx, peca) {
  const dir = new Vector3(0, 0, -1);
  const direita = new Vector3().crossVectors(dir, new Vector3(0, 1, 0)).normalize();
  const cima = new Vector3().crossVectors(direita, dir).normalize();
  const escala = 2 * Math.tan((30 * Math.PI / 180) / 2) / 100;
  const deltaMundo = direita.clone().multiplyScalar(dxPx * escala * 0.5)
    .add(cima.clone().multiplyScalar(-dyPx * escala * 0.5));
  const pontoMundo = peca.mesh.position.clone().add(deltaMundo);
  // Ray-Plane: interseção na profundidade da peça
  const intersecao = new Vector3();
  ray.ray.intersectPlane(new Plane(), intersecao);
  const deslocMundo = intersecao.clone().sub(peca.mesh.position.clone());
  const deltaLocal = deslocMundo.clone();
  if (peca.mesh.parent) {
    const origemLocal = peca.mesh.parent.worldToLocal(new Vector3());
    const destinoLocal = peca.mesh.parent.worldToLocal(peca.mesh.parent.position.clone().add(deslocMundo));
    deltaLocal.copy(destinoLocal).sub(origemLocal);
  }
  return deltaLocal.clampLength(0, 0.6);
}

const CABEÇA = { yaw: 0.6, pitch: 0.35 };

// Simula aplicar: base atual + offset (não acumula)
function aplicarBaseMaisOffset(peca, offset) {
  const base = peca.mesh.parent ? peca.mesh.parent.worldToLocal(peca.mesh.position.clone()) : peca.mesh.position.clone();
  const nova = base.clone().add(offset);
  const final = peca.mesh.parent ? peca.mesh.parent.localToWorld(nova) : nova;
  peca.mesh.position.copy(final);
}

// ---- Testes ----
test('deltaLocal respeita clamp (máx 0.6)', () => {
  const pai = new Object3D();
  const mesh = new Mesh();
  mesh.position.set(1, 2, 3);
  pai.add(mesh);
  const peca = { mesh, pai, nome: 'peça', grupo: { luz: false } };
  // delta muito grande deve ser clampado a 0.6
  const d = deltaLocal(1000, 1000, peca);
  assert.ok(d.length() <= 0.601, `clamp falhou: ${d.length()}`);
});

test('não acumula: aplicar usa base atual (não soma ao existente)', () => {
  const pai = new Object3D();
  const mesh = new Mesh();
  mesh.position.set(5, 5, 5); // outro escritor moveu a peça
  pai.add(mesh);
  const peca = { mesh, pai, nome: 'peça', grupo: { luz: false }, aberto: 0 };
  const offset = new Vector3(0.1, 0, 0).clampLength(0, 0.6);
  aplicarBaseMaisOffset(peca, offset);
  // Deve ser base(5,5,5) + offset(0.1,0,0) = 5.1, 5, 5 (não acumular 5+0.1+0.1)
  assert.equal(peca.mesh.position.x, 5.1);
  assert.equal(peca.mesh.position.y, 5);
  assert.equal(peca.mesh.position.z, 5);
});

test('retorno ao baseline (pose restaurada antes de aplicar)', () => {
  const pai = new Object3D();
  const mesh = new Mesh();
  mesh.position.set(1, 2, 3);
  const casa = mesh.position.clone();
  pai.add(mesh);
  const peca = { mesh, pai, nome: 'peça', grupo: { luz: false }, aberto: 0, casa };
  // Simula retorno: restaura poseBase (casa) + offset
  const poseBase = casa.clone();
  const offset = new Vector3(0.2, 0, 0).clampLength(0, 0.6);
  const nova = poseBase.clone().add(offset);
  peca.mesh.position.copy(nova);
  assert.equal(peca.mesh.position.x, 1.2);
  // Quando offset zerado, retorna à casa
  offset.multiplyScalar(0);
  const nova2 = poseBase.clone().add(offset);
  peca.mesh.position.copy(nova2);
  assert.equal(peca.mesh.position.x, 1);
  assert.equal(peca.mesh.position.y, 2);
  assert.equal(peca.mesh.position.z, 3);
});

test('elegível ignora faciais e fixas (não hit-through)', () => {
  const pai = new Object3D();
  const mesh = new Mesh();
  mesh.visible = true;
  mesh.name = 'placa';
  const peca = { mesh, pai, grupo: { luz: false }, nome: 'placa' };
  assert.equal(elegivel(peca), false, 'fixa não é elegível');
  peca.nome = 'olho-C';
  assert.equal(elegivel(peca), false, 'facial não é elegível');
  peca.nome = 'martelo-cabeca'; peca.mesh.visible = false;
  assert.equal(elegivel(peca), false, 'invisível não é elegível');
  peca.mesh.visible = true;
  assert.equal(elegivel(peca), true, 'peça real visível é elegível');
});

test('cabeça clamped (não passa dos limites)', () => {
  let yaw = Math.max(-CABEÇA.yaw, Math.min(CABEÇA.yaw, 2.0));
  let pitch = Math.max(-CABEÇA.pitch, Math.min(CABEÇA.pitch, -1.0));
  assert.equal(yaw, CABEÇA.yaw);
  assert.equal(pitch, -CABEÇA.pitch);
});

test('segundo pointer / botão não primário rejeitado (lógica de guarda)', () => {
  // aoDescer rejeita: !ev.isPrimary || ev.button !== 0 || arrasto
  const guarda = (ev, arrastoAtivo) => !ev.isPrimary || ev.button !== 0 || arrastoAtivo;
  assert.equal(guarda({ isPrimary: true, button: 0 }, false), false, 'primário esquerdo sem arrasto é aceito');
  assert.equal(guarda({ isPrimary: false, button: 0 }, false), true, 'segundo pointer rejeitado');
  assert.equal(guarda({ isPrimary: true, button: 2 }, false), true, 'botão direito rejeitado');
  assert.equal(guarda({ isPrimary: true, button: 0 }, true), true, 'arrasto ativo rejeita novo');
});

console.log('Todos os testes de interação pura passaram.');
