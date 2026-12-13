import { Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

// O que o escudo protege: a mente do CAO, atrás da copa. Dois hemisférios de metal grafite
// com sulcos esculpidos por ruído; os sulcos são trilhas acesas, com a mesma luz vermelha
// dos poços da face. Ondas saem do tronco e de cada carga barrada pelo campo.
const ruido = /* glsl */ `
  vec3 h3(vec3 p) {
    p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
    return -1. + 2. * fract(sin(p) * 43758.5453);
  }
  float gradiente(vec3 p) {
    vec3 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
    return mix(mix(mix(dot(h3(i), f), dot(h3(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
                   mix(dot(h3(i + vec3(0,1,0)), f - vec3(0,1,0)), dot(h3(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x), u.y),
               mix(mix(dot(h3(i + vec3(0,0,1)), f - vec3(0,0,1)), dot(h3(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
                   mix(dot(h3(i + vec3(0,1,1)), f - vec3(0,1,1)), dot(h3(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x), u.y), u.z);
  }
  // Giros: curvas de nível de um ruído torcido. 0 no fundo do sulco, 1 na crista.
  float dobra(vec3 p) {
    vec3 q = p * 2.1;
    q += .55 * vec3(gradiente(q * 1.3 + 4.1), gradiente(q * 1.3 + 9.7), gradiente(q * 1.3 + 1.9));
    return (gradiente(q) + .5 * gradiente(q * 2.1 + 3.3)) * 8.5;
  }
  float giro(vec3 p) { return smoothstep(.0, .6, abs(sin(dobra(p)))); }`;

const vertice = /* glsl */ `
  ${ruido}
  uniform float uLado;
  varying vec3 vLocal;
  varying vec3 vCena;
  varying vec3 vNormal;
  varying vec3 vVista;
  varying float vGiro;
  void main() {
    vec3 p = position;
    // Face plana e levemente funda junto à fissura entre os hemisférios.
    float medial = smoothstep(.2, -.75, p.x * uLado);
    p.x = mix(p.x, p.x * .35, medial);
    vec3 semente = p + vec3(uLado * 3.1, 0., 0.);
    float g = giro(semente);
    vGiro = g;
    vLocal = semente;
    vec3 deslocado = p - normal * (1. - g) * .075;
    // Posição no conjunto dos dois hemisférios (o centro do cérebro é a origem).
    vCena = vec3(uLado * 1.12, 0., 0.) + deslocado * vec3(1.2, 1.46, .7);
    vec4 mv = modelViewMatrix * vec4(deslocado, 1.);
    vNormal = normalize(normalMatrix * normal);
    vVista = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;

const fragmento = /* glsl */ `
  ${ruido}
  uniform float uTempo, uAcende, uGolpe;
  uniform vec3 uOrigem;
  varying vec3 vLocal;
  varying vec3 vCena;
  varying vec3 vNormal;
  varying vec3 vVista;
  varying float vGiro;
  void main() {
    // Normal refeita pelo relevo dos giros (derivadas na tela).
    vec3 n = normalize(vNormal);
    vec3 pos = -vVista, px = dFdx(pos), py = dFdy(pos);
    vec3 r1 = cross(py, n), r2 = cross(n, px);
    float det = dot(px, r1);
    vec3 grad = sign(det) * (dFdx(vGiro) * r1 + dFdy(vGiro) * r2);
    // No Metal, pow de base zero e normalize de vetor nulo dão NaN, e o bloom espalha o preto.
    vec3 curvada = abs(det) * n - grad * .09;
    n = dot(curvada, curvada) > 1e-12 ? normalize(curvada) : n;
    vec3 v = normalize(vVista);
    vec3 l = normalize(vec3(-.5, .7, .8));
    float difusa = max(dot(n, l), 0.);
    float brilho = pow(max(dot(reflect(-l, n), v), 1e-4), 28.);
    float borda = pow(max(1. - max(dot(n, v), 0.), 1e-4), 2.5);
    vec3 grafite = vec3(.022, .02, .019);
    vec3 cobre = vec3(.62, .33, .17);
    float crista = smoothstep(.75, 1., vGiro);
    vec3 cor = mix(grafite, grafite * 2.2 + cobre * .05, crista) * (.3 + .9 * difusa) + brilho * cobre * .35 * crista;
    cor += vec3(.5, .06, .03) * borda * .45;

    // Sulcos acesos: base, ondas do tronco e da última carga barrada.
    // Sulco fino e nítido, calculado no pixel: a mesma espessura em qualquer distância.
    float fase = dobra(vLocal);
    float s = abs(sin(fase));
    float largura = fwidth(fase) * 1.2 + .06;
    float sulco = 1. - smoothstep(0., largura, s);
    float vale = pow(max(1. - vGiro, 1e-4), 2.) * .25;
    float d = length(vCena.xy - vec2(0., -1.4));
    float fo = fract(d * .55 - uTempo * .42) - .5;
    float onda = exp(-fo * fo * 90.);
    float raio = length(vCena.xy - uOrigem.xy) - (1. - uGolpe) * 3.4;
    float golpe = exp(-raio * raio * 5.) * uGolpe;
    float faisca = step(.985, fract(sin(dot(floor(vLocal * 9.), vec3(12.9, 78.2, 37.7))) * 43758.5)) *
      (.5 + .5 * sin(uTempo * 9. + vLocal.y * 30.));
    float luz = (sulco + vale) * (.55 + 3.4 * onda + 5. * golpe) + faisca * (1. - vGiro) * 1.8;
    cor += vec3(1., .07, .03) * luz * uAcende;
    gl_FragColor = vec4(cor, 1.);
  }`;

export function criarCerebro(cao, { centro = new Vector3(0, 2.72, -.78) } = {}) {
  const raiz = new Group();
  raiz.name = 'cerebro';
  raiz.visible = false;
  const tempo = { value: 0 }, acende = { value: 0 }, golpe = { value: 0 }, origem = { value: new Vector3() };
  const geo = new SphereGeometry(1, 128, 96);
  for (const lado of [-1, 1]) {
    const material = new ShaderMaterial({
      uniforms: { uTempo: tempo, uAcende: acende, uGolpe: golpe, uOrigem: origem, uLado: { value: lado } },
      vertexShader: vertice, fragmentShader: fragmento,
    });
    const hemisferio = new Mesh(geo, material);
    hemisferio.scale.set(1.2, 1.46, .7);
    hemisferio.position.set(lado * 1.12, 0, 0);
    // Um pouco mais estreito em cima, como a copa.
    hemisferio.rotation.z = -lado * .1;
    raiz.add(hemisferio);
  }
  raiz.position.copy(centro);
  cao.raiz.add(raiz);
  /** abre: 0..1 (avança da copa); luz: 0..1; impacto: { x, y, forca } da carga mais recente. */
  return (t, abre, luz, impacto) => {
    raiz.visible = abre > .01;
    if (!raiz.visible) return;
    tempo.value = t;
    acende.value = luz;
    raiz.position.z = centro.z + 1.02 * abre;
    raiz.scale.setScalar(.8 + .2 * abre);
    if (impacto) {
      golpe.value = impacto.forca;
      origem.value.set(impacto.x - centro.x, impacto.y - centro.y, 0);
    }
  };
}
