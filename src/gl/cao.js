// Monta o CAO (aparência Marx 1) em peças a partir de public/arte/cao.json.
// Mesma extrusão do visualizador da skill relevo-glb, feita no navegador:
// os contornos pesam 18 KB, contra 889 KB do GLB otimizado.
import {
  ExtrudeGeometry, ShapePath, Group, Mesh, Vector3, Box3,
  MeshStandardMaterial, Color,
} from 'three';

// Peças que representam cada projeto (cena 2).
export const PECAS_DO_PROJETO = [
  ['copa', 'faixa'],                                   // escudo-mcp
  ['O-lente', 'O-aro'],                                // crivo-ia
  ['dente-1', 'dente-2', 'dente-3', 'dente-4', 'ponte-1', 'ponte-2', 'ponte-3'], // trilha-controle
];

/** Gera as geometrias uma vez; cada cena cria as próprias malhas por cima delas. */
export function geometrias(dados) {
  const { size, origin, px, lens } = dados;
  const lista = [];
  for (const [nome, subcaminhos] of Object.entries(dados.pieces)) {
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
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    const centro = geo.boundingBox.getCenter(new Vector3());
    // Recentra a geometria na própria peça, para girar cada peça em torno de si.
    geo.translate(-centro.x, -centro.y, 0);
    lista.push({ nome, geo, centro, z: dados.z[nome] || 0 });
  }
  return lista;
}

function areaDe(shape) {
  const p = shape.getPoints();
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j].x + p[i].x) * (p[j].y - p[i].y);
  return a / 2;
}

/** Materiais de uma cena: a prancha como cor, borda de cobre, aro escuro e lâmpada. */
export function materiais(textura) {
  return {
    face: new MeshStandardMaterial({ map: textura, roughness: 0.58, metalness: 0.2, emissiveMap: textura, emissive: new Color(0xffffff), emissiveIntensity: 0.16 }),
    borda: new MeshStandardMaterial({ color: new Color('#ae5515'), metalness: 0.6, roughness: 0.38, emissive: new Color('#ff7a1a'), emissiveIntensity: 0 }),
    aro: new MeshStandardMaterial({ color: new Color('#352017'), metalness: 0.62, roughness: 0.5 }),
    lampada: new MeshStandardMaterial({ map: textura, emissiveMap: textura, emissive: new Color(0xffffff), emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.1 }),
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
  for (const { nome, geo, centro, z } of geos) {
    const ehLente = nome === dados.lens, ehAro = nome === dados.rim;
    const mesh = new Mesh(geo, [ehLente ? mats.lampada : mats.face, ehAro ? mats.aro : mats.borda]);
    mesh.name = nome;
    const casa = new Vector3(centro.x, centro.y, z);
    mesh.position.copy(casa);
    raiz.add(mesh);
    caixa.expandByObject(mesh);
    const dist = Math.hypot(centro.x, centro.y);
    const semente = hash(nome);
    const fundo = ['placa', 'copa', 'aba', 'faixa', 'C-disco', 'O-aro'].includes(nome);
    const saida = new Vector3(
      centro.x * (0.55 + semente * 0.35),
      centro.y * (0.45 + semente * 0.3) + (centro.y > 2 ? 0.6 : 0),
      fundo ? -1.6 - semente * 1.2 : 1.2 + semente * 2.4,
    );
    const giro = new Vector3((semente - 0.5) * 0.9, (hash(nome + 'y') - 0.5) * 1.1, (hash(nome + 'z') - 0.5) * 0.7);
    pecas.push({ mesh, nome, casa, saida, giro, atraso: Math.min(0.32, (5 - Math.min(dist, 5)) * 0.02 + semente * 0.18) });
  }
  return { raiz, pecas, caixa };
}

const curva = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)); // expo out
export const suave = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

/** Posiciona as peças para um grau de abertura t (0..1) e um tempo para a deriva parada. */
export function abrir(cao, t, tempo = 0, deriva = 0) {
  for (const p of cao.pecas) {
    const local = curva(suave(p.atraso, p.atraso + 0.68, t));
    const balanco = deriva * local;
    p.mesh.position.set(
      p.casa.x + p.saida.x * local,
      p.casa.y + p.saida.y * local + Math.sin(tempo * 0.6 + p.atraso * 20) * 0.06 * balanco,
      p.casa.z + p.saida.z * local,
    );
    p.mesh.rotation.set(
      p.giro.x * local + Math.sin(tempo * 0.4 + p.atraso * 9) * 0.05 * balanco,
      p.giro.y * local,
      p.giro.z * local,
    );
  }
}

export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}
