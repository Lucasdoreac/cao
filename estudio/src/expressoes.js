// Expressões do CAO apresentador, feitas com letras como emoticons de texto (c.c, u.u, ^^).
// Cada olho tem quatro blocos de cobre, os mesmos quatro do C do logo: no neutro eles são o
// C exato (os cortes de cao.js, CORTES_C), e nas outras expressões se rearrumam em outra letra.
// O olho direito é o farol com pálpebra mecânica; quando a expressão pede letra também nele,
// a pálpebra fecha e quatro blocos iguais sobem na frente dela.
// Módulo puro (sem three nem DOM): as provas leem a mesma tabela no Node.

export const K = 24; // pontos ao longo de cada bloco
export const BLOCOS = 4;
// Centros dos olhos na prancha de 1024 px (o C de cao.js e a lente do farol).
export const CENTRO_C = [402, 671];
export const CENTRO_O = [630.5, 671.5];
export const RAIO_FAROL = 80; // px: cobre a lente (raio 77,5) até a borda do aro
const CORTES_C = [37, 119, 188, 248, 320];
const JUNTA = 4; // px entre dois blocos (o C do logo tem cerca de 3 px)

const graus = Math.PI / 180;
function arco(cx, cy, r, a0, a1) {
  const p = new Float32Array(K * 2);
  for (let i = 0; i < K; i++) {
    const a = (a0 + (a1 - a0) * i / (K - 1)) * graus;
    p[i * 2] = cx + r * Math.cos(a); p[i * 2 + 1] = cy + r * Math.sin(a);
  }
  return p;
}
function reta(x0, y0, x1, y1) {
  const p = new Float32Array(K * 2);
  for (let i = 0; i < K; i++) { const s = i / (K - 1); p[i * 2] = x0 + (x1 - x0) * s; p[i * 2 + 1] = y0 + (y1 - y0) * s; }
  return p;
}
/** Uma reta partida em n blocos com junta entre eles. */
function retaEmBlocos(x0, y0, x1, y1, n) {
  const L = Math.hypot(x1 - x0, y1 - y0), passo = (L - (n - 1) * JUNTA) / n;
  const ux = (x1 - x0) / L, uy = (y1 - y0) / L;
  return Array.from({ length: n }, (_, i) => {
    const a = i * (passo + JUNTA), b = a + passo;
    return reta(x0 + ux * a, y0 + uy * a, x0 + ux * b, y0 + uy * b);
  });
}
/** Um arco partido em n blocos iguais, com a junta medida em px no raio do meio. */
function arcoEmBlocos(cx, cy, r, a0, a1, n) {
  const junta = JUNTA / r / graus, passo = (a1 - a0 - (n - 1) * junta) / n;
  return Array.from({ length: n }, (_, i) => arco(cx, cy, r, a0 + i * (passo + junta), a0 + i * (passo + junta) + passo));
}

// Letras em px, relativas ao centro do olho, com y para baixo (como a prancha).
// largura = espessura do bloco em px. O C do logo mede 32 px (raios 46 a 78).
export const LETRAS = {
  C: { largura: 32, blocos: CORTES_C.slice(1).map((fim, i) => arco(0, 0, 62, CORTES_C[i] + (i ? 1.4 : 0), fim - (i < 3 ? 1.4 : 0))) },
  c: { largura: 24, blocos: arcoEmBlocos(6, 12, 40, 48, 312, 4) },
  o: { largura: 22, blocos: arcoEmBlocos(0, 16, 34, 45, 405, 4) },
  O: { largura: 30, blocos: arcoEmBlocos(0, 0, 66, 45, 405, 4) },
  u: { largura: 24, blocos: [reta(-42, -34, -42, 2), ...arcoEmBlocos(0, 4, 42, 178, 2, 2), reta(42, 2, 42, -34)] },
  '^': { largura: 26, blocos: [...retaEmBlocos(-54, 30, -2, -34, 2), ...retaEmBlocos(2, -34, 54, 30, 2)] },
  '>': { largura: 26, blocos: [...retaEmBlocos(-42, -46, 40, -2, 2), ...retaEmBlocos(40, 2, -42, 46, 2)] },
  '<': { largura: 26, blocos: [...retaEmBlocos(42, -46, -40, -2, 2), ...retaEmBlocos(-40, 2, 42, 46, 2)] },
  '¬': { largura: 26, blocos: [...retaEmBlocos(-60, -16, 60, -16, 3), reta(47, 0, 47, 34)] },
  '-': { largura: 26, blocos: retaEmBlocos(-62, 0, 62, 0, 4) },
};
// Recolhido: onde os blocos do farol esperam, atrás da lente, quando o olho é o próprio farol.
const RECOLHIDO = { largura: 20, blocos: arcoEmBlocos(0, 0, 46, 45, 405, 4) };

/**
 * Parâmetros de cada expressão.
 * esq/dir: letra de cada olho (dir null = o farol, sem letra).
 * abertura 0..1, inclinacao (rad), centro (-1 baixo .. 1 alto: para onde a fenda vai),
 * sorriso (curva da fenda), foco 0..1 (anel do farol: 0 fechado e intenso, 1 aberto),
 * luz (força dos blocos e do farol), cabeca [rx, ry, rz] (rad), boca (abertura de base).
 */
export const EXPRESSOES = {
  neutro: { nome: 'neutro', texto: 'C O', esq: 'C', dir: null, abertura: 1, foco: 0.5 },
  desconfiado: { nome: 'desconfiado', texto: 'c.c', esq: 'c', dir: 'c', abertura: 0, cabeca: [0.03, -0.07, -0.025] },
  sonolento: { nome: 'sonolento', texto: 'u.u', esq: 'u', dir: 'u', abertura: 0, luz: 0.75, cabeca: [0.07, 0, 0.04] },
  feliz: { nome: 'feliz', texto: '^^', esq: '^', dir: '^', abertura: 0, luz: 1.15, cabeca: [-0.035, 0, -0.03] },
  surpreso: { nome: 'surpreso', texto: 'O.O', esq: 'O', dir: null, abertura: 1, foco: 0.08, luz: 1.3, boca: 0.45, cabeca: [-0.05, 0, 0] },
  irritado: { nome: 'irritado', texto: '>.<', esq: '>', dir: '<', abertura: 0, luz: 1.2, cabeca: [0.06, 0, 0] },
  cetico: { nome: 'cético', texto: '¬¬', esq: '¬', dir: null, abertura: 0.4, inclinacao: -0.24, centro: 0.55, foco: 0.3, cabeca: [0.02, 0.05, -0.05] },
  pensando: { nome: 'pensando', texto: 'o.O', esq: 'o', dir: null, abertura: 1, foco: 0.9, cabeca: [-0.05, 0.08, 0.07] },
  // Fora das oito da prancha: poses das personas da página de atendimento.
  examinando: { nome: 'examinando', texto: 'C -', esq: 'C', dir: null, abertura: 0.5, inclinacao: -0.08, centro: 0.15, foco: 0.18, luz: 1.1, cabeca: [0.03, -0.06, -0.03] },
  firme: { nome: 'firme', texto: 'C O', esq: 'C', dir: null, abertura: 0.72, centro: -0.45, foco: 0.12, luz: 1.2, cabeca: [0.04, 0, 0] },
  atento: { nome: 'atento', texto: 'C O', esq: 'C', dir: null, abertura: 1, foco: 0.35, luz: 1.05, cabeca: [-0.02, 0.05, 0.035] },
};
export const ORDEM = ['neutro', 'desconfiado', 'sonolento', 'feliz', 'surpreso', 'irritado', 'cetico', 'pensando'];

// Vetor de estado: tudo o que a transição mistura, num Float32Array só (mistura linear, sem salto).
const POR_BLOCO = K * 2 + 1; // pontos + largura
export const CAMPOS = { esq: 0, dir: BLOCOS * POR_BLOCO };
let i0 = 2 * BLOCOS * POR_BLOCO;
for (const nome of ['presenca', 'abertura', 'inclinacao', 'centro', 'sorriso', 'foco', 'luz', 'rx', 'ry', 'rz', 'boca', 'realce']) CAMPOS[nome] = i0++;
export const TAMANHO = i0;
export { POR_BLOCO };

const cache = new Map();
export function vetorDe(nome) {
  if (cache.has(nome)) return cache.get(nome);
  const e = EXPRESSOES[nome];
  if (!e) throw new Error(`expressão desconhecida: ${nome} (use ${ORDEM.join(', ')})`);
  const v = new Float32Array(TAMANHO);
  const gravar = (base, letra) => letra.blocos.forEach((pts, b) => { v.set(pts, base + b * POR_BLOCO); v[base + b * POR_BLOCO + K * 2] = letra.largura; });
  gravar(CAMPOS.esq, LETRAS[e.esq]);
  gravar(CAMPOS.dir, e.dir ? LETRAS[e.dir] : RECOLHIDO);
  v[CAMPOS.presenca] = e.dir ? 1 : 0;
  v[CAMPOS.abertura] = e.abertura ?? 1;
  v[CAMPOS.inclinacao] = e.inclinacao ?? 0;
  v[CAMPOS.centro] = e.centro ?? 0;
  v[CAMPOS.sorriso] = e.sorriso ?? 0;
  v[CAMPOS.foco] = e.foco ?? 0.5;
  v[CAMPOS.luz] = e.luz ?? 1;
  [v[CAMPOS.rx], v[CAMPOS.ry], v[CAMPOS.rz]] = e.cabeca ?? [0, 0, 0];
  v[CAMPOS.boca] = e.boca ?? 0;
  v[CAMPOS.realce] = e.esq === 'C' ? 0 : 1;
  cache.set(nome, v);
  return v;
}

export function misturar(a, b, s, saida = new Float32Array(TAMANHO)) {
  for (let i = 0; i < TAMANHO; i++) saida[i] = a[i] + (b[i] - a[i]) * s;
  return saida;
}
