// CAO corpo inteiro: o rig do Marx 1 no navegador, com presets de pose.
// Parâmetros: ?pose=aceno|abertos|apontando|descanso · fundo=transparente
// A pose de cada osso é o giro de descanso multiplicado pelo delta do preset
// (mesma semântica do modo pose do Blender, de onde vieram os ângulos).
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight,
  Vector3, Quaternion, Euler, MathUtils, Box3, ACESFilmicToneMapping, SRGBColorSpace,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { criarTelaCRT } from './tela-crt.js';

const params = new URLSearchParams(location.search);
const html = document.documentElement;
if (params.get('fundo') === 'transparente') html.classList.add('transparente');

const canvas = document.getElementById('cena');
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: params.get('fundo') === 'transparente' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const cena = new Scene();
cena.background = params.get('fundo') === 'transparente' ? null : new Color('#0B0D0C');

const camera = new PerspectiveCamera(35, 1, 0.01, 20);
camera.position.set(0.55, 0.55, 1.15);

const controles = new OrbitControls(camera, canvas);
controles.target.set(0, 0.45, 0);
controles.enableDamping = true;

cena.add(new HemisphereLight('#cfd6d2', '#1a1512', 1.4));
const chave = new DirectionalLight('#fff2df', 2.4);
chave.position.set(1.2, 1.8, 1.4);
cena.add(chave);
const contraluz = new DirectionalLight('#ffb45e', 1.1);
contraluz.position.set(-1.4, 1.2, -1.2);
cena.add(contraluz);

// Presets de pose: osso -> [x, y, z] em graus, no espaço do nó glTF
// (o exportador tirou os pontos dos nomes: upper_arm.R virou upper_armR).
// Calibrados contra os ossos com o rig corrigido (estudio/calibra-poses.mjs).
const GRAU = Math.PI / 180;
const POSES = {
  descanso: {},
  aceno: { upper_armR: [0, 0, 115], forearmR: [0, 0, 45] },
  abertos: { upper_armL: [0, 0, -80], upper_armR: [0, 0, 80] },
  // Braço esticado para fora, na altura do ombro, com a cabeça virada.
  apontando: { upper_armR: [0, 0, 90], head: [0, 0, -20] },
};

const ossos = new Map();       // nome -> osso
const descansoDe = new Map();  // nome -> quaternion de descanso
const alvoDe = new Map();      // nome -> quaternion alvo atual

function registrarDoGlTF(gltf) {
  // As rotulas do arquivo são esferas de cobertura, fora da direção do Marx1.
  // Escondê-las no estúdio deixa as emendas reais visíveis durante a reconstrução.
  gltf.scene.traverse((o) => {
    if (o.name.startsWith('rotula-')) o.visible = false;
  });
  // Copia a lista antes de mover: add() tira o filho do pai e o for...of pularia metade.
  const raizes = [...gltf.scene.children];
  for (const raiz of raizes) cena.add(raiz);
  cena.updateMatrixWorld(true);
  cena.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    for (const osso of o.skeleton.bones) {
      if (ossos.has(osso.name)) continue;
      ossos.set(osso.name, osso);
      descansoDe.set(osso.name, osso.quaternion.clone());
      alvoDe.set(osso.name, osso.quaternion.clone());
    }
  });
}

function aplicarPose(nome) {
  const preset = POSES[nome];
  if (!preset) return;
  for (const [nomeOsso, graus] of Object.entries(preset)) {
    const osso = ossos.get(nomeOsso);
    if (!osso) { console.warn(`osso ausente no GLB: ${nomeOsso}`); continue; }
    const delta = new Quaternion().setFromEuler(new Euler(graus[0] * GRAU, graus[1] * GRAU, graus[2] * GRAU, 'XYZ'));
    alvoDe.set(nomeOsso, descansoDe.get(nomeOsso).clone().multiply(delta));
  }
  // Ossos que saíram do preset voltam ao descanso.
  for (const nomeOsso of alvoDe.keys()) {
    if (!preset[nomeOsso]) alvoDe.set(nomeOsso, descansoDe.get(nomeOsso).clone());
  }
  for (const botao of nav.querySelectorAll('button')) botao.setAttribute('aria-pressed', String(botao.dataset.pose === nome));
}

// Gira um osso sozinho: volta todos ao descanso e aplica um delta no espaço do nó.
function aplicarGiro(nomeOsso, eixo, graus) {
  for (const [nome, descanso] of descansoDe) {
    alvoDe.set(nome, descanso.clone());
    ossos.get(nome).quaternion.copy(descanso);
  }
  const osso = ossos.get(nomeOsso);
  if (!osso) { console.warn(`osso ausente: ${nomeOsso}`); return; }
  const rad = [0, 0, 0];
  rad[eixo] = graus * GRAU;
  const delta = new Quaternion().setFromEuler(new Euler(...rad, 'XYZ'));
  alvoDe.set(nomeOsso, descansoDe.get(nomeOsso).clone().multiply(delta));
  for (const botao of nav.querySelectorAll('button')) botao.setAttribute('aria-pressed', 'false');
}

// Transição suave: aproxima o quaternion atual do alvo a cada quadro.
// ?rapido=1 tira a transição, para as provas fotografarem a pose final.
const K = params.get('rapido') ? 1000 : 10;
const q = new Quaternion();
function animar(t) {
  const fator = 1 - Math.exp(-K / 60);
  for (const [nome, alvo] of alvoDe) ossos.get(nome).quaternion.slerp(alvo, fator);
  controles.update();
  renderer.render(cena, camera);
  requestAnimationFrame(animar);
}

// Caixa mundial com skinning aplicado, amostrando a malha (para provas).
const vetor = new Vector3();
function caixaSkinnada(obj) {
  obj.updateMatrixWorld(true);
  const total = obj.geometry.attributes.position.count;
  const passo = Math.max(1, Math.floor(total / 800));
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < total; i += passo) {
    obj.getVertexPosition(i, vetor);
    vetor.applyMatrix4(obj.matrixWorld);
    for (let e = 0; e < 3; e += 1) {
      min[e] = Math.min(min[e], vetor.getComponent(e));
      max[e] = Math.max(max[e], vetor.getComponent(e));
    }
  }
  return { min: min.map((v) => +v.toFixed(3)), max: max.map((v) => +v.toFixed(3)) };
}

// Amostra de vertices com posicao de bind, posicao posada e pesos dominantes.
function amostra(obj, passo = 7) {
  obj.updateMatrixWorld(true);
  const nomesDosOssos = [...ossos.keys()];
  const peso = obj.geometry.attributes.skinWeight;
  const junta = obj.geometry.attributes.skinIndex;
  const bruto = obj.geometry.attributes.position;
  const saida = [];
  for (let i = 0; i < bruto.count; i += passo) {
    obj.getVertexPosition(i, vetor);
    vetor.applyMatrix4(obj.matrixWorld);
    const dominantes = [];
    for (let k = 0; k < 4; k += 1) {
      const w = peso.getComponent(i, k);
      if (w > 0.05) dominantes.push({ osso: nomesDosOssos[junta.getComponent(i, k)], w: +w.toFixed(2) });
    }
    dominantes.sort((a, b) => b.w - a.w);
    saida.push({
      bind: [bruto.getX(i), bruto.getY(i), bruto.getZ(i)].map((v) => +v.toFixed(3)),
      mundo: [vetor.x, vetor.y, vetor.z].map((v) => +v.toFixed(3)),
      pesos: dominantes,
    });
  }
  return saida;
}

function redimensionar() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', redimensionar);

const nav = document.getElementById('poses');
const seletorCRT = document.getElementById('crt');
for (const nome of Object.keys(POSES)) {
  const botao = document.createElement('button');
  botao.textContent = nome;
  botao.dataset.pose = nome;
  botao.addEventListener('click', () => aplicarPose(nome));
  nav.appendChild(botao);
}

// Uniforme: ?uniforme=<nome> veste o corpo com a casca uniforme-<nome> do
// GLB vestido (geometria recortada por scripts/fbx-uniforme.py, cor por vertice).
const uniforme = params.get('uniforme');
function vestir() {
  cena.traverse((o) => {
    if (o.name.startsWith('uniforme-')) {
      o.visible = o.name === `uniforme-${uniforme}`;
      // O exportador glTF põe a cor real no COLOR_1 e uma branca no COLOR_0.
      if (o.visible && o.geometry?.attributes.color_1 && !o.geometry.attributes.color_1.userData?.promovida) {
        o.geometry.setAttribute('color', o.geometry.attributes.color_1);
        o.geometry.attributes.color_1.userData = { promovida: true };
      }
    }
  });
}

// O Chromium segura o GLB no cache entre execuções; ?v= força a busca de novo.
const glb = uniforme === 'roupao' ? 'cao-corpo-roupao-v4.glb' : uniforme ? 'cao-corpo-vestido.glb' : 'cao-corpo-rig.glb';
const versao = params.get('v') ?? 'boca-oficial';
new GLTFLoader().load(
  `${new URL(`../../arte/cao-corpo/${glb}`, import.meta.url).href}?v=${versao}`,
  async (gltf) => {
    registrarDoGlTF(gltf);
    const tela = await criarTelaCRT(ossos.get('head'), seletorCRT);
    if (uniforme) vestir();
    redimensionar();
    enquadrar();
    // Enquadra o corpo inteiro a partir da caixa dele.
function enquadrar() {
  const caixa = new Box3().setFromObject(cena);
  const centro = caixa.getCenter(new Vector3());
  const tamanho = caixa.getSize(new Vector3());
  controles.target.copy(centro);
  // Reserva espaço para os controles móveis sem cobrir mãos nem pés.
  const margem = innerWidth < 480 ? 1.5 : 1.3;
  const distancia = ((tamanho.y / 2) / Math.tan(MathUtils.degToRad(camera.fov / 2))) * margem;
  const direcao = new Vector3(0.3, 0.15, 1).normalize();
  camera.position.copy(centro).addScaledVector(direcao, distancia);
  controles.update();
}

// Modo de calibração: ?calibrar=<osso>&eixo=x|y|z&graus=90 gira um osso
    // no espaço do nó, para descobrir os eixos certos dos presets.
    if (params.get('calibrar')) {
      const eixo = { x: 0, y: 1, z: 2 }[params.get('eixo') ?? 'z'] ?? 2;
      const graus = Number(params.get('graus') ?? 90);
      aplicarGiro(params.get('calibrar'), eixo, graus);
    } else {
      const inicial = POSES[params.get('pose')] ? params.get('pose') : 'descanso';
      aplicarPose(inicial);
    }
    requestAnimationFrame(animar);
    window.__caoCorpo = { pose: aplicarPose, giro: aplicarGiro, poses: Object.keys(POSES), tela, ossos, cena, camera, renderer, caixaSkinnada, amostra };
    console.log('cao-corpo pronto');
  },
  undefined,
  (erro) => console.error('GLB não carregou', erro),
);
