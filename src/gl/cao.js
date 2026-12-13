// Monta o CAO (aparência Marx 1) em peças a partir de public/arte/cao.json.
// Mesma extrusão do visualizador da skill relevo-glb, feita no navegador:
// os contornos pesam 18 KB, contra 889 KB do GLB otimizado.
import {
  ExtrudeGeometry, ShapePath, Group, Mesh, Vector3, Box3, Euler, Quaternion,
  MeshStandardMaterial, Color, CanvasTexture, NearestFilter, Float32BufferAttribute,
} from 'three';

// Peças que representam cada projeto (cena 2).
// escudo-mcp: o emblema sobre a chapa do chapéu; crivo-ia: a lente; trilha-controle: a boca.
export const PECAS_DO_PROJETO = [
  ['copa', 'martelo-cabeca', 'martelo-cabo', 'foice-lamina', 'foice-cabo'],
  ['O-lente', 'O-aro'],
  ['dente-1', 'dente-2', 'dente-3', 'dente-4', 'ponte-1', 'ponte-2', 'ponte-3'],
];

// Peças fixas: só os fundos, a chapa do rosto (placa) e a do chapéu (copa). As chapas têm o
// recorte das peças móveis (scripts/chapa-e-cartaz.py): quando uma peça sobe, o recorte mostra
// o circuito lá atrás. Mesma lista do script.
export const FIXAS = ['placa', 'copa'];

// Grupos que saem juntos, para a máscara não se dispersar em peças soltas.
// t = translação (mundo), g = giro do grupo em volta do centro, a = atraso na rolagem.
// O que fica são os fundos; o resto sobe em grupos. luz = o grupo acende quando abre
// (o C, as ferramentas, o A do nariz e a trilha da boca).
// Martelo e foice sobem juntos do recorte na chapa do chapéu e, abertos, respiram um contra o
// outro (p = giro próprio em z e sentido do afastamento).
// O chapéu é um só: moldura, faixa, aba e beira sobem juntas, separadas do fundo da copa, e as
// barras se afastam umas das outras (espalha = quanto cada barra se afasta do centro do grupo).
const GRUPOS = [
  { nome: 'martelo', de: /^martelo-/, t: [-0.12, 1.45, 1.7], g: [-0.15, 0, 0], p: 0.07, a: 0, luz: true },
  { nome: 'foice', de: /^foice-/, t: [0.14, 1.4, 1.85], g: [-0.15, 0, 0], p: -0.07, a: 0, luz: true },
  { nome: 'chifres', de: /^chifre-/, t: [0, 1.9, 0.9], g: [0, 0, 0], a: 0.02 },
  { nome: 'chapeu', de: /^(aba|faixa-|moldura-|beira-)/, t: [0, 1.05, 1.3], g: [-0.22, 0, 0], a: 0.05, espalha: 0.12 },
  { nome: 'olho-C', de: /^C-/, t: [-3.15, 0.5, 1.7], g: [0.1, -0.55, 0.15], a: 0.12, luz: true },
  { nome: 'olho-O', de: /^O-/, t: [3.12, 0.4, 1.9], g: [0.1, 0.55, -0.15], a: 0.14 },
  { nome: 'nariz', de: /^nariz$/, t: [-0.32, 1.87, 1.26], g: [0.3, 0, 0], a: 0.2, luz: true },
  { nome: 'boca', de: /^(dente|ponte)-/, t: [0, -2.8, 1.9], g: [0.55, 0, 0], a: 0.24, luz: true },
  { nome: 'lado-E', de: /^E-/, t: [-2.66, -1.12, 1.3], g: [0, -0.6, 0.1], a: 0.28 },
  { nome: 'lado-D', de: /^D-/, t: [2.66, -1.12, 1.3], g: [0, 0.6, -0.1], a: 0.3 },
];


// Nenhuma peça é descartada (a lista fica para variações da máscara).
export const REMOVIDAS = [];

// Peças sobrepostas no mesmo z piscavam (o cabo do martelo e a lâmina da foice dividem
// 2736 px² no mesmo plano: a GPU alternava entre as duas). Cada peça ganha um degrau mínimo
// de profundidade na ordem do mapa de donos: a dona do pixel fica na frente.
const DEGRAU = 0.0006;
export function zDe(dados, nome) {
  const z = dados.z[nome] || 0;
  const mesmos = Object.keys(dados.pieces).filter((n) => (dados.z[n] || 0) === z);
  return z + mesmos.indexOf(nome) * DEGRAU;
}

// Medidas de fonte-cao-marx1.png. O traçado automático confundia reflexos dos rebites
// com furos e deixava degraus nas duas pontas. Os rebites são parte da própria fotografia.
const CORTES_C = [37, 119, 188, 248, 320];
function arcoC(inicio, fim, folga) {
  const pontos = [];
  const passos = Math.ceil((fim - inicio) / 4);
  for (const raio of [78 + folga, 46 - folga]) {
    for (let i = 0; i <= passos; i++) {
      const t = raio > 60 ? i / passos : 1 - i / passos;
      const a = (inicio + (fim - inicio) * t) * Math.PI / 180;
      pontos.push(402 + raio * Math.cos(a), 671 + raio * Math.sin(a));
    }
  }
  return pontos;
}

// Mesmo contorno na peça, na chapa e no poço do circuito. Cada junta mede cerca de 3 px.
export const BLOCOS_C = Object.fromEntries(CORTES_C.slice(1).map((fim, i) => [
  `C-inserto-${i + 1}`, [arcoC(CORTES_C[i] + (i ? 1.4 : 0), fim - (i < 3 ? 1.4 : 0), 0)],
]));

// O traçado leu os rebites do emblema como furos: viravam tubos ocos no relevo e ilhas soltas
// no fundo dos poços. Só ficam os vãos reais (o cruzamento do cabo do martelo com a lâmina mede 4094 px²).
export function semRebites(nome, aneis) {
  if (!/^(martelo|foice)-/.test(nome)) return aneis;
  return aneis.filter((anel, i) => {
    if (!i) return true;
    let area = 0;
    for (let k = 0; k < anel.length; k += 2) {
      const j = (k + 2) % anel.length;
      area += anel[k] * anel[j + 1] - anel[j] * anel[k + 1];
    }
    return Math.abs(area / 2) >= 1000;
  });
}

function recortarPlaca(aneis) {
  // Só o anel do olho esquerdo envolve o ponto (402, 671) entre os furos da placa.
  return aneis.map((anel, i) => {
    if (!i) return anel;
    const xs = anel.filter((_, j) => j % 2 === 0), ys = anel.filter((_, j) => j % 2 === 1);
    return Math.min(...xs) < 402 && Math.max(...xs) > 402 &&
      Math.min(...ys) < 671 && Math.max(...ys) > 671 ? arcoC(36, 321, 1.5) : anel;
  });
}

/** Gera as geometrias uma vez; cada cena cria as próprias malhas por cima delas. */
export function geometrias(dados) {
  const { size, origin, px, lens } = dados;
  dados = { ...dados, pieces: { ...Object.fromEntries(Object.entries(dados.pieces).map(([n, a]) => [n, semRebites(n, a)])), ...BLOCOS_C, placa: recortarPlaca(dados.pieces.placa) } };
  const lista = [];
  const ids = new Map(Object.keys(dados.pieces).map((nome, i) => [nome, i + 1]));
  for (const [nome, subcaminhos] of Object.entries(dados.pieces)) {
    if (REMOVIDAS.includes(nome)) continue;
    const caminho = new ShapePath();
    for (const pts of subcaminhos) {
      caminho.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) caminho.lineTo(pts[i], pts[i + 1]);
    }
    const formas = caminho.toShapes(true).filter((s) => Math.abs(areaDe(s)) >= 40);
    if (!formas.length) continue;
    const ehLente = nome === lens;
    const geo = new ExtrudeGeometry(formas, {
      depth: ehLente ? 7 : 6, bevelEnabled: true, bevelSegments: 1,
      bevelThickness: ehLente ? 2 : 0.65, bevelSize: ehLente ? 1.1 : 0.45, curveSegments: 4,
    });
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), d = pos.getZ(i);
      uv.setXY(i, x / size[0], 1 - y / size[1]);
      pos.setXYZ(i, (x - origin[0]) * px, (origin[1] - y) * px, -d * px);
    }
    geo.setAttribute('dono', new Float32BufferAttribute(new Float32Array(pos.count).fill(ids.get(nome)), 1));
    geo.computeVertexNormals();
    // Triângulos degenerados da extrusão (pontos colineares no contorno) ficam com normal nula;
    // o normalize do shader dá NaN num pixel e o bloom espalha um bloco preto (visto no SwiftShader).
    const nor = geo.attributes.normal;
    for (let i = 0; i < nor.count; i++) if (!(Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i)) > 1e-6)) nor.setXYZ(i, 0, 0, 1);
    geo.computeBoundingBox();
    const centro = geo.boundingBox.getCenter(new Vector3());
    // Recentra a geometria na própria peça, para girar cada peça em torno de si.
    geo.translate(-centro.x, -centro.y, 0);
    const tam = geo.boundingBox.getSize(new Vector3());
    lista.push({ nome, id: ids.get(nome), geo, centro, tam: Math.max(tam.x, tam.y), z: zDe(dados, nome) });
  }
  lista.donos = mapaDeDonos(dados, ids);
  lista.capa = px; // escala para a luz local de cada bloco do C, em pixels da prancha
  return lista;
}

/**
 * Mapa de donos: cada pixel da prancha pertence à última peça pintada ali, na ordem de
 * montagem (z crescente). A foto só aparece no tampo da peça dona; embaixo de uma peça que
 * está por cima, o tampo fica metal liso. Sem isso, a placa repetia a boca, o nariz e o C
 * pintados quando essas peças saíam (cópia que ficava para trás).
 */
function mapaDeDonos(dados, ids) {
  const [w, h] = dados.size;
  const tela = document.createElement('canvas');
  tela.width = w; tela.height = h;
  const ctx = tela.getContext('2d');
  // O contorno medido fica um pouco para dentro do desenho; o traço cobre a borda de cobre
  // que sobrava em volta do encaixe vazio.
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.round(w / 128);
  const ordem = Object.keys(dados.pieces).filter((n) => !REMOVIDAS.includes(n)).sort((a, b) => (dados.z[a] || 0) - (dados.z[b] || 0) || ids.get(a) - ids.get(b));
  for (const nome of ordem) {
    const id = ids.get(nome);
    ctx.fillStyle = ctx.strokeStyle = `rgb(${id & 255},${(id >> 8) & 255},0)`;
    ctx.beginPath();
    for (const pts of dados.pieces[nome]) {
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.closePath();
    }
    ctx.fill('evenodd');
    ctx.stroke();
  }
  const mapa = new CanvasTexture(tela);
  mapa.minFilter = mapa.magFilter = NearestFilter;
  mapa.generateMipmaps = false;
  mapa.userData.placa = ids.get('placa');
  return mapa;
}

// O C e o A compartilham a luz interna e a pulsação da borda.
export const CAPAS = /^(?:C-inserto-\d+|nariz)$/;

// Avesso das chapas. Faixas de cobre sobre isolante escovado, em escala da prancha.
const avesso = `
  vec2 mm = vMapUv * 1024.;
  float largura = fwidth(mm.x);
  if (vVerso < -.85) {
    float linha = abs(mod(mm.x, 24.) - 12.);
    float trilha = (1. - smoothstep(.42, .7 + largura, abs(linha - 2.))) *
                   (1. - smoothstep(1., 4., largura));
    float graoMetal = .93 + .07 * sin(mm.y * 2.3);
    diffuseColor.rgb = mix(vec3(.05, .042, .036), vec3(.077, .048, .031), trilha) * graoMetal;
    totalEmissiveRadiance = vec3(.034, .004, .002) * (.4 + trilha);
  }`;

/**
 * Cada bloco tem a origem no próprio centro. A luz acompanha o bloco e alcança também as
 * pontas, onde o mapa de donos pode indicar a peça vizinha. As estrias têm o passo da lente.
 */
function iluminarBloco(material, px) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPx = { value: px };
    shader.vertexShader = 'uniform float uPx; varying vec2 vBloco; varying float vVerso;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vVerso = normal.z; vBloco = position.xy / uPx;');
    shader.fragmentShader = 'varying vec2 vBloco; varying float vVerso;\n' + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float centro = 1. - smoothstep(0., 48., length(vBloco));
        float liso = smoothstep(.025, .24, dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)));
        float estrias = 1. + .14 * sin(vBloco.y * .78);
        vec3 ambar = mix(vec3(1., .20, .012), vec3(1., .54, .14), centro);
        totalEmissiveRadiance = emissive * ambar * (.65 + .95 * centro) * (.65 + .55 * liso) * estrias;
        // Os rebites do C e os dois menores do A permanecem opacos.
        vec2 p = vec2(vMapUv.x, 1. - vMapUv.y) * 1024.;
        float d = min(distance(p, vec2(444., 620.)), distance(p, vec2(402., 608.)));
        d = min(d, min(distance(p, vec2(357., 623.)), distance(p, vec2(339., 671.))));
        d = min(d, min(distance(p, vec2(356., 719.)), distance(p, vec2(402., 734.))));
        d = min(d, distance(p, vec2(444., 720.)));
        float nariz = min(distance(p, vec2(496., 768.)), distance(p, vec2(531., 768.)));
        float vidro = min(smoothstep(5., 8., d), smoothstep(3., 5., nariz));
        totalEmissiveRadiance *= mix(.09, 1., vidro);
        diffuseColor.rgb *= mix(1., .32, vidro); ${avesso}`);
  };
  material.customProgramCacheKey = () => 'cao-bloco';
  return material;
}

/** Foto no tampo da peça dona do pixel, avesso escuro e tampo encoberto com a cor vizinha. */
function soDono(material, donos) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDonos = { value: donos };
    shader.uniforms.uPlaca = { value: donos.userData.placa };
    shader.vertexShader = 'attribute float dono; varying vec3 vDonoUv; varying float vDono;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDonoUv = vec3(uv, normal.z); vDono = dono;');
    shader.fragmentShader = 'uniform sampler2D uDonos; uniform float uPlaca; varying vec3 vDonoUv; varying float vDono;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 codigo = floor(texture2D(uDonos, vDonoUv.xy).rgb * 255. + .5);
        bool foto = abs(codigo.r + codigo.g * 256. - vDono) < .25 && vDonoUv.z > .85;
        // Tampo encoberto por outra peça (a lâmina da foice sob o cabo do martelo): copia a cor
        // do pixel mais perto que é da própria peça, em vez de um retângulo escuro. Avesso e
        // laterais seguem metal escuro.
        // A prancha fotografada traz um aro e a sombra do disco. No lugar deles,
        // estende a textura de chapa lisa que existe no vão da própria letra.
        vec2 tamanho = vec2(textureSize(uDonos, 0));
        vec2 delta = vDonoUv.xy * tamanho - vec2(394., 353.);
        float pesoChapa = abs(vDono - uPlaca) < .25 && vDonoUv.z > .85
          ? 1. - smoothstep(96., 116., length(delta)) : 0.;
        if (pesoChapa > 0.) {
          vec2 metal = (vec2(415., 352.) + delta * vec2(.33, .22)) / tamanho;
          diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, metal).rgb * diffuse, pesoChapa);
        } else if (!foto) {
          vec3 cor = vec3(.064, .062, .059);
          if (vDonoUv.z > .85) {
            vec2 passo = 12. / vec2(textureSize(uDonos, 0));
            bool achou = false;
            for (int r = 1; r <= 5 && !achou; r++) for (int k = 0; k < 8 && !achou; k++) {
              float a = float(k) * .7854 + float(r) * .39;
              vec2 uv2 = vDonoUv.xy + vec2(cos(a), sin(a)) * passo * float(r);
              vec3 c2 = floor(texture2D(uDonos, uv2).rgb * 255. + .5);
              if (abs(c2.r + c2.g * 256. - vDono) < .25) { cor = texture2D(map, uv2).rgb * .92; achou = true; }
            }
          }
          diffuseColor.rgb = cor * diffuse;
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= foto ? 1. - pesoChapa : 0.; float vVerso = vDonoUv.z;' + avesso);
  };
  material.customProgramCacheKey = () => 'cao-so-dono';
  return material;
}

function areaDe(shape) {
  const p = shape.getPoints();
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j].x + p[i].x) * (p[j].y - p[i].y);
  return a / 2;
}

// As laterais são o grupo 1 da extrusão; o grupo 0 conserva o tampo fotografado.
export const LATERAIS_CHAPEU = /^(?:aba$|faixa-|beira-|moldura-|chifre-|martelo-|foice-)/;

function lateralChapeu() {
  const material = new MeshStandardMaterial({
    color: '#ad714a', metalness: .78, roughness: .34,
    emissive: '#ff2520', emissiveIntensity: .11,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vMetalLocal;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vMetalLocal = position;');
    shader.fragmentShader = 'varying vec3 vMetalLocal;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Perfis usinados ao longo da espessura original de 0,06 unidade.
        float camada = clamp(-vMetalLocal.z / .06, 0., 1.);
        float canal = 1. - smoothstep(.025, .055, abs(camada - .50));
        float junta = 1. - smoothstep(.025, .055, abs(camada - .20));
        // Escovado suave: frequência alta serrilhava a borda vista de lado.
        float escovado = .97 + .03 * sin(vMetalLocal.z * 260.);
        vec3 cobre = mix(vec3(.34, .16, .08), vec3(.72, .40, .20), smoothstep(.55, .9, camada));
        cobre = mix(cobre, vec3(.065, .048, .04), max(canal * .85, junta * .6));
        diffuseColor.rgb = cobre * escovado;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // x*x, não pow: pow de base negativa dá NaN no Metal (pontos pretos e bloom sujo).
        float dz = (vMetalLocal.z + .031) * 95.;
        float reflexo = exp(-dz * dz);
        totalEmissiveRadiance *= .25 + .75 * reflexo;`);
  };
  material.customProgramCacheKey = () => 'cao-lateral-chapeu';
  return material;
}

/** Materiais de uma cena: a prancha como cor, borda de cobre, aro escuro e lâmpada. */
export function materiais(textura, donos, px) {
  return {
    face: soDono(new MeshStandardMaterial({ map: textura, roughness: 0.58, metalness: 0.2, emissiveMap: textura, emissive: new Color(0xffffff), emissiveIntensity: 0.16 }), donos),
    borda: new MeshStandardMaterial({ color: new Color('#ae5515'), metalness: 0.6, roughness: 0.38, emissive: new Color('#ff7a1a'), emissiveIntensity: 0 }),
    bordaChapeu: lateralChapeu(),
    aro: new MeshStandardMaterial({ color: new Color('#352017'), metalness: 0.62, roughness: 0.5 }),
    // Variantes que acendem ao abrir (grupos com luz): o cobre da borda e a foto esquentam.
    faceLuz: soDono(new MeshStandardMaterial({ map: textura, roughness: 0.5, metalness: 0.2, emissiveMap: textura, emissive: new Color('#ffb36b'), emissiveIntensity: 0.16 }), donos),
    bordaLuz: new MeshStandardMaterial({ color: new Color('#ae5515'), metalness: 0.6, roughness: 0.38, emissive: new Color('#ff8a2a'), emissiveIntensity: 0 }),
    lampada: soDono(new MeshStandardMaterial({ map: textura, emissiveMap: textura, emissive: new Color(0xffffff), emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.1 }), donos),
    // Um núcleo âmbar por bloco, com a mesma pulsação da lente.
    capa: iluminarBloco(new MeshStandardMaterial({ map: textura, emissive: new Color(0xffffff), emissiveIntensity: 1, roughness: 0.32, metalness: 0.05 }), px),
    // Lateral da capa: a luz vaza pela borda da casca.
    capaBorda: new MeshStandardMaterial({ color: new Color('#2a1a10'), metalness: 0.4, roughness: 0.45, emissive: new Color('#ff9a2a'), emissiveIntensity: 0.22 }),
  };
}

/**
 * Cria o CAO numa cena. Cada peça guarda a casa (posição montada) e uma direção de saída.
 * `abrir(t)` desmonta: t=0 montado, t=1 aberto. Ordem: de fora para dentro, chapéu primeiro.
 */
export function criarCao(geos, mats, dados) {
  const raiz = new Group();
  const pecas = [];
  const caixa = new Box3();
  const grupos = new Map();
  for (const { nome, id, geo, centro, z } of geos) {
    const ehLente = nome === dados.lens, ehAro = nome === dados.rim, ehCapa = CAPAS.test(nome);
    const grupo = FIXAS.includes(nome) ? null : GRUPOS.find((g) => g.de.test(nome)) || null;
    const luz = grupo?.luz && mats.faceLuz;
    const mesh = new Mesh(geo, [ehLente ? mats.lampada : ehCapa ? mats.capa : luz ? mats.faceLuz : mats.face, LATERAIS_CHAPEU.test(nome) ? mats.bordaChapeu : ehAro ? mats.aro : ehCapa ? mats.capaBorda : luz ? mats.bordaLuz : mats.borda]);
    mesh.name = nome;
    // O disco mantém o ID e o pivô original do grupo, sem cobrir o vão do C.
    if (nome === 'C-disco') mesh.visible = false;
    const casa = new Vector3(centro.x, centro.y, z);
    mesh.position.copy(casa);
    raiz.add(mesh);
    caixa.expandByObject(mesh);
    const peca = { mesh, nome, id, aberto: 0, casa, grupo, semente: hash(nome), atraso: grupo ? grupo.a : 0, fora: new Vector3() };
    if (grupo) { if (!grupos.has(grupo)) grupos.set(grupo, []); grupos.get(grupo).push(peca); }
    pecas.push(peca);
  }
  // Centro de cada grupo; o pivô do giro é o do próprio grupo ou o do grupo indicado (chapéu).
  const centros = new Map();
  for (const [g, lista] of grupos) centros.set(g, lista.reduce((a, p) => a.add(p.casa), new Vector3()).divideScalar(lista.length));
  for (const [g, lista] of grupos) {
    // O grupo sai inteiro; cada peça ainda tem o próprio balanço (abrir) e, no chapéu, a direção
    // em que a barra se afasta do centro.
    for (const p of lista) {
      p.pivo = centros.get(g.pivoDe || g) || centros.get(g); p.centro = centros.get(g);
      if (g.espalha) p.fora.set(p.casa.x - p.centro.x, p.casa.y - p.centro.y, 0);
    }
  }
  return { raiz, pecas, caixa, mats };
}

const curva = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)); // expo out
export const suave = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

const _q = new Quaternion(), _qp = new Quaternion(), _qi = new Quaternion(), _e = new Euler(), _ei = new Euler(), _v = new Vector3();
/**
 * Posiciona as peças para um grau de abertura t (0..1). Cada grupo sai inteiro e gira em volta
 * do pivô; o emblema ainda gira um pouco em volta do próprio centro. Aberto, o chapéu flutua
 * devagar (deriva) e martelo e foice respiram um contra o outro.
 */
export function abrir(cao, t, tempo = 0, deriva = 0) {
  let acesa = 0;
  for (const p of cao.pecas) {
    if (p.grupo?.luz) acesa = Math.max(acesa, p.aberto);
    if (!p.grupo) { p.mesh.position.copy(p.casa); p.mesh.rotation.set(0, 0, 0); p.aberto = 0; continue; }
    const g = p.grupo, base = g.pivoDe || g;
    const local = curva(suave(p.atraso, p.atraso + 0.62, t));
    p.aberto = local;
    const balanco = deriva * local;
    const fase = base.a * 30 + (g.p ? 0 : 1); // martelo e foice flutuam em fase
    const respira = g.p ? Math.sin(tempo * 1.1) * 0.5 + 0.5 : 0; // 0..1, só no emblema
    _e.set(g.g[0] * local + Math.sin(tempo * 0.5 + fase) * 0.035 * balanco, g.g[1] * local + Math.sin(tempo * 0.37 + fase) * 0.03 * balanco, g.g[2] * local);
    _q.setFromEuler(_e);
    _qp.setFromAxisAngle(_v.set(0, 0, 1), (g.p || 0) * local * (0.6 + 0.4 * respira));
    _v.copy(p.casa).sub(p.centro).applyQuaternion(_qp).add(p.centro).sub(p.pivo).applyQuaternion(_q);
    // Martelo e foice se afastam e voltam, devagar, um contra o outro.
    const tx = g.t[0] + (g.p ? -Math.sign(g.p) * 0.1 * respira * balanco : 0);
    const tz = g.t[2];
    // Balanço próprio de cada peça dentro do grupo: deriva e giro pequenos, cada um no seu ritmo.
    const s = p.semente * 6.283, ritmo = 0.7 + p.semente * 0.6;
    // O C oscila inteiro para que os quatro blocos nunca cubram as próprias juntas.
    const solta = g.nome === 'olho-C' ? 0 : balanco * (g.espalha ? 1 : 0.5);
    const ox = Math.sin(tempo * ritmo + s) * 0.035 * solta;
    const oy = Math.sin(tempo * ritmo * 0.8 + s * 1.7) * 0.03 * solta;
    const oz = Math.sin(tempo * ritmo * 0.6 + s * 2.3) * 0.06 * solta;
    // No chapéu, as barras se afastam do centro do grupo e respiram um pouco.
    const abre = g.espalha ? g.espalha * local * (1 + 0.15 * Math.sin(tempo * 0.5 + s) * balanco) : 0;
    p.mesh.position.set(
      p.pivo.x + _v.x + tx * local + p.fora.x * abre + ox,
      p.pivo.y + _v.y + g.t[1] * local + Math.sin(tempo * 0.6 + fase) * 0.09 * balanco + p.fora.y * abre + oy,
      p.pivo.z + _v.z + tz * local + oz,
    );
    _ei.set(Math.sin(tempo * ritmo * 0.9 + s) * 0.05 * solta, Math.sin(tempo * ritmo * 0.7 + s * 1.3) * 0.05 * solta, Math.sin(tempo * ritmo * 0.5 + s * 0.7) * 0.04 * solta);
    _qi.setFromEuler(_ei);
    p.mesh.quaternion.multiplyQuaternions(_q, _qp).multiply(_qi);
  }
  // Os grupos com luz acendem conforme abrem (o valor é do quadro anterior: diferença invisível).
  if (cao.mats?.capa) {
    // A capa respira junto com a lente e sobe um pouco quando o C sai.
    const capa = cao.pecas.find((p) => CAPAS.test(p.nome));
    const k = cao.mats.lampada.emissiveIntensity / 1.6;
    cao.mats.capa.emissiveIntensity = k * (1 + 0.18 * (capa ? capa.aberto : 0));
    cao.mats.capaBorda.emissiveIntensity = 0.22 * k;
  }
  if (cao.mats?.faceLuz) {
    const pulso = 0.85 + 0.15 * Math.sin(tempo * 1.6);
    cao.mats.faceLuz.emissiveIntensity = 0.16 + 0.55 * acesa * pulso;
    cao.mats.bordaLuz.emissiveIntensity = 1.1 * acesa * pulso;
  }
}

export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}
