// Calibra os presets de pose contra o rig corrigido: para cada candidato,
// aplica os giros nos ossos e le a posicao mundial da mao.
import { subirServidor, abrirNavegador } from './navegador.mjs';

const servidor = await subirServidor();
const navegador = await abrirNavegador();
const pagina = await navegador.newPage({ viewport: { width: 800, height: 1000 } });
await pagina.goto(`${servidor.url}/estudio/corpo.html?v=${Date.now()}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await pagina.waitForEvent('console', { predicate: (m) => m.text() === 'cao-corpo pronto', timeout: 180000 });
const candidatos = await pagina.evaluate(() => {
  const GRAU = Math.PI / 180;
  const ossos = window.__caoCorpo.ossos;
  const descansoDe = new Map([...ossos].map(([nome, bone]) => [nome, bone.quaternion.clone()]));
  const lerMao = () => {
    window.__caoCorpo.cena.updateMatrixWorld(true);
    const e = ossos.get('handR').matrixWorld.elements;
    return [+e[12].toFixed(3), +e[13].toFixed(3), +e[14].toFixed(3)];
  };
  const aplicar = (presets) => {
    for (const [nome, descanso] of ossos) {
      ossos.get(nome).quaternion.copy(descanso);
    }
    window.__caoCorpo.cena.updateMatrixWorld(true);
    for (const [osso, [gx, gy, gz]] of Object.entries(presets)) {
      const e = new (ossos.get(osso).quaternion.constructor)();
      e.setFromEuler(new (ossos.get(osso).quaternion.constructor.x.constructor === Number ? Object : Object)());
      return null;
    }
  };
  // sem Euler no escuro: compora quaternions por eixo manualmente
  const qEixo = (eixo, graus) => {
    const rad = (graus * GRAU) / 2;
    const v = [0, 0, 0];
    v[eixo] = Math.sin(rad);
    return { x: v[0], y: v[1], z: v[2], w: Math.cos(rad) };
  };
  const aplicar2 = (presets) => {
    for (const [nome, bone] of ossos) bone.quaternion.copy(descansoDe.get(nome));
    const dq = ossos.get('head').quaternion.clone();
    for (const [osso, eixos] of Object.entries(presets)) {
      const bone = ossos.get(osso);
      const q = bone.quaternion.clone();
      for (const [eixo, graus] of Object.entries(eixos)) {
        const rad = (graus * GRAU) / 2;
        const meia = { x: 0, y: 0, z: 0, w: 1 };
        meia[{ x: 'x', y: 'y', z: 'z' }[eixo]] = Math.sin(rad);
        meia.w = Math.cos(rad);
        dq.set(meia.x, meia.y, meia.z, meia.w);
        q.multiply(dq);
      }
      bone.quaternion.copy(q);
    }
    window.__caoCorpo.cena.updateMatrixWorld(true);
  };
  const candidatos = [];
  for (const zU of [55, 90, 115, 135, 155]) {
    for (const zF of [0, 45, 90]) {
      aplicar2({ upper_armR: { z: zU }, forearmR: { z: zF } });
      candidatos.push({ zU, zF, handR: lerMao() });
    }
  }
  // eixo X no ombro, agora com pesos honestos
  for (const xU of [-60, -30, 30, 60]) {
    aplicar2({ upper_armR: { x: xU } });
    candidatos.push({ xU, handR: lerMao() });
  }
  // abertos: os dois bracos para fora
  aplicar2({ upper_armL: { z: -80 }, upper_armR: { z: 80 } });
  candidatos.push({ abertos: 'z80', handR: lerMao(), handL: (() => { window.__caoCorpo.cena.updateMatrixWorld(true); const e = ossos.get('handL').matrixWorld.elements; return [+e[12].toFixed(3), +e[13].toFixed(3), +e[14].toFixed(3)]; })() });
  return candidatos;
});
console.log(JSON.stringify(candidatos, null, 1));
await navegador.close();
await servidor.fechar();
