// Boca que fala. Os dentes e as pontes da boca formam uma faixa contínua de x 380 a 647 na
// altura y 840 a 862 da prancha. Cada peça é cortada na linha do meio (y 851): fechada, a boca é
// a do logo (a junta do corte mede menos de 1 px); falando, as metades de cima sobem, as de baixo
// descem, e a fenda mostra o poço da boca (o circuito acende) e as barras de voz no fundo dele.
import { Mesh } from 'three';
import { geometrias, zDe } from '../../src/gl/cao.js';

export const PECAS_DA_BOCA = ['dente-1', 'dente-2', 'dente-3', 'dente-4', 'ponte-1', 'ponte-2', 'ponte-3'];
export const CORTE = 851;
export const CURSO = 19; // px que cada metade anda com a boca toda aberta

/** Sutherland-Hodgman de um anel [x0,y0,x1,y1...] contra o semiplano y <= corte (ou >=). */
function cortarAnel(anel, corte, cima) {
  const dentro = (y) => (cima ? y <= corte : y >= corte);
  const saida = [];
  const n = anel.length / 2;
  for (let i = 0; i < n; i++) {
    const ax = anel[i * 2], ay = anel[i * 2 + 1];
    const j = (i + 1) % n, bx = anel[j * 2], by = anel[j * 2 + 1];
    if (dentro(ay)) saida.push(ax, ay);
    if (dentro(ay) !== dentro(by)) {
      const s = (corte - ay) / (by - ay);
      saida.push(ax + (bx - ax) * s, corte);
    }
  }
  return saida.length >= 6 ? saida : null;
}

export function criarBoca(cao, dados) {
  // geometrias() numera as peças pela ordem das chaves: as metades ficam com o id da peça
  // inteira (o mapa de donos e o poço continuam valendo). As outras chaves vão vazias.
  const vazio = Object.fromEntries(Object.keys(dados.pieces).map((n) => [n, []]));
  const metade = (cima) => geometrias({ ...dados, pieces: { ...vazio, placa: [], ...Object.fromEntries(PECAS_DA_BOCA.map((n) => [n, dados.pieces[n].map((a) => cortarAnel(a, CORTE, cima)).filter(Boolean)])) } })
    .filter((g) => PECAS_DA_BOCA.includes(g.nome));
  const partes = [];
  for (const [cima, geos] of [[true, metade(true)], [false, metade(false)]]) {
    for (const g of geos) {
      const inteira = cao.pecas.find((p) => p.nome === g.nome);
      inteira.mesh.visible = false;
      const mesh = new Mesh(g.geo, inteira.mesh.material);
      mesh.name = `${g.nome}-${cima ? 'cima' : 'baixo'}`;
      const casa = g.centro.clone(); casa.z = zDe(dados, g.nome);
      mesh.position.copy(casa);
      cao.raiz.add(mesh);
      partes.push({ mesh, casa, sinal: cima ? 1 : -1, id: inteira.id });
    }
  }
  const px = dados.px;
  const estado = { abertura: 0, fenda: 0 };
  return {
    estado, partes,
    // ids das peças da boca, para acender o poço
    ids: [...new Set(partes.map((p) => p.id))],
    atualizar(abertura) {
      const a = Math.min(1, Math.max(0, abertura));
      for (const p of partes) {
        p.mesh.position.set(p.casa.x, p.casa.y + p.sinal * a * CURSO * px, p.casa.z + (p.sinal < 0 ? 0.015 * a : 0));
      }
      estado.abertura = a;
      // Fenda medida nas malhas (px da prancha): distância entre a metade de cima e a de baixo.
      const c = partes.find((p) => p.sinal > 0), b = partes.find((p) => p.sinal < 0 && p.id === c.id);
      estado.fenda = ((c.mesh.position.y - c.casa.y) - (b.mesh.position.y - b.casa.y)) / px;
    },
  };
}
