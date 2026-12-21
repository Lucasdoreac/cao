// Acha vértices esticados numa pose: compara o comprimento das arestas
// (triângulos) entre descanso e a pose, e agrupa os pesos dos piores.
import { subirServidor, abrirNavegador } from './navegador.mjs';

const pose = process.argv.find((a) => a.startsWith('--pose='))?.slice(7) ?? 'apontando';
const uniforme = process.argv.find((a) => a.startsWith('--uniforme='))?.slice(11);
const servidor = await subirServidor();
const navegador = await abrirNavegador();
const pagina = await navegador.newPage({ viewport: { width: 400, height: 400 } });
await pagina.goto(`${servidor.url}/estudio/corpo.html?v=${Date.now()}&rapido=1&pose=${pose}${uniforme ? `&uniforme=${uniforme}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await pagina.waitForEvent('console', { predicate: (m) => m.text() === 'cao-corpo pronto', timeout: 180000 });
await pagina.waitForTimeout(1500);
const info = await pagina.evaluate(() => {
  const C = window.__caoCorpo;
  const nomes = [...C.ossos.keys()];
  const saida = [];
  C.cena.traverse((obj) => {
    if (!obj.isSkinnedMesh) return;
    obj.updateMatrixWorld(true);
    const g = obj.geometry, pos = g.attributes.position, n = pos.count;
    const w = g.attributes.skinWeight, j = g.attributes.skinIndex;
    const posado = new Float32Array(n * 3);
    const v = new (C.camera.position.constructor)();
    for (let i = 0; i < n; i += 1) { obj.getVertexPosition(i, v); v.applyMatrix4(obj.matrixWorld); posado.set([v.x, v.y, v.z], i * 3); }
    // bind em mundo: matrixWorld * bindShape (aproximação: posição bruta * matrixWorld)
    const bind = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) { v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld); bind.set([v.x, v.y, v.z], i * 3); }
    const idx = g.index ? g.index.array : null;
    const tri = idx ? idx.length / 3 : n / 3;
    const pior = new Float32Array(n);
    const d = (a, b, arr) => Math.hypot(arr[a*3]-arr[b*3], arr[a*3+1]-arr[b*3+1], arr[a*3+2]-arr[b*3+2]);
    for (let t = 0; t < tri; t += 1) {
      const a = idx ? idx[t*3] : t*3, b = idx ? idx[t*3+1] : t*3+1, c = idx ? idx[t*3+2] : t*3+2;
      for (const [p, q] of [[a,b],[b,c],[c,a]]) {
        const ganho = d(p, q, posado) - d(p, q, bind);
        if (ganho > pior[p]) pior[p] = ganho;
        if (ganho > pior[q]) pior[q] = ganho;
      }
    }
    const ruins = [];
    for (let i = 0; i < n; i += 1) if (pior[i] > 0.02) ruins.push(i);
    const grupos = {};
    for (const i of ruins) {
      const ps = [];
      for (let k = 0; k < 4; k += 1) { const ww = w.getComponent(i, k); if (ww > 0.01) ps.push(`${nomes[j.getComponent(i, k)]}:${ww.toFixed(2)}`); }
      const chave = ps.map((s) => s.split(':')[0]).sort().join('+');
      (grupos[chave] ??= { n: 0, ex: [], min: [9,9,9], max: [-9,-9,-9], piorGanho: 0 });
      const G = grupos[chave]; G.n += 1; G.piorGanho = Math.max(G.piorGanho, +pior[i].toFixed(3));
      for (let e = 0; e < 3; e += 1) { G.min[e] = Math.min(G.min[e], +bind[i*3+e].toFixed(3)); G.max[e] = Math.max(G.max[e], +bind[i*3+e].toFixed(3)); }
      if (G.ex.length < 4) G.ex.push({ i, bind: [...bind.slice(i*3, i*3+3)].map((x) => +x.toFixed(3)), posado: [...posado.slice(i*3, i*3+3)].map((x) => +x.toFixed(3)), pesos: ps });
    }
    saida.push({ obj: obj.name, verts: n, esticados: ruins.length, grupos });
  });
  return saida;
});
console.log(JSON.stringify(info, null, 1));
await navegador.close();
await servidor.fechar();
