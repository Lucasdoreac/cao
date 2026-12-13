// Requer a prévia local em 4410 e o Chrome no Mac.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const require = createRequire((process.env.AGENTS_NODE_MODULES || process.env.HOME + '/.agents/node_modules') + '/');
const { chromium } = require('playwright-core');
const pasta = process.argv[2] || '.shots/previa';
mkdirSync(pasta, { recursive: true });
const chrome = await chromium.launch({ headless: false, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const url = 'http://localhost:4410/';
try {
  for (const width of [1280,390]) {
    const movel = width === 390;
    const pagina = await chrome.newPage({ viewport:{width,height:movel?844:800}, isMobile:movel, hasTouch:movel, colorScheme:movel?'light':'dark', reducedMotion:'no-preference' });
    const erros = [];
    pagina.on('pageerror', e => erros.push(e.message));
    pagina.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
    await pagina.goto(url);
    await pagina.waitForSelector('html.gl-pronto');
    const salvar = async (nome, espera = 900) => {
      await pagina.waitForTimeout(espera);
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth),width);
      await pagina.screenshot({ path: pasta+'/'+width+'-'+nome+'.png', scale:'css' });
    };
    await salvar('rosto');
    const entrada = await pagina.evaluate(() => {
      const recursos = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
      return { bytes: recursos.reduce((n, r) => n + r.transferSize, 0), video: recursos.some(r => r.name.endsWith('.mp4')) };
    });
    assert(!entrada.video && entrada.bytes > 0 && entrada.bytes < 2000000);
    console.log(width, entrada);
    await pagina.evaluate(() => window.__hako.lenis.scrollTo(document.querySelector('.tela-pecas'), { duration: .8 }));
    await salvar('abertura',1900);
    await pagina.goto(url+'#projetos');
    await pagina.waitForFunction(() => Math.abs(document.querySelector('#projetos').getBoundingClientRect().top) < 3);
    await salvar('escudo');
    const quadros = () => pagina.evaluate(() => window.__hako.renderer.info.render.frame);
    const antes = await quadros();
    await salvar('movimento',500);
    assert(await quadros() > antes);
    assert.deepEqual(erros,[]);
    console.log(width, 'movimento confirmado', antes, await quadros());
    await pagina.close();
  }
  for (const semGL of [false,true]) {
    const pagina = await chrome.newPage({reducedMotion:semGL?'no-preference':'reduce'});
    if (semGL) await pagina.addInitScript(() => {
      const obter = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(tipo,...args) {
        return tipo === 'webgl2' ? null : obter.call(this,tipo,...args);
      };
    });
    await pagina.goto(url);
    await pagina.waitForSelector('.alternativa:not([hidden])');
    console.log(await pagina.locator('.alternativa span').innerText());
    assert.equal(await pagina.locator('.alternativa button').isVisible(),!semGL);
    if (!semGL) {
      await pagina.getByRole('button',{name:/Ativar animação/}).click();
      await pagina.waitForSelector('html.gl-pronto');
    } else {
      await pagina.locator('.alternativa a').click();
      await pagina.waitForFunction(() => document.querySelector('video')?.currentTime > .25);
    }
    await pagina.close();
  }
} finally { await chrome.close(); }
