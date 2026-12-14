// Roda scripts/fbx-render.html e salva um quadro PNG do FBX.
// Uso: node scripts/fbx-render.mjs <caminho-do-fbx> [saida.png]
import { subirServidor, abrirNavegador } from '../estudio/navegador.mjs';
import { copyFileSync, mkdirSync } from 'node:fs';

const fbx = process.argv[2];
const saida = process.argv[3] || new URL('../.shots/fbx-render.png', import.meta.url).pathname;
if (!fbx) { console.error('uso: node scripts/fbx-render.mjs <fbx> [saida.png]'); process.exit(1); }

mkdirSync(new URL('../scripts/', import.meta.url), { recursive: true });
copyFileSync(fbx, new URL('fbx-modelo.fbx', import.meta.url));

const servidor = await subirServidor();
const navegador = await abrirNavegador();
try {
  const pagina = await (await navegador.newContext({ viewport: { width: 960, height: 1260 } })).newPage();
  await pagina.goto(`${servidor.url}/scripts/fbx-render.html?fbx=scripts/fbx-modelo.fbx`);
  await pagina.waitForFunction('window.__pronto === true', null, { timeout: 280000 });
  const resultado = await pagina.evaluate('window.__resultado');
  console.log(JSON.stringify(resultado));
  const elemento = await pagina.$('canvas');
  if (elemento) await elemento.screenshot({ path: saida });
  console.log('quadro salvo em', saida);
} finally {
  await navegador.close();
  await servidor.fechar();
}
