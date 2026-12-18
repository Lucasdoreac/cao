// Fundo e luz de oficina, repartidos entre o site e o apresentador (estudio/).
import { Color, DirectionalLight, HemisphereLight, ShaderMaterial } from 'three';

export function luzesDeOficina(cena) {
  cena.add(new HemisphereLight(0xffe3c0, 0x1e0e0a, 0.9));
  const chave = new DirectionalLight(0xffe2b0, 2.4); chave.position.set(-4, 5, 7); cena.add(chave);
  const recorte = new DirectionalLight(new Color('#ff6a1a'), 1.6); recorte.position.set(6, 1, -3); cena.add(recorte);
}

/**
 * Bancada: grade ortogonal fina com marcas maiores a cada 2 unidades, que some nas bordas.
 * É o fundo da página: desenhada primeiro (renderOrder -1) e sem gravar profundidade, para os
 * furos da máscara atravessarem o fundo e mostrarem o circuito "por trás" dele.
 */
// base: cor entre as linhas (o site usa preto; o estúdio, um grafite que não chega a preto puro).
export function criarMaterialBancada(deitada = false, forca = 1, base = 0x000000) {
  return new ShaderMaterial({
    depthWrite: false,
    uniforms: { uLinha: { value: new Color('#ECEFEA').multiplyScalar(forca) }, uBase: { value: new Color(base) } },
    vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `
      uniform vec3 uLinha, uBase; varying vec3 vP;
      float grade(vec2 p, float passo, float esp){ vec2 g=abs(fract(p/passo-.5)-.5)/max(fwidth(p/passo), vec2(1e-5)); return 1.-min(min(g.x,g.y)/esp,1.); }
      void main(){
        vec2 p = ${deitada ? 'vP.xz' : 'vP.xy'};
        float fina = grade(p, .5, 1.) * .05, grossa = grade(p, 2., 1.2) * .12;
        float sumir = 1. - smoothstep(6., 22., length(p));
        gl_FragColor = vec4(uBase * (.55 + .45 * sumir) + uLinha * (fina + grossa) * sumir, 1.);
      }`,
  });
}
