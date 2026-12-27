// Controles ao vivo do CAO: só o que o rig faz (boca, piscada dos dois olhos e cabeça).
// Módulo puro, sem three nem DOM. Cada envio diz a origem; 'sintetica' é fixture de teste, não fala.
export const LIMITES = { boca: [0, 1], piscada: [0, 1], rx: [-0.3, 0.3], ry: [-0.45, 0.45], rz: [-0.25, 0.25] };
export const FONTES = ['sintetica', 'webcam', 'voz'];
export const VALIDADE = 0.5; // s sem envio novo: volta ao repouso, o rosto não fica preso

export function criarAoVivo(agora = () => performance.now() / 1000) {
  let ultimo = null;
  return {
    enviar(dados) {
      if (!dados || typeof dados !== 'object' || !FONTES.includes(dados.fonte)) return { error: 'informe a fonte: ' + FONTES.join(', ') };
      const valores = {};
      for (const [chave, v] of Object.entries(dados)) {
        if (chave === 'fonte') continue;
        if (!Object.hasOwn(LIMITES, chave) || !Number.isFinite(v)) return { error: 'controle inválido: ' + chave };
        valores[chave] = Math.min(LIMITES[chave][1], Math.max(LIMITES[chave][0], v));
      }
      ultimo = { fonte: dados.fonte, valores, em: agora() };
      return { aplicado: valores };
    },
    parar() { ultimo = null; },
    ler() {
      if (!ultimo || agora() - ultimo.em > VALIDADE) return null;
      return { fonte: ultimo.fonte, ...ultimo.valores };
    },
  };
}
