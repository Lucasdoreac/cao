// O molde da máscara: embaixo de cada peça há um poço com o recorte exato dela, e no fundo de
// cada poço um circuito desenhado para caber naquele contorno. Não existe chapa retangular atrás.
// Adaptado de ~/.claude/skills/paginas-em-evolucao/scaffolds/cena-em-pecas/modelo/src/gl/cavidades.js.
// As texturas do fundo são desenhadas uma vez em canvas e repartidas entre as três cenas.
import {
  BoxGeometry, BufferGeometry, Float32BufferAttribute, LineBasicMaterial, CanvasTexture, Color,
  ExtrudeGeometry, Group, InstancedMesh, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, BackSide, ShapePath, PlaneGeometry, SRGBColorSpace, Vector4, Matrix4,
} from 'three';
import { suave, REMOVIDAS } from './cao.js';

const AMBAR = new Color('#ffa51f');
const GRAFITE = '#14171a';

function formasDe(aneis) {
  const caminho = new ShapePath();
  for (const pts of aneis) {
    caminho.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) caminho.lineTo(pts[i], pts[i + 1]);
  }
  return caminho.toShapes(true);
}

function caminhoCanvas(aneis, s) {
  const p = new Path2D();
  for (const pts of aneis) {
    p.moveTo(pts[0] * s, pts[1] * s);
    for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i] * s, pts[i + 1] * s);
    p.closePath();
  }
  return p;
}

/** Circuito recortado em cada peça: trilha paralela à borda, vias ligadas a um chip por trilhas a 45°. */
function desenharFundos(ordem, tamanho, lado) {
  const s = lado / Math.max(...tamanho);
  const base = document.createElement('canvas'), luz = document.createElement('canvas');
  base.width = luz.width = Math.round(tamanho[0] * s);
  base.height = luz.height = Math.round(tamanho[1] * s);
  const b = base.getContext('2d'), l = luz.getContext('2d');
  l.fillStyle = '#000'; l.fillRect(0, 0, luz.width, luz.height);
  const corLuz = '#' + AMBAR.getHexString();
  const chips = [];
  for (const { nome, aneis } of ordem) {
    const p = caminhoCanvas(aneis, s);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const a of aneis) for (let i = 0; i < a.length; i += 2) {
      x0 = Math.min(x0, a[i] * s); x1 = Math.max(x1, a[i] * s);
      y0 = Math.min(y0, a[i + 1] * s); y1 = Math.max(y1, a[i + 1] * s);
    }
    const menor = Math.min(x1 - x0, y1 - y0);
    // Ponto mais interno: a amostra mais longe da borda nas quatro direções.
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, folga = -1;
    const passo = Math.max(3, menor / 7);
    const salto = Math.max(2, menor / 32);
    for (let y = y0 + passo / 2; y < y1; y += passo) for (let x = x0 + passo / 2; x < x1; x += passo) {
      if (!b.isPointInPath(p, x, y, 'evenodd')) continue;
      let d = 0;
      while (d < menor && b.isPointInPath(p, x + d, y, 'evenodd') && b.isPointInPath(p, x - d, y, 'evenodd')
        && b.isPointInPath(p, x, y + d, 'evenodd') && b.isPointInPath(p, x, y - d, 'evenodd')) d += salto;
      if (d > folga) { folga = d; cx = x; cy = y; }
    }
    for (const c of [b, l]) { c.save(); c.clip(p, 'evenodd'); }
    b.fillStyle = GRAFITE; b.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    l.fillStyle = '#000'; l.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    // Trilha fina paralela à borda, recuada (traço largo recortado por dentro).
    const t = Math.max(1.2, s * 0.9);
    b.lineWidth = 2 * t * 3.2 + t; b.strokeStyle = '#2a2723'; b.stroke(p);
    b.lineWidth = 2 * t * 3.2 - t; b.strokeStyle = GRAFITE; b.stroke(p);
    b.lineWidth = 2 * t; b.strokeStyle = '#0b0d0f'; b.stroke(p);
    l.lineWidth = 2 * t * 3.2 + t * 0.6; l.strokeStyle = corLuz; l.stroke(p);
    l.lineWidth = 2 * t * 3.2 - t * 0.6; l.strokeStyle = '#000'; l.stroke(p);
    // Vias dentro do contorno ligadas ao chip por trilhas a 45°.
    const g = Math.max(t * 11, menor / 4.5);
    for (let y = y0 + g / 2; y < y1; y += g) for (let x = x0 + g / 2; x < x1; x += g) {
      if (!b.isPointInPath(p, x, y, 'evenodd')) continue;
      if (Math.abs(x - cx) < g * 0.6 && Math.abs(y - cy) < g * 0.6) continue;
      const dx = cx - x, dy = cy - y, diag = Math.min(Math.abs(dx), Math.abs(dy));
      const mx = x + Math.sign(dx) * diag, my = y + Math.sign(dy) * diag;
      for (const [c, cor, w] of [[b, '#2a2723', t * 1.1], [l, corLuz, t * 0.4]]) {
        c.beginPath(); c.moveTo(x, y); c.lineTo(mx, my); c.lineTo(cx, cy);
        c.lineWidth = w; c.strokeStyle = cor; c.stroke();
      }
      b.fillStyle = '#4f4b45'; b.beginPath(); b.arc(x, y, t * 1.3, 0, 7); b.fill();
      l.fillStyle = corLuz; l.beginPath(); l.arc(x, y, t * 0.5, 0, 7); l.fill();
    }
    for (const c of [b, l]) c.restore();
    chips.push({ nome, x: cx / s, y: cy / s, lado: Math.min(folga * 1.15, menor * 0.5) / s });
  }
  return { base, luz, chips };
}

let compartilhado = null;
/** Texturas e geometrias do molde, feitas uma vez para as três cenas. */
function preparar(dados, lado) {
  if (compartilhado) return compartilhado;
  const ordem = Object.entries(dados.pieces).map(([nome, aneis], indice) => ({ nome, aneis, indice, z: dados.z[nome] || 0 }))
    .filter((p) => !REMOVIDAS.includes(p.nome)).sort((a, b) => a.z - b.z || a.indice - b.indice);
  const t0 = performance.now();
  const { base, luz, chips } = desenharFundos(ordem, dados.size, lado);
  performance.measure('hako:molde-desenho', { start: t0 });
  const mapa = new CanvasTexture(base); mapa.colorSpace = SRGBColorSpace; mapa.anisotropy = 4;
  const mapaLuz = new CanvasTexture(luz); mapaLuz.colorSpace = SRGBColorSpace;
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
  compartilhado = { mapa, mapaLuz, chips, pocos, X, Y, fundoZ, topo };
  return compartilhado;
}

/** Cria o molde de uma cena. Vai dentro de cao.raiz, para girar junto com a máscara. */
export function criarMolde(dados, { lado = 2048 } = {}) {
  const { mapa, mapaLuz, chips, pocos, X, Y, fundoZ, topo } = preparar(dados, lado);
  const raiz = new Group();
  const [W, H] = dados.size, px = dados.px;
  const tempo = { value: 0 }, forca = { value: 0 };
  const foco = { value: new Vector4(-1, -1, 2, 2) }; // retângulo em UV da prancha; fora dele o molde apaga

  // Fundo único: transparente fora das peças (alphaTest), então assume o recorte da máscara.
  const fundoMat = new MeshStandardMaterial({ map: mapa, emissiveMap: mapaLuz, emissive: 0xffffff, emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.55, alphaTest: 0.5 });
  fundoMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTempo = tempo; sh.uniforms.uForca = forca; sh.uniforms.uFoco = foco;
    sh.fragmentShader = 'uniform float uTempo; uniform float uForca; uniform vec4 uFoco;\n' + sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float dist = length(vEmissiveMapUv - .5);
       float onda = exp(-pow((fract(dist * 2.6 - uTempo * .4) - .5) * 7., 2.));
       vec2 dentro = smoothstep(uFoco.xy - .02, uFoco.xy + .01, vEmissiveMapUv) * (1. - smoothstep(uFoco.zw - .01, uFoco.zw + .02, vEmissiveMapUv));
       float realce = dentro.x * dentro.y;
       totalEmissiveRadiance *= uForca * (.03 + .9 * onda) * mix(.05, 1., realce);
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
       totalEmissiveRadiance *= uForca * .05 * pow(fundo, 4.);`);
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

  // Chips em relevo no ponto mais interno de cada recorte.
  const cubo = new BoxGeometry(1, 1, 1), o = new Object3D();
  const corpoChip = new InstancedMesh(cubo, new MeshStandardMaterial({ color: '#181b1f', metalness: 0.7, roughness: 0.3 }), chips.length);
  const fio = new MeshBasicMaterial({ color: new Color(0, 0, 0), toneMapped: false });
  const tampaChip = new InstancedMesh(cubo, fio, chips.length);
  const matrizes = [];
  chips.forEach((c, i) => {
    const l = Math.min(Math.max(c.lado * px, 0.09), 0.24);
    o.position.set(X(c.x), Y(c.y), fundoZ + l * 0.14); o.scale.set(l, l, l * 0.28); o.updateMatrix();
    corpoChip.setMatrixAt(i, o.matrix); const a = o.matrix.clone();
    o.position.z = fundoZ + l * 0.285; o.scale.set(l * 0.5, l * 0.03, l * 0.01); o.updateMatrix();
    tampaChip.setMatrixAt(i, o.matrix);
    matrizes.push([c.nome, a, o.matrix.clone()]);
  });
  raiz.add(corpoChip, tampaChip);
  const sumir = new Matrix4().makeScale(0, 0, 0);

  /** nomes = peças do projeto em destaque, ou null para o molde inteiro. */
  function focar(nomes) {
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

  /** f = abertura da máscara (0 fechada, nada aceso; 1 aberta). */
  function atualizar(f, t) {
    tempo.value = t; forca.value = suave(0, 1, f);
    fio.color.copy(AMBAR).multiplyScalar(0.8 * forca.value * (0.75 + 0.25 * Math.sin(t * 2)));
    boca.opacity = (foco.value.x > -0.5 ? 0.03 : 0.07) * forca.value;
    bocaFoco.opacity = 0.28 * forca.value;
  }
  return { raiz, atualizar, focar };
}
