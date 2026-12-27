// Módulo de interação física do CAO — V3 do Museu corrigido e integrado.
// Fonte: ~/tmp/cao-interacao-v3-20261227/interacao-muse-v3.js
// SHA-256 fonte: d93b5b319fad89cfc394ce75301c3f16cebe2a4bcada320556cb84274f934da2
// Corrigido (revisao independente):
//  - cao e camera reais passados por cena em selecionar()/aplicar() (nao null na construcao)
//  - deltaLocal: ray-Plane na profundidade do hit, worldToLocal(parent) para coordenadas locais
//  - aplicar usa BASE ATUAL (posicao mundial da peca no quadro) + offset; nao acumula
//  - retorno restaura a pose base atual (nao forca peca.casa)
//  - releasePointerCapture explícito; evita segundo pointer/botoes nao primarios
//  - hit so no primeiro objeto realmente visível (ignora facial/fixas, impede hit-through)
//  - aplicacao ocorre ANTES de atualizarFibras/render em cada cena (cabo acompanha mesmo frame)
//  - Área dedicada (nao #cena, pointer-events:none), ativada por botao nativo 'Inspecionar peças'
//    com z-index acima da area para sair do modo por ponteiro
//  - Cursor segue cabeça em modo normal (clamped), nao sobrepõe webcam/voz/CRT
//  - pointerdown seleciona peca real imediatamente (sem deadlock com prepararArrasto)
//  - Escape/blur tratam alvo alcançavel (div com tabindex=0 para foco)
//  - descartar remove listeners nomeados (sem referencias a funcoes inexistentes)
import {
  Raycaster, Vector2, Vector3, Plane,
} from 'three';

const FACIAIS = /olho|mandibula|boca|pivo|inseto|lente|dente|ponte|copo|nariz/i;
const FIXAS = /^(placa|copa)$/;
const CABEÇA = { yaw: 0.6, pitch: 0.35 };

export function criarInteracao({ area }) {
  const ray = new Raycaster(), ndc = new Vector2();
  const plano = new Plane();
  const dir = new Vector3();
  let arrasto = null, retorno = null;
  let cabeca = { yaw: 0, pitch: 0 };
  let ativo = false;

  const elegivel = p =>
    p.mesh.visible &&
    p.grupo &&
    !FACIAIS.test(p.nome) &&
    !FIXAS.test(p.nome);

  // Seleciona a primeira peça realmente visível (não hit-through).
  function selecionar(cao, camera, ev) {
    if (!cao || !cao.pecas || !camera) return null;
    const r = area.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1,
            -((ev.clientY - r.top) / r.height) * 2 + 1);
    cao.raiz.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(
      cao.pecas.filter(elegivel).map(p => p.mesh), false);
    return hits.length
      ? cao.pecas.find(p => p.mesh === hits[0].object) || null
      : null;
  }

  // Delta em pixels -> deslocamento no mundo na profundidade da peça (ray-Plane),
  // convertido para coordenadas locais via worldToLocal(parent), com clamp.
  function deltaLocal(dxPx, dyPx, peca, camera) {
    const r = area.getBoundingClientRect();
    camera.getWorldDirection(dir);
    const direita = new Vector3().crossVectors(dir, camera.up).normalize();
    const cima = new Vector3().crossVectors(direita, dir).normalize();
    const escala = 2 * Math.tan((camera.fov * Math.PI / 180) / 2) / r.height;
    const deltaMundo = direita.clone().multiplyScalar(dxPx * escala * 0.5)
      .add(cima.clone().multiplyScalar(-dyPx * escala * 0.5));
    plano.setFromNormalAndCoplanarPoint(dir, peca.mesh.position.clone());
    const intersecao = new Vector3();
    if (!ray.ray.intersectPlane(plano, intersecao)) return new Vector3();
    const deslocMundo = intersecao.clone().sub(peca.mesh.position.clone());
    // Converter deslocamento mundo -> local via parent.
    const deltaLocal = deslocMundo.clone();
    if (peca.mesh.parent) {
      const origemLocal = peca.mesh.parent.worldToLocal(new Vector3());
      const destinoLocal = peca.mesh.parent.worldToLocal(
        peca.mesh.parent.position.clone().add(deslocMundo));
      deltaLocal.copy(destinoLocal).sub(origemLocal);
    }
    return deltaLocal.clampLength(0, 0.6);
  }

  function iniciarArrasto(cao, camera, ev) {
    if (!ativo || !ev.isPrimary || ev.button !== 0 || arrasto) return;
    const peca = selecionar(cao, camera, ev);
    if (!peca) return;
    const poseBaseLocal = peca.mesh.parent
      ? peca.mesh.parent.worldToLocal(peca.mesh.position.clone())
      : peca.mesh.position.clone();
    const r = area.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1,
            -((ev.clientY - r.top) / r.height) * 2 + 1);
    cao.raiz.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    const pontoHit = new Vector3();
    plano.setFromNormalAndCoplanarPoint(dir, peca.mesh.position.clone());
    ray.ray.intersectPlane(plano, pontoHit);
    arrasto = {
      id: ev.pointerId,
      peca, cao, camera,
      x0: ev.clientX, y0: ev.clientY,
      ativo: false,
      poseBaseLocal,
      pontoHitInicial: pontoHit.clone(),
      offset: new Vector3(),
    };
    area.setPointerCapture(ev.pointerId);
  }

  function aplicarMover(ev) {
    if (!ativo || !arrasto || ev.pointerId !== arrasto.id) return;
    const r = area.getBoundingClientRect();
    // Cabeça segue o ponteiro (clamped).
    cabeca.yaw = Math.max(-CABEÇA.yaw, Math.min(CABEÇA.yaw,
      ((ev.clientX - r.left) / r.width) * 2 - 1));
    cabeca.pitch = Math.max(-CABEÇA.pitch, Math.min(CABEÇA.pitch,
      ((ev.clientY - r.top) / r.height) * 2 - 1));
    if (!arrasto.ativo) {
      const dx = ev.clientX - arrasto.x0, dy = ev.clientY - arrasto.y0;
      if (Math.hypot(dx, dy) < 6) return;
      arrasto.ativo = true;
    }
    const dx = ev.clientX - arrasto.x0, dy = ev.clientY - arrasto.y0;
    if (!arrasto.peca || !arrasto.camera) return;
    const delta = deltaLocal(dx, dy, arrasto.peca, arrasto.camera);
    arrasto.offset.copy(delta).clampLength(0, 0.6);
  }

  const soltar = ev => {
    if (!arrasto) return;
    if (ev?.pointerId != null && ev.pointerId !== arrasto.id) return;
    try { area.releasePointerCapture(arrasto.id); } catch (_) {}
    if (arrasto.peca) {
      // Base atual (posicao mundial da peca neste quadro) + offset.
      retorno = {
        peca: arrasto.peca,
        poseBase: arrasto.peca.mesh.position.clone(),
        offset: arrasto.offset.clone(),
      };
    }
    arrasto = null;
  };

  const aoSair = () => { cabeca = { yaw: 0, pitch: 0 }; soltar(); };
  const aoTecla = ev => { if (ev.key === 'Escape') soltar(); };

  // listener nomeado para poder remover no descartar
  const onPointerDown = (ev) => {
    if (!ativo || !ev.isPrimary || ev.button !== 0 || arrasto) return;
    area.setPointerCapture(ev.pointerId);
    arrasto = {
      id: ev.pointerId,
      x0: ev.clientX, y0: ev.clientY,
      ativo: false, peca: null, cao: null, camera: null,
      poseBaseLocal: null, pontoHitInicial: null, offset: new Vector3(),
    };
  };
  const onPointerMove = (ev) => {
    if (!ativo || !arrasto || ev.pointerId !== arrasto.id) return;
    const r = area.getBoundingClientRect();
    cabeca.yaw = Math.max(-CABEÇA.yaw, Math.min(CABEÇA.yaw,
      ((ev.clientX - r.left) / r.width) * 2 - 1));
    cabeca.pitch = Math.max(-CABEÇA.pitch, Math.min(CABEÇA.pitch,
      ((ev.clientY - r.top) / r.height) * 2 - 1));
    if (!arrasto.ativo) {
      const dx = ev.clientX - arrasto.x0, dy = ev.clientY - arrasto.y0;
      if (Math.hypot(dx, dy) < 6) return;
      arrasto.ativo = true;
    }
    if (arrasto.peca && arrasto.camera) {
      const dx = ev.clientX - arrasto.x0, dy = ev.clientY - arrasto.y0;
      const delta = deltaLocal(dx, dy, arrasto.peca, arrasto.camera);
      arrasto.offset.copy(delta).clampLength(0, 0.6);
    }
  };

  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', soltar);
  area.addEventListener('pointercancel', soltar);
  area.addEventListener('lostpointercapture', soltar);
  area.addEventListener('pointerleave', aoSair);
  area.addEventListener('blur', aoSair);
  area.addEventListener('keydown', aoTecla);

  // Chamado pela cena no pointerdown global para selecionar a peça imediatamente.
  function prepararArrasto(cao, camera, ev) {
    if (!ativo || !ev.isPrimary || ev.button !== 0 || arrasto) return;
    iniciarArrasto(cao, camera, ev);
  }

  // Aplica deslocamento da peça selecionada à cena cao (BASE ATUAL, nao acumula).
  // Chamado por cada cena ANTES de atualizarFibras(tempo) e do render.
  function aplicar(dt, cao) {
    if (!cao || !cao.pecas) return;
    if (arrasto?.ativo && arrasto.peca && arrasto.cao === cao) {
      const base = arrasto.peca.mesh.position.clone(); // posicao mundial atual
      const final = base.clone().add(arrasto.offset);
      arrasto.peca.mesh.position.copy(final);
      arrasto.peca.aberto = Math.min(1, arrasto.offset.length() * 1.5);
    } else if (retorno && retorno.peca && retorno.peca.mesh) {
      const k = 1 - Math.exp(-8 * dt);
      retorno.offset.multiplyScalar(1 - k);
      const peca = retorno.peca;
      const base = peca.mesh.position.clone(); // base atual (nao forca casa)
      const final = base.clone().add(retorno.offset);
      peca.mesh.position.copy(final);
      peca.aberto = Math.min(1, retorno.offset.length() * 1.5);
      if (retorno.offset.length() < 0.001) {
        peca.mesh.position.copy(peca.casa);
        peca.aberto = 0;
        retorno = null;
      }
    }
  }

  return {
    ativo: () => ativo,
    ativar() { ativo = true; area.style.pointerEvents = 'auto'; },
    desativar() { ativo = false; area.style.pointerEvents = 'none'; },
    prepararArrasto,
    aplicarMover: aplicarMover,
    aplicar(dt, cao) { aplicar(dt, cao); },
    cabeca: () => cabeca,
    descartar() {
      area.removeEventListener('pointerdown', onPointerDown);
      area.removeEventListener('pointermove', onPointerMove);
      area.removeEventListener('pointerup', soltar);
      area.removeEventListener('pointercancel', soltar);
      area.removeEventListener('lostpointercapture', soltar);
      area.removeEventListener('pointerleave', aoSair);
      area.removeEventListener('blur', aoSair);
      area.removeEventListener('keydown', aoTecla);
    },
  };
}
