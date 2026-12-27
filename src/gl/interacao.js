// Interação física com as peças do CAO: pegar uma peça, puxar e soltar (ela volta sozinha).
// Base: interacao-muse-v3.js (SHA-256 d93b5b319fad89cfc394ce75301c3f16cebe2a4bcada320556cb84274f934da2).
//
// Contrato por quadro, para cada cena:
//   interacao.restaurar(cao)   // antes de quem escreve a pose: tira o deslocamento anterior
//   ...escritores da pose (abrir, bancada, rig)...
//   interacao.aplicar(dt, cao) // depois deles e antes das fibras, do molde e do desenho
// Assim o deslocamento nunca acumula e o retorno cai na pose do quadro, não na casa.
import { Raycaster, Vector2, Vector3, Plane } from 'three';
import { FIXAS } from './cao.js';

// Peças que desenham o rosto (olho, farol, nariz e boca): quem manda nelas é a expressão.
export const FACIAIS = /^(?:C-|O-|dente-|ponte-|nariz$)/;
export const CURSO_MAXIMO = 0.6; // unidades do CAO
const LIMIAR = 6; // px antes de o toque virar arrasto
const CABECA = { yaw: 0.6, pitch: 0.35 };
const CONTROLES = 'a, button, input, select, textarea, label, summary, [role="button"], header, footer';

const limitar = (v, m) => Math.max(-m, Math.min(m, v));

/**
 * area: elemento cujo retângulo vale como tela 3D (o canvas).
 * eventos: onde ouvir o ponteiro (o próprio canvas, ou window quando o canvas fica atrás da página).
 * cena(): { cao, camera } da cena que aceita toque agora; null durante transição.
 * aoArrastar(true|false): a peça começou ou parou de ser puxada (reação de expressão).
 */
export function criarInteracao({ area, eventos = area, janela = globalThis.window ?? eventos, cena, aoArrastar }) {
  const ray = new Raycaster();
  const ndc = new Vector2();
  const plano = new Plane();
  const mundo = new Vector3(), normal = new Vector3();
  const soltas = new Map(); // peça -> { cao, offset local }
  const aplicadas = new Map(); // peça -> { cao, posicao, aberto } antes do deslocamento
  let arrasto = null, ativo = false;
  let cabeca = { yaw: 0, pitch: 0 };

  function apontar(ev) {
    const r = area.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
    ndc.set(x * 2 - 1, 1 - y * 2);
    return x >= 0 && x <= 1 && y >= 0 && y <= 1;
  }

  const visivel = (o, raiz) => {
    for (; o && o !== raiz; o = o.parent) if (!o.visible || o.name === 'fibras-opticas') return false;
    return true;
  };
  // Brilhos aditivos e faces sem material não tapam nada.
  const tapa = ({ object, face }) => {
    const m = Array.isArray(object.material) ? object.material[face?.materialIndex ?? 0] : object.material;
    return object.isMesh && m && m.visible && !(m.transparent && !m.depthWrite);
  };

  // Só a primeira superfície visível conta: se ela não é uma peça móvel, nada atrás é pego.
  function acertar(cao, camera) {
    cao.raiz.updateWorldMatrix(true, true);
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(cao.raiz, true).find((h) => visivel(h.object, cao.raiz) && tapa(h));
    if (!hit) return null;
    const porMalha = new Map(cao.pecas.map((p) => [p.mesh, p]));
    let o = hit.object;
    while (o && !porMalha.has(o)) o = o.parent;
    const peca = porMalha.get(o);
    if (!peca || FIXAS.includes(peca.nome) || FACIAIS.test(peca.nome)) return null;
    return { peca, ponto: hit.point };
  }

  // Deslocamento local que mantém o ponto pego sob o ponteiro, na profundidade dele,
  // com a câmera e o giro do CAO deste quadro.
  function medir() {
    const { peca, camera, pega, inicial, offset } = arrasto;
    const pai = peca.mesh.parent;
    pai.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    ray.setFromCamera(arrasto.ndc, camera);
    plano.setFromNormalAndCoplanarPoint(camera.getWorldDirection(normal), pai.localToWorld(mundo.copy(pega)));
    if (!ray.ray.intersectPlane(plano, mundo)) return;
    offset.copy(pai.worldToLocal(mundo)).sub(pega).add(inicial).clampLength(0, CURSO_MAXIMO);
  }

  function soltar() {
    if (!arrasto) return;
    const { peca, cao, offset, movendo, id, captura } = arrasto;
    if (movendo) medir();
    if (offset.lengthSq() > 0) soltas.set(peca, { cao, offset });
    arrasto = null; // antes de soltar a captura: o lostpointercapture que vem dela não reentra
    try { captura?.releasePointerCapture(id); } catch { /* ponteiro já encerrado */ }
    if (movendo) aoArrastar?.(false);
  }

  const aoDescer = (ev) => {
    if (!ativo || arrasto || !ev.isPrimary || ev.button !== 0) return;
    if (ev.target?.closest?.(CONTROLES) || !apontar(ev)) return;
    const atual = cena();
    if (!atual) return;
    const hit = acertar(atual.cao, atual.camera);
    if (!hit) return;
    const { peca } = hit;
    const pai = peca.mesh.parent;
    const inicial = soltas.get(peca)?.offset ?? new Vector3();
    soltas.delete(peca);
    arrasto = {
      id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, movendo: false,
      peca, cao: atual.cao, camera: atual.camera, ndc: ndc.clone(),
      pega: pai.worldToLocal(hit.ponto.clone()), inicial: inicial.clone(), offset: inicial.clone(),
      captura: ev.target?.setPointerCapture ? ev.target : null,
    };
    try { arrasto.captura?.setPointerCapture(ev.pointerId); } catch { arrasto.captura = null; }
    ev.preventDefault?.();
  };

  const aoMover = (ev) => {
    const dentro = apontar(ev);
    if (!arrasto) {
      if (ev.isPrimary !== false) cabeca = dentro ? { yaw: limitar(ndc.x, CABECA.yaw), pitch: limitar(-ndc.y, CABECA.pitch) } : { yaw: 0, pitch: 0 };
      return;
    }
    if (ev.pointerId !== arrasto.id) return;
    if (ev.buttons === 0) { soltar(); return; } // o botão foi solto fora da janela
    if (!arrasto.movendo) {
      if (Math.hypot(ev.clientX - arrasto.x0, ev.clientY - arrasto.y0) < LIMIAR) return;
      arrasto.movendo = true;
      aoArrastar?.(true);
    }
    arrasto.ndc.copy(ndc);
    medir();
  };

  const aoEncerrar = (ev) => { if (arrasto && ev.pointerId === arrasto.id) soltar(); };
  const aoSair = () => { if (!arrasto) cabeca = { yaw: 0, pitch: 0 }; };
  const aoDesfocar = () => { soltar(); cabeca = { yaw: 0, pitch: 0 }; };
  const aoTecla = (ev) => { if (ev.key === 'Escape') soltar(); };
  // No toque, segurar uma peça não rola a página; fora das peças a rolagem segue normal.
  const aoTocar = (ev) => { if (arrasto && ev.cancelable) ev.preventDefault(); };

  const ouvintes = [
    [eventos, 'pointerdown', aoDescer], [eventos, 'pointermove', aoMover], [eventos, 'pointerleave', aoSair],
    [eventos, 'lostpointercapture', aoEncerrar],
    [janela, 'pointerup', aoEncerrar], [janela, 'pointercancel', aoEncerrar],
    [janela, 'blur', aoDesfocar], [janela, 'keydown', aoTecla],
    [eventos, 'touchstart', aoTocar], [eventos, 'touchmove', aoTocar],
  ];
  for (const [alvo, tipo, f] of ouvintes) alvo.addEventListener(tipo, f, { passive: false });

  function restaurar(cao) {
    for (const [peca, base] of aplicadas) {
      if (base.cao !== cao) continue;
      peca.mesh.position.copy(base.posicao);
      peca.aberto = base.aberto;
      aplicadas.delete(peca);
    }
  }

  function deslocar(peca, cao, offset) {
    aplicadas.set(peca, { cao, posicao: peca.mesh.position.clone(), aberto: peca.aberto });
    peca.mesh.position.add(offset);
    // Acende o poço e solta a fibra da peça puxada.
    peca.aberto = Math.max(peca.aberto, Math.min(1, offset.length() * 2.5));
  }

  return {
    ativo: () => ativo,
    ativar() { ativo = true; },
    desativar() { soltar(); ativo = false; },
    soltar,
    restaurar,
    aplicar(dt, cao) {
      if (arrasto && cena()?.cao !== arrasto.cao) soltar(); // a cena mudou ou entrou em transição
      const k = Math.exp(-8 * Math.min(0.1, Math.max(0, dt || 0)));
      for (const [peca, solta] of soltas) {
        if (solta.cao !== cao) continue;
        if (solta.offset.multiplyScalar(k).length() < 0.001) soltas.delete(peca);
        else deslocar(peca, cao, solta.offset);
      }
      if (arrasto?.cao === cao) {
        if (arrasto.movendo) medir();
        if (arrasto.offset.lengthSq() > 0) deslocar(arrasto.peca, cao, arrasto.offset);
      }
    },
    cabeca: () => cabeca,
    // Para as provas: o que está na mão e o que há num ponto da tela.
    estado: () => ({ peca: arrasto?.peca.nome ?? null, offset: arrasto?.offset.toArray() ?? null, voltando: [...soltas.keys()].map((p) => p.nome) }),
    pecaEm(clientX, clientY) {
      const atual = cena();
      if (!atual || !apontar({ clientX, clientY })) return null;
      return acertar(atual.cao, atual.camera)?.peca.nome ?? null;
    },
    descartar() {
      soltar();
      for (const [alvo, tipo, f] of ouvintes) alvo.removeEventListener(tipo, f);
    },
  };
}
