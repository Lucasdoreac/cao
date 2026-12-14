// Lista cada mesh do GLB do rig com a caixa mundial e skinning aplicado.
import { subirServidor, abrirNavegador } from './navegador.mjs';

const pose = process.argv.find((a) => a.startsWith('--pose='))?.slice('--pose='.length) ?? 'aceno';
const servidor = await subirServidor();
const navegador = await abrirNavegador();
const pagina = await navegador.newPage({ viewport: { width: 800, height: 1000 } });
await pagina.goto(`${servidor.url}/estudio/corpo.html?v=${Date.now()}&pose=${pose}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await pagina.waitForEvent('console', { predicate: (m) => m.text() === 'cao-corpo pronto', timeout: 180000 });
await pagina.waitForTimeout(2500);
const info = await pagina.evaluate((pose) => {
  const achados = [];
  window.__caoCorpo.cena.traverse((o) => {
    if (!o.isMesh) return;
    achados.push({ nome: o.name, verts: o.geometry.attributes.position.count, caixa: window.__caoCorpo.caixaSkinnada(o) });
  });
  const corpo = [...window.__caoCorpo.cena.traverseArray ?? []];
  let alvo = null;
  window.__caoCorpo.cena.traverse((o) => { if (o.isMesh && o.name === 'material') alvo = o; });
  const pontos = window.__caoCorpo.amostra(alvo, 3);
  const fugitivos = pontos.filter((p) => p.mundo[0] < -0.35 || p.mundo[0] > 0.35 || p.mundo[1] < 0.05);
  const prancha = pontos.filter((p) => p.mundo[1] < 0.25 && (p.mundo[0] < -0.3 || Math.abs(p.mundo[2]) > 0.25));
  return { pose, achados, fugitivos: fugitivos.slice(0, 8), totalFugitivos: fugitivos.length, prancha: prancha.slice(0, 8), totalPrancha: prancha.length };
}, pose);
console.log(JSON.stringify(info, null, 1));
await navegador.close();
await servidor.fechar();
