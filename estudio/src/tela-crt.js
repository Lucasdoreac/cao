import { CircleGeometry, CanvasTexture, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';

const PX = 0.000325;
const CENTRO = [630.5, 671.5];
const RAIO = 70 * PX;
const Z_FRENTE = 0.110 + 0.020 + 8 * PX;

function texturaCRT(bitmap) {
  const lado = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = lado;
  const ctx = canvas.getContext('2d');
  const meio = lado / 2;
  ctx.fillStyle = '#100b08';
  ctx.fillRect(0, 0, lado, lado);
  ctx.save();
  ctx.beginPath(); ctx.arc(meio, meio, meio - 2, 0, Math.PI * 2); ctx.clip();
  const halo = ctx.createRadialGradient(meio, meio, 3, meio, meio, meio);
  halo.addColorStop(0, 'rgba(255,151,45,.20)');
  halo.addColorStop(.74, 'rgba(100,46,13,.12)');
  halo.addColorStop(1, 'rgba(8,6,5,.2)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, lado, lado);

  const pitch = 30, start = meio - pitch * 7.5;
  for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) {
    const px = start + x * pitch + pitch / 2;
    const py = start + y * pitch + pitch / 2;
    ctx.fillStyle = 'rgba(255,157,57,.12)';
    ctx.fillRect(px - 10, py - 10, 20, 20);
    const c = bitmap[y]?.[x] ?? '.';
    if (c !== '.') {
      ctx.fillStyle = c === '+' ? '#a64c13' : '#ffae45';
      ctx.fillRect(px - (c === '+' ? 4 : 7), py - (c === '+' ? 4 : 7), c === '+' ? 8 : 14, c === '+' ? 8 : 14);
    }
  }
  ctx.strokeStyle = 'rgba(255,167,76,.18)'; ctx.lineWidth = 1;
  for (let i = 0; i <= 15; i++) {
    const p = start + i * pitch;
    ctx.beginPath(); ctx.moveTo(p, start); ctx.lineTo(p, start + 15 * pitch); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(start, p); ctx.lineTo(start + 15 * pitch, p); ctx.stroke();
  }
  // Faixas horizontais finas da máscara aprovada da tela âmbar.
  ctx.fillStyle = 'rgba(15,9,6,.25)';
  for (let y = 4; y < lado; y += 8) ctx.fillRect(0, y, lado, 2);
  ctx.restore();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export async function criarTelaCRT(head, seletor) {
  const dados = await fetch(`${import.meta.env.BASE_URL}arte/crt-pictogramas.json`).then((r) => {
    if (!r.ok) throw new Error(`pictogramas CRT: HTTP ${r.status}`);
    return r.json();
  });
  const contexto = dados.contextos.find((x) => x.chave === seletor.value) ?? dados.contextos[0];
  const material = new MeshBasicMaterial({ map: texturaCRT(contexto.bitmap), toneMapped: false });
  const tela = new Mesh(new CircleGeometry(RAIO, 96), material);
  tela.name = 'farol-tela-crt';
  head.updateWorldMatrix(true, false);
  const centroGlobal = new Vector3(
    (CENTRO[0] - 514) * PX,
    0.747 + (851 - CENTRO[1]) * PX,
    Z_FRENTE,
  );
  tela.position.copy(head.worldToLocal(centroGlobal));
  head.add(tela);

  const atualizar = (chave) => {
    const item = dados.contextos.find((x) => x.chave === chave);
    if (!item) return;
    material.map.dispose();
    material.map = texturaCRT(item.bitmap);
    material.needsUpdate = true;
    tela.userData.pictograma = item.chave;
  };
  tela.userData.pictograma = contexto.chave;
  seletor.replaceChildren(...dados.contextos.map((item) => {
    const option = document.createElement('option');
    option.value = item.chave; option.textContent = item.rotulo;
    return option;
  }));
  seletor.value = contexto.chave;
  seletor.addEventListener('change', () => atualizar(seletor.value));
  return { malha: tela, atualizar, contextos: dados.contextos.map(({ chave, rotulo }) => ({ chave, rotulo })), ligado: dados.ligado };
}

// Farol do apresentador (apresentador.js): a mesma tela e os mesmos pictogramas, só nos seis estados
// reais. O estado vem de fora, por window.__cao.farol(estado); nada é inferido de expressões.
export const FAROL_ESTADOS = ['conversa', 'pensando', 'audio', 'certo', 'erro', 'lendo'];

function validarEstado(chave) {
  if (chave !== null && !FAROL_ESTADOS.includes(chave)) throw new Error(`estado do farol desconhecido: ${chave}`);
}

/** Farol sem pictogramas (asset ausente, erro de rede, JSON inválido): o motor segue com o farol original.
 *  O erro vai no diagnóstico; nunca há visível=true aqui. */
export function farolSemTela(erro) {
  let estado = null;
  return {
    malha: null,
    ligar(chave) { validarEstado(chave); estado = chave; },
    atualizar() {},
    diagnostico: () => ({ estado, visivel: false, cabe: false, z: null, erro }),
  };
}

/** zMin: z da lente (malha, pose de repouso). zMax: z do foco da pálpebra (palpebra.foco.position.z). */
export async function criarTelaFarol({ base, centro, X, Y, raio, zMin, zMax }) {
  const resposta = await fetch(`${base}arte/crt-pictogramas.json`);
  if (!resposta.ok) throw new Error(`pictogramas CRT: HTTP ${resposta.status}`);
  const dados = await resposta.json();
  const porChave = new Map(dados.contextos.map((x) => [x.chave, x]));
  for (const chave of FAROL_ESTADOS) if (!porChave.has(chave)) throw new Error(`pictograma CRT ausente: ${chave}`);
  const material = new MeshBasicMaterial({ map: texturaCRT(porChave.get('conversa').bitmap), toneMapped: false });
  const malha = new Mesh(new CircleGeometry(raio, 96), material);
  malha.name = 'farol-tela-crt';
  // Entre a lente e o foco. Sem espaço, a tela fica apagada: nunca sobe à frente da pálpebra.
  const z = zMin + 0.002;
  const cabe = Number.isFinite(z) && z < zMax;
  malha.position.set(X(centro[0]), Y(centro[1]), z);
  malha.visible = false;
  let estado = null, mostrar = false;
  const aplicarVisivel = () => { malha.visible = mostrar && estado !== null && cabe; };
  return {
    malha, cabe,
    ligar(chave) {
      validarEstado(chave);
      if (chave !== null && chave !== estado) {
        material.map.dispose();
        material.map = texturaCRT(porChave.get(chave).bitmap);
        material.needsUpdate = true;
      }
      estado = chave;
      aplicarVisivel();
    },
    /** Só aparece quando o farol mostra a lente (sem a letra O mecânica). */
    atualizar({ visivel }) { mostrar = visivel; aplicarVisivel(); },
    diagnostico: () => ({
      estado, visivel: malha.visible, cabe,
      z: Number.isFinite(z) ? +z.toFixed(4) : null,
      erro: cabe ? null : `sem espaço: z ${z} não fica abaixo de ${zMax}`,
    }),
  };
}
