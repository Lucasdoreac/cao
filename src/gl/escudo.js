import {
  CatmullRomCurve3, Color, CylinderGeometry, MeshBasicMaterial as Basico, TubeGeometry, DynamicDrawUsage, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Quaternion, Shape, Vector2, Vector3,
} from 'three';
import { POCOS_DO_CHAPEU } from './molde.js';
import { criarAmeacas } from './ameacas.js';
import { criarCerebro } from './cerebro.js';

// O chapéu abre por dentro. A copa fica no lugar como o corpo maciço do escudo; o emblema sobe
// dos próprios poços; cada placa da moldura, da faixa, da aba e da beira sobe sobre pistões que
// saem do poço dela, com o mesmo circuito da face no fundo. Os chifres giram num eixo exposto,
// empurrados por um pistão, e mordem as cargas que chegam de fora.
export const parteDoChapeu = /^(copa$|aba$|faixa-|beira-|moldura-|chifre-|martelo-|foice-)/;
const PLACAS = /^(moldura-|faixa-|beira-|aba$)/;
// Mesmo relevo e mesmo avanço nas quatro peças: o martelo sai unido ao cabo e a foice inteira.
const RELEVO = new Map(['foice-cabo', 'foice-lamina', 'martelo-cabo', 'martelo-cabeca'].map((nome) => [nome, [4.5, .28]]));
const PIVO_CHIFRE = [2.92, 1.23];

const rampa = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/** Contorno da peça em unidades da cena (a geometria guarda os caminhos da prancha). */
function contornoDe(peca, X, Y) {
  const [forma] = peca.mesh.geometry.parameters.shapes;
  return forma.getPoints().map(({ x, y }) => new Vector2(X(x), Y(y)));
}

/** Eixo principal do contorno, para assentar os pistões ao longo da placa. */
function eixoDe(pontos, casa) {
  let xx = 0, yy = 0, xy = 0;
  for (const p of pontos) {
    const x = p.x - casa.x, y = p.y - casa.y;
    xx += x * x; yy += y * y; xy += x * y;
  }
  const a = 0.5 * Math.atan2(2 * xy, xx - yy), dx = Math.cos(a), dy = Math.sin(a);
  let meio = 0;
  for (const p of pontos) meio = Math.max(meio, Math.abs((p.x - casa.x) * dx + (p.y - casa.y) * dy));
  return { dx, dy, meio };
}

/** Para onde cada placa sobe: direção no plano, alcance, avanço em z, giro e atraso. */
function rumoDe(peca) {
  const { nome, casa } = peca;
  const n = Number(nome.match(/\d+$/)?.[0] || 0);
  const fora = (cx, cy) => new Vector2(casa.x - cx, casa.y - cy).normalize();
  if (nome.startsWith('moldura-')) {
    const dir = fora(0, 2.35);
    // A onda começa no topo da copa e desce pelos dois lados.
    return { dir, alcance: .34, z: .6, giro: .72, atraso: .06 + .22 * Math.acos(Math.max(-1, Math.min(1, dir.y))) / Math.PI };
  }
  if (nome.startsWith('faixa-')) return { dir: new Vector2(0, -1), alcance: .1, z: .62, giro: .36, atraso: .27 + .035 * Math.abs(n - 3) };
  if (nome === 'aba') return { dir: new Vector2(0, 1), alcance: .03, z: .3, giro: .1, atraso: .34 };
  return { dir: fora(0, 2.6), alcance: .3, z: .9, giro: .6, atraso: .4 + .03 * Math.abs(n - 3.5) };
}

export function criarEscudo(cao, { bancada = false, molde, cerebro: comCerebro = false }) {
  const { X, Y, fundoZ, topo, pocos } = molde;
  const raiz = new Group();
  raiz.name = 'mecanismo-do-chapeu';
  raiz.visible = false;
  cao.raiz.add(raiz);

  // Corpo maciço: as paredes externas dos poços e da copa, em metal usinado com frisos de cobre.
  const casco = new MeshStandardMaterial({ color: '#2d2a28', metalness: .78, roughness: .4, emissive: '#ff1a10' });
  casco.onBeforeCompile = (sh) => {
    sh.uniforms.uPoco = { value: [fundoZ - .06, topo] };
    sh.vertexShader = 'varying float vAltura;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAltura = position.z;');
    sh.fragmentShader = 'uniform vec2 uPoco; varying float vAltura;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       float h = clamp((vAltura - uPoco.x) / (uPoco.y - uPoco.x), 0., 1.);
       float friso = 1. - smoothstep(.02, .06, abs(fract(h * 4.) - .5) - .38);
       float usinado = .86 + .14 * smoothstep(.3, .7, sin(vAltura * 420.) * .5 + .5);
       diffuseColor.rgb = mix(diffuseColor.rgb * usinado, vec3(.55, .29, .15), friso * .8);`).replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float aro = (h - .97) * 30.;
       totalEmissiveRadiance *= .05 + .25 * exp(-aro * aro);`);
  };
  casco.customProgramCacheKey = () => 'escudo-casco';
  const nenhum = new MeshBasicMaterial({ visible: false });
  for (const p of pocos) if (POCOS_DO_CHAPEU.test(p.nome)) raiz.add(new Mesh(p.parede, [nenhum, casco]));
  const copa = cao.pecas.find((p) => p.nome === 'copa');
  const fundoCopa = copa.casa.z - .062, base = fundoZ - .06;
  const corpo = new ExtrudeGeometry(new Shape(contornoDe(copa, X, Y)), { depth: fundoCopa - base, bevelEnabled: false, curveSegments: 4 });
  corpo.translate(0, 0, base);
  raiz.add(new Mesh(corpo, [nenhum, casco]));

  // Pistões: camisa fixa no fundo do poço, haste cromada até o verso da peça, colar e pino de cobre.
  const placas = cao.pecas.filter((p) => PLACAS.test(p.nome)).map((peca) => {
    const pontos = contornoDe(peca, X, Y);
    const { dx, dy, meio } = eixoDe(pontos, peca.casa);
    const lados = meio > .62 ? [-.5, .5] : [0];
    return { peca, rumo: rumoDe(peca), apoios: lados.map((k) => new Vector3(dx * meio * k, dy * meio * k, -.058)) };
  });
  const chifres = cao.pecas.filter((p) => p.nome.startsWith('chifre-')).map((peca) => {
    const lado = Math.sign(peca.casa.x);
    // O apoio fica no meio do corno; a camisa nasce no fundo do poço, junto à aba.
    return { peca, lado, apoios: [new Vector3(lado * .12, .22, -.058)], chao: [new Vector3(lado * 3.05, 1.42, 0)] };
  });
  const pistoes = [];
  for (const { peca, apoios } of placas) for (const a of apoios) pistoes.push({ peca, apoio: a, chao: new Vector3(peca.casa.x + a.x, peca.casa.y + a.y, 0) });
  for (const { peca, apoios, chao } of chifres) pistoes.push({ peca, apoio: apoios[0], chao: chao[0] });
  const n = pistoes.length;
  const aco = new MeshStandardMaterial({ color: '#34373a', metalness: .82, roughness: .34 });
  // Haste de grafite com um filete aceso, a mesma linguagem das fibras da face.
  const cromo = new MeshStandardMaterial({ color: '#5d5f61', metalness: .85, roughness: .24, emissive: '#ff1810', emissiveIntensity: .35 });
  const cobre = new MeshStandardMaterial({ color: '#bc794b', metalness: .65, roughness: .36, emissive: '#ff2a14', emissiveIntensity: .0 });
  const camisa = new InstancedMesh(new CylinderGeometry(.052, .058, 1, 14), aco, n);
  const haste = new InstancedMesh(new CylinderGeometry(.03, .03, 1, 10), cromo, n);
  const colar = new InstancedMesh(new CylinderGeometry(.07, .07, .045, 16), cobre, n + chifres.length);
  const pino = new InstancedMesh(new CylinderGeometry(.04, .04, .13, 12), cobre, n + chifres.length);
  for (const m of [haste, colar, pino]) m.instanceMatrix.setUsage(DynamicDrawUsage);
  for (const m of [camisa, haste, colar, pino]) { m.frustumCulled = false; raiz.add(m); }
  const Y_ = new Vector3(0, 1, 0), Z_ = new Vector3(0, 0, 1), X_ = new Vector3(1, 0, 0);
  const deitado = new Quaternion().setFromUnitVectors(Y_, X_), giroPino = new Quaternion();
  const mat = new Matrix4(), q = new Quaternion(), v = new Vector3(), s = new Vector3(), a = new Vector3(), b = new Vector3();
  const cilindro = (malha, i, de, ate, largura = 1) => {
    v.subVectors(ate, de);
    const l = Math.max(v.length(), 1e-4);
    q.setFromUnitVectors(Y_, v.divideScalar(l));
    malha.setMatrixAt(i, mat.compose(s.addVectors(de, ate).multiplyScalar(.5), q, a.set(largura, l, largura)));
  };
  const alturaCamisa = topo - .02;
  pistoes.forEach((p, i) => {
    cilindro(camisa, i, b.set(p.chao.x, p.chao.y, fundoZ), s.set(p.chao.x, p.chao.y, alturaCamisa));
  });

  const ameacas = criarAmeacas(cao, { bancada });

  // Abertura total: a copa se recolhe para trás como uma viseira e revela a mente do CAO.
  // A moldura sobe inteira, como um anel só, com uma costura de luz na borda de dentro.
  const mente = comCerebro ? criarCerebro(cao, { centro: new Vector3(0, 2.62, -1.32) }) : null;
  const CENTRO_ANEL = new Vector2(0, 2.35);
  const moldura = placas.filter(({ peca }) => peca.nome.startsWith('moldura-'))
    .sort((x, y) => Number(x.peca.nome.split('-')[1]) - Number(y.peca.nome.split('-')[1]));
  let costura = null;
  if (comCerebro) {
    const pontos = moldura.map(({ peca }) => {
      const d = new Vector2(peca.casa.x, peca.casa.y).sub(CENTRO_ANEL);
      const dentro = d.clone().setLength(Math.max(0, d.length() - .2)).add(CENTRO_ANEL);
      return new Vector3(dentro.x, dentro.y, peca.casa.z - .02);
    });
    costura = new Mesh(new TubeGeometry(new CatmullRomCurve3(pontos), 220, .026, 8),
      new Basico({ color: new Color(3.2, .12, .05), toneMapped: false }));
    costura.name = 'costura-do-anel';
    costura.visible = false;
    cao.raiz.add(costura);
  }
  const dobradica = new Vector3(0, 4.12, copa.casa.z - .06), viseira = new Quaternion(), eixoX = new Vector3(1, 0, 0);
  const pivo = new Vector3(), normal = new Vector3(0, 0, 1), eixo = new Vector3(), deslocamento = new Vector3();
  const pecas = cao.pecas.filter((p) => parteDoChapeu.test(p.nome));

  return (tempo, abertura) => {
    raiz.visible = abertura > .02;
    const fase = (tempo / 3.6) % 1;
    const morder = rampa((fase - .39) / .13) * (1 - rampa((fase - .64) / .24));
    const emblema = rampa(abertura / .62);
    for (const p of pecas) {
      const m = p.mesh, relevo = RELEVO.get(p.nome);
      p.aberto = abertura;
      m.position.copy(p.casa);
      m.quaternion.identity();
      m.scale.set(1, 1, 1);
      m.visible = true;
      if (p === copa && comCerebro) {
        const recolhe = rampa((abertura - .22) / .36);
        viseira.setFromAxisAngle(eixoX, 2.0 * recolhe);
        m.position.sub(dobradica).applyQuaternion(viseira).add(dobradica);
        // Recolhida, desce para dentro do corpo do escudo e sai de vista.
        m.position.z -= 1.1 * recolhe * recolhe;
        m.visible = recolhe < .97;
        m.quaternion.copy(viseira);
      } else if (relevo) {
        // O emblema sai do recorte da copa: o poço por baixo mostra o circuito.
        m.scale.z = 1 + (relevo[0] - 1) * emblema;
        m.position.z += relevo[1] * emblema + (bancada ? .95 : .62) * emblema + .03 * Math.sin(tempo * 1.1) * emblema;
        m.position.y += (bancada ? .12 : .05) * emblema;
      } else if (p.nome.startsWith('chifre-')) {
        const lado = Math.sign(p.casa.x), angulo = lado * .79 * abertura * morder;
        pivo.set(lado * PIVO_CHIFRE[0], PIVO_CHIFRE[1], p.casa.z);
        m.position.z += .34 * abertura;
        m.position.sub(pivo).applyAxisAngle(normal, angulo).add(pivo);
        m.rotateZ(angulo);
      }
    }
    const anel = rampa(abertura / .34);
    for (const { peca, rumo } of placas) {
      const m = peca.mesh;
      if (comCerebro && peca.nome.startsWith('moldura-')) {
        // As 13 barras sobem juntas, como uma peça só, e se abrem um pouco em volta do centro.
        const k = .07 * anel;
        m.position.x += (peca.casa.x - CENTRO_ANEL.x) * k;
        m.position.y += (peca.casa.y - CENTRO_ANEL.y) * k;
        m.position.z += .55 * anel + .02 * Math.sin(tempo * 1.2) * anel;
        continue;
      }
      const curso = rampa((abertura - rumo.atraso) / (.94 - rumo.atraso));
      const respira = .035 * Math.sin(tempo * 1.4 - peca.semente * 9) * curso;
      const z = rumo.z * (bancada ? 1.35 : 1);
      deslocamento.set(rumo.dir.x * rumo.alcance, rumo.dir.y * rumo.alcance, z + respira).multiplyScalar(curso);
      m.position.add(deslocamento);
      // A borda externa levanta primeiro, como uma escotilha.
      eixo.set(rumo.dir.y, -rumo.dir.x, 0);
      m.quaternion.setFromAxisAngle(eixo, rumo.giro * curso);
    }
    const impacto = ameacas(tempo, abertura, fase);
    if (mente) mente(tempo, rampa((abertura - .4) / .42), rampa((abertura - .52) / .4), impacto);
    if (costura) {
      costura.visible = anel > .02;
      const k = 1 + .07 * anel;
      costura.scale.set(k, k, 1);
      costura.position.set(CENTRO_ANEL.x * (1 - k), CENTRO_ANEL.y * (1 - k), .55 * anel + .02 * Math.sin(tempo * 1.2) * anel);
      const pulso = .7 + .3 * Math.sin(tempo * 2.4) + 1.2 * (impacto?.forca || 0);
      costura.material.color.setRGB(3.2 * pulso * anel, .12 * pulso, .05);
    }
    if (!raiz.visible) return;

    pistoes.forEach((p, i) => {
      const m = p.peca.mesh;
      a.copy(p.apoio).applyQuaternion(m.quaternion).add(m.position);
      b.set(p.chao.x, p.chao.y, alturaCamisa);
      cilindro(haste, i, b, a);
      colar.setMatrixAt(i, mat.compose(b, q.setFromUnitVectors(Y_, Z_), s.set(1, 1, 1)));
      // O pino atravessa a placa ao longo dela e acompanha o giro da escotilha.
      giroPino.setFromAxisAngle(Z_, Math.atan2(p.apoio.y, p.apoio.x) || 0).premultiply(m.quaternion).multiply(deitado);
      pino.setMatrixAt(i, mat.compose(a, giroPino, s.set(1, 1, 1)));
    });
    // Eixo das dobradiças dos chifres, do fundo do poço até a peça.
    chifres.forEach(({ peca, lado }, k) => {
      const i = n + k;
      const topoEixo = peca.mesh.position.z - .03;
      a.set(lado * PIVO_CHIFRE[0], PIVO_CHIFRE[1], (fundoZ + topoEixo) / 2);
      colar.setMatrixAt(i, mat.compose(b.set(a.x, a.y, topoEixo), q.setFromUnitVectors(Y_, Z_), s.set(1.25, 1, 1.25)));
      pino.setMatrixAt(i, mat.compose(a, q.setFromUnitVectors(Y_, Z_), s.set(1.15, (topoEixo - fundoZ) / .13, 1.15)));
    });
    cobre.emissiveIntensity = .08 + .5 * morder * abertura;
    cromo.emissiveIntensity = abertura * (.18 + .14 * Math.sin(tempo * 2.2));
    for (const malha of [haste, colar, pino]) malha.instanceMatrix.needsUpdate = true;
  };
}
