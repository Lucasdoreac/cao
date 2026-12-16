// Servidor (Vite) e Chrome sem tela com renderização por software (SwiftShader), para o
// gravador e as provas. Sem GPU: o mesmo caminho roda no Colab e no GitHub Actions.
// O playwright-core vem do projeto ou de ~/.agents/node_modules (AGENTS_NODE_MODULES).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function playwright() {
  for (const base of [RAIZ + '/', (process.env.AGENTS_NODE_MODULES || `${process.env.HOME}/.agents/node_modules`) + '/']) {
    try { return createRequire(base)('playwright-core'); } catch {}
  }
  throw new Error('playwright-core não encontrado: npm i -D playwright-core && npx playwright install chromium-headless-shell');
}

/** Sobe o Vite do projeto numa porta livre. Devolve { url, fechar }. */
export async function subirServidor() {
  const { createServer } = await import('vite');
  const servidor = await createServer({ root: RAIZ, logLevel: 'error', server: { port: 0, host: '127.0.0.1' }, clearScreen: false });
  await servidor.listen();
  const url = servidor.resolvedUrls.local[0].replace(/\/$/, '');
  return { url, fechar: () => servidor.close() };
}

/** Chrome sem tela. gpu=true usa a GPU do Mac (Metal), só para comparar tempos. */
export async function abrirNavegador({ gpu = false } = {}) {
  const { chromium } = playwright();
  const args = gpu
    ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  return chromium.launch({ headless: true, args });
}

/** Abre o apresentador e espera o primeiro quadro. Devolve { pagina, erros }. */
export async function abrirApresentador(navegador, base, consulta, { largura = 1280, altura = 720, escala = 1 } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: altura }, deviceScaleFactor: escala });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));
  pagina.on('console', (m) => { if (m.type() === 'error') erros.push(`console: ${m.text()}`); });
  await pagina.goto(`${base}/estudio/apresentador.html?${consulta}`, { waitUntil: 'load' });
  await pagina.waitForFunction(() => document.documentElement.dataset.pronto, null, { timeout: 180000 });
  if (await pagina.evaluate(() => document.documentElement.dataset.pronto) === 'erro') erros.push('apresentador não iniciou');
  return { pagina, contexto, erros };
}

/** PNG/JPEG → RGBA cru (via ffmpeg, sem dependência de decodificador em JS). */
export function decodificar(buffer) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], { input: buffer, maxBuffer: 1 << 28 });
  if (r.status) throw new Error(r.stderr.toString());
  return new Uint8Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length);
}
