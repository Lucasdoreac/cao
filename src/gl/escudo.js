import {
  BoxGeometry, Color, ExtrudeGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial,
  Object3D, Shape, Vector2, Vector3, Quaternion, MeshBasicMaterial,
} from 'three';

// A cobertura tem um só contorno, mesmo no cruzamento das quatro peças.
// A eletrônica permanece no fundo da copa, sob a proteção móvel.
export const parteDoChapeu = /^(copa$|aba$|faixa-|beira-|moldura-|chifre-|martelo-|foice-)/;

export function criarEscudo(cao, bancada = false) {
  const base = new Group(), tampa = new Group();
  base.name = 'placa-da-copa';
  tampa.name = 'blindagem';
  cao.raiz.add(base, tampa);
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

  const blocos = [], sinais = [];
  const caixa = (x,y,z,w,h,d,cor) => blocos.push([x,y,z,w,h,d,cor]);
  const cobre = '#d48b4e', grafite = '#222729', prata = '#98948a';
  // Placa, dissipador central, terminais de contato e dois bancos laterais.
  caixa(0,2.53,.014,3.73,1.76,.09,'#182424');
  caixa(0,3.64,.014,3.24,.53,.09,'#182424');
  caixa(.15,2.22,.11,.92,.81,.11,cobre);
  caixa(.15,2.22,.17,.86,.75,.13,grafite);
  for (let j = 0; j < 10; j++) {
    caixa(-.21+j*.08,2.22,.26,.035,.67,.09,prata);
    for (const s of [-1,1]) caixa(.15+s*.49,1.92+j*.065,.13,.14,.024,.05,prata);
  }
  for (const s of [-1,1]) {
    for (let j = 0; j < 5; j++) {
      const y = 1.9 + j*.31;
      caixa(s*1.56,y,.12,.42,.22,.12,grafite);
      for (let i = 0; i < 5; i++) caixa(s*1.56-.14+i*.07,y,.2,.032,.195,.046,prata);
      for (const lado of [-1,1]) caixa(s*1.56,y+lado*.13,.09,.35,.016,.03,cobre);
    }
    for (let j = 0; j < 8; j++) {
      const x = .15 + s*(.6 + j*.066), y = 1.92+j*.065;
      caixa((x+.15)/2,y,.078,Math.abs(x-.15),.014,.024,cobre);
      caixa(x,(y+3.66)/2,.078,.015,3.66-y,.024,cobre);
      caixa(x,3.66,.103,.047,.13,.06,prata);
      sinais.push([x,y]);
    }
  }
  const cubo = new BoxGeometry(), aux = new Object3D(), cor = new Color();
  const componentes = new InstancedMesh(cubo, new MeshStandardMaterial({ metalness: .48, roughness: .4, emissive: 0x160a05 }), blocos.length);
  blocos.forEach(([x,y,z,w,h,d,c],i) => {
    aux.position.set(x,y,z); aux.scale.set(w,h,d); aux.updateMatrix();
    componentes.setMatrixAt(i, aux.matrix);
    componentes.setColorAt(i, cor.set(c));
  });
  const luzes = new InstancedMesh(cubo, new MeshStandardMaterial({ color: 0x440002, emissive: 0xff0711, emissiveIntensity: 4 }), sinais.length);
  luzes.frustumCulled = false;
  base.add(componentes, luzes);
  const pecas = cao.pecas.filter(p => parteDoChapeu.test(p.nome));
  const relevo = new Map([
    ['foice-cabo', [4, .21]], ['foice-lamina', [3.6, .23]],
    ['martelo-cabo', [4, .27]], ['martelo-cabeca', [6, .34]],
  ]);
  const eixo = new Vector3(1,0,0), normal = new Vector3(0,0,1);
  const giro = new Quaternion(), deslocamento = new Vector3(), pivo = new Vector3();
  const bloqueios = [-1, 1].map(lado => {
    const pacote = new Mesh(cubo, new MeshBasicMaterial({ color: new Color(3, .04, .01) }));
    pacote.rotation.z = Math.PI / 4;
    tampa.add(pacote);
    return { pacote, lado };
  });
  const rampa = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  return (tempo, abertura) => {
    // A aba, a copa e o emblema compartilham o mesmo pivô. Só os chifres articulam.
    tampa.visible = base.visible = abertura > .025;
    base.scale.z = abertura;
    base.position.y = bancada ? 0 : -1.15 * abertura;
    base.position.z = -.07 * (1 - abertura);
    giro.setFromAxisAngle(eixo, (bancada ? .21 : -.16) * abertura);
    deslocamento.set(0, -2.55, 0).applyQuaternion(giro);
    deslocamento.y += 2.55 + (bancada ? 2.48 : 1.83) * abertura;
    deslocamento.z += ((bancada ? 1.88 : 1.54) + .03 * Math.sin(tempo * 1.3)) * abertura;
    tampa.position.copy(deslocamento);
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
      }
      m.position.applyQuaternion(giro).add(deslocamento);
    }
    if (!base.visible) return;
    for (const { pacote, lado } of bloqueios) {
      const chegada = rampa(fase / .46);
      pacote.visible = abertura > .65 && fase < .6;
      pacote.position.set(lado * (2.88 + .64 * (1 - chegada)), 2.61 + (1 - chegada) * 1.55, .08);
      pacote.scale.setScalar(.16 * rampa(fase * 8) * (1 - rampa((fase - .5) / .08)));
    }
    sinais.forEach(([x,y],i) => {
      aux.position.set(x, y+(3.64-y)*((tempo*.62+i*.146)%1), .1);
      aux.scale.set(.036,.14,.04); aux.updateMatrix();
      luzes.setMatrixAt(i, aux.matrix);
    });
    luzes.instanceMatrix.needsUpdate = true;
  };
}
