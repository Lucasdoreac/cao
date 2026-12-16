// Fotografa as poses do corpo no estúdio; --calibrar gira os ossos do braço,
// --uniforme=<nome> veste o uniforme gerado por scripts/fbx-uniforme.py.
// Uso: node estudio/fotografar-corpo.mjs [--calibrar] [--uniforme=<nome>]
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { subirServidor, abrirNavegador } from './navegador.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = resolve(RAIZ, 'estudio/provas');
mkdirSync(SAIDA, { recursive: true });

const calibrar = process.argv.includes('--calibrar');
const uniforme = process.argv.find((a) => a.startsWith('--uniforme='))?.slice('--uniforme='.length);
const poses = process.argv.find((a) => a.startsWith('--poses='))?.slice('--poses='.length)?.split(',');
const TODAS = ['descanso', 'aceno', 'abertos', 'apontando'];
const posesPedidas = poses?.length ? TODAS.filter((p) => poses.includes(p)) : TODAS;
const sufixo = uniforme ? `-${uniforme}` : '';
const consultaUniforme = uniforme ? `&uniforme=${uniforme}` : '';
const CASOS = calibrar
  ? ['upper_armR', 'forearmR'].flatMap((osso) => ['x', 'y', 'z'].map((eixo) => ({ consulta: `calibrar=${osso}&eixo=${eixo}`, arquivo: `cal-${osso}-${eixo}.png` })))
  : posesPedidas.map((pose) => ({ consulta: `pose=${pose}`, arquivo: `corpo-${pose}${sufixo}.png` }));

const servidor = await subirServidor();
const navegador = await abrirNavegador();
const erros = [];

for (const { consulta, arquivo } of CASOS) {
  const contexto = await navegador.newContext({ viewport: { width: 800, height: 1000 } });
  const pagina = await contexto.newPage();
  const pronta = pagina.waitForEvent('console', { predicate: (m) => m.text() === 'cao-corpo pronto', timeout: 180000 }).catch(() => null);
  pagina.on('pageerror', (e) => erros.push(`${arquivo}: ${e.message}`));
  pagina.on('console', (m) => { if (m.type() === 'error') erros.push(`${arquivo} console: ${m.text()}`); });
  await pagina.goto(`${servidor.url}/estudio/corpo.html?v=${Date.now()}&rapido=1&${consulta}${consultaUniforme}`, { waitUntil: 'networkidle', timeout: 120000 });
  if (!(await pronta)) erros.push(`${arquivo}: a página não ficou pronta`);
  await pagina.waitForTimeout(2000);
  await pagina.screenshot({ path: resolve(SAIDA, arquivo) });
  await contexto.close();
  console.log('OK', arquivo);
}

await navegador.close();
await servidor.fechar();
console.log(erros.length ? `ERROS:\n${erros.join('\n')}` : 'sem erros de console');
