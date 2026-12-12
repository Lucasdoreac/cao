// Transição própria entre duas cenas: "solda de chapas".
// A tela vira uma grade de chapas quadradas. Cada chapa se abre do centro para fora,
// numa ordem que varre da base para o topo com um pouco de acaso. A borda da abertura
// fica em brasa de cobre (valor acima de 1, que o bloom pega), o calor entorta a cena
// antiga perto da borda e as cores se separam só ali. Nada de máscara em textura.
import { ShaderMaterial, BufferGeometry, Float32BufferAttribute, Mesh, Vector2, Color } from 'three';

const vertice = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmento = /* glsl */ `
  precision highp float;
  uniform sampler2D tA;
  uniform sampler2D tB;
  uniform float uP;        // 0 = só A, 1 = só B
  uniform float uCelula;   // lado da chapa em pixels do canvas
  uniform vec2 uRes;
  uniform float uTempo;
  uniform vec3 uBrasa;
  varying vec2 vUv;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

  void main() {
    if (uP <= 0.0) { gl_FragColor = texture2D(tA, vUv); return; }
    if (uP >= 1.0) { gl_FragColor = texture2D(tB, vUv); return; }

    vec2 px = vUv * uRes;
    vec2 cel = floor(px / uCelula);
    vec2 nCel = ceil(uRes / uCelula);
    vec2 f = fract(px / uCelula) - 0.5;                 // -0.5..0.5 dentro da chapa

    // Ordem: varredura de baixo para cima, inclinada, com acaso por chapa.
    float ordem = (cel.y + cel.x * 0.35) / (nCel.y + nCel.x * 0.35);
    ordem = mix(ordem, hash(cel), 0.28);
    float t = clamp(uP * 1.9 - ordem * 0.9, 0.0, 1.0);
    t = smoothstep(0.0, 1.0, t);

    // Abertura quadrada (a chapa), com cantos levemente arredondados.
    vec2 q = abs(f);
    float quadrado = max(q.x, q.y) + 0.06 * length(max(q - 0.32, 0.0));
    float raio = t * 0.75;                              // 0.75 cobre os cantos
    float dentro = 1.0 - smoothstep(raio - 0.012, raio + 0.012, quadrado);

    // Borda em brasa: só enquanto a chapa está abrindo.
    float viva = step(0.001, t) * (1.0 - step(0.999, t));
    float borda = (1.0 - smoothstep(0.0, 0.05, abs(quadrado - raio))) * viva;

    // Calor: a cena antiga se entorta para fora, perto da borda.
    vec2 dir = normalize(f + 1e-4);
    float calor = borda * 0.006 + t * (1.0 - t) * 0.004;
    vec2 uvA = vUv + dir * calor * vec2(uRes.y / uRes.x, 1.0);

    vec3 a = texture2D(tA, uvA).rgb;
    // Separação de cor só na borda.
    vec2 ca = dir * borda * 0.004;
    vec3 b = vec3(texture2D(tB, vUv + ca).r, texture2D(tB, vUv).g, texture2D(tB, vUv - ca).b);

    vec3 cor = mix(a, b, dentro);
    float faisca = 0.75 + 0.25 * sin(uTempo * 18.0 + hash(cel) * 40.0);
    cor += uBrasa * borda * 2.0 * faisca;
    // Rebite: um ponto quente no centro de cada chapa no instante em que ela se abre.
    float rebite = (1.0 - smoothstep(0.035, 0.06, length(f))) * smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.15, 0.45, t));
    cor += uBrasa * rebite * 1.8;
    // Ruído leve para esconder faixas de cor.
    cor += (hash(px + uTempo) - 0.5) / 255.0;
    gl_FragColor = vec4(cor, 1.0);
  }
`;

export function criarTransicao() {
  const geo = new BufferGeometry();
  // Um triângulo que cobre a tela toda.
  geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const material = new ShaderMaterial({
    vertexShader: vertice,
    fragmentShader: fragmento,
    uniforms: {
      tA: { value: null }, tB: { value: null }, uP: { value: 0 }, uCelula: { value: 64 },
      uRes: { value: new Vector2(1, 1) }, uTempo: { value: 0 }, uBrasa: { value: new Color('#ff7a1f') },
    },
    depthTest: false, depthWrite: false,
  });
  const mesh = new Mesh(geo, material);
  mesh.frustumCulled = false;
  return { mesh, material };
}
