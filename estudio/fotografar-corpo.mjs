// Fotografa a calibração de eixos dos ossos do braço no espaço do nó glTF.
// Uso: node estudio/fotografar-corpo.mjs [--calibrar]
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { subirServidor, abrirNavegador } from './navegador.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = resolve(RAIZ, 'estudio/provas');
mkdirSync(SAIDA, { recursive: true });

const calibrar = process.argv.includes('--calibrar');
const CASOS = calibrar
  ? ['upper_armR', 'forearmR'].flatMap((osso) => ['x', 'y', 'z'].map((eixo) => ({ consulta: `calibrar=${osso}&eixo=${eixo}`, arquivo: `cal-${osso}-${eixo}.png` })))
  : ['descanso', 'aceno', 'abertos', 'apontando'].map((pose) => ({ consulta: `pose=${pose}`, arquivo: `corpo-${pose}.png` }));

const servidor = await subirServidor();
const navegador = await abrirNavegador();
const erros = [];

for (const { consulta, arquivo } of CASOS) {
  const contexto = await navegador.newContext({ viewport: { width: 800, height: 1000 } });
  const pagina = await contexto.newPage();
  pagina.on('pageerror', (e) => erros.push(`${arquivo}: ${e.message}`));
  pagina.on('console', (m) => { if (m.type() === 'error') erros.push(`${arquivo} console: ${m.text()}`); });
  await pagina.goto(`${servidor.url}/estudio/corpo.html?${consulta}`, { waitUntil: 'networkidle' });
  await pagina.waitForFunction(() => window.__caoCorpo?.ossos?.size > 0, null, { timeout: 60000 });
  await pagina.waitForTimeout(2000);
  await pagina.screenshot({ path: resolve(SAIDA, arquivo) });
  await contexto.close();
  console.log('OK', arquivo);
}

await navegador.close();
await servidor.fechar();
console.log(erros.length ? `ERROS:\n${erros.join('\n')}` : 'sem erros de console');
