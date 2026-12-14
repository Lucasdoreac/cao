// Roda scripts/fbx-inspecao.html no Chrome sem tela e imprime o relatório do FBX.
// Uso: node scripts/fbx-inspecao.mjs <caminho-do-fbx>
import { subirServidor, abrirNavegador } from '../estudio/navegador.mjs';
import { mkdirSync, copyFileSync, readFileSync } from 'node:fs';

const fbx = process.argv[2];
if (!fbx) { console.error('uso: node scripts/fbx-inspecao.mjs <caminho-do-fbx>'); process.exit(1); }

const pasta = new URL('../scripts/', import.meta.url);
mkdirSync(pasta, { recursive: true });
copyFileSync(fbx, new URL('fbx-modelo.fbx', pasta));

const servidor = await subirServidor();
const navegador = await abrirNavegador();
try {
  const pagina = await (await navegador.newContext({ viewport: { width: 800, height: 600 } })).newPage();
  const erros = [];
  pagina.on('pageerror', (e) => erros.push('pageerror: ' + String(e)));
  pagina.on('console', (m) => erros.push(`console.${m.type()}: ${m.text()}`));
  const resposta = await pagina.goto(`${servidor.url}/scripts/fbx-inspecao.html?fbx=scripts/fbx-modelo.fbx`);
  console.error('página:', resposta.status());
  try {
    await pagina.waitForFunction('window.__pronto === true', null, { timeout: 240000 });
  } catch {
    console.error('timeout esperando __pronto; estado da página:', erros.slice(0, 10));
    const estado = await pagina.evaluate('({ pronto: window.__pronto, resultado: window.__resultado, corpo: document.body ? document.body.innerText.slice(0, 300) : null })').catch((e) => ({ erro: String(e) }));
    console.error('estado:', JSON.stringify(estado).slice(0, 600));
    throw new Error('página não terminou');
  }
  const resultado = await pagina.evaluate('window.__resultado');
  console.log(JSON.stringify(resultado, null, 1));
  if (erros.length) console.error('erros de página:', erros);
} finally {
  await navegador.close();
  await servidor.fechar();
}
