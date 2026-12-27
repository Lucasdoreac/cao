// Revisão estática do farol CRT: sem build e sem navegador. Rodar: node --test estudio/farol-crt-estatico.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const aqui = dirname(fileURLToPath(import.meta.url));
const ler = (p) => readFileSync(resolve(aqui, p), 'utf8');
test('pacote do motor inclui o pictograma exato', () => {
  assert.match(ler('vite.motor.config.js'), /'crt-pictogramas\.json'/);
});
test('pictogramas têm os seis estados', () => {
  const chaves = JSON.parse(ler('../public/arte/crt-pictogramas.json')).contextos.map((c) => c.chave);
  for (const e of ['conversa', 'pensando', 'audio', 'certo', 'erro', 'lendo']) assert.ok(chaves.includes(e), e);
});
test('zMax vem do foco da pálpebra, sem constante', () => {
  const s = ler('src/apresentador.js');
  assert.match(s, /zMax: palpebra\.foco\.position\.z/);
  assert.doesNotMatch(s, /zMax: 0\.048/);
});
test('falha do pictograma cai no farol original', () => {
  assert.match(ler('src/apresentador.js'), /catch \(erro\)[\s\S]*farolSemTela\(/);
});
test('API recusa estado fora da lista', () => {
  assert.match(ler('src/tela-crt.js'), /validarEstado\(chave\)/);
});
