// Linha do tempo do apresentador. Tudo é função de t (segundos): o mesmo t dá o mesmo quadro,
// sem acumular nada entre quadros. É o que deixa o gravador avançar quadro a quadro.
// Módulo puro: o gravador e as provas usam no Node.
import { vetorDe, misturar, TAMANHO, CAMPOS } from './expressoes.js';

export const QPS = 30;
const suave = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// Ruído determinístico em [0, 1).
export const ruido = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/**
 * Roteiro (JSON):
 * { duracao, transicao?, piscarSozinho?, audio?, envelope?, fala?: [[inicio, fim], ...],
 *   eventos: [{ t, expr, dur? } | { t, piscar: true } | { t, gesto: 'acenar' }] }
 * envelope: lista de amplitudes 0..1 a 30 qps (ou o endereço de um JSON com a lista).
 * audio: endereço de um WAV; o envelope sai dele. Sem os dois, as falas usam o envelope de teste.
 */
export function normalizar(r = {}) {
  const eventos = [...(r.eventos || [])].sort((a, b) => a.t - b.t);
  const exprs = eventos.filter((e) => e.expr);
  if (!exprs.length || exprs[0].t > 0) exprs.unshift({ t: -1, expr: 'neutro', dur: 0 });
  return {
    duracao: r.duracao ?? 10, transicao: r.transicao ?? 0.35, piscarSozinho: r.piscarSozinho ?? true,
    fala: r.fala || [], audio: r.audio || null, envelope: r.envelope || null,
    exprs, piscadas: eventos.filter((e) => e.piscar).map((e) => e.t), gestos: eventos.filter((e) => e.gesto),
  };
}

/** Estado da expressão em t: cada evento parte de onde o anterior estava naquele instante. */
export function estadoEm(r, t, saida = new Float32Array(TAMANHO)) {
  let inicio = vetorDe(r.exprs[0].expr), alvo = inicio, t0 = r.exprs[0].t, dur = 0;
  const atual = new Float32Array(TAMANHO);
  atual.set(inicio);
  for (let i = 1; i < r.exprs.length && r.exprs[i].t <= t; i++) {
    const e = r.exprs[i];
    misturar(inicio, alvo, dur > 0 ? suave((e.t - t0) / dur) : 1, atual);
    inicio = Float32Array.from(atual); alvo = vetorDe(e.expr); t0 = e.t; dur = e.dur ?? r.transicao;
  }
  return misturar(inicio, alvo, dur > 0 ? suave((t - t0) / dur) : 1, saida);
}

/** Piscada: 0 aberto, 1 fechado. Fecha em 70 ms e abre em 130 ms. */
function curvaPiscada(x) {
  if (x < 0 || x > 0.2) return 0;
  return x < 0.07 ? suave(x / 0.07) : 1 - suave((x - 0.07) / 0.13);
}
export function piscadaEm(r, t, { sozinho = true } = {}) {
  let p = 0;
  for (const tp of r.piscadas) p = Math.max(p, curvaPiscada(t - tp));
  if (sozinho && r.piscarSozinho) {
    // Piscadas próprias a cada 3,4 a 5,6 s, sempre nas mesmas posições.
    for (let k = 0, tp = 1.7; tp < t + 1 && k < 400; k++) {
      p = Math.max(p, curvaPiscada(t - tp));
      tp += 3.4 + 2.2 * ruido(k + 7);
    }
  }
  return p;
}

/** Gestos de cabeça somados à pose (rad). acenar = um aceno de cumprimento. */
export function gestoEm(r, t) {
  let rx = 0;
  for (const g of r.gestos) {
    const x = (t - g.t) / 0.9;
    if (g.gesto === 'acenar' && x > 0 && x < 1) rx += 0.085 * Math.sin(Math.PI * x) * (1 - 0.35 * x) - 0.02 * Math.sin(2 * Math.PI * x) * x;
  }
  return rx;
}

/** Envelope de teste: sílabas de 110 a 230 ms, com pausas, só dentro dos trechos de fala. */
export function envelopeDeTeste(fala, duracao, qps = QPS) {
  const n = Math.round(duracao * qps);
  const env = new Float32Array(n);
  fala.forEach(([inicio, fim], j) => {
    let t = inicio, k = 0;
    while (t < fim) {
      const L = 0.11 + 0.12 * ruido(j * 97 + k), pico = 0.5 + 0.5 * ruido(j * 53 + k + 0.5);
      const a = Math.max(inicio, t), b = Math.min(fim, t + L);
      for (let q = Math.ceil(a * qps); q < Math.min(n, b * qps); q++) {
        const x = (q / qps - t) / L;
        env[q] = Math.max(env[q], pico * Math.sin(Math.PI * Math.min(1, Math.max(0, x))));
      }
      t += L + 0.03 + 0.05 * ruido(j * 31 + k + 0.25) + (k % 5 === 4 ? 0.14 : 0);
      k++;
    }
  });
  return env;
}

/** Amplitude em t, interpolada entre quadros. */
export function nivelEm(env, t, qps = QPS) {
  if (!env || !env.length) return 0;
  const x = t * qps, i = Math.floor(x), f = x - i;
  const a = env[Math.min(env.length - 1, Math.max(0, i))] || 0, b = env[Math.min(env.length - 1, Math.max(0, i + 1))] || 0;
  return i < 0 || i >= env.length ? 0 : a + (b - a) * f;
}

/** Envelope (RMS por quadro, normalizado pelo percentil 95) a partir de amostras mono. */
export function envelopeDeAmostras(amostras, taxa, duracao, qps = QPS) {
  const n = Math.round(duracao * qps), env = new Float32Array(n), janela = taxa / qps;
  for (let q = 0; q < n; q++) {
    const a = Math.floor(q * janela), b = Math.min(amostras.length, Math.floor((q + 1) * janela));
    let s = 0;
    for (let i = a; i < b; i++) s += amostras[i] * amostras[i];
    env[q] = b > a ? Math.sqrt(s / (b - a)) : 0;
  }
  const ordem = [...env].filter((v) => v > 1e-4).sort((x, y) => x - y);
  const ref = ordem.length ? ordem[Math.floor(ordem.length * 0.95)] : 1;
  for (let q = 0; q < n; q++) env[q] = Math.min(1, env[q] / Math.max(ref, 1e-4));
  return env;
}

export { CAMPOS };
