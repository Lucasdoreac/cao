// Gera o WAV de teste de um roteiro: um murmúrio vocal sintético (vogais com formantes) que
// segue o envelope de teste das falas. Serve para provar o caminho do áudio até a voz de verdade
// (etapa 3, TTS no Colab). Uso: node estudio/gerar-audio-teste.mjs estudio/roteiros/demo.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { normalizar, envelopeDeTeste, nivelEm, ruido } from './src/roteiro.js';

const arquivo = process.argv[2] || 'estudio/roteiros/demo.json';
const bruto = JSON.parse(readFileSync(arquivo, 'utf8'));
const r = normalizar(bruto);
if (!r.audio) { console.error('o roteiro não tem "audio"'); process.exit(1); }
const saida = resolve(dirname(arquivo), r.audio);
const env = envelopeDeTeste(r.fala, r.duracao);
const TAXA = 22050, n = Math.round(r.duracao * TAXA);
const pcm = new Int16Array(n);
// Vogais (F1, F2) trocadas a cada sílaba aproximada.
const VOGAIS = [[730, 1090], [530, 1840], [570, 840], [300, 2200], [440, 1020]];
let fase = 0;
for (let i = 0; i < n; i++) {
  const t = i / TAXA, a = nivelEm(env, t);
  const silaba = Math.floor(t * 6.5), [f1, f2] = VOGAIS[Math.floor(ruido(silaba) * VOGAIS.length)];
  const f0 = 108 + 14 * Math.sin(t * 2.1) + 6 * ruido(silaba + 0.3);
  fase += 2 * Math.PI * f0 / TAXA;
  let s = 0;
  for (let h = 1; h <= 28; h++) {
    const f = h * f0;
    const peso = Math.exp(-(((f - f1) / 130) ** 2)) + 0.6 * Math.exp(-(((f - f2) / 180) ** 2)) + 0.08 / h;
    s += peso * Math.sin(h * fase);
  }
  pcm[i] = Math.max(-32767, Math.min(32767, Math.round(s * a * 5200)));
}
const cab = Buffer.alloc(44);
cab.write('RIFF', 0); cab.writeUInt32LE(36 + n * 2, 4); cab.write('WAVE', 8); cab.write('fmt ', 12);
cab.writeUInt32LE(16, 16); cab.writeUInt16LE(1, 20); cab.writeUInt16LE(1, 22); cab.writeUInt32LE(TAXA, 24);
cab.writeUInt32LE(TAXA * 2, 28); cab.writeUInt16LE(2, 32); cab.writeUInt16LE(16, 34); cab.write('data', 36); cab.writeUInt32LE(n * 2, 40);
mkdirSync(dirname(saida), { recursive: true });
writeFileSync(saida, Buffer.concat([cab, Buffer.from(pcm.buffer)]));
console.log(`ok: ${saida} (${r.duracao} s, ${TAXA} Hz)`);
