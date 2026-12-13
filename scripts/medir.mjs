// Mede a prova de conceito no Chrome real do Mac (GPU do M1 via ANGLE/Metal), uma aba por vez.
// Uso: node scripts/medir.mjs [url] > medidas/brutas/<data>.json
// Precisa do playwright-core em ~/.agents/node_modules e do Google Chrome em /Applications.
// DIST aponta para a pasta que o servidor local entrega (padrão dist).
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const require = createRequire((process.env.AGENTS_NODE_MODULES || `${process.env.HOME}/.agents/node_modules`) + '/');
const { chromium } = require('playwright-core');
const URL_ALVO = process.argv[2] || 'http://127.0.0.1:4400/';
const DIST = process.env.DIST || 'dist';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ARGS_GPU = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const COMPRIMIVEL = /(text\/|javascript|json|svg)/;

/** Footprint (top -stats mem) dos processos renderer e GPU do Chrome lançado. */
function memoria(pidRaiz) {
  const linhas = execSync('ps -A -o pid=,ppid=,args=').toString().trim().split('\n');
  const filhos = linhas.map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
    .filter((m) => +m[2] === pidRaiz).map((m) => ({ pid: +m[1], tipo: (m[3].match(/--type=([\w-]+)/) || [, 'navegador'])[1], utilidade: (m[3].match(/--utility-sub-type=([\w.]+)/) || [])[1] }));
  const mb = (pid) => {
    const saida = execSync(`top -l 1 -pid ${pid} -stats pid,mem`).toString().trim().split('\n').pop().trim().split(/\s+/)[1];
    const n = parseFloat(saida), u = saida.replace(/[\d.]/g, '');
    return u.startsWith('G') ? n * 1024 : u.startsWith('K') ? n / 1024 : u.startsWith('B') ? n / 1048576 : n;
  };
  const renderer = filhos.filter((f) => f.tipo === 'renderer').map((f) => mb(f.pid));
  const gpu = filhos.filter((f) => f.tipo === 'gpu-process').map((f) => mb(f.pid));
  return { renderer_mb: Math.round(Math.max(0, ...renderer)), gpu_mb: Math.round(gpu.reduce((a, b) => a + b, 0)), processos: filhos.length };
}

async function rodada(opcoes) {
  const marca = `--hako-medicao=${Date.now()}`;
  const browser = await chromium.launch({ executablePath: CHROME, headless: process.env.SEM_JANELA === '1', args: [...ARGS_GPU, marca, ...(opcoes.semWebgl ? ['--disable-3d-apis'] : [])] });
  try {
    return await medir(browser, marca, opcoes);
  } finally {
    await browser.close();
  }
}

async function medir(browser, marca, { nome, largura, altura, dpr, movel, reduzir = false, rede = null, cpu = 1, fps = true }) {
  const pidRaiz = +execSync('ps -A -o pid=,args=').toString().split('\n').find((l) => l.includes(marca) && !l.includes('--type=')).trim().split(/\s+/)[0];
  const ctx = await browser.newContext({ viewport: { width: largura, height: altura }, deviceScaleFactor: dpr, isMobile: movel, hasTouch: movel, reducedMotion: reduzir ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  if (rede) await cdp.send('Network.emulateNetworkConditions', { offline: false, ...rede });
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const recursos = new Map();
  cdp.on('Network.responseReceived', (e) => recursos.set(e.requestId, { url: e.response.url, tipo: e.response.mimeType }));
  cdp.on('Network.loadingFinished', (e) => { const r = recursos.get(e.requestId); if (r) r.bytes = e.encodedDataLength; });
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('crash', () => erros.push('a aba caiu'));
  page.on('close', () => console.error('aba fechada:', nome));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await page.addInitScript(() => {
    window.__medidas = { lcp: 0 };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__medidas.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  const t0 = Date.now();
  await page.goto(URL_ALVO, { waitUntil: 'load', timeout: 180000 });
  const modo = await page.evaluate(() => document.documentElement.className);
  if (modo.includes('com-gl')) await page.waitForFunction(() => document.documentElement.classList.contains('gl-pronto'), null, { timeout: 150000, polling: 250 });
  await espera(1500);
  const tempos = await page.evaluate(() => ({
    foto_inicial_px: window.__hako?.foto?.lado ?? null,
    fcp_ms: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
    lcp_ms: Math.round(window.__medidas.lcp),
    gl_pronto_ms: (() => { const m = performance.getEntriesByName('hako:gl-pronto')[0]; return m ? Math.round(m.startTime) : null; })(),
    texto_visivel: (() => { const h = document.querySelector('h1'); const r = h.getBoundingClientRect(); return r.height > 0 && getComputedStyle(h).visibility !== 'hidden' && document.querySelectorAll('h3').length; })(),
    links: document.querySelectorAll('main a[href]').length,
    largura_documento: document.documentElement.scrollWidth,
  }));
  const pesoPrimeira = somar(recursos);

  // FPS: parado 3 s e depois a rolagem da página inteira com a roda, ida e volta.
  let quadros = null;
  if (fps && modo.includes('com-gl')) {
    await page.mouse.move(largura * 0.6, altura * 0.5);
    await page.evaluate(() => { window.__hako.quadros.length = 0; });
    await espera(3000);
    const parado = await page.evaluate(() => window.__hako.quadros.slice(5));
    const total = await page.evaluate(() => {
      window.__hako.quadros.length = 0;
      const m = window.__medidas;
      m.picos = [];
      m.longos = [];
      if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
        m.observador = new PerformanceObserver((lista) => {
          for (const e of lista.getEntries()) m.longos.push({
            inicio_ms: Math.round(e.startTime), duracao_ms: Math.round(e.duration),
            bloqueio_ms: Math.round(e.blockingDuration), scripts_ms: Math.round(e.scripts.reduce((s, a) => s + a.duration, 0)),
          });
        });
        m.observador.observe({ type: 'long-animation-frame' });
      }
      // O laço da cena já registrou o intervalo deste quadro. A posição e a
      // resolução permitem cruzá-lo com as marcas de troca da foto e o perfil.
      function observar(agora) {
        const { quadros, foto, lenis } = window.__hako;
        const ms = quadros.at(-1);
        if (ms > 45) m.picos.push({
          fim_ms: Math.round(agora), intervalo_ms: +ms.toFixed(1), y: Math.round(lenis.scroll),
          foto_px: foto?.lado, carregando_px: foto?.carregando,
        });
        m.raf = requestAnimationFrame(observar);
      }
      m.raf = requestAnimationFrame(observar);
      return document.documentElement.scrollHeight - innerHeight;
    });
    for (let y = 0; y < total; y += 120) { await page.mouse.wheel(0, 120); await espera(60); }
    await espera(1500);
    for (let y = total; y > 0; y -= 240) { await page.mouse.wheel(0, -240); await espera(60); }
    await espera(1500);
    const { rolando, picos, quadros_longos_chrome } = await page.evaluate(() => {
      const m = window.__medidas;
      cancelAnimationFrame(m.raf);
      m.observador?.disconnect();
      return { rolando: window.__hako.quadros.slice(), picos: m.picos, quadros_longos_chrome: m.observador ? m.longos : null };
    });
    const info = await page.evaluate(() => ({ escala: window.__hako.escala, adaptativa: window.__hako.adaptativa, molde_trabalhador_ms: Math.round(performance.getEntriesByName('hako:molde-trabalhador')[0]?.duration || 0) || null, molde_desenho_ms: Math.round(window.__hako.molde?.ms || 0) || null, molde_linha_principal_ms: Math.round(performance.getEntriesByName('hako:molde-desenho')[0]?.duration || 0), programas: window.__hako.renderer.info.programs.length, geometrias: window.__hako.renderer.info.memory.geometries, texturas: window.__hako.renderer.info.memory.textures }));
    quadros = { parado: estat(parado), rolando: estat(rolando), picos, quadros_longos_chrome, ...info };
  } else {
    await page.mouse.wheel(0, 3000); await espera(1500);
  }
  await espera(9000); // o alvo da transição é liberado 8 s depois do fim dela
  const foto = await page.evaluate(() => window.__hako?.foto ? ({
    ...window.__hako.foto,
    trocas: performance.getEntriesByType('mark').filter((m) => m.name.startsWith('hako:foto-'))
      .map((m) => ({ lado: Number(m.name.split('-').pop()), fim_ms: Math.round(m.startTime) })),
  }) : null);
  const heap = await cdp.send('Runtime.getHeapUsage');
  const mem = memoria(pidRaiz);
  const pesoTotal = somar(recursos);
  return { nome, largura, altura, dpr, modo, cpu, rede: rede ? 'Slow 4G (562,5 ms, 180 KB/s)' : 'sem limite', duracao_s: (Date.now() - t0) / 1000, ...tempos, peso_primeira_tela: pesoPrimeira, peso_total: pesoTotal, foto, quadros, heap_js_mb: Math.round(heap.usedSize / 1048576), memoria: mem, erros };
}

function somar(recursos) {
  let transferido = 0, bruto = 0, gz = 0, n = 0, app = false; const porTipo = {};
  for (const r of recursos.values()) {
    if (r.bytes == null || r.url.startsWith('data:')) continue;
    // O servidor de prévia pode comprimir. O CDP dá o tráfego com cabeçalhos,
    // o arquivo local dá o tamanho original para a comparação com gzip.
    n++; transferido += r.bytes;
    const caminho = new URL(r.url).pathname;
    const corpo = readFileSync(DIST + (caminho === '/' ? '/index.html' : caminho));
    bruto += corpo.length;
    const comprimido = COMPRIMIVEL.test(r.tipo) ? gzipSync(corpo).length : corpo.length;
    gz += comprimido;
    if (/\/assets\/app-/.test(r.url)) app = true;
    const ext = (r.url.split('?')[0].match(/\.(\w+)$/) || [, 'html'])[1];
    porTipo[ext] = (porTipo[ext] || 0) + comprimido;
  }
  return { pedidos: n, bytes_transferidos: transferido, bytes_sem_compressao: bruto, bytes_com_gzip_do_pages: gz, por_tipo_kb: Object.fromEntries(Object.entries(porTipo).map(([k, v]) => [k, Math.round(v / 1024)])), baixou_3d: app };
}

function estat(ms) {
  if (!ms.length) return null;
  const ord = [...ms].sort((a, b) => a - b), soma = ms.reduce((a, b) => a + b, 0);
  return { quadros: ms.length, fps_medio: +(1000 / (soma / ms.length)).toFixed(1), p95_ms: +ord[Math.floor(ord.length * 0.95)].toFixed(1), pior_ms: +ord[ord.length - 1].toFixed(1), acima_20ms_pct: +((ms.filter((x) => x > 20).length / ms.length) * 100).toFixed(1) };
}

const rodadas = [
  { nome: 'computador 1280', largura: 1280, altura: 800, dpr: 2, movel: false },
  { nome: 'celular 390', largura: 390, altura: 844, dpr: 3, movel: true },
  { nome: 'celular 390, Slow 4G e CPU 4x (só carregamento)', largura: 390, altura: 844, dpr: 3, movel: true, cpu: 4, fps: false, rede: { latency: 562.5, downloadThroughput: 180 * 1024, uploadThroughput: 84 * 1024 } },
  { nome: 'computador 1280, reduzir movimento', largura: 1280, altura: 800, dpr: 2, movel: false, reduzir: true },
  { nome: 'computador 1280, sem WebGL', largura: 1280, altura: 800, dpr: 2, movel: false, semWebgl: true },
];
const resultado = { data: new Date().toISOString(), url: URL_ALVO, chrome: execSync(`"${CHROME}" --version`).toString().trim(), rodadas: [] };
const escolhidas = process.env.RODADAS ? process.env.RODADAS.split(',').map(Number) : rodadas.map((_, i) => i);
for (const r of rodadas.filter((_, i) => escolhidas.includes(i))) { resultado.rodadas.push(await rodada(r)); await espera(2000); }
console.log(JSON.stringify(resultado, null, 1));
