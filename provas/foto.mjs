// Prova determinística de seleção e descarte, sem rede ou contexto gráfico.
import assert from 'node:assert/strict';
import { Texture, TextureLoader } from 'three';
import { criarFoto } from '../src/gl/foto.js';

const pedidos = [], liberadas = [];
const gpu = { capabilities: { maxTextureSize: 4096 }, initTexture() {} };
let falha = 0;
const ladoDe = url => Number(url.match(/cao-(\d+)\.webp$/)[1]);
TextureLoader.prototype.loadAsync = async url => {
  pedidos.push(ladoDe(url));
  return new Texture({ width: ladoDe(url) });
};
globalThis.fetch = async url => {
  const lado = ladoDe(url);
  pedidos.push(lado);
  return { ok: lado !== falha, blob: async () => lado };
};
globalThis.createImageBitmap = async (width, opcoes) => {
  assert.equal(opcoes.imageOrientation, 'flipY');
  return { width, close: () => liberadas.push(width) };
};
globalThis.innerWidth = 1280;
const foto = await criarFoto(gpu, './', false);
const proximo = () => new Promise(resolve => setImmediate(resolve));
foto.atualizar(100, 0, 0, 0);
assert.deepEqual(pedidos, [1024]);
foto.atualizar(200, 1000, 1, 3200);
await proximo();
assert.equal(foto.estado.lado, 2048);
foto.atualizar(600, 1000, 1, 3200);
await proximo();
assert.equal(foto.estado.lado, 4096);
foto.atualizar(8800, 0, 0, 0);
assert.equal(foto.estado.lado, 2048);
assert.deepEqual(liberadas, [4096]);
assert.deepEqual(pedidos, [1024, 2048, 4096]);

globalThis.innerWidth = 390;
pedidos.length = 0;
const movel = await criarFoto(gpu, './', true);
falha = 2048;
for (let i = 0; i < 4; i++) {
  movel.atualizar(i * 500, 1000, 1, 3200);
  await proximo();
}
assert.deepEqual(pedidos, [512, 1024, 2048]);
assert.deepEqual(movel.estado.falhas, [2048]);
assert.equal(movel.estado.lado, 1024);
console.log('ok: entrada leve, pausa para 4K, descarte e falha de rede sem repetição');
