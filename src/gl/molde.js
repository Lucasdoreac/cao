// O molde da máscara: embaixo de cada peça há um poço com o recorte exato dela, e no fundo de
// cada poço um circuito desenhado para caber naquele contorno. Não existe chapa retangular atrás.
// Adaptado de ~/.claude/skills/paginas-em-evolucao/scaffolds/cena-em-pecas/modelo/src/gl/cavidades.js.
// As texturas do fundo são desenhadas uma vez em canvas e repartidas entre as três cenas.
import {
  BoxGeometry, BufferGeometry, Float32BufferAttribute, LineBasicMaterial, Texture, Color,
  ExtrudeGeometry, Group, InstancedMesh, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, BackSide, ShapePath, PlaneGeometry, SRGBColorSpace, Vector4, Matrix4,
} from 'three';
import { suave, REMOVIDAS, FIXAS, BLOCOS_C } from './cao.js';

const AMBAR = new Color('#ffa51f');
const MAX_PECAS = 72; // ids do mapa de donos vão de 1 a 64 (com 64, a última peça nunca acendia)
const GRAFITE = '#14171a';

function formasDe(aneis) {
  const caminho = new ShapePath();
  for (const pts of aneis) {
    caminho.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) caminho.lineTo(pts[i], pts[i + 1]);
  }
  return caminho.toShapes(true);
}

let compartilhado = null;
/**
 * Texturas e geometrias do molde, feitas uma vez para as três cenas. O desenho do circuito vai
 * para um Web Worker (OffscreenCanvas); as texturas chegam depois e são trocadas no lugar. Com a
 * máscara fechada o fundo nem aparece, então a espera não muda nada na tela.
 */
export function prepararMolde(dados, lado) {
  if (compartilhado) return compartilhado;
  // Poços só onde há chapa por trás (dados.pocos, gerado por scripts/chapa-e-cartaz.py).
  const nomes = Object.keys(dados.pieces);
  const ordem = Object.entries({ ...(dados.pocos || dados.pieces), ...BLOCOS_C }).map(([nome, aneis]) => ({ nome, aneis, indice: nomes.indexOf(nome), z: dados.z[nome] || 0 }))
    // Os quatro insertos do C já têm poços próprios. O disco criaria um quinto, circular.
    .filter((p) => p.nome !== 'C-disco' && !REMOVIDAS.includes(p.nome) && !FIXAS.includes(p.nome)).sort((a, b) => a.z - b.z || a.indice - b.indice);
  const mapa = new Texture(); mapa.colorSpace = SRGBColorSpace; mapa.anisotropy = 4;
  const mapaLuz = new Texture(); // dados lineares (luz parada, fase, pulso), não é cor
  const estado = { chips: null, ouvintes: [] };
  const receber = ({ base, luz, chips, ms }) => {
    const bitmap = typeof ImageBitmap !== 'undefined' && base instanceof ImageBitmap;
    for (const [tex, img] of [[mapa, base], [mapaLuz, luz]]) { tex.image = img; tex.flipY = !bitmap; tex.needsUpdate = true; }
    estado.chips = chips; estado.ms = ms;
    for (const f of estado.ouvintes) f(chips);
  };
  const t0 = performance.now();
  // Reserva sem OffscreenCanvas: o mesmo desenho na linha principal, baixado só nesse caso.
  const naLinhaPrincipal = () => import('./molde-desenho.js').then(({ desenharFundos }) => {
    const t1 = performance.now();
    const r = desenharFundos(ordem, dados.size, lado, (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
    performance.measure('hako:molde-desenho', { start: t1 });
    receber(r);
  });
  try {
    if (typeof OffscreenCanvas === 'undefined') throw new Error('sem OffscreenCanvas');
    const trabalhador = new Worker(new URL('./molde-trabalhador.js', import.meta.url), { type: 'module' });
    trabalhador.onmessage = (e) => { trabalhador.terminate(); performance.measure('hako:molde-trabalhador', { start: t0 }); receber(e.data); };
    trabalhador.onerror = () => { trabalhador.terminate(); naLinhaPrincipal(); };
    trabalhador.postMessage({ ordem: ordem.map(({ nome, aneis }) => ({ nome, aneis })), tamanho: dados.size, lado });
  } catch { naLinhaPrincipal(); }
  const px = dados.px, [ox, oy] = dados.origin;
  const X = (x) => (x - ox) * px, Y = (y) => (oy - y) * px;
  // Poço fundo: a boca fica logo atrás das peças e o circuito bem lá atrás, como uma travessia
  // da frente (a máscara) até o fundo (o circuito).
  const topo = Math.min(...ordem.map((p) => p.z)) - 0.14;
  const fundoZ = topo - 0.7;
  const pocos = [];
  for (const { nome, aneis } of ordem) {
    const formas = formasDe(aneis);
    if (!formas.length) continue;
    const g = new ExtrudeGeometry(formas, { depth: (topo - fundoZ) / px, bevelEnabled: false, curveSegments: 4 });
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, X(pos.getX(i)), Y(pos.getY(i)), topo - pos.getZ(i) * px);
    g.computeVertexNormals();
    const v = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const a of aneis) for (let i = 0; i < a.length; i += 2) {
      const j = (i + 2) % a.length;
      v.push(X(a[i]), Y(a[i + 1]), topo, X(a[j]), Y(a[j + 1]), topo);
      x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]);
    }
    const boca = new BufferGeometry(); boca.setAttribute('position', new Float32BufferAttribute(v, 3));
    const [W, H] = dados.size;
    pocos.push({ nome, parede: g, boca, uv: [x0 / W, 1 - y1 / H, x1 / W, 1 - y0 / H] });
  }
  compartilhado = { mapa, mapaLuz, estado, pocos, X, Y, fundoZ, topo, total: ordem.length };
  return compartilhado;
}

/** Cria o molde de uma cena. Vai dentro de cao.raiz, para girar junto com a máscara. */
export function criarMolde(dados, { lado = 2048, donos } = {}) {
  const { mapa, mapaLuz, estado, pocos, X, Y, fundoZ, topo, total } = prepararMolde(dados, lado);
  const raiz = new Group();
  const [W, H] = dados.size, px = dados.px;
  const tempo = { value: 0 }, forca = { value: 0 };
  const foco = { value: new Vector4(-1, -1, 2, 2) }; // retângulo em UV da prancha; fora dele o molde apaga
  // Abertura de cada peça (id do mapa de donos): o poço só acende quando a peça dele sai.
  const abre = { value: new Float32Array(MAX_PECAS) };

  // Fundo único: transparente fora das peças (alphaTest), então assume o recorte da máscara.
  // Grafite acetinado; a luz vem da textura de dados: R parado (respira devagar), B com o pulso
  // que corre pela fase G, do chip para fora (feixes, cabos e dendritos).
  const fundoMat = new MeshStandardMaterial({ map: mapa, emissiveMap: mapaLuz, emissive: AMBAR, emissiveIntensity: 1.6, metalness: 0.5, roughness: 0.45, alphaTest: 0.5 });
  fundoMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTempo = tempo; sh.uniforms.uFoco = foco; sh.uniforms.uDonos = { value: donos }; sh.uniforms.uAbre = abre;
    sh.fragmentShader = `uniform float uTempo; uniform vec4 uFoco; uniform sampler2D uDonos; uniform float uAbre[${MAX_PECAS}];\n` + sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       vec3 codigo = floor(texture2D(uDonos, vEmissiveMapUv).rgb * 255. + .5);
       int dono = int(codigo.r + codigo.g * 256. + .5);
       float aberto = (dono > 0 && dono < ${MAX_PECAS}) ? uAbre[dono] : 0.;
       float dist = length(vEmissiveMapUv - .5);
       float respira = .78 + .22 * sin(uTempo * .8 - dist * 6.);
       float fp = (fract(emissiveColor.g - uTempo * .4) - .5) * 10.;
       float pulso = exp(-fp * fp); // sem pow de base negativa (NaN no Metal)
       totalEmissiveRadiance = emissive * (emissiveColor.r * respira + emissiveColor.b * (.1 + .9 * pulso));
       vec2 dentro = smoothstep(uFoco.xy - .02, uFoco.xy + .01, vEmissiveMapUv) * (1. - smoothstep(uFoco.zw - .01, uFoco.zw + .02, vEmissiveMapUv));
       float realce = dentro.x * dentro.y;
       totalEmissiveRadiance *= aberto * mix(.05, 1., realce);
       diffuseColor.rgb *= mix(.2, 1., realce);`);
  };
  fundoMat.customProgramCacheKey = () => 'molde-fundo';
  const fundo = new Mesh(new PlaneGeometry(W * px, H * px), fundoMat);
  fundo.position.set(X(W / 2), Y(H / 2), fundoZ);
  raiz.add(fundo);

  // Paredes: lateral da extrusão vista por dentro; esquenta perto do fundo.
  const parede = new MeshStandardMaterial({ color: '#0f1214', metalness: 0.6, roughness: 0.5, side: BackSide, emissive: AMBAR });
  parede.onBeforeCompile = (sh) => {
    sh.uniforms.uForca = forca; sh.uniforms.uPoco = { value: [fundoZ, topo] };
    sh.vertexShader = 'varying float vAltura;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAltura = position.z;');
    sh.fragmentShader = 'uniform float uForca; uniform vec2 uPoco; varying float vAltura;\n' + sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float fundo = 1. - clamp((vAltura - uPoco.x) / (uPoco.y - uPoco.x), 0., 1.);
       float f2 = fundo * fundo;
       totalEmissiveRadiance *= uForca * .05 * f2 * f2;`);
  };
  parede.customProgramCacheKey = () => 'molde-parede';
  const nenhum = new MeshBasicMaterial({ visible: false });
  // Boca do poço: fio âmbar baixo, sem contorno dourado forte.
  const boca = new LineBasicMaterial({ color: AMBAR.clone().multiplyScalar(0.9), transparent: true, opacity: 0, toneMapped: false });
  const bocaFoco = boca.clone();
  const objetos = new Map();
  for (const p of pocos) {
    const m = new Mesh(p.parede, [nenhum, parede]);
    const linha = new LineSegments(p.boca, boca);
    raiz.add(m, linha);
    objetos.set(p.nome, { parede: m, linha, uv: p.uv });
  }

  // Chips em relevo no ponto mais interno de cada recorte: corpo acetinado e núcleo quadrado aceso,
  // que respira devagar. A posição chega com o desenho (trabalhador); até lá ficam escondidos.
  const cubo = new BoxGeometry(1, 1, 1), o = new Object3D();
  const corpoChip = new InstancedMesh(cubo, new MeshStandardMaterial({ color: '#181b1f', metalness: 0.7, roughness: 0.32 }), total);
  const fio = new MeshBasicMaterial({ color: new Color(1, 1, 1), toneMapped: false });
  const tampaChip = new InstancedMesh(cubo, fio, total);
  const sumir = new Matrix4().makeScale(0, 0, 0);
  const corChip = new Color();
  for (let i = 0; i < total; i++) { corpoChip.setMatrixAt(i, sumir); tampaChip.setMatrixAt(i, sumir); tampaChip.setColorAt(i, corChip.setRGB(0, 0, 0)); }
  let idDoChip = [];
  const matrizes = [];
  let focoAtual = null;
  const montarChips = (chips) => {
    idDoChip = chips.map((c) => Object.keys(dados.pieces).indexOf(c.nome) + 1);
    chips.forEach((c) => {
      const l = Math.min(Math.max(c.lado * px * 0.62, 0.06), 0.2);
      o.position.set(X(c.x), Y(c.y), fundoZ + l * 0.14); o.scale.set(l, l, l * 0.28); o.updateMatrix();
      const a = o.matrix.clone();
      o.position.z = fundoZ + l * 0.285; o.scale.set(l * 0.38, l * 0.38, l * 0.01); o.updateMatrix();
      matrizes.push([c.nome, a, o.matrix.clone()]);
    });
    focar(focoAtual);
  };
  raiz.add(corpoChip, tampaChip);
  if (estado.chips) queueMicrotask(() => montarChips(estado.chips)); else estado.ouvintes.push(montarChips);

  /** nomes = peças do projeto em destaque, ou null para o molde inteiro. */
  function focar(nomes) {
    focoAtual = nomes;
    const v = [Infinity, Infinity, -Infinity, -Infinity];
    matrizes.forEach(([nome, a, b], i) => {
      const ver = !nomes || nomes.includes(nome);
      corpoChip.setMatrixAt(i, ver ? a : sumir); tampaChip.setMatrixAt(i, ver ? b : sumir);
    });
    corpoChip.instanceMatrix.needsUpdate = tampaChip.instanceMatrix.needsUpdate = true;
    for (const [nome, p] of objetos) {
      const dentro = !nomes || nomes.includes(nome);
      p.linha.material = nomes ? bocaFoco : boca;
      p.linha.visible = dentro;
      if (nomes && dentro) { v[0] = Math.min(v[0], p.uv[0]); v[1] = Math.min(v[1], p.uv[1]); v[2] = Math.max(v[2], p.uv[2]); v[3] = Math.max(v[3], p.uv[3]); }
    }
    if (nomes) foco.value.set(...v); else foco.value.set(-1, -1, 2, 2);
  }

  /** f = abertura geral (0 fechada, nada aceso); pecas[].aberto acende cada poço. */
  function atualizar(f, t, pecas) {
    tempo.value = t; forca.value = suave(0, 1, f);
    for (const p of pecas) if (p.id < MAX_PECAS) abre.value[p.id] = p.aberto;
    const pulso = 0.8 + 0.2 * Math.sin(t * 0.9);
    idDoChip.forEach((id, i) => tampaChip.setColorAt(i, corChip.copy(AMBAR).multiplyScalar(1.1 * (abre.value[id] || 0) * pulso)));
    tampaChip.instanceColor.needsUpdate = true;
    boca.opacity = (foco.value.x > -0.5 ? 0.03 : 0.07) * forca.value;
    bocaFoco.opacity = 0.28 * forca.value;
  }
  return { raiz, atualizar, focar };
}
