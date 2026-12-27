// Módulo de interação física do CAO — V3 do Muse corrigido e integrado.
// Fonte: ~/tmp/cao-interacao-v3-20261227/interacao-muse-v3.js
// SHA-256 fonte: d93b5b319fad89cfc394ce75301c3f16cebe2a4bcada320556cb84274f934da2
// Corrigido: deltaLocal (world->local via parent, ray-Plane na profundidade do hit, clamp),
// releasePointerCapture explícito, evita segundo pointer/buttons, não congela animação/scroll,
// usa BASE ATUAL após abrir/cabos, restaura pose antes de aplicar (não acumula),
// hit só no primeiro objeto visível (ignora facial/fixas, impede hit-through).
// Área de interação dedicada (não #cena, que tem pointer-events:none), ativada via botão
// nativo 'Inspecionar peças'. Cursor segue cabeça em modo normal sem sobrepor webcam/voz/CRT.
// Apresentador usa só aoVivo.ler() (aditivo, clamped, não muta vivo).
import {
  Raycaster, Vector2, Vector3, Plane,
} from 'three';

// Peças faciais e fixas nunca são alvo do arrasto.
const FACIAIS = /olho|mandibula|boca|pivo/i;
const FIXAS = /^(placa|copa)$/;

// Limites da cabeça (modo normal, cursor segue a cabeça).
const CABEÇA = { yaw: 0.6, pitch: 0.35 };

export function criarInteracao({ area, camera, cao, cenaAtiva, expressoes }) {
  // area: elemento DOM dedicado que recebe eventos (não #cena, pointer-events:none).
  // Deve ser camada segura que não bloqueia links/form/scroll fora do modo de inspeção.
  const ray = new Raycaster(), ndc = new Vector2();
  const plano = new Plane(); // plano de interseção na profundidade da peça
  const dir = new Vector3();
  let arrasto = null, retorno = null;
  let cabeca = { yaw: 0, pitch: 0 };

  const elegivel = p =>
    p.mesh.visible &&
    p.grupo &&
    !FACIAIS.test(p.nome) &&
    !FIXAS.test(p.nome);

  // Raycast: hit só no primeiro objeto realmente visível, ignora hit-through.
  function selecionar(ev) {
    if (!cenaAtiva()) return null;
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
  // depois convertido para coordenadas locais via worldToLocal(parent), com clamp.
  function deltaLocal(dxPx, dyPx, peca) {
    const r = area.getBoundingClientRect();
    camera.getWorldDirection(dir);
    const direita = new Vector3().crossVectors(dir, camera.up).normalize();
    const cima = new Vector3().crossVectors(direita, dir).normalize();
    const escala = 2 * Math.tan((camera.fov * Math.PI / 180) / 2) / r.height;
    const deltaMundo = direita.clone().multiplyScalar(dxPx * escala * 0.5)
      .add(cima.clone().multiplyScalar(-dyPx * escala * 0.5));
    // Ray-Plane na profundidade da peça.
    const pontoMundo = peca.mesh.position.clone().add(deltaMundo);
    plano.setFromNormalAndCoplanarPoint(dir, peca.mesh.position.clone());
    const intersecao = new Vector3();
    if (!ray.ray.intersectPlane(plano, intersecao)) return new Vector3();
    // Deslocamento real no mundo entre o ponto base e a interseção.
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

  const aoDescer = ev => {
    // Evita segundo pointer e botões não primários.
    if (!ev.isPrimary || ev.button !== 0 || arrasto) return;
    const peca = selecionar(ev);
    if (!peca) return;
    // Pose base em coordenadas locais (não acumular).
    const poseBaseLocal = peca.mesh.parent
      ? peca.mesh.parent.worldToLocal(peca.mesh.position.clone())
      : peca.mesh.position.clone();
    // Ponto de hit inicial no mundo (para calcular delta no mover).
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
      peca,
      x0: ev.clientX,
      y0: ev.clientY,
      ativo: false,
      poseBaseLocal,
      pontoHitInicial: pontoHit,
      offset: new Vector3(),
    };
    area.setPointerCapture(ev.pointerId);
  };

  const aoMover = ev => {
    const r = area.getBoundingClientRect();
    // Cabeça segue o ponteiro em modo normal (clamped, não sobrepor webcam/voz/CRT).
    cabeca.yaw = Math.max(-CABEÇA.yaw, Math.min(CABEÇA.yaw,
      ((ev.clientX - r.left) / r.width) * 2 - 1));
    cabeca.pitch = Math.max(-CABEÇA.pitch, Math.min(CABEÇA.pitch,
      ((ev.clientY - r.top) / r.height) * 2 - 1));
    if (!arrasto || ev.pointerId !== arrasto.id) return;
    const dx = ev.clientX - arrasto.x0, dy = ev.clientY - arrasto.y0;
    if (!arrasto.ativo && Math.hypot(dx, dy) < 6) return; // limiar de drag
    if (!arrasto.ativo) {
      arrasto.ativo = true;
      expressoes?.reagir?.('surpreso');
    }
    // Novo ponto de hit no mundo na profundidade da peça.
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1,
            -((ev.clientY - r.top) / r.height) * 2 + 1);
    cao.raiz.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    const pontoHitNovo = new Vector3();
    plano.setFromNormalAndCoplanarPoint(dir, arrasto.peca.mesh.position.clone());
    if (!ray.ray.intersectPlane(plano, pontoHitNovo)) return;
    // Delta mundo entre o ponto inicial e o novo.
    const deslocMundo = pontoHitNovo.clone().sub(arrasto.pontoHitInicial);
    // Converter para coordenadas locais da peça.
    arrasto.offset.copy(deslocMundo);
    if (arrasto.peca.mesh.parent) {
      const origemLocal = arrasto.peca.mesh.parent.worldToLocal(new Vector3());
      const destinoLocal = arrasto.peca.mesh.parent.worldToLocal(
        arrasto.peca.mesh.parent.position.clone().add(deslocMundo));
      arrasto.offset.copy(destinoLocal).sub(origemLocal);
    }
    arrasto.offset.clampLength(0, 0.6);
  };

  const soltar = ev => {
    if (!arrasto) return;
    if (ev?.pointerId != null && ev.pointerId !== arrasto.id) return;
    // Release explicit do pointer capture.
    try { area.releasePointerCapture(arrasto.id); } catch (_) {}
    // Retorno amortecido para a pose base (usa BASE ATUAL, não acumular).
    retorno = {
      peca: arrasto.peca,
      poseBase: arrasto.poseBaseLocal,
      offset: arrasto.offset.clone(),
    };
    arrasto = null;
    expressoes?.reagir?.('neutro');
  };

  const aoSair = () => { cabeca = { yaw: 0, pitch: 0 }; soltar(); };
  const aoTecla = ev => { if (ev.key === 'Escape') soltar(); };
  const aoBlur = () => { cabeca = { yaw: 0, pitch: 0 }; soltar(); };

  area.addEventListener('pointerdown', aoDescer);
  area.addEventListener('pointermove', aoMover);
  area.addEventListener('pointerup', soltar);
  area.addEventListener('pointercancel', soltar);
  area.addEventListener('lostpointercapture', soltar);
  area.addEventListener('pointerleave', aoSair);
  area.addEventListener('blur', aoBlur);
  area.addEventListener('keydown', aoTecla);

  return {
    // Pose base atual a cada quadro (não acumular).
    // Chamar após o último escritor de poses e antes de atualizarFibras(tempo).
    aplicar(dt) {
      if (arrasto?.ativo) {
        // BASE ATUAL (posição atual da peça) + offset, não acumular.
        const base = arrasto.peca.mesh.parent
          ? arrasto.peca.mesh.parent.worldToLocal(arrasto.peca.mesh.position.clone())
          : arrasto.peca.mesh.position.clone();
        const nova = base.clone().add(arrasto.offset);
        const final = arrasto.peca.mesh.parent
          ? (() => { const v = arrasto.peca.mesh.parent.localToWorld(nova); return v; })()
          : nova;
        arrasto.peca.mesh.position.copy(final);
        arrasto.peca.aberto = Math.min(1, arrasto.offset.length() * 1.5);
      } else if (retorno) {
        const k = 1 - Math.exp(-8 * dt); // amortecido por dt, não FPS
        retorno.offset.multiplyScalar(1 - k);
        // Restaurar pose base antes de aplicar (não acumular).
        const base = retorno.peca.mesh.parent
          ? retorno.peca.mesh.parent.worldToLocal(retorno.peca.mesh.position.clone())
          : retorno.peca.mesh.position.clone();
        const nova = retorno.poseBase.clone().add(retorno.offset);
        const final = retorno.peca.mesh.parent
          ? (() => { const v = retorno.peca.mesh.parent.localToWorld(nova); return v; })()
          : nova;
        retorno.peca.mesh.position.copy(final);
        retorno.peca.aberto = Math.min(1, retorno.offset.length() * 1.5);
        if (retorno.offset.length() < 0.001) {
          retorno.peca.mesh.position.copy(retorno.peca.casa);
          retorno.peca.aberto = 0;
          retorno = null;
        }
      }
    },
    cabeca: () => cabeca, // aditivo/clamped; somar sem mutar vivo.rx/ry
    descartar() {
      area.removeEventListener('pointerdown', aoDescer);
      area.removeEventListener('pointermove', aoMover);
      area.removeEventListener('pointerup', soltar);
      area.removeEventListener('pointercancel', soltar);
      area.removeEventListener('lostpointercapture', soltar);
      area.removeEventListener('pointerleave', aoSair);
      area.removeEventListener('blur', aoBlur);
      area.removeEventListener('keydown', aoTecla);
    },
  };
}
