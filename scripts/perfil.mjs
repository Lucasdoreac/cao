// Perfil de desempenho (o mesmo do painel Performance do DevTools) durante a rolagem do medir.mjs.
// Uso: node scripts/perfil.mjs [url] [saida.json]  → grava o trace e imprime os quadros longos:
// tarefas da linha principal acima de 40 ms, com o que gastou o tempo dentro delas, e os
// "long animation frames" do próprio Chrome, com o script responsável.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire((process.env.AGENTS_NODE_MODULES || `${process.env.HOME}/.agents/node_modules`) + '/');
const { chromium } = require('playwright-core');
const URL_ALVO = process.argv[2] || 'http://127.0.0.1:4410/';
const SAIDA = process.argv[3] || '.shots/perfil.json';
const LARGURA = +(process.env.LARGURA || 1280);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const LER = process.env.LER;
if (!LER) {
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const movel = LARGURA < 760;
const ctx = await browser.newContext({ viewport: { width: LARGURA, height: movel ? 844 : 800 }, deviceScaleFactor: movel ? 3 : 2, isMobile: movel, hasTouch: movel });
const page = await ctx.newPage();
await page.addInitScript(() => {
  window.__loaf = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 45) window.__loaf.push(JSON.parse(JSON.stringify(e))); }).observe({ type: 'long-animation-frame', buffered: true });
});
await browser.startTracing(page, { path: SAIDA, screenshots: false, categories: [
  'devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame',
  'v8', 'v8.execute', 'blink.user_timing', 'gpu', 'disabled-by-default-devtools.timeline.stack', 'toplevel',
] });
await page.goto(URL_ALVO, { waitUntil: 'load' });
await page.waitForFunction(() => document.documentElement.classList.contains('gl-pronto'), null, { timeout: 60000 });
await espera(1500);
await page.mouse.move(LARGURA * 0.6, 400);
const inicioRolagem = await page.evaluate(() => performance.now());
const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
for (let y = 0; y < total; y += 120) { await page.mouse.wheel(0, 120); await espera(60); }
await espera(1500);
for (let y = total; y > 0; y -= 240) { await page.mouse.wheel(0, -240); await espera(60); }
await espera(1500);
const loaf = await page.evaluate(() => window.__loaf);
const longos = await page.evaluate(() => window.__hako.quadros.filter((q) => q > 45).map((q) => +q.toFixed(1)));
await browser.stopTracing();
await browser.close();

console.log('rolagem começou em', Math.round(inicioRolagem), 'ms; quadros > 45 ms no laço:', JSON.stringify(longos));
console.log('\n# long animation frames (> 45 ms)');
for (const f of loaf) {
  console.log(`em ${Math.round(f.startTime)} ms: ${Math.round(f.duration)} ms (bloqueio ${Math.round(f.blockingDuration)}, render ${Math.round(f.renderStart - f.startTime)}, layout ${Math.round(f.styleAndLayoutStart - f.startTime)})`);
  for (const s of f.scripts || []) console.log(`   script ${Math.round(s.duration)} ms ${s.invokerType} ${s.invoker} ${s.sourceFunctionName || ''} ${(s.sourceURL || '').split('/').pop()}:${s.sourceCharPosition}`);
}

}

// Trace: tarefas longas da linha principal do renderer e o que havia dentro delas.
const { traceEvents } = JSON.parse(readFileSync(LER || SAIDA, 'utf8'));
const nomeThread = new Map();
for (const e of traceEvents) if (e.ph === 'M' && e.name === 'thread_name') nomeThread.set(`${e.pid}:${e.tid}`, e.args.name);
const principal = [...nomeThread].filter(([, n]) => n === 'CrRendererMain').map(([k]) => k);
const tarefas = traceEvents.filter((e) => e.ph === 'X' && e.dur > 40000 && principal.includes(`${e.pid}:${e.tid}`) && (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask'));
const t0 = traceEvents.reduce((m, e) => (e.ts > 0 && e.ts < m ? e.ts : m), Infinity);
console.log('\n# tarefas > 40 ms na linha principal');
for (const t of tarefas) {
  const dentro = traceEvents.filter((e) => e.ph === 'X' && e.pid === t.pid && e.tid === t.tid && e.ts >= t.ts && e.ts + (e.dur || 0) <= t.ts + t.dur && e !== t && e.dur > 3000);
  const resumo = new Map();
  for (const e of dentro) { const k = e.name + (e.args?.data?.url ? ' ' + e.args.data.url.split('/').pop() : '') + (e.args?.data?.functionName ? ' ' + e.args.data.functionName : ''); resumo.set(k, Math.max(resumo.get(k) || 0, e.dur)); }
  console.log(`+${Math.round((t.ts - t0) / 1000)} ms: ${Math.round(t.dur / 1000)} ms`);
  for (const [k, d] of [...resumo].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`   ${Math.round(d / 1000)} ms ${k}`);
}
// Lado da GPU: eventos longos no processo da GPU.
const gpu = [...nomeThread].filter(([, n]) => /CrGpuMain|VizCompositorThread/.test(n)).map(([k]) => k);
const lentosGpu = traceEvents.filter((e) => e.ph === 'X' && e.dur > 30000 && gpu.includes(`${e.pid}:${e.tid}`));
console.log('\n# eventos > 30 ms na GPU');
const porNome = new Map();
for (const e of lentosGpu) { const v = porNome.get(e.name) || []; v.push(Math.round(e.dur / 1000) + '@' + Math.round((e.ts - t0) / 1000)); porNome.set(e.name, v); }
for (const [k, v] of porNome) console.log(`   ${k}: ${v.slice(0, 10).join(', ')}`);
