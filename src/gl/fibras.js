import {
  BoxGeometry, BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Group,
  InstancedMesh, Mesh, MeshStandardMaterial, Object3D, ShaderMaterial, Vector3,
} from 'three';
import { suave } from './cao.js';

// Pontos da prancha Marx 1, dentro da peça e do próprio poço. A última coluna dá
// a direção de saída do plugue no verso da peça. No C ela aponta para baixo do arco.
const ENCAIXES = [
  ['martelo-cabeca', 447, 227, 0.048, [-0.32, -0.48, -0.64]],
  ['foice-lamina', 629, 258, 0.048, [0.25, -0.52, -0.72]],
  ['C-inserto-1', 418, 731, 0.050, [0.42, -0.54, -0.52]],
  ['O-lente', 590, 711, 0.057, [-0.14, -0.47, -0.74]],
  ['nariz', 510, 744, 0.034, [0.28, -0.26, -0.42]],
  ['dente-3', 552, 856, 0.051, [0.24, 0.63, -0.58]],
  ['E-cotovelo', 269, 778, 0.044, [0.51, 0.06, -0.65]],
  ['D-cotovelo', 758, 778, 0.044, [-0.51, 0.06, -0.65]],
];

const PASSOS = 22;
const PASSOS_POCO = 3;
const LADOS = 8;
const ANEL = LADOS + 1;
const VERTICES = (PASSOS + 1) * ANEL;
const INDICES = PASSOS * LADOS * 6;
const CIRCULO = Array.from({ length: ANEL }, (_, i) => {
  const a = i * Math.PI * 2 / LADOS;
  return [Math.cos(a), Math.sin(a)];
});

const vertice = /* glsl */ `
  attribute vec3 sinal;
  varying vec3 vSinal;
  varying vec3 vNormal;
  varying vec3 vOlho;

  void main() {
    vec4 pos = modelViewMatrix * vec4(position, 1.0);
    vSinal = sinal;
    vNormal = normalMatrix * normal;
    vOlho = -pos.xyz;
    gl_Position = projectionMatrix * pos;
  }
`;

const fragmento = /* glsl */ `
  uniform float tempo;
  varying vec3 vSinal;
  varying vec3 vNormal;
  varying vec3 vOlho;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vOlho);
    float luz = max(dot(n, normalize(vec3(-0.6, 0.8, 0.6))), 0.0);
    float borda = 1.0 - max(dot(n, v), 0.0);
    float estria = 0.87 + 0.13 * cos(6.283 * (vSinal.x * 12.0 + vSinal.y));
    vec3 grafite = vec3(0.076, 0.069, 0.063) * (0.28 + 0.57 * luz + 0.21 * borda) * estria;

    // Dois canais na janela da fibra. A cabeça do pacote é breve, com uma cauda menor.
    float seed = abs(vSinal.z);
    float fase = sign(vSinal.z) * vSinal.x * 0.46 - tempo * (0.71 + 0.07 * seed) + seed;
    float pos = fract(fase + 0.5) - 0.5;
    float ponto = pos * 19.0, rastro = (pos + 0.10) * 11.0;
    float cabeca = exp(-ponto * ponto);
    float cauda = exp(-rastro * rastro);
    float ranhura = abs(fract(vSinal.y * 2.0 + 0.25) - 0.5);
    float canais = 1.0 - smoothstep(0.15, 0.38, ranhura);
    float forca = (0.065 + 4.0 * cabeca + 0.65 * cauda) * mix(0.23, 1.0, canais);
    gl_FragColor = vec4(grafite + vec3(1.0, 0.018, 0.010) * forca, 1.0);
  }
`;

/** Adiciona as fibras à abertura. Chamar o retorno depois de abrir(cao, ...). */
export function criarFibras(cao, { X, Y, fundoZ, topo }) {
  const pecas = new Map(cao.pecas.map((peca) => [peca.nome, peca]));
  const cabos = [];
  ENCAIXES.forEach(([nome, x, y, raio, saida], i) => {
    const peca = pecas.get(nome);
    if (!peca) return;
    const tomada = new Vector3(X(x), Y(y), fundoZ);
    const local = tomada.clone().sub(peca.casa);
    local.z = peca.mesh.geometry.boundingBox.min.z + 0.012;
    cabos.push({ peca, tomada, local, raio, saida: new Vector3(...saida), fase: (i % 2 ? -1 : 1) * (0.19 + i * 0.39) });
  });

  const raiz = new Group();
  raiz.name = 'fibras-opticas';
  raiz.visible = false;
  cao.raiz.add(raiz);

  const geo = new BufferGeometry();
  const vetor = () => new Float32BufferAttribute(cabos.length * VERTICES * 3, 3).setUsage(DynamicDrawUsage);
  const posicoes = vetor(), normais = vetor(), sinais = vetor();
  geo.setAttribute('position', posicoes);
  geo.setAttribute('normal', normais);
  geo.setAttribute('sinal', sinais);
  const indices = [];
  for (let cabo = 0; cabo < cabos.length; cabo++) {
    for (let i = 0; i < PASSOS; i++) {
      for (let j = 0; j < LADOS; j++) {
        const v = cabo * VERTICES + i * ANEL + j;
        indices.push(v, v + 1, v + ANEL, v + 1, v + ANEL + 1, v + ANEL);
      }
    }
  }
  geo.setIndex(indices);
  const relogio = { value: 0 };
  const fios = new Mesh(geo, new ShaderMaterial({ uniforms: { tempo: relogio }, vertexShader: vertice, fragmentShader: fragmento }));
  fios.frustumCulled = false;
  raiz.add(fios);

  const caixa = new BoxGeometry(1, 1, 1);
  const conector = new InstancedMesh(caixa, new MeshStandardMaterial({ color: '#35312d', roughness: 0.36, metalness: 0.66 }), cabos.length * 2);
  const trava = new InstancedMesh(caixa, new MeshStandardMaterial({ color: '#805137', roughness: 0.33, metalness: 0.63 }), cabos.length * 2);
  for (const mesh of [conector, trava]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    raiz.add(mesh);
  }

  const eixoZ = new Vector3(0, 0, 1);
  const auxiliar = new Object3D();
  const curva = Array.from({ length: PASSOS + 1 }, () => new Vector3());
  const inicio = new Vector3(), guia = new Vector3(), fim = new Vector3(), retorno = new Vector3();
  const tangente = new Vector3(), radial = new Vector3(), lateral = new Vector3(), normal = new Vector3();

  function encaixar(i, ponto, direcao, raio) {
    auxiliar.quaternion.setFromUnitVectors(eixoZ, direcao);
    auxiliar.position.copy(ponto).addScaledVector(direcao, 0.05);
    auxiliar.scale.set(raio * 3.55, raio * 3.15, 0.12);
    auxiliar.updateMatrix();
    conector.setMatrixAt(i, auxiliar.matrix);
    auxiliar.position.addScaledVector(direcao, 0.06);
    auxiliar.scale.set(raio * 2.55, raio * 2.35, 0.037);
    auxiliar.updateMatrix();
    trava.setMatrixAt(i, auxiliar.matrix);
  }

  function curvar(cabo, aberto, tempo) {
    const { tomada, peca, local, saida, fase } = cabo;
    fim.copy(local).applyQuaternion(peca.mesh.quaternion).add(peca.mesh.position);
    inicio.set(tomada.x, tomada.y, topo);
    guia.copy(inicio).addScaledVector(eixoZ, 0.37 + 0.25 * aberto);
    retorno.copy(saida).applyQuaternion(peca.mesh.quaternion).multiplyScalar(0.35 + 0.65 * aberto).add(fim);
    const queda = aberto * (0.19 + Math.sin(tempo * 1.15 + fase) * 0.026);
    // Primeiro sobe reto pelo poço. A curva só ganha folga acima da boca.
    for (let i = 0; i <= PASSOS_POCO; i++) curva[i].lerpVectors(tomada, inicio, i / PASSOS_POCO);
    for (let i = PASSOS_POCO + 1; i <= PASSOS; i++) {
      const t = (i - PASSOS_POCO) / (PASSOS - PASSOS_POCO), s = 1 - t;
      curva[i].copy(inicio).multiplyScalar(s * s * s)
        .addScaledVector(guia, 3 * s * s * t)
        .addScaledVector(retorno, 3 * s * t * t)
        .addScaledVector(fim, t * t * t);
      curva[i].y -= queda * Math.sin(Math.PI * t) ** 2;
    }
  }

  function preencher(cabo, indice, raio) {
    radial.set(1, 0, 0);
    let distancia = 0;
    for (let i = 0; i <= PASSOS; i++) {
      const ponto = curva[i];
      if (i) distancia += ponto.distanceTo(curva[i - 1]);
      tangente.subVectors(curva[Math.min(i + 1, PASSOS)], curva[Math.max(i - 1, 0)]).normalize();
      // O aro acompanha a curvatura sem torcer de repente quando a direção muda.
      radial.addScaledVector(tangente, -radial.dot(tangente)).normalize();
      lateral.crossVectors(tangente, radial);
      for (let j = 0; j < ANEL; j++) {
        const [cos, sen] = CIRCULO[j];
        normal.copy(radial).multiplyScalar(cos).addScaledVector(lateral, sen);
        const v = indice * VERTICES + i * ANEL + j;
        posicoes.setXYZ(v, ponto.x + raio * normal.x, ponto.y + raio * normal.y, ponto.z + raio * normal.z);
        normais.setXYZ(v, normal.x, normal.y, normal.z);
        sinais.setXYZ(v, distancia, j / LADOS, cabo.fase);
      }
    }
  }

  return function atualizar(tempo) {
    let ativos = 0;
    for (const cabo of cabos) {
      const aberto = cabo.peca.aberto;
      if (aberto <= 0.15) continue;
      const raio = cabo.raio * suave(0.15, 0.39, aberto);
      curvar(cabo, aberto, tempo);
      preencher(cabo, ativos, raio);
      encaixar(2 * ativos, cabo.tomada, eixoZ, raio);
      tangente.subVectors(retorno, fim).normalize();
      encaixar(2 * ativos + 1, fim, tangente, raio);
      ativos++;
    }
    raiz.visible = ativos > 0;
    if (!raiz.visible) return;
    relogio.value = tempo;
    geo.setDrawRange(0, ativos * INDICES);
    for (const atributo of [posicoes, normais, sinais]) atributo.needsUpdate = true;
    for (const mesh of [conector, trava]) {
      mesh.count = ativos * 2;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
