import {
  BoxGeometry, CylinderGeometry, Color, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial,
  Shape, Vector2, Vector3, Quaternion, MeshBasicMaterial,
} from 'three';
import { criarInteriorChapeu } from './interior-chapeu.js';

// A cobertura tem um só contorno, mesmo no cruzamento das quatro peças.
// A eletrônica permanece no fundo da copa, sob a proteção móvel.
export const parteDoChapeu = /^(copa$|aba$|faixa-|beira-|moldura-|chifre-|martelo-|foice-)/;

export function criarEscudo(cao, bancada = false) {
  const interior = criarInteriorChapeu(cao);
  const tampa = new Group();
  tampa.name = 'blindagem';
  cao.raiz.add(tampa);
  const contorno = [[0,4.03],[1.26,4.15],[1.55,3.88],[1.68,2.46],[1.41,2.03],
    [.82,1.72],[0,1.48],[-.82,1.72],[-1.41,2.03],[-1.68,2.46],[-1.55,3.88],[-1.26,4.15]];
  const forma = new Shape(contorno.map(([x,y]) => new Vector2(x, y)));
  function camada(z, profundidade, cor, escala) {
    const geo = new ExtrudeGeometry(forma, { depth: profundidade, bevelSize: .025, bevelThickness: .018, bevelSegments: 2 });
    const placa = new Mesh(geo, new MeshStandardMaterial({ color: cor, roughness: .35, metalness: .68 }));
    placa.scale.set(escala, escala, 1);
    placa.position.set(0, (1 - escala) * 2.85, z);
    tampa.add(placa);
  }
  camada(-.19, .13, '#a35c32', 1);
  camada(-.055, .055, '#332721', .955);

  const cubo = new BoxGeometry();
  const pecas = cao.pecas.filter(p => parteDoChapeu.test(p.nome));
  const relevo = new Map([
    ['foice-cabo', [4, .21]], ['foice-lamina', [3.6, .23]],
    ['martelo-cabo', [4, .27]], ['martelo-cabeca', [6, .34]],
  ]);
  const eixo = new Vector3(1,0,0), normal = new Vector3(0,0,1);
  const giro = new Quaternion(), deslocamento = new Vector3(), pivo = new Vector3();
  const junta = new CylinderGeometry(.125, .125, .17, 18);
  const cobre = new MeshStandardMaterial({ color: '#bc794b', metalness: .65, roughness: .38 });
  const aco = new MeshStandardMaterial({ color: '#625654', metalness: .59, roughness: .46 });
  const ponta = new Vector3(), ancora = new Vector3(), direcao = new Vector3();
  const bloqueios = [-1, 1].map(lado => {
    const pacote = new Mesh(cubo, new MeshBasicMaterial({ color: new Color(3, .04, .01) }));
    pacote.rotation.z = Math.PI / 4;
    tampa.add(pacote);
    const braco = new Mesh(cubo, aco), pino = new Mesh(junta, cobre);
    pino.rotation.x = Math.PI / 2;
    tampa.add(braco, pino);
    return { pacote, lado, braco, pino };
  });
  const rampa = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  return (tempo, abertura) => {
    // O fundo fica na posição da copa. A blindagem e o emblema avançam juntos;
    // as barras externas saem em pequenos degraus, preservando o desenho.
    interior(tempo, abertura);
    tampa.visible = abertura > .025;
    giro.setFromAxisAngle(eixo, (bancada ? .09 : -.06) * abertura);
    deslocamento.set(0, -2.55, 0).applyQuaternion(giro);
    deslocamento.y += 2.55 + (bancada ? .36 : .28) * abertura;
    deslocamento.z += (bancada ? 1.08 : .88) * abertura;
    const elevacao = (bancada ? 1.94 : 1.14) * abertura;
    tampa.position.copy(deslocamento);
    tampa.position.y += elevacao;
    tampa.quaternion.copy(giro);
    const fase = (tempo / 3.6) % 1;
    const morder = rampa((fase - .39) / .13) * (1 - rampa((fase - .64) / .24));
    for (const p of pecas) {
      const m = p.mesh, metal = relevo.get(p.nome);
      p.aberto = abertura;
      m.position.copy(p.casa);
      m.quaternion.copy(giro);
      if (metal) {
        m.scale.z = 1 + (metal[0] - 1) * abertura;
        m.position.z += metal[1] * abertura;
      } else if (p.nome.startsWith('chifre-')) {
        const lado = Math.sign(p.casa.x), angulo = lado * .79 * abertura * morder;
        pivo.set(lado * 2.92, 1.23, p.casa.z);
        m.position.sub(pivo).applyAxisAngle(normal, angulo).add(pivo);
        m.rotateZ(angulo);
        m.scale.z = 1 + 2 * abertura;
      } else if (/^(moldura-|faixa-|beira-|aba$)/.test(p.nome)) {
        // Cada placa mantém sua própria direção e distância, sem dispersão lateral.
        const numero = Number(p.nome.match(/\d+$/)?.[0] || 0);
        const atraso = .08 * (numero % 4);
        const curso = rampa((abertura - atraso) / (1 - atraso));
        const degrau = (numero % 3) * .045 + .05 * Math.sin(tempo * 1.7 - numero * .72);
        const deslocaY = p.nome.startsWith('moldura-') ? .22 : p.nome.startsWith('faixa-') ? .14 : .09;
        m.position.y += (deslocaY + degrau) * curso;
        m.position.z += (.35 + degrau) * curso;
      }
      m.position.applyQuaternion(giro).add(deslocamento);
      if (metal || p.nome === 'copa') m.position.y += elevacao;
      else if (p.nome.startsWith('moldura-')) {
        m.position.x += p.casa.x * .11 * abertura;
        m.position.y += elevacao * .84;
      } else if (p.nome.startsWith('chifre-')) m.position.y += elevacao * .58;
      else m.position.z -= .65 * abertura;
    }
    if (!tampa.visible) return;
    for (const { pacote, lado, braco, pino } of bloqueios) {
      // O suporte acompanha a dobradiça do chifre e termina no flanco da copa.
      ponta.set(lado * 2.92, 1.23 - elevacao * .42, -.035);
      ancora.set(lado * 2.04, 1.66, -.1);
      pino.position.copy(ponta);
      braco.position.lerpVectors(ancora, ponta, .5);
      direcao.subVectors(ponta, ancora);
      braco.scale.set(direcao.length(), .135, .11);
      braco.quaternion.setFromUnitVectors(eixo, direcao.normalize());
      const chegada = rampa(fase / .46);
      pacote.visible = abertura > .65 && fase < .6;
      pacote.position.set(lado * (2.88 + .64 * (1 - chegada)), 2.61 - elevacao * .42 + (1 - chegada) * 1.55, .08);
      pacote.scale.setScalar(.16 * rampa(fase * 8) * (1 - rampa((fase - .5) / .08)));
    }
  };
}
