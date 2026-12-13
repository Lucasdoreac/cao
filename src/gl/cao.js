// Monta o CAO (aparência Marx 1) em peças a partir de public/arte/cao.json.
// Mesma extrusão do visualizador da skill relevo-glb, feita no navegador:
// os contornos pesam 18 KB, contra 889 KB do GLB otimizado.
import {
  ExtrudeGeometry, ShapePath, Group, Mesh, Vector3, Box3, Euler, Quaternion,
  MeshStandardMaterial, Color, CanvasTexture, NearestFilter, Float32BufferAttribute, Vector4,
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
  { nome: 'olho-C', de: /^C-/, t: [-2.7, 0.5, 1.7], g: [0.1, -0.55, 0.15], a: 0.12, luz: true },
  { nome: 'olho-O', de: /^O-/, t: [2.7, 0.4, 1.9], g: [0.1, 0.55, -0.15], a: 0.14 },
  { nome: 'nariz', de: /^nariz$/, t: [-0.5, 1.1, 1.2], g: [0.3, 0, 0], a: 0.2, luz: true },
  { nome: 'boca', de: /^(dente|ponte)-/, t: [0, -2.8, 1.9], g: [0.55, 0, 0], a: 0.24, luz: true },
  { nome: 'lado-E', de: /^E-/, t: [-2.4, -0.9, 1.3], g: [0, -0.6, 0.1], a: 0.28 },
  { nome: 'lado-D', de: /^D-/, t: [2.4, -0.9, 1.3], g: [0, 0.6, -0.1], a: 0.3 },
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

/** Gera as geometrias uma vez; cada cena cria as próprias malhas por cima delas. */
export function geometrias(dados) {
  const { size, origin, px, lens } = dados;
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
    geo.computeBoundingBox();
    const centro = geo.boundingBox.getCenter(new Vector3());
    // Recentra a geometria na própria peça, para girar cada peça em torno de si.
    geo.translate(-centro.x, -centro.y, 0);
    const tam = geo.boundingBox.getSize(new Vector3());
    lista.push({ nome, id: ids.get(nome), geo, centro, tam: Math.max(tam.x, tam.y), z: zDe(dados, nome) });
  }
  lista.donos = mapaDeDonos(dados, ids);
  // Centro e raio (em uv da prancha) do disco do C, para o brilho radial da capa.
  const disco = dados.pieces['C-disco'];
  if (disco) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const a of disco) for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); }
    lista.capa = new Vector4((x0 + x1) / 2 / size[0], 1 - (y0 + y1) / 2 / size[1], (x1 - x0) / 2 / size[0], ids.get('C-disco'));
  } else lista.capa = new Vector4(0, 0, 1, -1);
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
  return mapa;
}

// Peças de capa luminosa: o C do olho esquerdo acende por dentro, como a lâmpada do olho direito.
export const CAPAS = /^C-/;

/**
 * A foto só no tampo da peça dona do pixel; avesso escuro, tampo encoberto com a cor vizinha da peça.
 * capa = a peça é uma capa translúcida acesa por dentro: a foto escurece e vira difusor, e a luz
 * âmbar passa mais forte onde o cobre é liso e mais fraca nos rebites e nas juntas.
 */
function soDono(material, donos, capa = null) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDonos = { value: donos };
    if (capa) shader.uniforms.uCapa = { value: capa };
    shader.vertexShader = 'attribute float dono; varying vec3 vDonoUv; varying float vDono;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDonoUv = vec3(uv, normal.z); vDono = dono;');
    shader.fragmentShader = 'uniform sampler2D uDonos; uniform vec4 uCapa; varying vec3 vDonoUv; varying float vDono;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 codigo = floor(texture2D(uDonos, vDonoUv.xy).rgb * 255. + .5);
        bool foto = abs(codigo.r + codigo.g * 256. - vDono) < .25 && vDonoUv.z > .85;
        // Tampo encoberto por outra peça (a lâmina da foice sob o cabo do martelo): copia a cor
        // do pixel mais perto que é da própria peça, em vez de um retângulo escuro. Avesso e
        // laterais seguem metal escuro.
        if (!foto) {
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
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (capa
        // uCapa = centro (uv) e raio do disco, e o id do disco. A letra é a casca acesa: núcleo
        // quente onde o cobre é liso, mais fraco nos rebites; o disco é vidro escuro com brilho
        // radial e as linhas finas da lente. Cor do âmbar fundo (borda) ao âmbar claro (núcleo).
        ? ` float liso = smoothstep(.06, .5, dot(emissiveColor.rgb, vec3(.2126, .7152, .0722)));
            float miolo = 1. - smoothstep(0., 1., length(vDonoUv.xy - uCapa.xy) / uCapa.z);
            bool disco = abs(vDono - uCapa.w) < .25;
            float brilho = disco ? (.1 + .5 * miolo * miolo) * (.86 + .14 * sin(vDonoUv.y * 700.)) : (.35 + .55 * liso) * (.7 + .35 * miolo);
            totalEmissiveRadiance = emissive * mix(vec3(1., .13, .01), vec3(1., .42, .1), clamp(brilho, 0., 1.)) * brilho;
            diffuseColor.rgb *= disco ? .18 : .22;\n`
        : '') + ' if (!foto) totalEmissiveRadiance = vec3(0.);');
  };
  material.customProgramCacheKey = () => (capa ? 'cao-capa' : 'cao-so-dono');
  return material;
}

function areaDe(shape) {
  const p = shape.getPoints();
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j].x + p[i].x) * (p[j].y - p[i].y);
  return a / 2;
}

/** Materiais de uma cena: a prancha como cor, borda de cobre, aro escuro e lâmpada. */
export function materiais(textura, donos, capa) {
  return {
    face: soDono(new MeshStandardMaterial({ map: textura, roughness: 0.58, metalness: 0.2, emissiveMap: textura, emissive: new Color(0xffffff), emissiveIntensity: 0.16 }), donos),
    borda: new MeshStandardMaterial({ color: new Color('#ae5515'), metalness: 0.6, roughness: 0.38, emissive: new Color('#ff7a1a'), emissiveIntensity: 0 }),
    aro: new MeshStandardMaterial({ color: new Color('#352017'), metalness: 0.62, roughness: 0.5 }),
    // Variantes que acendem ao abrir (grupos com luz): o cobre da borda e a foto esquentam.
    faceLuz: soDono(new MeshStandardMaterial({ map: textura, roughness: 0.5, metalness: 0.2, emissiveMap: textura, emissive: new Color('#ffb36b'), emissiveIntensity: 0.16 }), donos),
    bordaLuz: new MeshStandardMaterial({ color: new Color('#ae5515'), metalness: 0.6, roughness: 0.38, emissive: new Color('#ff8a2a'), emissiveIntensity: 0 }),
    lampada: soDono(new MeshStandardMaterial({ map: textura, emissiveMap: textura, emissive: new Color(0xffffff), emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.1 }), donos),
    // Capa luminosa do C: âmbar da lente, abaixo do limiar do bloom no pico (brilho contido).
    capa: soDono(new MeshStandardMaterial({ map: textura, emissiveMap: textura, emissive: new Color(0xffffff), emissiveIntensity: 1, roughness: 0.32, metalness: 0.05 }), donos, capa),
    // Lateral da capa: a luz vaza pela borda da casca.
    capaBorda: new MeshStandardMaterial({ color: new Color('#2a1a10'), metalness: 0.4, roughness: 0.45, emissive: new Color('#ff9a2a'), emissiveIntensity: 0.55 }),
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
    const mesh = new Mesh(geo, [ehLente ? mats.lampada : ehCapa ? mats.capa : luz ? mats.faceLuz : mats.face, ehAro ? mats.aro : ehCapa ? mats.capaBorda : luz ? mats.bordaLuz : mats.borda]);
    mesh.name = nome;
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
    const solta = balanco * (g.espalha ? 1 : 0.5);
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
    cao.mats.capaBorda.emissiveIntensity = 0.55 * k;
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
