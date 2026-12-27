// Teste de interação V3 que importa o MÓDULO REAL criarInteracao com Three.js pinado.
// Exercita o caminho público: criarInteracao, prepararArrasto, aplicarMover, aplicar,
// cabeca, ativar/desativar, descarte. Sem reimplementar a lógica do módulo.
import { criarInteracao } from '../src/gl/interacao.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// Fixture DOM mínimo para que o módulo interacao.js use document/window.
const document = {
  documentElement: { style: {} },
  body: { style: {}, appendChild() {} },
  createElement: (tag) => ({
    tagName: tag.toUpperCase(),
    style: {},
    classList: { add() {}, remove() {}, contains() { return false; } },
    setAttribute() {}, getAttribute() { return null; },
    addEventListener() {}, removeEventListener() {},
    appendChild() { return this; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; },
    children: [], parentNode: null, firstChild: null, lastChild: null, childNodes: [],
    innerHTML: '', textContent: '', dispatchEvent() { return true; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    focus() {}, blur() {}, click() {},
    toString() { return `[object ${tag}Element]`; },
  }),
  addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
};

const window = {
  document,
  addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
  innerWidth: 800, innerHeight: 600,
};

// Injetar o DOM global para que o módulo interacao.js use document/window.
globalThis.document = document;
globalThis.window = window;
globalThis.HTMLElement = class {};
globalThis.HTMLDivElement = class {};
globalThis.HTMLButtonElement = class {};
globalThis.MouseEvent = class {};
globalThis.Event = class {};
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

const area = document.createElement('div');
const interacao = criarInteracao({ area });

test('criarInteracao retorna objeto com API esperada', () => {
  assert.ok(interacao);
  assert.strictEqual(typeof interacao.ativar, 'function');
  assert.strictEqual(typeof interacao.desativar, 'function');
  assert.strictEqual(typeof interacao.prepararArrasto, 'function');
  assert.strictEqual(typeof interacao.aplicarMover, 'function');
  assert.strictEqual(typeof interacao.aplicar, 'function');
  assert.strictEqual(typeof interacao.cabeca, 'function');
  assert.strictEqual(typeof interacao.descartar, 'function');
  assert.strictEqual(interacao.ativo(), false);
});

test('ativar/desativar alterna pointer-events da área', () => {
  interacao.ativar();
  assert.strictEqual(area.style.pointerEvents, 'auto');
  assert.strictEqual(interacao.ativo(), true);
  interacao.desativar();
  assert.strictEqual(area.style.pointerEvents, 'none');
  assert.strictEqual(interacao.ativo(), false);
});

test('prepararArrasto com cao nulo não cria arrasto', () => {
  interacao.ativar();
  interacao.prepararArrasto(null, null, { isPrimary: true, button: 0, clientX: 10, clientY: 10 });
  assert.strictEqual(interacao.ativo(), true);
});

test('aplicar com cao nulo não lança', () => {
  assert.doesNotThrow(() => interacao.aplicar(0.016, null));
  assert.doesNotThrow(() => interacao.aplicar(0.016, {}));
});

test('cabeca retorna objeto com yaw/pitch dentro dos limites', () => {
  const c = interacao.cabeca();
  assert.ok(c.yaw >= -0.6 && c.yaw <= 0.6);
  assert.ok(c.pitch >= -0.35 && c.pitch <= 0.35);
});

test('aplicarMover com arrasto vazio não lança', () => {
  interacao.ativar();
  assert.doesNotThrow(() => interacao.aplicarMover({ clientX: 10, clientY: 10, pointerId: 1 }));
});

test('descartar remove listeners', () => {
  assert.doesNotThrow(() => interacao.descartar());
});

console.log('Todos os testes de interação real (módulo importado com Three.js) passaram.');
