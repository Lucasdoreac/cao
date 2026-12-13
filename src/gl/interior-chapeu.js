import {
  BoxGeometry, BufferGeometry, Color, DynamicDrawUsage, ExtrudeGeometry, Float32BufferAttribute,
  Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Shape, Vector2,
} from 'three';
import { suave } from './cao.js';

const RECORTES = /^(moldura-|faixa-|beira-)/;
const GRAFITE = '#292725', COBRE = '#855937', PINO = '#c8a880', PLACA = '#343831';
const PISO = -0.105;

function contornoDe(peca) {
  const [forma] = peca.mesh.geometry.parameters.shapes;
  const pontos = [];
  // A geometria guarda os caminhos da prancha, antes de recentrar cada peça.
  for (const { x, y } of forma.getPoints()) {
    const ponto = new Vector2((x - 514) * 0.01, (540 - y) * 0.01);
    if (!pontos.length || ponto.distanceToSquared(pontos.at(-1)) > 0.025 ** 2) pontos.push(ponto);
  }
  if (pontos.length > 3 && pontos[0].distanceToSquared(pontos.at(-1)) <= 0.025 ** 2) pontos.pop();
  return pontos;
}

function dentro(contorno, x, y) {
  let encontrou = false;
  for (let i = 0, j = contorno.length - 1; i < contorno.length; j = i++) {
    const a = contorno[i], b = contorno[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) encontrou = !encontrou;
  }
  return encontrou;
}

// Procura um trecho reto dentro do recorte para os contatos, independente da rotação da barra.
function assento(contorno, casa) {
  let xx = 0, yy = 0, xy = 0, alcance = 0;
  for (const p of contorno) {
    const x = p.x - casa.x, y = p.y - casa.y;
    xx += x * x;
    yy += y * y;
    xy += x * y;
    alcance = Math.max(alcance, Math.hypot(x, y));
  }
  const angulo = 0.5 * Math.atan2(2 * xy, xx - yy);
  const dx = Math.cos(angulo), dy = Math.sin(angulo);
  let melhor = null, maior = 0;
  for (const lado of [0, -0.07, 0.07, -0.14, 0.14, -0.21, 0.21]) {
    let inicio = 0, comprimento = 0;
    for (let t = -alcance; t <= alcance; t += 0.034) {
      const x = casa.x + t * dx - lado * dy, y = casa.y + t * dy + lado * dx;
      if (!dentro(contorno, x - 0.046 * dy, y + 0.046 * dx) || !dentro(contorno, x + 0.046 * dy, y - 0.046 * dx)) {
        comprimento = 0;
        continue;
      }
      if (!comprimento) inicio = t;
      comprimento += 0.034;
      if (comprimento > maior) {
        maior = comprimento;
        const meio = (inicio + t) / 2;
        melhor = { x: casa.x + meio * dx - lado * dy, y: casa.y + meio * dy + lado * dx, dx, dy, angulo, comprimento };
      }
    }
  }
  return melhor;
}

function montarCarcaca(paineis) {
  const posicoes = [], normais = [], cores = [];
  for (const [i, { contorno, casa, nome }] of paineis.entries()) {
    const eCopa = nome === 'copa', eAba = nome === 'aba';
    const ajuste = i * 0.0007;
    const camadas = [
      [eCopa || eAba ? 0.992 : 0.95, eCopa || eAba ? -0.37 : -0.31, 0.12, '#504037', '#453331'],
      [eCopa || eAba ? 0.965 : 0.88, eCopa || eAba ? -0.237 : -0.198, eCopa || eAba ? 0.126 : 0.079, eCopa ? PLACA : '#302d2b', COBRE],
    ];
    for (const [escala, z, profundidade, tampa, lado] of camadas) {
      const forma = new Shape(contorno.map(({ x, y }) => new Vector2(casa.x + (x - casa.x) * escala, casa.y + (y - casa.y) * escala)));
      const volume = new ExtrudeGeometry(forma, { depth: profundidade, bevelEnabled: true, bevelThickness: 0.010, bevelSize: 0.009, bevelSegments: 1, curveSegments: 1 });
      const p = volume.attributes.position, n = volume.attributes.normal;
      const coresDaCamada = [new Color(tampa), new Color(lado)];
      for (const { start, count, materialIndex } of volume.groups) {
        const cor = coresDaCamada[materialIndex];
        for (let v = start; v < start + count; v++) {
          posicoes.push(p.getX(v), p.getY(v), p.getZ(v) + z + ajuste);
          normais.push(n.getX(v), n.getY(v), n.getZ(v));
          cores.push(cor.r, cor.g, cor.b);
        }
      }
      volume.dispose();
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(posicoes, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(normais, 3));
  geo.setAttribute('color', new Float32BufferAttribute(cores, 3));
  return new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, metalness: 0.46, roughness: 0.42, emissive: '#100b08' }));
}

export function criarInteriorChapeu(cao) {
  const raizes = cao.pecas.filter(({ nome }) => nome === 'copa' || nome === 'aba' || RECORTES.test(nome));
  const paineis = raizes.map((peca) => ({ nome: peca.nome, casa: peca.casa, contorno: contornoDe(peca) }));
  const nucleo = paineis.find(({ nome }) => nome === 'copa').contorno;
  const raiz = new Group();
  raiz.name = 'interior-do-chapeu';
  raiz.visible = false;
  raiz.add(montarCarcaca(paineis));
  cao.raiz.add(raiz);

  const detalhes = new Group();
  raiz.add(detalhes);
  const blocos = [], rotas = [];
  const caixa = (x, y, z, largura, altura, fundo, cor, angulo = 0) => blocos.push({ x, y, z, largura, altura, fundo, cor, angulo });

  function trilha(pontos, z, largura) {
    const trechos = [];
    let total = 0;
    for (let i = 1; i < pontos.length; i++) {
      const [x, y] = pontos[i - 1], [xf, yf] = pontos[i];
      const dx = xf - x, dy = yf - y, comprimento = Math.hypot(dx, dy), angulo = Math.atan2(dy, dx);
      caixa(x + dx / 2, y + dy / 2, z, comprimento + largura * 0.6, largura, 0.018, COBRE, angulo);
      trechos.push({ x, y, dx, dy, angulo, comprimento, inicio: total });
      total += comprimento;
    }
    rotas.push({ trechos, total, z });
  }

  // Soquete do processador, dissipador e duas fileiras de chips com terminais expostos.
  caixa(0.17, 2.55, PISO + 0.047, 1.13, 0.91, 0.108, COBRE);
  caixa(0.17, 2.55, PISO + 0.114, 1.04, 0.82, 0.135, GRAFITE);
  for (let j = 0; j < 11; j++) {
    const x = -0.26 + j * 0.086;
    caixa(x, 2.56, PISO + 0.206, 0.037, 0.70, 0.13, '#9d8871');
    for (const lado of [-1, 1]) caixa(x, 2.55 + lado * 0.49, PISO + 0.03, 0.037, 0.11, 0.042, PINO);
  }
  for (const lado of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = lado * (1.36 + (j % 2) * 0.39), y = 2.02 + j * 0.43;
      if (!dentro(nucleo, x + lado * 0.23, y + 0.20)) continue;
      caixa(x, y, PISO + 0.08, 0.38, 0.254, 0.14, GRAFITE);
      caixa(x, y, PISO + 0.158, 0.26, 0.14, 0.035, '#4a514c');
      for (const sinal of [-1, 1]) {
        for (let k = 0; k < 5; k++) caixa(x - 0.145 + k * 0.072, y + sinal * 0.147, PISO + 0.035, 0.035, 0.097, 0.045, PINO);
      }
      const origem = lado * 0.57 + 0.17, alt = 2.27 + j * 0.168, joelho = origem + lado * (0.30 + j * 0.062);
      trilha([[origem, alt], [joelho, alt], [joelho, y], [x - lado * 0.20, y]], PISO + 0.015, 0.025);
    }
    for (let j = 0; j < 3; j++) {
      const x = 0.17 + lado * (0.14 + j * 0.11), xt = 0.17 + lado * (0.36 + j * 0.20);
      const yt = 3.72 - j * 0.074;
      trilha([[x, 3.05], [x, 3.39 + j * 0.045], [xt, 3.39 + j * 0.045], [xt, yt]], PISO + 0.016, 0.025);
      caixa(xt, yt + 0.072, PISO + 0.047, 0.067, 0.17, 0.078, PINO);
    }
  }

  for (const painel of paineis.filter(({ nome }) => RECORTES.test(nome))) {
    const apoio = assento(painel.contorno, painel.casa);
    if (!apoio || apoio.comprimento < 0.20) continue;
    const { x, y, dx, dy, angulo, comprimento } = apoio;
    const tamanho = comprimento * 0.69;
    const z = -0.102;
    caixa(x, y, z, tamanho, 0.097, 0.10, GRAFITE, angulo);
    const margem = tamanho / 2 - 0.03;
    trilha([[x - dx * margem, y - dy * margem], [x + dx * margem, y + dy * margem]], z + 0.059, 0.023);
    for (const ponta of [-1, 1]) {
      caixa(x + ponta * dx * margem, y + ponta * dy * margem, z + 0.049, 0.045, 0.102, 0.047, PINO, angulo);
    }
  }

  const cubo = new BoxGeometry();
  const aux = new Object3D(), cor = new Color();
  const componentes = new InstancedMesh(cubo, new MeshStandardMaterial({ metalness: 0.49, roughness: 0.36, emissive: '#150d08' }), blocos.length);
  blocos.forEach(({ x, y, z, largura, altura, fundo, cor: tom, angulo }, i) => {
    aux.position.set(x, y, z);
    aux.rotation.z = angulo;
    aux.scale.set(largura, altura, fundo);
    aux.updateMatrix();
    componentes.setMatrixAt(i, aux.matrix);
    componentes.setColorAt(i, cor.set(tom));
  });
  const pulsos = new InstancedMesh(cubo, new MeshBasicMaterial({ toneMapped: false }), rotas.length);
  pulsos.instanceMatrix.setUsage(DynamicDrawUsage);
  pulsos.frustumCulled = false;
  detalhes.add(componentes, pulsos);

  return (tempo, abertura) => {
    raiz.visible = abertura > 0.026;
    if (!raiz.visible) return;
    raiz.position.z = -0.06 * (1 - abertura);
    const forca = suave(0.17, 0.62, abertura);
    detalhes.visible = forca > 0;
    if (!detalhes.visible) return;
    detalhes.position.z = -0.05 * (1 - forca);
    pulsos.count = 0;
    for (const [i, rota] of rotas.entries()) {
      const fase = (tempo * (0.62 + (i % 3) * 0.083) + i * 0.187) % 1;
      if (fase >= 0.77) continue;
      const pos = fase / 0.77 * rota.total;
      const trecho = rota.trechos.find((t) => t.inicio + t.comprimento >= pos) || rota.trechos.at(-1);
      const f = (pos - trecho.inicio) / trecho.comprimento;
      const luz = suave(0, 0.09, fase) * (1 - suave(0.61, 0.77, fase)) * forca;
      aux.position.set(trecho.x + trecho.dx * f, trecho.y + trecho.dy * f, rota.z + 0.018);
      aux.rotation.z = trecho.angulo;
      aux.scale.set(Math.min(0.092, trecho.comprimento * 0.35), 0.034, 0.030);
      aux.updateMatrix();
      pulsos.setMatrixAt(pulsos.count, aux.matrix);
      pulsos.setColorAt(pulsos.count, cor.setRGB(luz * 4.4, luz * 0.064, luz * 0.035));
      pulsos.count++;
    }
    pulsos.instanceMatrix.needsUpdate = true;
    pulsos.instanceColor.needsUpdate = true;
  };
}
