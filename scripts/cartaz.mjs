import { execFileSync } from 'node:child_process';
import { CAPAS } from '../src/gl/cao.js';

// O cartaz usa a composição final de todas as peças. Perfurar a imagem
// depois de pintar os olhos apagava os dois quando a placa era desenhada.
export function criarCartaz(rgb, mapa, nomes, n, fixacoes) {
  const pixels = Buffer.alloc(n * n * 4);
  const escala = n / 1024;
  const blocos = nomes.map(nome => CAPAS.test(nome));
  // Os reflexos escuros das fixações não são perfurações no metal.
  for (const [cx, cy, r] of fixacoes) {
    for (let y = Math.floor((cy-r)*escala); y < (cy+r)*escala; y++) {
      for (let x = Math.floor((cx-r)*escala); x < (cx+r)*escala; x++) {
        if (Math.hypot(x/escala-cx, y/escala-cy) < r) pixels[4*(y*n+x)+3] = 255;
      }
    }
  }
  for (let i = 0; i < mapa.length; i++) {
    const x = (i % n + .5) / escala, y = (Math.floor(i / n) + .5) / escala;
    const dx = x - 402, dy = y - 671;
    const raio = Math.hypot(dx, dy);
    const olho = raio < 111 && x > 295 && x < 487 && y < 764;
    if (!mapa[i] && !olho && !pixels[i * 4 + 3]) continue;
    let r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    if (blocos[mapa[i] - 1] && !pixels[i * 4 + 3]) {
      const luz = Math.min(1, r / 180);
      r += 92 * luz;
      g += 89 * luz;
      b += 55 * luz;
    } else if (olho && !blocos[mapa[i] - 1]) {
      // A abertura entre as pontas faz parte da chapa, sem um segundo aro.
      const peso = Math.min(1, (111 - raio) / 12, (x - 295) / 8, (487 - x) / 6, (764 - y) / 7);
      const metal = 34 + dy * .075 + (g - 36) * .12;
      r += (metal + 8 - r) * peso;
      g += (metal - g) * peso;
      b += (metal - 3 - b) * peso;
    }
    pixels[i * 4] = Math.min(255, r);
    pixels[i * 4 + 1] = Math.min(255, g);
    pixels[i * 4 + 2] = Math.min(255, b);
    pixels[i * 4 + 3] = 255;
  }
  execFileSync('magick', ['-size', n + 'x' + n, '-depth', '8', 'rgba:-', '-trim', '+repage',
    '-resize', '640x640', '-quality', '84', 'public/arte/cao-marx1-cartaz.webp'],
  { input: pixels, env: { ...process.env, MAGICK_THREAD_LIMIT: '2' } });
}
