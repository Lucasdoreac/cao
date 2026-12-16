// Fotografa marca/prancha.html: .shots/prancha-marca.png (1280, densidade 1: favicon em tamanho real)
// e as leituras em 390 e 1280 px pedidas pela skill design-com-referencia.
import { createRequire } from 'node:module';
const { chromium } = createRequire(`${process.env.HOME}/.agents/node_modules/`)('playwright-core');
const url = new URL('./prancha.html', import.meta.url).href;
const nav = await chromium.launch({ headless: true });
try {
  for (const [w, nome] of [[1280, 'prancha-marca'], [390, 'prancha-marca-390']]) {
    const p = await (await nav.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 })).newPage();
    await p.goto(url); await p.evaluate(() => document.fonts.ready);
    const larg = await p.evaluate(() => document.documentElement.scrollWidth);
    await p.screenshot({ path: `.shots/${nome}.png`, fullPage: true });
    console.log(nome, 'largura do documento', larg);
  }
} finally { await nav.close(); }
