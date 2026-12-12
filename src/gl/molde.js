// O molde da máscara: embaixo de cada peça há um poço com o recorte exato dela, e no fundo de
// cada poço um circuito desenhado para caber naquele contorno. Não existe chapa retangular atrás.
// Adaptado de ~/.claude/skills/paginas-em-evolucao/scaffolds/cena-em-pecas/modelo/src/gl/cavidades.js.
// As texturas do fundo são desenhadas uma vez em canvas e repartidas entre as três cenas.
import {
  BoxGeometry, BufferGeometry, Float32BufferAttribute, LineBasicMaterial, CanvasTexture, Color,
  ExtrudeGeometry, Group, InstancedMesh, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, BackSide, ShapePath, PlaneGeometry, SRGBColorSpace, Vector4, Matrix4,
} from 'three';
import { suave, REMOVIDAS, FIXAS } from './cao.js';

const AMBAR = new Color('#ffa51f');
const MAX_PECAS = 64;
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

/** Gerador determinístico (mesma placa a cada visita). */
function sorteio(semente) {
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) { h ^= semente.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}

/**
 * Placa de circuito recortada em cada peça (estilo cyber, sem engrenagens): máscara de solda
 * escura com malha de pontos, trilha de guarda paralela à borda, um chip com pernas no ponto
 * mais interno, barramentos de três trilhas que saem do chip, dobram a 45° e terminam em vias,
 * e componentes pequenos espalhados. `base` é a cor; `luz` diz o que acende (só cobre exposto).
 */
function desenharFundos(ordem, tamanho, lado) {
  const s = lado / Math.max(...tamanho);
  const base = document.createElement('canvas'), luz = document.createElement('canvas');
  base.width = luz.width = Math.round(tamanho[0] * s);
  base.height = luz.height = Math.round(tamanho[1] * s);
  const b = base.getContext('2d'), l = luz.getContext('2d');
  l.fillStyle = '#000'; l.fillRect(0, 0, luz.width, luz.height);
  b.lineCap = l.lineCap = 'round'; b.lineJoin = l.lineJoin = 'round';
  const corLuz = '#' + AMBAR.getHexString();
  const cobre = '#3a3128', mascara = '#0a0d10', ponto = '#161b20';
  const chips = [];
  for (const { nome, aneis } of ordem) {
    const p = caminhoCanvas(aneis, s);
    const dentro = (x, y) => b.isPointInPath(p, x, y, 'evenodd');
    const r = sorteio(nome);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const a of aneis) for (let i = 0; i < a.length; i += 2) {
      x0 = Math.min(x0, a[i] * s); x1 = Math.max(x1, a[i] * s);
      y0 = Math.min(y0, a[i + 1] * s); y1 = Math.max(y1, a[i + 1] * s);
    }
    const menor = Math.min(x1 - x0, y1 - y0);
    const t = Math.max(1, s * 0.75); // largura de uma trilha
    // Ponto mais interno: a amostra mais longe da borda nas quatro direções.
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, folga = -1;
    const passo = Math.max(3, menor / 7), salto = Math.max(2, menor / 32);
    for (let y = y0 + passo / 2; y < y1; y += passo) for (let x = x0 + passo / 2; x < x1; x += passo) {
      if (!dentro(x, y)) continue;
      let d = 0;
      while (d < menor && dentro(x + d, y) && dentro(x - d, y) && dentro(x, y + d) && dentro(x, y - d)) d += salto;
      if (d > folga) { folga = d; cx = x; cy = y; }
    }
    for (const c of [b, l]) { c.save(); c.clip(p, 'evenodd'); }
    b.fillStyle = mascara; b.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    // Malha de pontos da máscara de solda.
    b.fillStyle = ponto;
    const gp = Math.max(4, t * 5);
    for (let y = y0; y < y1; y += gp) for (let x = x0; x < x1; x += gp) b.fillRect(x, y, t * 0.6, t * 0.6);
    // Trilha de guarda paralela à borda, recuada.
    const recuo = t * 5;
    b.lineWidth = 2 * recuo + t; b.strokeStyle = cobre; b.stroke(p);
    b.lineWidth = 2 * recuo - t; b.strokeStyle = mascara; b.stroke(p);
    l.lineWidth = 2 * recuo + t * 0.5; l.strokeStyle = corLuz; l.stroke(p);
    l.lineWidth = 2 * recuo - t * 0.5; l.strokeStyle = '#000'; l.stroke(p);

    // Chip com pernas.
    const meio = Math.max(t * 3, Math.min(folga * 0.5, menor * 0.2));
    const trilha = (pts, larg = t) => {
      for (const [c, cor, w] of [[b, cobre, larg * 1.4], [l, corLuz, larg * 0.55]]) {
        c.beginPath(); c.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
        c.lineWidth = w; c.strokeStyle = cor; c.stroke();
      }
    };
    const via = (x, y, raio = t * 1.6) => {
      b.fillStyle = '#5a5047'; b.beginPath(); b.arc(x, y, raio, 0, 7); b.fill();
      b.fillStyle = mascara; b.beginPath(); b.arc(x, y, raio * 0.45, 0, 7); b.fill();
      l.fillStyle = corLuz; l.beginPath(); l.arc(x, y, raio * 0.7, 0, 7); l.fill();
      l.fillStyle = '#000'; l.beginPath(); l.arc(x, y, raio * 0.35, 0, 7); l.fill();
    };
    // Barramentos: três trilhas paralelas por direção; reto, dobra a 45°, segue até perto da borda.
    const direcoes = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    const n = meio > t * 6 ? 3 : 1;
    for (const [dx, dy] of direcoes) {
      if (r() < 0.25) continue;
      const comp = Math.hypot(dx, dy), ux = dx / comp, uy = dy / comp, nx = -uy, ny = ux;
      const gira = r() < 0.5 ? 1 : -1; // lado da dobra
      const vx = (ux - gira * nx) / Math.SQRT2, vy = (uy - gira * ny) / Math.SQRT2;
      for (let k = 0; k < n; k++) {
        const o = (k - (n - 1) / 2) * t * 3;
        let x = cx + ux * meio + nx * o, y = cy + uy * meio + ny * o;
        if (!dentro(x, y)) continue;
        const pts = [x, y];
        const reto = meio * (0.6 + r() * 0.8) + k * t * 2;
        let andou = 0, dobrou = false;
        const st = t * 2;
        for (let i = 0; i < 400; i++) {
          const ax = dobrou ? vx : ux, ay = dobrou ? vy : uy;
          const qx = x + ax * st, qy = y + ay * st;
          // Para antes da trilha de guarda.
          if (!dentro(qx + ax * recuo * 1.4, qy + ay * recuo * 1.4)) break;
          x = qx; y = qy; andou += st;
          if (!dobrou && andou > reto) { dobrou = true; pts.push(x, y); }
        }
        pts.push(x, y);
        if (pts.length >= 4 && Math.hypot(x - pts[0], y - pts[1]) > t * 4) { trilha(pts); via(x, y); }
      }
    }
    // Componentes pequenos (resistores e capacitores) em pontos livres.
    for (let i = 0; i < Math.min(14, (menor / (t * 14)) ** 2); i++) {
      const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0);
      if (!dentro(x, y) || Math.hypot(x - cx, y - cy) < meio * 1.6) continue;
      const w = t * (3 + r() * 3), h = t * 1.6, deitado = r() < 0.5;
      const [cw, ch] = deitado ? [w, h] : [h, w];
      b.fillStyle = '#4b4239'; b.fillRect(x - cw / 2, y - ch / 2, cw, ch);
      b.fillStyle = '#16191c'; b.fillRect(x - cw / 2 + (deitado ? t : 0), y - ch / 2 + (deitado ? 0 : t), cw - (deitado ? 2 * t : 0), ch - (deitado ? 0 : 2 * t));
      l.fillStyle = corLuz; l.globalAlpha = 0.5;
      l.fillRect(x - cw / 2, y - ch / 2, deitado ? t : cw, deitado ? ch : t);
      l.fillRect(deitado ? x + cw / 2 - t : x - cw / 2, deitado ? y - ch / 2 : y + ch / 2 - t, deitado ? t : cw, deitado ? ch : t);
      l.globalAlpha = 1;
    }
    // Corpo do chip e pernas (por cima dos barramentos).
    b.fillStyle = '#2a2520'; b.fillRect(cx - meio - t, cy - meio - t, 2 * meio + 2 * t, 2 * meio + 2 * t);
    const pernas = Math.max(2, Math.round(meio / (t * 2)));
    l.fillStyle = corLuz;
    for (let i = 0; i < pernas; i++) {
      const f = -meio + (i + 0.5) * (2 * meio / pernas);
      for (const [px, py, pw, ph] of [[cx + f - t * 0.4, cy - meio - t * 2.2, t * 0.8, t * 2], [cx + f - t * 0.4, cy + meio + t * 0.2, t * 0.8, t * 2],
        [cx - meio - t * 2.2, cy + f - t * 0.4, t * 2, t * 0.8], [cx + meio + t * 0.2, cy + f - t * 0.4, t * 2, t * 0.8]]) {
        b.fillStyle = '#6a5d50'; b.fillRect(px, py, pw, ph);
        l.fillRect(px, py, pw, ph);
      }
    }
    b.fillStyle = '#0d0f11'; b.fillRect(cx - meio, cy - meio, 2 * meio, 2 * meio);
    for (const c of [b, l]) c.restore();
    chips.push({ nome, x: cx / s, y: cy / s, lado: (meio * 2) / s });
  }
  return { base, luz, chips };
}

let compartilhado = null;
/** Texturas e geometrias do molde, feitas uma vez para as três cenas. */
function preparar(dados, lado) {
  if (compartilhado) return compartilhado;
  // Poços só onde há chapa por trás (dados.pocos, gerado por scripts/chapa-e-cartaz.py).
  const nomes = Object.keys(dados.pieces);
  const ordem = Object.entries(dados.pocos || dados.pieces).map(([nome, aneis]) => ({ nome, aneis, indice: nomes.indexOf(nome), z: dados.z[nome] || 0 }))
    .filter((p) => !REMOVIDAS.includes(p.nome) && !FIXAS.includes(p.nome)).sort((a, b) => a.z - b.z || a.indice - b.indice);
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
export function criarMolde(dados, { lado = 2048, donos } = {}) {
  const { mapa, mapaLuz, chips, pocos, X, Y, fundoZ, topo } = preparar(dados, lado);
  const raiz = new Group();
  const [W, H] = dados.size, px = dados.px;
  const tempo = { value: 0 }, forca = { value: 0 };
  const foco = { value: new Vector4(-1, -1, 2, 2) }; // retângulo em UV da prancha; fora dele o molde apaga
  // Abertura de cada peça (id do mapa de donos): o poço só acende quando a peça dele sai.
  const abre = { value: new Float32Array(MAX_PECAS) };

  // Fundo único: transparente fora das peças (alphaTest), então assume o recorte da máscara.
  const fundoMat = new MeshStandardMaterial({ map: mapa, emissiveMap: mapaLuz, emissive: 0xffffff, emissiveIntensity: 1.7, metalness: 0.4, roughness: 0.55, alphaTest: 0.5 });
  fundoMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTempo = tempo; sh.uniforms.uFoco = foco; sh.uniforms.uDonos = { value: donos }; sh.uniforms.uAbre = abre;
    sh.fragmentShader = `uniform float uTempo; uniform vec4 uFoco; uniform sampler2D uDonos; uniform float uAbre[${MAX_PECAS}];\n` + sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       vec3 codigo = floor(texture2D(uDonos, vEmissiveMapUv).rgb * 255. + .5);
       int dono = int(codigo.r + codigo.g * 256. + .5);
       float aberto = (dono > 0 && dono < ${MAX_PECAS}) ? uAbre[dono] : 0.;
       float dist = length(vEmissiveMapUv - .5);
       float onda = exp(-pow((fract(dist * 2.6 - uTempo * .4) - .5) * 7., 2.));
       vec2 dentro = smoothstep(uFoco.xy - .02, uFoco.xy + .01, vEmissiveMapUv) * (1. - smoothstep(uFoco.zw - .01, uFoco.zw + .02, vEmissiveMapUv));
       float realce = dentro.x * dentro.y;
       totalEmissiveRadiance *= aberto * (.45 + 1.2 * onda) * mix(.05, 1., realce);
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
  const fio = new MeshBasicMaterial({ color: new Color(1, 1, 1), toneMapped: false });
  const tampaChip = new InstancedMesh(cubo, fio, chips.length);
  const idDoChip = chips.map((c) => Object.keys(dados.pieces).indexOf(c.nome) + 1);
  const corChip = new Color();
  chips.forEach((_, i) => tampaChip.setColorAt(i, corChip.setRGB(0, 0, 0)));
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

  /** f = abertura geral (0 fechada, nada aceso); pecas[].aberto acende cada poço. */
  function atualizar(f, t, pecas) {
    tempo.value = t; forca.value = suave(0, 1, f);
    for (const p of pecas) if (p.id < MAX_PECAS) abre.value[p.id] = p.aberto;
    const pulso = 0.75 + 0.25 * Math.sin(t * 2);
    idDoChip.forEach((id, i) => tampaChip.setColorAt(i, corChip.copy(AMBAR).multiplyScalar(1.3 * (abre.value[id] || 0) * pulso)));
    tampaChip.instanceColor.needsUpdate = true;
    boca.opacity = (foco.value.x > -0.5 ? 0.03 : 0.07) * forca.value;
    bocaFoco.opacity = 0.28 * forca.value;
  }
  return { raiz, atualizar, focar };
}
