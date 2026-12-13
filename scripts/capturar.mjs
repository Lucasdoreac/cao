// Capturas do modo 3D no Chrome real do Mac (GPU do M1), uma aba por vez.
// Uso: node scripts/capturar.mjs [url] [pasta]  → PNGs em <pasta>/<largura>-<posição>.png
// De perto: PERTO=1 recorta a região do CAO (metade direita no computador, metade de cima no celular)
// e salva também <largura>-<posição>-perto.png. LARGURAS=1280 ou 390 limita as telas.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire((process.env.AGENTS_NODE_MODULES || `${process.env.HOME}/.agents/node_modules`) + '/');
const { chromium } = require('playwright-core');
const URL_ALVO = process.argv[2] || 'http://127.0.0.1:4400/';
const PASTA = process.argv[3] || '.shots/gl';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(PASTA, { recursive: true });

const telas = [
  { largura: 1280, altura: 800, dpr: 2, movel: false },
  { largura: 390, altura: 844, dpr: 3, movel: true },
];
const posicoes = (process.env.POSICOES || '0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6').split(',').map(Number); // em alturas de tela

const larguras = process.env.LARGURAS ? process.env.LARGURAS.split(',').map(Number) : null;
const perto = (t) => (t.movel ? { x: 0, y: 40, width: t.largura, height: t.altura * 0.5 } : { x: t.largura * 0.5, y: 60, width: t.largura * 0.45, height: t.altura - 120 });
for (const t of telas.filter((t) => !larguras || larguras.includes(t.largura))) {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: t.largura, height: t.altura }, deviceScaleFactor: t.dpr, isMobile: t.movel, hasTouch: t.movel });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') erros.push(m.text()); });
  await page.goto(URL_ALVO, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.classList.contains('gl-pronto'), null, { timeout: 60000 }).catch(() => erros.push('gl-pronto não chegou'));
  await espera(1500);
  for (const p of posicoes) {
    await page.evaluate((y) => { window.__hako?.encaixe?.stop(); const l = window.__hako?.lenis; const alvo = y * innerHeight; if (l) l.scrollTo(alvo, { immediate: true, force: true }); else scrollTo(0, alvo); }, p);
    await espera(1200);
    await page.screenshot({ path: `${PASTA}/${t.largura}-${String(p).replace('.', '_')}.png` });
    if (process.env.PERTO) await page.screenshot({ path: `${PASTA}/${t.largura}-${String(p).replace('.', '_')}-perto.png`, clip: perto(t) });
  }
  console.log(t.largura, 'erros:', JSON.stringify(erros), 'altura:', await page.evaluate(() => document.documentElement.scrollHeight / innerHeight));
  await browser.close();
}
