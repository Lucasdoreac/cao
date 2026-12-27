// Pálpebra mecânica do farol (o O). Duas pálpebras de lâminas de metal, de cima e de baixo, que
// se fecham em segmentos como o obturador de uma lente: abertura 0..1, inclinação, centro da
// fenda e curva (sorriso). A borda de cada pálpebra é um lábio de cobre que recebe a luz do farol.
// Atrás das lâminas, o anel de foco: um anel âmbar que fecha (foco 0, intenso) ou abre (foco 1).
// Regra do Metal/ANGLE: nada de pow com base <= 0 nem normalize de vetor nulo (NaN → bloco preto).
import { AdditiveBlending, CircleGeometry, Color, Mesh, MeshStandardMaterial, ShaderMaterial } from 'three';
import { RAIO_FAROL } from './expressoes.js';

export function criarPalpebra({ centro, X, Y, z = 0.058 }) {
  const px = Math.abs(X(1) - X(0));
  const u = {
    uAbertura: { value: 1 }, uInclinacao: { value: 0 }, uCentro: { value: 0 }, uSorriso: { value: 0 },
    uLuz: { value: 1 }, uR: { value: RAIO_FAROL }, uPx: { value: px },
  };
  const material = new MeshStandardMaterial({ color: '#ffffff', metalness: 0.72, roughness: 0.36, emissive: new Color('#ff8a2a') });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'uniform float uPx; varying vec2 vLocal;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLocal = position.xy / uPx;');
    sh.fragmentShader = `uniform float uAbertura, uInclinacao, uCentro, uSorriso, uLuz, uR; varying vec2 vLocal;
      float gBorda; float gLabio;\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ci = cos(uInclinacao), si = sin(uInclinacao);
        vec2 q = vec2(ci * vLocal.x + si * vLocal.y, -si * vLocal.x + ci * vLocal.y);
        float xn = clamp(q.x / uR, -1., 1.);
        float alto = sqrt(max(1. - xn * xn, 0.));
        float meio = uCentro * uR * (1. - uAbertura) + uSorriso * uR * (xn * xn - .33) * (1. - .6 * uAbertura);
        float d = q.y - meio;
        float borda = abs(d) - uAbertura * uR * alto * 1.04;
        if (borda < 0.) discard;
        gBorda = borda;
        // Lâminas sobrepostas, paralelas à borda (persiana de obturador): cada lâmina tem a
        // aresta da frente chanfrada e clara e some, escura, por baixo da seguinte.
        float lamina = floor(borda / 11.);
        float f = fract(borda / 11.);
        float chanfro = 1. - smoothstep(0., .2, f);
        float sombra = smoothstep(.62, 1., f);
        float escovado = .88 + .07 * sin(q.x * 2.3 + lamina * 1.7) + .05 * sin(q.x * .41 - lamina * 2.9);
        vec3 metal = vec3(.105, .074, .056) * escovado;
        metal = mix(metal, vec3(.34, .21, .125), chanfro * .42);
        metal *= 1. - .6 * sombra;
        // Guias verticais onde as lâminas correm, com um rebite por lâmina.
        float guia = 1. - smoothstep(2.5, 4., abs(abs(q.x) - uR * .62));
        float pino = 1. - smoothstep(2., 3.2, length(vec2(abs(q.x) - uR * .62, (f - .5) * 11.)));
        metal = mix(metal, metal * .55, guia * .8);
        metal = mix(metal, vec3(.6, .36, .2), pino * step(1., lamina));
        // Lábio de cobre na borda de cada pálpebra.
        gLabio = 1. - smoothstep(2., 5., borda);
        metal = mix(metal, vec3(.62, .34, .16), gLabio);
        // Rebites de cobre no anel de fora, a cada 30°.
        float r = length(vLocal);
        if (r > uR - 11.) {
          float ang = atan(vLocal.y, vLocal.x);
          float setor = (fract(ang / .5236 + .5) - .5) * .5236 * r;
          float rebite = 1. - smoothstep(2.6, 3.6, length(vec2(setor, r - (uR - 6.5))));
          metal = mix(metal, vec3(.62, .36, .2), rebite);
        }
        diffuseColor.rgb = metal;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // O lábio só acende com o farol aberto: fechado, a luz fica atrás das lâminas.
        totalEmissiveRadiance = emissive * uLuz * (.06 + .94 * uAbertura) * (gLabio * .8 + exp(-gBorda * .3) * .2);`);
  };
  material.customProgramCacheKey = () => 'cao-palpebra';
  const disco = new CircleGeometry(RAIO_FAROL * px, 128);
  const malha = new Mesh(disco, material);
  malha.name = 'palpebra-do-farol';
  malha.position.set(X(centro[0]), Y(centro[1]), z);

  // Anel de foco, atrás das lâminas e na frente da lente.
  const foco = new Mesh(disco, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    uniforms: { uFoco: { value: 0.5 }, uLuz: { value: 1 }, uR: { value: RAIO_FAROL }, uPx: { value: px }, uCor: { value: new Color(1, 0.5, 0.14) } },
    vertexShader: 'uniform float uPx; varying vec2 vLocal; void main(){ vLocal = position.xy / uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uFoco, uLuz, uR; uniform vec3 uCor; varying vec2 vLocal;
      void main(){
        float r = length(vLocal);
        float rf = mix(12., 60., uFoco);
        float dr = (r - rf) / 4.5;
        float anel = exp(-dr * dr);
        float nucleo = exp(-r * r / (rf * rf * .3 + 1.));
        float dentro = 1. - smoothstep(uR - 8., uR - 2., r);
        gl_FragColor = vec4(uCor * (anel * .45 + nucleo * .18) * uLuz * dentro, 1.);
      }`,
  }));
  foco.name = 'foco-do-farol';
  foco.position.set(X(centro[0]), Y(centro[1]), z - 0.01);

  return {
    malha, foco,
    diagnostico: () => ({ abertura:u.uAbertura.value, inclinacao:u.uInclinacao.value, centro:u.uCentro.value, sorriso:u.uSorriso.value }),
    /** Cor da luz do farol: lábio das lâminas e anel de foco. */
    tingir(cor) { material.emissive.copy(cor); foco.material.uniforms.uCor.value.copy(cor).multiplyScalar(0.8); },
    atualizar({ abertura, inclinacao, centro: c, sorriso, luz, focoValor }) {
      u.uAbertura.value = Math.min(1, Math.max(0, abertura));
      u.uInclinacao.value = inclinacao; u.uCentro.value = c; u.uSorriso.value = sorriso;
      u.uLuz.value = luz;
      foco.material.uniforms.uFoco.value = focoValor;
      foco.material.uniforms.uLuz.value = luz * u.uAbertura.value;
    },
  };
}
