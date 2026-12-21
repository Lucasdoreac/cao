import {
  AdditiveBlending, Color, CylinderGeometry, DoubleSide, Mesh, NormalBlending,
  PlaneGeometry, ShaderMaterial,
} from 'three';

export const MODOS_VISAO = ['vigilia', 'lanterna', 'varredura', 'curto'];

function indiceModo(modo) {
  if (typeof modo === 'number' && Number.isFinite(modo)) return Math.max(0, Math.min(3, modo));
  const idx = MODOS_VISAO.indexOf(modo);
  return idx >= 0 ? idx : 2;
}

/** Cone volumétrico compartilhado entre o farol vivo e a cena de contato. */
export function criarFeixe({ raioInicio = 0.62, raioFim = 2.4, alcance = 8, cor = '#ffa51f' } = {}) {
  const geo = new CylinderGeometry(raioInicio, raioFim, alcance, 40, 1, true);
  geo.translate(0, -alcance / 2, 0);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    uniforms: { uCor: { value: new Color(cor) }, uForca: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uCor; uniform float uForca;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float borda = pow(max(abs(dot(vN, vV)), 1e-4), 1.6);
        float longo = pow(max(vUv.y, 1e-4), 2.2);
        gl_FragColor = vec4(uCor * borda * longo * uForca, 1.);
      }`,
  });
  const mesh = new Mesh(geo, material);
  mesh.name = 'feixe-farol';
  mesh.rotation.x = Math.PI / 2;
  mesh.visible = false;
  return {
    mesh,
    material,
    atualizar(forca) {
      const f = Math.max(0, forca);
      material.uniforms.uForca.value = f;
      mesh.visible = f > 0.001;
    },
  };
}

function materialOlho(uniforms, ehLente) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: ehLente ? NormalBlending : AdditiveBlending,
    vertexShader: `varying vec2 ponto;
      void main() {
        ponto = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float intensidade;
      uniform float tempo;
      uniform float modo;
      uniform float focoX;
      uniform float focoY;
      uniform float abertura;
      uniform float piscada;
      uniform float curto;
      varying vec2 ponto;

      float hash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.2);
        return fract(p.x * p.y);
      }

      void main() {
        float raio = length(ponto);
        float dentro = 1.0 - smoothstep(.89, .94, raio);
        if (dentro <= .001) discard;

        float anel = 1.0 - smoothstep(.005, .016, abs(raio - .91));
        // Trama horizontal inspirada nas barras da escotilha oficial do CAO.
        float barra = 1.0 - smoothstep(.08, .22, abs(fract(ponto.y * 4.5 + .5) - .5));
        float trama = mix(1.0, .42, barra);

        // 0 · Vigília: foco circular vivo e respiração âmbar.
        vec2 desloc = vec2(focoX, -focoY) * .38;
        float distFoco = length(ponto - desloc);
        float rFoco = clamp(abertura, .16, .62) * .48;
        float pupila = 1.0 - smoothstep(rFoco - .035, rFoco + .02, distFoco);
        float irisAnel = 1.0 - smoothstep(.01, .035, abs(distFoco - rFoco));
        float haloFoco = exp(-distFoco * distFoco * 2.2);
        vec3 corVigilia = mix(vec3(.48, .12, .02), vec3(1.0, .52, .12), haloFoco) * (1.0 - pupila * .92);
        corVigilia += vec3(1.0, .74, .32) * irisAnel * .85;

        // 1 · Lanterna: colimador solar e anéis concêntricos de projeção.
        float centroL = exp(-raio * raio * 2.6);
        float aneisL = .5 + .5 * sin(raio * 24.0 - tempo * 4.0);
        vec3 corLanterna = mix(vec3(1.0, .42, .08), vec3(1.0, .86, .46), centroL) * (.85 + .25 * aneisL);

        // 2 · Varredura: feixe horizontal original + rastro e retículo.
        float y = sin(tempo * .75) * .79;
        float d = (ponto.y - y) * 78.0;
        float leitura = exp(-d * d);
        float a = (ponto.y - y + .035) * 25.0;
        float rastro = exp(-a * a);
        float marcas = (1.0 - smoothstep(.004, .012, abs(ponto.x))) *
          (1.0 - smoothstep(.035, .09, abs(ponto.y))) * .22;
        vec3 corVarredura = vec3(1.0, .06, .025) * (anel * .45 + leitura * 2.1 + rastro * .14 + marcas);

        // 3 · Curto-circuito: filamento incandescente central e arcos radiais.
        float tremor = sin(tempo * 55.0) * .025;
        vec2 pC = ponto + vec2(tremor, -tremor * .6);
        float rC = length(pC);
        float ang = atan(pC.y, pC.x);
        float ondaArco = sin(ang * 5.0 + tempo * 24.0) * .35 + sin(ang * 11.0 - tempo * 37.0) * .22;
        float arco = exp(-abs(ondaArco) * 10.0) * smoothstep(.14, .88, rC) * (.6 + .4 * hash(vec2(floor(tempo * 28.0), floor(ang * 3.0))));
        float filamento = exp(-rC * rC * 12.0);
        vec3 corCurto = vec3(.75, .06, .03) * (.55 + .45 * sin(tempo * 32.0))
          + vec3(1.0, .58, .16) * filamento * 1.9
          + vec3(.86, .84, 1.0) * arco * 1.45;

        // Seleção suave entre os 4 modos.
        float w0 = 1.0 - smoothstep(0.0, 1.0, abs(modo - 0.0));
        float w1 = 1.0 - smoothstep(0.0, 1.0, abs(modo - 1.0));
        float w2 = 1.0 - smoothstep(0.0, 1.0, abs(modo - 2.0));
        float w3 = 1.0 - smoothstep(0.0, 1.0, abs(modo - 3.0));
        float soma = max(1e-4, w0 + w1 + w2 + w3);
        vec3 cor = (corVigilia * w0 + corLanterna * w1 + corVarredura * w2 + corCurto * w3) / soma;

        // Sobreposição de curto-circuito transitório sobre qualquer modo.
        cor = mix(cor, corCurto, clamp(curto, 0.0, 1.0));

        // Trama oficial mais forte nos modos de matriz e mais sutil na varredura pura.
        float pesoTrama = mix(trama, 1.0, w2 * .45);
        cor *= pesoTrama;
        cor += vec3(1.0, .55, .18) * anel * .35 * (1.0 - w2);

        // Obturador de piscada (fecho horizontal suave).
        float limite = 1.0 - clamp(piscada, 0.0, 0.98);
        float aberto = 1.0 - smoothstep(limite - .06, limite + .02, abs(ponto.y));
        cor *= aberto;

        ${ehLente
          ? `float alfa = dentro * intensidade * max(aberto * .82, 1.0 - aberto);
             vec3 fundo = mix(vec3(.07, .05, .06), cor, aberto);
             gl_FragColor = vec4(fundo * intensidade, alfa * .92);`
          : `float luz = max(max(cor.r, cor.g), cor.b);
             gl_FragColor = vec4(cor * intensidade, dentro * intensidade * clamp(luz, 0.0, 1.0));`}
      }`,
  });
}

// A lente ocupa x=553..708 e y=597..746 na prancha Marx 1.
export function criarVisao(cao) {
  // Todos os uniforms permanecem escalares finitos (exigido pelas provas determinísticas).
  const uniforms = {
    intensidade: { value: 0 },
    tempo: { value: 0 },
    modo: { value: 2 },
    focoX: { value: 0 },
    focoY: { value: 0 },
    abertura: { value: 0.46 },
    piscada: { value: 0 },
    curto: { value: 0 },
  };

  const poco = new Mesh(new PlaneGeometry(1.4, 1.4), materialOlho(uniforms, false));
  poco.name = 'varredura-optica';
  poco.position.set((630.5 - 514) * 0.01, (540 - 671.5) * 0.01, 0.03);
  poco.visible = false;
  cao.raiz.add(poco);

  const lente = cao.pecas?.find((p) => p.nome === 'O-lente');
  let tela = null;
  let feixe = null;
  if (lente?.mesh) {
    tela = new Mesh(new PlaneGeometry(1.38, 1.38), materialOlho(uniforms, true));
    tela.name = 'tela-farol';
    tela.position.set(0, 0, 0.024);
    tela.visible = false;
    lente.mesh.add(tela);

    feixe = criarFeixe({ raioInicio: 0.62, raioFim: 2.35, alcance: 7.5, cor: '#ffa51f' });
    feixe.mesh.position.set(0, 0, 0.022);
    lente.mesh.add(feixe.mesh);
  }

  let modoForcado = null;

  function atualizar(t, forca, opcoes = {}) {
    const {
      modo = 2,
      focoX = 0,
      focoY = 0,
      abertura = 0.46,
      feixe: forcaFeixe = 0,
      curto = 0,
      naLente = 0,
    } = opcoes;

    const i = Math.max(0, Math.min(1, forca));
    const alvoModo = modoForcado !== null ? modoForcado : indiceModo(modo);

    // Piscada natural periódica em Vigília (curta, ~220 ms a cada ~4.6 s).
    const ciclo = t % 4.6;
    const piscadaAuto = alvoModo < 0.5 && ciclo > 4.38 ? Math.sin(((ciclo - 4.38) / 0.22) * Math.PI) : 0;

    uniforms.tempo.value = t;
    uniforms.intensidade.value = i;
    uniforms.modo.value = alvoModo;
    uniforms.focoX.value = Math.max(-1, Math.min(1, focoX));
    uniforms.focoY.value = Math.max(-1, Math.min(1, focoY));
    uniforms.abertura.value = abertura;
    uniforms.piscada.value = piscadaAuto;
    uniforms.curto.value = Math.max(0, Math.min(1, curto));

    poco.visible = i > 0.001;
    if (tela) {
      const visivelLente = i > 0.001 && (naLente > 0.01 || alvoModo !== 2 || curto > 0.01 || modoForcado !== null);
      tela.visible = visivelLente;
      if (curto > 0.01) {
        tela.position.set(Math.sin(t * 58) * 0.014 * curto, Math.cos(t * 47) * 0.01 * curto, 0.024);
      } else {
        tela.position.set(0, 0, 0.024);
      }
    }
    if (feixe) {
      const fCone = modoForcado === 1 ? Math.max(forcaFeixe, i * 0.42) : forcaFeixe;
      feixe.atualizar(i > 0.001 ? fCone : 0);
    }
  }

  atualizar.definirModo = (nomeOuIndice) => {
    modoForcado = nomeOuIndice === null || nomeOuIndice === 'auto' ? null : indiceModo(nomeOuIndice);
    return modoForcado;
  };
  atualizar.obterModo = () => (modoForcado === null ? 'auto' : MODOS_VISAO[modoForcado]);
  atualizar.modos = MODOS_VISAO;

  return atualizar;
}

// Linhas de um documento percorridas de cima para baixo sob o emblema.
export function criarLeitura(cao) {
  const fase = { value: 0 }, forca = { value: 0 };
  const placa = new Mesh(new PlaneGeometry(1.02, .63), new ShaderMaterial({
    uniforms: { fase, forca }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `varying vec2 ponto;
      void main() {
        ponto = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `uniform float fase, forca;
      varying vec2 ponto;
      void main() {
        float y = (1. - ponto.y) * 7.;
        float linha = floor(y);
        float x = ponto.x;
        float tamanho = linha == 0. ? .51 : .56 + .41 * fract(linha * .461);
        float trecho = step(x, tamanho) * step(.05, fract(x * 4. + linha * .3));
        float tinta = trecho * (1. - smoothstep(.13, .23, abs(fract(y) - .5)));
        float luz = 1. - smoothstep(.0, 1.3, abs(linha - fase));
        gl_FragColor = vec4(1., .085, .02, forca * tinta * (.28 + 1.42 * luz));
      }`,
  }));
  placa.name = 'leitura-documento';
  placa.position.set(-.9, 2.13, .245);
  placa.visible = false;
  cao.raiz.add(placa);
  return (t, valor) => {
    placa.visible = valor > .001;
    fase.value = t * 3.5 % 9 - 1;
    forca.value = valor;
  };
}
