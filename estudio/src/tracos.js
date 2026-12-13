// Blocos de cobre das letras. Cada bloco é uma barra chanfrada que segue uma linha de K pontos;
// a topologia é fixa, então mudar de letra é só mover pontos (transição sem salto).
// As normais são calculadas à mão, com piso no comprimento: nada de normalize de vetor nulo,
// que no Metal/ANGLE vira NaN e o bloom espalha um bloco preto.
// O tampo usa a foto do C do logo (mesmos rebites e o mesmo cobre); cada bloco carrega o pedaço
// da foto do bloco correspondente do C, então no neutro a letra é o C original.
import {
  BufferGeometry, Float32BufferAttribute, BufferAttribute, DynamicDrawUsage, Mesh, MeshStandardMaterial, Color,
} from 'three';
import { K, BLOCOS, POR_BLOCO, CENTRO_C, LETRAS } from './expressoes.js';

const CHANFRO_U = 0.45 / 16; // chanfro do tampo, em fração da meia largura (0,45 px no C)
const CHANFRO_Z = 0.0065, FUNDO_Z = -0.0665, TAMPO_Z = 0.0065; // como a extrusão de cao.js
// Seção: seis pontos (u, z), do tampo para trás, sentido horário visto da ponta.
const SECAO = [[-1 + CHANFRO_U, TAMPO_Z], [1 - CHANFRO_U, TAMPO_Z], [1, TAMPO_Z - CHANFRO_Z], [1, FUNDO_Z], [-1, FUNDO_Z], [-1, TAMPO_Z - CHANFRO_Z]];
const FAIXAS = 6; // tampo, chanfro D, lado D, avesso, lado E, chanfro E
const POR_FAIXA = K * 2;
const VERTICES = FAIXAS * POR_FAIXA + 2 * 6;

/** Geometria de um bloco. uvDe(s, u) dá o UV da foto (s ao longo 0..1, u através -1..1). */
function geometriaDoBloco(uvDe) {
  const g = new BufferGeometry();
  const pos = new BufferAttribute(new Float32Array(VERTICES * 3), 3).setUsage(DynamicDrawUsage);
  const nor = new BufferAttribute(new Float32Array(VERTICES * 3), 3).setUsage(DynamicDrawUsage);
  const uv = new Float32Array(VERTICES * 2), faixa = new Float32Array(VERTICES);
  const indices = [];
  for (let f = 0; f < FAIXAS; f++) {
    const [ua] = SECAO[f], [ub] = SECAO[(f + 1) % 6];
    for (let i = 0; i < K; i++) {
      const s = i / (K - 1);
      for (const [j, u] of [[0, ua], [1, ub]]) {
        const v = f * POR_FAIXA + i * 2 + j;
        const [x, y] = uvDe(s, Math.max(-1, Math.min(1, u)));
        uv[v * 2] = x; uv[v * 2 + 1] = y; faixa[v] = u;
      }
      if (i < K - 1) {
        const a = f * POR_FAIXA + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  // Pontas: polígono da seção, em leque.
  for (let c = 0; c < 2; c++) {
    const base = FAIXAS * POR_FAIXA + c * 6;
    for (let k = 0; k < 6; k++) {
      const [x, y] = uvDe(c, SECAO[k][0]);
      uv[(base + k) * 2] = x; uv[(base + k) * 2 + 1] = y; faixa[base + k] = SECAO[k][0];
    }
    for (let k = 1; k < 5; k++) c ? indices.push(base, base + k + 1, base + k) : indices.push(base, base + k, base + k + 1);
  }
  g.setAttribute('position', pos);
  g.setAttribute('normal', nor);
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('faixa', new Float32BufferAttribute(faixa, 1));
  g.setIndex(indices);
  // Grupo 0: tampo (só a primeira faixa, as K*2 primeiras posições do índice); grupo 1: o resto.
  const tampo = (K - 1) * 6;
  g.addGroup(0, tampo, 0);
  g.addGroup(tampo, indices.length - tampo, 1);
  return g;
}

// UV da foto do bloco b do C: o mesmo arco de cao.js (raios 46 a 78 em volta de 402, 671).
function uvDoC(b) {
  const pts = LETRAS.C.blocos[b];
  const a0 = Math.atan2(pts[1], pts[0]), a1 = Math.atan2(pts[(K - 1) * 2 + 1], pts[(K - 1) * 2]);
  let fim = a1; if (fim < a0) fim += Math.PI * 2;
  return (s, u) => {
    const a = a0 + (fim - a0) * s, r = 62 + 16 * u;
    return [(CENTRO_C[0] + r * Math.cos(a)) / 1024, 1 - (CENTRO_C[1] + r * Math.sin(a)) / 1024];
  };
}

/**
 * Tampo com luz própria: âmbar igual em todo o comprimento (a ponta não escurece), mais forte no
 * meio da largura. Os sete rebites do C continuam opacos, como no site.
 */
export function materialDoTampo(textura) {
  const m = new MeshStandardMaterial({ map: textura, emissive: new Color(0xffffff), emissiveIntensity: 1, roughness: 0.32, metalness: 0.05 });
  m.userData.luz = { value: 1 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLuz = m.userData.luz;
    sh.vertexShader = 'attribute float faixa; varying float vFaixa;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFaixa = faixa;');
    sh.fragmentShader = 'uniform float uLuz; varying float vFaixa;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float meio = 1. - abs(clamp(vFaixa, -1., 1.));
      float liso = smoothstep(.025, .24, dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)));
      float estrias = 1. + .12 * sin(vFaixa * 8.);
      vec3 ambar = mix(vec3(1., .22, .015), vec3(1., .55, .15), meio);
      totalEmissiveRadiance = emissive * ambar * (.72 + .45 * meio) * (.7 + .5 * liso) * estrias * uLuz;
      vec2 p = vec2(vMapUv.x, 1. - vMapUv.y) * 1024.;
      float d = min(distance(p, vec2(444., 620.)), distance(p, vec2(402., 608.)));
      d = min(d, min(distance(p, vec2(357., 623.)), distance(p, vec2(339., 671.))));
      d = min(d, min(distance(p, vec2(356., 719.)), distance(p, vec2(402., 734.))));
      d = min(d, distance(p, vec2(444., 720.)));
      float vidro = smoothstep(5., 8., d);
      totalEmissiveRadiance *= mix(.09, 1., vidro);
      diffuseColor.rgb *= mix(1., .32, vidro);`);
  };
  m.customProgramCacheKey = () => 'cao-letra-tampo';
  return m;
}

/**
 * Quatro blocos de um olho. atualizar(vetor, base, { centro, z, escalaY, largura }) lê os pontos
 * (px relativos ao olho, y para baixo) e a largura de cada bloco a partir de vetor[base].
 */
export function criarOlhoDeLetras({ tampo, lateral, X, Y, nome }) {
  const blocos = Array.from({ length: BLOCOS }, (_, b) => {
    const mesh = new Mesh(geometriaDoBloco(uvDoC(b)), [tampo, lateral]);
    mesh.name = `${nome}-${b + 1}`;
    mesh.frustumCulled = false;
    return mesh;
  });
  const px = Math.abs(X(1) - X(0));
  const nx = new Float32Array(K), ny = new Float32Array(K), tx = new Float32Array(K), ty = new Float32Array(K);

  function atualizar(v, base, { centro, z = 0, escalaY = 1, largura = 1 }) {
    blocos.forEach((mesh, b) => {
      const o = base + b * POR_BLOCO, meia = v[o + K * 2] * 0.5 * largura;
      // Pontos no mundo (y para cima) e tangente com piso: blocos curtos não geram NaN.
      const P = (i) => [X(centro[0] + v[o + i * 2]), Y(centro[1] + v[o + i * 2 + 1] * escalaY)];
      for (let i = 0; i < K; i++) {
        const a = P(Math.max(0, i - 1)), c = P(Math.min(K - 1, i + 1));
        let dx = c[0] - a[0], dy = c[1] - a[1];
        const L = Math.hypot(dx, dy);
        if (L < 1e-6) { dx = i ? tx[i - 1] : 1; dy = i ? ty[i - 1] : 0; } else { dx /= L; dy /= L; }
        tx[i] = dx; ty[i] = dy;
        // Normal para fora do C: na prancha (y para baixo) é a tangente girada -90°; no mundo
        // (y para cima) vira +90°. Assim u = +1 cai no raio 78 da foto, como o UV.
        nx[i] = -dy; ny[i] = dx;
      }
      const pos = mesh.geometry.attributes.position.array, nor = mesh.geometry.attributes.normal.array;
      const zb = z + b * 0.0006; // degrau mínimo: pernas que se cruzam (^, >) não cintilam
      const normalDaFaixa = (f, i, out) => {
        const k = 0.70710678;
        switch (f) {
          case 0: out[0] = 0; out[1] = 0; out[2] = 1; break;
          case 1: out[0] = nx[i] * k; out[1] = ny[i] * k; out[2] = k; break;
          case 2: out[0] = nx[i]; out[1] = ny[i]; out[2] = 0; break;
          case 3: out[0] = 0; out[1] = 0; out[2] = -1; break;
          case 4: out[0] = -nx[i]; out[1] = -ny[i]; out[2] = 0; break;
          default: out[0] = -nx[i] * k; out[1] = -ny[i] * k; out[2] = k;
        }
      };
      const n = [0, 0, 0];
      for (let f = 0; f < FAIXAS; f++) {
        const sa = SECAO[f], sb = SECAO[(f + 1) % 6];
        for (let i = 0; i < K; i++) {
          const [x, y] = P(i);
          normalDaFaixa(f, i, n);
          for (const [j, [u, zz]] of [[0, sa], [1, sb]]) {
            const v3 = (f * POR_FAIXA + i * 2 + j) * 3;
            pos[v3] = x + nx[i] * u * meia * px; pos[v3 + 1] = y + ny[i] * u * meia * px; pos[v3 + 2] = zb + zz;
            nor[v3] = n[0]; nor[v3 + 1] = n[1]; nor[v3 + 2] = n[2];
          }
        }
      }
      for (let c = 0; c < 2; c++) {
        const i = c ? K - 1 : 0, s = c ? 1 : -1, [x, y] = P(i);
        for (let k = 0; k < 6; k++) {
          const v3 = (FAIXAS * POR_FAIXA + c * 6 + k) * 3, [u, zz] = SECAO[k];
          pos[v3] = x + nx[i] * u * meia * px; pos[v3 + 1] = y + ny[i] * u * meia * px; pos[v3 + 2] = zb + zz;
          nor[v3] = tx[i] * s; nor[v3 + 1] = ty[i] * s; nor[v3 + 2] = 0;
        }
      }
      mesh.geometry.attributes.position.needsUpdate = true;
      mesh.geometry.attributes.normal.needsUpdate = true;
    });
  }
  return { blocos, atualizar };
}
