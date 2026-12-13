import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial } from 'three';

// A lente ocupa x=553..708 e y=597..746 na prancha Marx 1.
export function criarVisao(cao) {
  const intensidade = { value: 0 };
  const tempo = { value: 0 };
  const material = new ShaderMaterial({
    uniforms: { intensidade, tempo },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `varying vec2 ponto;
      void main() {
        ponto = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float intensidade;
      uniform float tempo;
      varying vec2 ponto;
      void main() {
        float raio = length(ponto);
        float dentro = 1.0 - smoothstep(.90, .94, raio);
        float anel = 1.0 - smoothstep(.004, .012, abs(raio - .92));
        float y = sin(tempo * .75) * .79;
        float d = (ponto.y - y) * 78.;
        float leitura = exp(-d * d) * dentro;
        float a = (ponto.y - y + .035) * 25.;
        float rastro = exp(-a * a) * dentro;
        float marcas = (1.0 - smoothstep(.004, .012, abs(ponto.x))) *
          (1.0 - smoothstep(.035, .09, abs(ponto.y))) * .22;
        float luz = (anel * .45 + leitura * 2.1 + rastro * .12 + marcas) * intensidade;
        gl_FragColor = vec4(1.0, .035, .025, luz);
      }`,
  });
  const leitura = new Mesh(new PlaneGeometry(1.4, 1.4), material);
  leitura.name = 'varredura-optica';
  leitura.position.set((630.5 - 514) * .01, (540 - 671.5) * .01, .03);
  leitura.visible = false;
  cao.raiz.add(leitura);
  return (t, forca) => {
    tempo.value = t;
    intensidade.value = Math.max(0, Math.min(1, forca));
    leitura.visible = intensidade.value > .001;
  };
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
