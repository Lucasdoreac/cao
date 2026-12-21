// Gera atlas de detalhe e cartaz. Execute na raiz com node scripts/atlas-marx1.mjs.
// Requer ImageMagick 7 com WebP. A luz ampla, pátina e pequenas avarias vêm da
// prancha de Hako. Os sulcos, acabamentos de metal e fixações são procedurais.
// Todas as medidas estão em coordenadas da prancha frontal de 1024 px.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BLOCOS_C } from '../src/gl/cao.js';
import { criarCartaz } from './cartaz.mjs';

const dados = JSON.parse(readFileSync('public/arte/cao.json'));
// Use os quatro encaixes da cena, com o disco como fundo no mapa.
Object.assign(dados.pieces, BLOCOS_C);
const nomes = Object.keys(dados.pieces).sort((a, b) => dados.z[a] - dados.z[b]);
if (nomes.length !== 64 || dados.size.join() !== '1024,1024') throw Error('Rever o registro da prancha Marx 1');
const escala = 4, n = 1024 * escala;
const opcoes = { env: { ...process.env, MAGICK_THREAD_LIMIT: '2' }, maxBuffer: 3 * n * n + 4096 };
const rgb = execFileSync('magick', [
  'arte/cao-marx1/fonte-cao-marx1.png', '-alpha', 'off', '-filter', 'Lanczos', '-resize', n + 'x' + n,
  '-unsharp', '0x2.25+0.52+0.018', '-depth', '8', 'rgb:-',
], opcoes);
if (rgb.length !== 3 * n * n) throw Error('Dados RGB incompletos');

// Preenchimento par-ímpar por linha, na mesma ordem das faces do CAO.
// A máscara controla a direção da escovação e impede riscos atravessando emendas.
const mapa = new Uint8Array(n * n);
const pixel = x => Math.ceil(x * escala - .5);
for (const [indice, nome] of nomes.entries()) {
  const linhas = Array.from({ length: n }, () => []);
  for (const p of dados.pieces[nome]) {
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const x = p[i], y = p[i + 1], y2 = p[j + 1];
      for (let l = pixel(Math.min(y, y2)); l < pixel(Math.max(y, y2)); l++)
        linhas[l].push(pixel(x + ((l + .5) / escala - y) * (p[j] - x) / (y2 - y)));
    }
  }
  linhas.forEach((xs, y) => {
    xs.sort((a, b) => a - b);
    for (let i = 0; i < xs.length; i += 2) mapa.fill(indice + 1, n * y + xs[i], n * y + xs[i + 1]);
  });
}
if (new Set(mapa).size !== nomes.length + 1) throw Error('Há peça sem superfície visível');

const limitar = x => Math.min(1, Math.max(0, x));
const byte = x => Math.round(Math.min(255, Math.max(0, x)));
const pico = x => Math.exp(-x * x);
function cor(i, r, g, b, a = 1) {
  rgb[i] = byte(rgb[i] * (1 - a) + r * a);
  rgb[i + 1] = byte(rgb[i + 1] * (1 - a) + g * a);
  rgb[i + 2] = byte(rgb[i + 2] * (1 - a) + b * a);
}
function ruido(x, y) {
  let h = Math.imul(x, 0x85ebca6b) ^ Math.imul(y, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296 - .5;
}
function escova(nome) {
  if (/^(D|E)-.*(haste|mandibula|trilho)|^dente/.test(nome)) return Math.PI / 2;
  if (/^martelo/.test(nome)) return nome === 'martelo-cabeca' ? -.76 : .79;
  if (/^foice-cabo/.test(nome)) return -.81;
  return 0;
}
const direcoes = nomes.map((nome, j) => {
  const angulo = escova(nome) + ruido(j, 1) * .026;
  return { c: Math.cos(angulo), s: Math.sin(angulo), circular: /^(C-|O-)/.test(nome) };
});

// Vidro âmbar em anéis concêntricos (lente de Fresnel). O diâmetro útil da lente na prancha
// é 155 × 149 px. arte/cao-marx1/farol-perfil.json (scripts/farol-aneis.py) traz a luz do vidro,
// tirada da foto original e desfocada até sumirem as estrias horizontais (moiré da ampliação de
// 640 para 1024 px), e a ondulação relativa dos anéis, medida na prancha refeita.
const farol = JSON.parse(readFileSync('arte/cao-marx1/farol-perfil.json'));
const luzFarol = farol.luz;
function lente(i, x, y) {
  const u = x - 630.5, v = y - 671.5;
  const raio = Math.hypot(u * farol.elipse, v);
  const k = Math.min(raio / farol.passo, farol.aneis.length - 1.001), j = Math.floor(k), f = k - j;
  const onda = farol.aneis[j] * (1 - f) + farol.aneis[j + 1] * f;
  const gx = Math.min(Math.max((x - luzFarol.x0 - .5) / luzFarol.passo, 0), luzFarol.nx - 1.001);
  const gy = Math.min(Math.max((y - luzFarol.y0 - .5) / luzFarol.passo, 0), luzFarol.ny - 1.001);
  const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
  const peso = limitar((farol.raio_fim - raio) / (farol.raio_fim - farol.raio_vidro));
  for (let c = 0; c < 3; c++) {
    const g = (a, b) => luzFarol.rgb[((iy + b) * luzFarol.nx + ix + a) * 3 + c];
    const luz = g(0, 0) * (1 - fx) * (1 - fy) + g(1, 0) * fx * (1 - fy) + g(0, 1) * (1 - fx) * fy + g(1, 1) * fx * fy;
    rgb[i + c] = byte(rgb[i + c] * (1 - peso) + Math.min(255, luz * (1 + onda)) * peso);
  }
  // Fio de luz na borda do vidro, como antes.
  const brilho = 38 * pico((raio - 73.6) / .37);
  cor(i, rgb[i] + brilho * .65, rgb[i + 1] + brilho, rgb[i + 2] + brilho * (.5 + pico(u / 29)));
}

const idLente = nomes.indexOf(dados.lens) + 1;
for (let p = 0; p < mapa.length; p++) {
  const id = mapa[p], i = p * 3;
  if (!id) continue;
  const x = p % n, y = Math.floor(p / n);
  if (id === idLente) { lente(i, (x + .5) / escala, (y + .5) / escala); continue; }
  const { c, s, circular } = direcoes[id - 1];
  const u = c * x + s * y;
  const v = circular ? Math.hypot(x - escala * (x < n / 2 ? 402 : 630.5), y - escala * (x < n / 2 ? 671 : 671.5)) : c * y - s * x;
  const l = Math.floor(v), f = v - l;
  const linha = (1 - f) * ruido(id, l) + f * ruido(id, l + 1);
  const faixa = u / 38 + ruido(id, l), k = Math.floor(faixa);
  const marca = ruido(k, l) * Math.sin((faixa - k) * Math.PI);
  const a = limitar(rgb[i] / 100);
  const d = (.48 + .52 * a) * (linha * 12 + marca * 12 + ruido(x, y) * 13
    + (marca > .42 ? 17 : marca < -.42 ? -16 : 0));
  cor(i, rgb[i] + d, rgb[i + 1] + d, rgb[i + 2] + d * .91);
}

// Filetes medidos na referência. De um lado da junta o metal recebe
// luz, do outro a borda projeta uma sombra curta sobre a peça vizinha.
function filete(pontos, junta = false) {
  for (let j = 2; j < pontos.length; j += 2) {
    const x = pontos[j - 2], y = pontos[j - 1], dx = pontos[j] - x, dy = pontos[j + 1] - y;
    const tam = Math.hypot(dx, dy);
    for (let l = pixel(Math.min(y, y + dy) - 2); l <= pixel(Math.max(y, y + dy) + 2); l++) {
      for (let k = pixel(Math.min(x, x + dx) - 2); k <= pixel(Math.max(x, x + dx) + 2); k++) {
        const a = (k + .5) / escala - x, b = (l + .5) / escala - y;
        const t = (a * dx + b * dy) / tam;
        if (t < 0 || t >= tam) continue;
        const d = (dx * b - dy * a) / tam, i = (l * n + k) * 3;
        if (Math.abs(d) > 2 || !mapa[l * n + k]) continue;
        const intensidade = .84 + .25 * ruido(k, l);
        if (junta) cor(i, 25, 14, 8, intensidade * pico(d / .59));
        cor(i, 255, 225, 178, intensidade * .76 * pico((d - (junta ? .98 : 0)) / .34));
      }
    }
  }
}
[
  [400, 242, 470, 178.5, 521, 188], [400, 242, 434, 272, 466, 242],
  [495, 238, 558, 303, 633, 370, 657, 392], [375, 392, 416, 349, 424, 353],
  [507, 146, 530, 147, 555, 153, 582, 165, 605, 181, 625, 202, 639, 223],
  [448, 320, 460, 331, 475, 341, 494, 349, 514, 354, 539, 354, 562, 349],
  [482, 780, 514, 721, 546, 781], [239, 692, 239, 758], [766, 694, 766, 756],
  [264, 752, 338, 787], [691, 786, 765, 751],
  [336, 957, 379, 957], [406, 957, 481, 957], [549, 957, 621, 957], [647, 957, 692, 957],
  [380, 814, 406, 814], [463, 814, 486, 814], [541, 814, 564, 814], [621, 814, 646, 814],
  [407, 841, 462, 841], [487, 841, 540, 841], [565, 841, 620, 841],
  [100, 428, 165, 456, 204, 472, 285, 493, 359, 505, 443, 513, 514, 515, 595, 512, 693, 502, 778, 485, 835, 470, 931, 428],
].forEach(p => filete(p));
[
  [520, 354, 518, 387], [605, 307, 638, 323], [477, 253, 496, 237], [616, 257, 647, 253],
  [237, 691, 263, 691], [765, 691, 790, 691],
  [435, 841, 435, 862], [592, 841, 592, 862], [489, 109, 487, 130], [556, 110, 556, 132],
  [443, 438, 441, 458], [590, 439, 593, 460], [356, 505, 349, 539], [695, 503, 700, 539],
].forEach(p => filete(p, true));

// Centros e raios medidos na fonte. A fenda em cruz aparece nas chapas do chapéu.
const fixacoes = [
  [521, 120, 8], [319, 183, 9], [722, 183, 9], [276, 341, 9], [762, 341, 8],
  [171, 411, 9], [214, 405, 9], [822, 408, 8], [865, 411, 9],
  [188, 487, 8.5], [364, 524, 9], [686, 523, 8.5], [850, 487, 8],
  [475, 195, 5], [433, 250, 4.5], [491, 249, 3.5], [524, 283, 6], [592, 350, 5.5], [633, 393, 6],
  [399, 391, 6], [473, 353, 4], [520, 371, 6.5], [580, 177, 5.5], [609, 205, 5], [631, 238, 5.5], [636, 322, 5],
  [252, 552, 7], [778, 552, 7], [251, 621, 7.5], [779, 621, 7.5],
  [402, 607, 6], [444, 620, 6], [357, 623, 6.5], [339, 671, 6.5], [356, 719, 6.5], [401, 734, 7], [444, 720, 6.5],
  [630, 585, 5.5], [693, 613, 5.5], [716, 671, 5.5], [694, 728, 5.5],
  [630, 757, 5.5], [565, 726, 5.5], [544, 670, 5.5], [567, 613, 5.5],
  [496, 768, 4], [531, 768, 4], [253, 758, 7], [285, 772, 6], [325, 794, 7], [285, 822, 7],
  [776, 758, 7], [744, 773, 7], [705, 794, 7], [744, 822, 7], [393, 851, 7], [513, 851, 6], [634, 851, 7],
  [292, 863, 7], [736, 863, 7], [292, 936, 7.5], [736, 936, 7.5], [392, 928, 7], [634, 928, 7],
  [351, 970, 7.5], [392, 970, 7], [465, 970, 7.5], [564, 970, 7.5], [635, 970, 7], [677, 970, 7.5],
];
for (const [cx, cy, r] of fixacoes) {
  const angulo = ruido(cx, cy) * .74;
  for (let y = pixel(cy - r * 1.5); y <= pixel(cy + r * 1.5); y++) {
    for (let x = pixel(cx - r * 1.5); x <= pixel(cx + r * 1.5); x++) {
      const u = ((x + .5) / escala - cx) / r, v = ((y + .5) / escala - cy) / r;
      const d = Math.hypot(u, v), i = 3 * (y * n + x);
      if (d > 1.5) continue;
      cor(i, 24, 10, 6, .71 * pico((Math.hypot(u - .07, v - .18) - .97) / .19));
      if (d > 1.03) continue;
      // Normal de uma calota de metal, borda estampada e encaixe.
      const z = Math.sqrt(Math.max(0, 1 - d * d)), l = -.25 * u - .87 * v + .42 * z;
      const reflexo = pico((l - .88) / .12) * 117 + pico((l + .1) / .09) * 32;
      const patina = 139 + 114 * l - 52 * pico((d - .82) / .08) + 16 * ruido(x, y);
      const a = u * Math.cos(angulo) - v * Math.sin(angulo), b = u * Math.sin(angulo) + v * Math.cos(angulo);
      const fenda = r >= 8 ? Math.max(Math.min(Math.abs(a), Math.abs(b)) - .1, d - .52)
        : Math.max(Math.abs(a), Math.abs(a * .5) + Math.abs(b * .866)) - .31;
      const luz = reflexo + 85 * pico((d - .92) / .04) + 75 * pico(fenda / .044);
      cor(i, patina + luz, patina * .65 + luz, patina * .33 + luz, .95 * limitar((1.03 - d) * 12));
      cor(i, 46, 23, 10, .87 * limitar(-fenda * r * escala));
    }
  }
}

for (const lado of [4096, 2048]) {
  execFileSync('magick', [
    '-size', n + 'x' + n, '-depth', '8', 'rgb:-', '-filter', 'Lanczos', '-resize', lado + 'x' + lado,
    '-define', 'webp:method=5', '-quality', '92', 'public/arte/cao-' + lado + '.webp',
  ], { ...opcoes, input: rgb });
}
criarCartaz(rgb, mapa, nomes, n, fixacoes);
console.log('Marx 1 em 4096 e 2048 px, ' + nomes.length + ' peças e ' + fixacoes.length + ' fixações.');
