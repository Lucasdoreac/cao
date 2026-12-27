// Modo 3D. Carregado sob demanda pelo main.js, só quando há WebGL2 e movimento liberado.
// Técnica 1 do estudo: cada seção é uma cena desenhada num alvo de renderização; um
// triângulo em tela cheia mistura as duas cenas visíveis com a transição própria; o
// postprocessing aplica bloom, mapeamento de tons e vinheta. Um relógio só: este laço chama
// o Lenis e desenha.
import {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, WebGLRenderTarget, HalfFloatType,
  Color, Fog, PointLight,
  Mesh, PlaneGeometry, Vector3, Vector2, MathUtils,
} from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import Lenis from 'lenis';
import Snap from 'lenis/snap';
import { criarFoto } from './foto.js';
import { criarEscudo, parteDoChapeu } from './escudo.js';
import { criarVoz } from './voz.js';
import { criarVisao, criarLeitura, criarFeixe, MODOS_VISAO } from './visao.js';
import { criarFibras } from './fibras.js';
import { geometrias, criarCao, abrir, suave, PECAS_DO_PROJETO, FIXAS, CAPAS } from './cao.js';
import { criarTransicao } from './transicao.js';
import { criarMolde, prepararMolde } from './molde.js';
import { criarMaterialBancada, luzesDeOficina } from './bancada.js';
import { criarInteracao } from './interacao.js';

const BASE = import.meta.env.BASE_URL;
const html = document.documentElement;
const carga = (v) => html.style.setProperty('--carga', v);
const toque = matchMedia('(pointer: coarse)').matches;
const LADO_MOLDE = toque || innerWidth < 760 ? 1024 : 1536; // lado da textura do circuito
const amortecer = (atual, alvo, taxa, dt) => MathUtils.lerp(atual, alvo, 1 - Math.exp(-taxa * dt));

export async function iniciar() {
  carga(0.25);
  const canvas = document.getElementById('cena');
  const renderer = new WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  const dprBase = Math.min(devicePixelRatio, toque ? 1.5 : 1.5);
  let escala = 1;
  renderer.setPixelRatio(dprBase);

  const [dados, foto] = await Promise.all([
    fetch(`${BASE}arte/cao.json`).then((r) => r.json()).then((d) => (prepararMolde(d, LADO_MOLDE), carga(0.5), d)),
    criarFoto(renderer, BASE, toque).then((t) => (carga(0.75), t)),
  ]);
  const geos = geometrias(dados);

  const opcoesAlvo = { type: HalfFloatType, samples: toque ? 0 : 2 };
  const alvoA = new WebGLRenderTarget(1, 1, opcoesAlvo);
  const alvoB = new WebGLRenderTarget(1, 1, opcoesAlvo);

  const compilar = (c) => { renderer.setRenderTarget(alvoA); const p = renderer.compileAsync(c.cena, c.camera); renderer.setRenderTarget(null); return p; };

  const controleVisao = { modo: null, curtoAte: 0, instancias: [] };
  const curtoAtivo = () => {
    const falta = controleVisao.curtoAte - performance.now();
    return falta > 0 ? Math.min(1, falta / 1400) : 0;
  };
  let cliqueX = 0, cliqueY = 0;
  canvas.addEventListener('pointerdown', (e) => { cliqueX = e.clientX; cliqueY = e.clientY; }, { passive: true });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - cliqueX, e.clientY - cliqueY) < 8) controleVisao.curtoAte = performance.now() + 1500;
  }, { passive: true });
  controleVisao.definirModo = (m) => {
    controleVisao.modo = m === 'auto' || m == null ? null : m;
    for (const v of controleVisao.instancias) v.definirModo(controleVisao.modo);
    return controleVisao.modo || 'auto';
  };
  controleVisao.dispararCurto = (ms = 1500) => { controleVisao.curtoAte = performance.now() + ms; };
  addEventListener('keydown', (e) => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === '0') controleVisao.definirModo('auto');
    else if (['1', '2', '3', '4'].includes(e.key)) controleVisao.definirModo(MODOS_VISAO[Number(e.key) - 1]);
  });

  // Área de interação dedicada (não #cena: pointer-events:none).
  // Ativada via botão nativo 'Inspecionar peças'. Não bloqueia links/form/scroll fora do modo.
  const areaInteracao = document.createElement('div');
  areaInteracao.id = 'area-interacao';
  areaInteracao.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none;';
  document.body.append(areaInteracao);
  const interacao = criarInteracao({ area: areaInteracao });
  const btnInspecionar = document.getElementById('inspecionar-pecas');
  const ativarInteracao = () => {
    interacao.ativar();
    btnInspecionar?.classList.add('ativo');
    btnInspecionar?.setAttribute('aria-pressed', 'true');
  };
  const desativarInteracao = () => { interacao.desativar(); btnInspecionar?.classList.remove('ativo'); btnInspecionar?.setAttribute('aria-pressed', 'false'); };
  btnInspecionar?.addEventListener('click', () => {
    if (interacao.ativo()) desativarInteracao();
    else ativarInteracao();
  });
  btnInspecionar?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); if (interacao.ativo()) desativarInteracao(); else ativarInteracao(); } });

  const cenas = [cenaAbertura(geos, foto, dados, criarMaterialBancada(), controleVisao, curtoAtivo, interacao)];
  let montadas = false;
  const restantes = () => { if (montadas) return; montadas = true; cenas.push(cenaProjetos(geos, foto, dados, criarMaterialBancada(true, 0.45), controleVisao, curtoAtivo, interacao), cenaContato(geos, foto, dados, criarMaterialBancada(), interacao)); redimensionar();
    cenas[1].atualizar({ p: 0, entrada: 0, dt: 0, tempo: 0, ponteiro });
    compilar(cenas[2]).catch(() => {});
    compilar(cenas[1]).then(() => {
      if (scrollY || bVivo) return;
      const teste = new WebGLRenderTarget(8, 8, opcoesAlvo);
      try {
        renderer.setRenderTarget(teste);
        renderer.render(cenas[1].cena, cenas[1].camera);
      } finally {
        renderer.setRenderTarget(null);
        teste.dispose();
      }
    }).catch(() => {});
  };

  const comp = new Scene();
  const camOrto = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const transicao = criarTransicao();
  comp.add(transicao.mesh);
  const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
  composer.addPass(new RenderPass(comp, camOrto));
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.72, luminanceSmoothing: 0.2, intensity: 1.15, radius: 0.72, levels: toque ? 4 : 6 });
  composer.addPass(new EffectPass(camOrto, bloom, new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new VignetteEffect({ offset: 0.3, darkness: 0.55 })));

  const calmo = document.documentElement.dataset.calmo === '1';
  const lenis = new Lenis({ autoRaf: false, anchors: true, lerp: 0.09, smoothWheel: !calmo });
  const encaixe = calmo ? null : new Snap(lenis, { type: 'proximity', distanceThreshold: '45%', debounce: 420, duration: 1.1, easing: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)) });
  encaixe?.addElements(document.querySelectorAll('[data-encaixe]'), { align: 'start' });
  encaixe?.addElement(document.querySelector('.rodape'), { align: 'end' });

  const secoes = [...document.querySelectorAll('[data-cena]')];
  let medidas = [];
  const medir = () => { medidas = secoes.map((s) => { const r = s.getBoundingClientRect(); return { topo: r.top + scrollY, altura: r.height }; }); };

  // Determina a cena ativa com base no scroll atual (não na variável i do loop).
  function obterCenaAtiva() {
    const y = lenis.scroll, vh = innerHeight;
    let idx = 0, tr = 0;
    for (; idx < medidas.length - 1; idx++) {
      const proxTopo = medidas[idx + 1].topo;
      if (y < proxTopo) { tr = MathUtils.clamp((y - (proxTopo - vh)) / vh, 0, 1); break; }
    }
    return cenas[idx];
  }

  function redimensionar() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(dprBase * escala);
    renderer.setSize(w, h, false);
    composer.setSize(w, h, false);
    const pw = Math.floor(w * dprBase * escala), ph = Math.floor(h * dprBase * escala);
    alvoA.setSize(pw, ph); alvoB.setSize(pw, ph);
    transicao.material.uniforms.uRes.value.set(pw, ph);
    transicao.material.uniforms.uCelula.value = (w < 760 ? 44 : 64) * dprBase * escala;
    for (const c of cenas) c.redimensionar(w, h);
    medir();
  }
  addEventListener('resize', redimensionar);
  new ResizeObserver(medir).observe(document.body);

  const ponteiro = new Vector2();
  addEventListener('pointermove', (e) => { ponteiro.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); }, { passive: true });

  // Iniciar arrasto na cena ativa (ponteiro global, delegado para a cena atual).
  addEventListener('pointerdown', (ev) => {
    if (!interacao.ativo() || !ev.isPrimary || ev.button !== 0) return;
    // Bloquear arrasto durante transicao entre cenas.
    if (tr > 0) return;
    const cenaAtual = obterCenaAtiva();
    interacao.prepararArrasto(cenaAtual?.cao, cenaAtual?.camera, ev);
  }, { passive: false });
  addEventListener('pointermove', (ev) => {
    if (!interacao.ativo()) return;
    interacao.aplicarMover(ev);
  });

  redimensionar();
  await compilar(cenas[0]);
  carga(1);

  const quadros = [], janelaMs = [];
  const adaptativa = { limitado: false, semEfeito: false, mediana: 0 };
  window.__hako = {
    quadros, renderer, lenis, encaixe, get escala() { return escala; }, adaptativa,
    foto: foto.estado, molde: prepararMolde(dados, LADO_MOLDE).estado,
    visao: {
      modos: MODOS_VISAO,
      definirModo: controleVisao.definirModo,
      obterModo: () => controleVisao.modo || 'auto',
      dispararCurto: controleVisao.dispararCurto,
    },
  };
  let janela = 0, trocas = 0, teste = null;

  let anterior = performance.now(), primeiro = true, tempo = 0, usoB = 0, bVivo = false;
  let i = 0, emTransicao = false;
  function quadro(agora) {
    const intervalo = agora - anterior;
    const dt = Math.min(0.1, intervalo / 1000);
    anterior = agora;
    tempo += dt;
    lenis.raf(agora);
    quadros.push(intervalo); if (quadros.length > 900) quadros.shift();

    const y = lenis.scroll, vh = innerHeight;
    i = 0; let tr = 0;
    for (; i < medidas.length - 1; i++) {
      const proxTopo = medidas[i + 1].topo;
      if (y < proxTopo) { tr = MathUtils.clamp((y - (proxTopo - vh)) / vh, 0, 1); break; }
    }
    emTransicao = tr > 0;
    if (i + (tr > 0 ? 1 : 0) >= cenas.length) restantes();
    const progresso = (k) => { const m = medidas[k]; return m.altura - vh > 1 ? MathUtils.clamp((y - m.topo) / (m.altura - vh), 0, 1) : 0; };

    const u = transicao.material.uniforms;
    let pixels = 0;
    u.uTempo.value = tempo;

    // Cena atual aplica interação ANTES de fibras/render (não acumula).
    const cenaAtual = cenas[i];
    const projecao = cenaAtual.atualizar({ p: progresso(i), entrada: 1, dt, tempo, ponteiro });
    if (i === 1) pixels = projecao;
    renderer.setRenderTarget(alvoA); renderer.render(cenas[i].cena, cenas[i].camera);
    u.tA.value = alvoA.texture;
    u.uP.value = tr;
    if (tr > 0) {
      const proxima = cenas[i + 1].atualizar({ p: progresso(i + 1), entrada: tr, dt, tempo, ponteiro });
      if (i === 0) pixels = proxima;
      renderer.setRenderTarget(alvoB); renderer.render(cenas[i + 1].cena, cenas[i + 1].camera);
      u.tB.value = alvoB.texture;
      usoB = agora; bVivo = true;
    } else if (bVivo && agora - usoB > 8000) {
      alvoB.dispose(); bVivo = false;
    }
    renderer.setRenderTarget(null);
    composer.render(dt);
    foto.atualizar(agora, y, progresso(0), pixels * alvoA.height);

    if (primeiro) {
      primeiro = false;
      performance.mark('hako:gl-pronto');
      html.classList.add('gl-pronto');
      btnInspecionar?.removeAttribute('disabled');
      (window.requestIdleCallback || setTimeout)(restantes);
    }

    janela += dt; janelaMs.push(dt * 1000);
    if (janela > 2) {
      const fps = janelaMs.length / janela;
      const ord = [...janelaMs].sort((a, b) => a - b), mediana = ord[ord.length >> 1];
      const regulares = janelaMs.filter((q) => Math.abs(q - mediana) < 2.5).length / janelaMs.length;
      adaptativa.mediana = +mediana.toFixed(1);
      adaptativa.limitado = mediana > 20 && regulares > 0.85;
      if (teste) {
        if (fps < teste.fps * 1.1) { escala = teste.escala; adaptativa.semEfeito = true; redimensionar(); }
        teste = null;
      } else if (trocas < 6 && fps < 48 && escala > 0.6 && !adaptativa.limitado && !adaptativa.semEfeito) {
        teste = { fps, escala }; escala = Math.max(0.6, escala - 0.15); trocas++; redimensionar();
      } else if (trocas < 6 && fps > 58 && escala < 1) { escala = Math.min(1, escala + 0.1); trocas++; redimensionar(); }
      janela = 0; janelaMs.length = 0;
    }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
}

// ---------- Cenas ----------

function enquadrar(camera, w, h, deslocamentoMovel = 0.27) {
  camera.aspect = w / h;
  if (w >= 760) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
  else camera.setViewOffset(w, h, 0, h * deslocamentoMovel, w, h);
  camera.updateProjectionMatrix();
}

function cenaAbertura(geos, foto, dados, bancada, controleVisao, curtoAtivo, interacao) {
  const cena = new Scene();
  cena.background = new Color('#0B0D0C');
  cena.fog = new Fog(new Color('#0B0D0C'), 22, 46);
  const camera = new PerspectiveCamera(30, 1, 4, 60);
  camera.position.set(0, 0, 24);
  luzesDeOficina(cena);
  const fundo = new Mesh(new PlaneGeometry(80, 50), bancada); fundo.position.z = -6; fundo.renderOrder = -1; cena.add(fundo);
  const mats = foto.materiais(geos);
  const cao = criarCao(geos, mats, dados);
  const molde = criarMolde(dados, { lado: LADO_MOLDE, donos: geos.donos });
  cao.raiz.add(molde.raiz);
  cena.add(cao.raiz);
  const lente = cao.pecas.find((p) => p.nome === dados.lens);
  const chapeu = criarEscudo(cao, { molde: prepararMolde(dados, LADO_MOLDE) });
  const voz = criarVoz(cao, { deFrente: true });
  const visao = criarVisao(cao);
  controleVisao.instancias.push(visao);
  const atualizarFibras = criarFibras(cao, prepararMolde(dados, LADO_MOLDE));
  const luzLente = new PointLight(new Color('#ffa51f'), 6, 9, 1.6);
  cena.add(luzLente);
  let gx = 0, gy = 0;
  return {
    cena, camera, cao,
    redimensionar(w, h) { enquadrar(camera, w, h); },
    atualizar({ p, dt, tempo, ponteiro }) {
      cao.raiz.scale.setScalar(innerWidth < 760 ? 0.48 - 0.04 * suave(0.1, 1, p) : 1 - 0.23 * suave(0.1, 1, p));
      const curto = curtoAtivo();
      mats.lampada.emissiveIntensity = (1.5 + Math.sin(tempo * 1.7) * 0.35) * (1 + curto * 0.4 * Math.sin(tempo * 42));
      cao.raiz.position.y = innerWidth < 760 ? -1.6 * suave(.1, 1, p) : 0;
      abrir(cao, p, tempo, 1);
      chapeu(tempo, suave(.08, .88, p));
      const destaque = suave(.62, .95, p);
      voz(tempo, destaque);
      visao(tempo, destaque, {
        modo: curto > 0.05 ? 3 : 0,
        focoX: ponteiro.x,
        focoY: ponteiro.y,
        naLente: destaque,
        feixe: curto > 0.05 ? 0 : destaque * 0.14,
        curto,
      });
      // Interação física: aplica deslocamento de peça selecionada ANTES de fibras/render (não acumula).
      interacao.aplicar(dt, cao);
      atualizarFibras(tempo);
      molde.atualizar(p, tempo, cao.pecas);
      gx = amortecer(gx, ponteiro.x * 0.22 + p * 0.23, 3, dt);
      gy = amortecer(gy, ponteiro.y * 0.14 + p * 0.12, 3, dt);
      cao.raiz.rotation.set(gy, gx, 0);
      lente.mesh.getWorldPosition(luzLente.position); luzLente.position.z += 1.2;
    },
  };
}

function cenaProjetos(geos, foto, dados, bancada, controleVisao, curtoAtivo, interacao) {
  const cena = new Scene();
  cena.background = new Color('#0B0D0C');
  cena.fog = new Fog(new Color('#0B0D0C'), 26, 52);
  const camera = new PerspectiveCamera(34, 1, 1, 60);
  luzesDeOficina(cena);
  const chao = new Mesh(new PlaneGeometry(80, 80), bancada); chao.rotation.x = -Math.PI / 2; chao.position.y = -0.4; chao.renderOrder = -1; cena.add(chao);
  const acesos = foto.materiais(geos);
  const apagados = foto.materiais(geos);
  apagados.face.color.setScalar(0.32); apagados.face.emissiveIntensity = 0.04; apagados.borda.color.multiplyScalar(0.4);
  apagados.lampada.emissiveIntensity = 0.25; apagados.lampada.color.setScalar(0.4);
  apagados.capa.emissiveIntensity = 0.3; apagados.capa.color.setScalar(0.4); apagados.capaBorda.emissiveIntensity = 0.12;
  const faceDe = (m, peca) => (peca.nome === dados.lens ? m.lampada : CAPAS.test(peca.nome) ? m.capa : m.face);
  const bordaDe = (m, peca) => (peca.nome === dados.rim ? m.aro : CAPAS.test(peca.nome) ? m.capaBorda : m.borda);
  const cao = criarCao(geos, acesos, dados);
  cao.raiz.rotation.x = -Math.PI / 2;
  const molde = criarMolde(dados, { lado: LADO_MOLDE, donos: geos.donos });
  cao.raiz.add(molde.raiz);
  cena.add(cao.raiz);
  for (const p of cao.pecas) p.mesa = new Vector3(p.casa.x, p.casa.y, 0);
  const blindagem = criarEscudo(cao, { bancada: true, molde: prepararMolde(dados, LADO_MOLDE) });
  const focoDoEscudo = [...PECAS_DO_PROJETO[0], ...cao.pecas.filter((p) => parteDoChapeu.test(p.nome)).map((p) => p.nome)];
  const voz = criarVoz(cao);
  const visao = criarVisao(cao);
  controleVisao.instancias.push(visao);
  const leitura = criarLeitura(cao);
  let focado = -1;
  const conjuntos = PECAS_DO_PROJETO.map((nomes) => cao.pecas.filter((p) => nomes.includes(p.nome)));
  const centroDe = (lista) => lista.reduce((a, p) => a.add(p.mesa), new Vector3()).divideScalar(lista.length);
  const alvos = conjuntos.map((c) => { const l = centroDe(c); return new Vector3(l.x, 0.75, -l.y - 0.25); });
  alvos[0].set(0, .91, -3.2);
  const angulos = [-.17, .64, -.28], alturas = [10.1, 6.2, 4.1], raios = [8.6, 3.6, 5.3];
  const olhar = new Vector3(), pos = new Vector3();
  let px = 0, py = 0;
  return {
    cena, camera, cao,
    redimensionar(w, h) { enquadrar(camera, w, h); camera.userData.longe = w < 760 ? 1.68 : 1; },
    atualizar({ p, entrada, dt, tempo, ponteiro }) {
      const k = p * 2;
      const a = Math.floor(Math.min(k, 1.999)), f = suave(0.15, 0.85, k - a);
      olhar.lerpVectors(alvos[a], alvos[Math.min(a + 1, 2)], f);
      px = amortecer(px, ponteiro.x, 2, dt); py = amortecer(py, ponteiro.y, 2, dt);
      const escudo = 1 - suave(0, .85, k);
      const movel = camera.userData.longe > 1;
      const longe = camera.userData.longe + (movel ? .96 * escudo : .32 * escudo);
      if (movel) olhar.y += .48 * escudo;
      const entre = valores => MathUtils.lerp(valores[a], valores[a + 1], f);
      const angulo = entre(angulos) + .10 * escudo * Math.sin(tempo * .62);
      const raio = entre(raios) * longe + (1 - entrada) * 4;
      const focoVisao = 1 - suave(0, .55, Math.abs(k - 1));
      const curto = curtoAtivo();
      leitura(tempo, 1 - suave(0, .55, k));
      visao(tempo, focoVisao, {
        modo: curto > 0.05 ? 3 : 2,
        focoX: ponteiro.x * 0.5,
        focoY: ponteiro.y * 0.5,
        naLente: focoVisao,
        feixe: curto > 0.05 ? 0 : focoVisao * 0.25,
        curto,
      });
      voz(tempo, suave(1.45, 2, k));
      pos.set(olhar.x + Math.sin(angulo) * raio + px * .55,
        entre(alturas) * longe - py * .4 + (1 - entrada) * 3,
        olhar.z + Math.cos(angulo) * raio);
      camera.position.copy(pos);
      camera.lookAt(olhar);
      const ativo = Math.round(k);
      if (ativo !== focado) { focado = ativo; molde.focar(ativo === 0 ? focoDoEscudo : PECAS_DO_PROJETO[ativo]); }
      conjuntos.forEach((lista, j) => {
        const foco = 1 - suave(0, 0.55, Math.abs(k - j));
        for (const peca of lista) {
          peca.mesh.material = j === ativo ? [faceDe(acesos, peca), bordaDe(acesos, peca)] : peca.mesh.material;
          peca.foco = foco;
        }
      });
      for (const peca of cao.pecas) {
        const noAtivo = conjuntos[ativo].includes(peca) || (ativo === 0 && parteDoChapeu.test(peca.nome));
        if (parteDoChapeu.test(peca.nome)) {
          const material = noAtivo ? acesos : apagados;
          peca.mesh.material = [material.face, material.borda];
          continue;
        }
        if (!noAtivo) peca.mesh.material = [faceDe(apagados, peca), bordaDe(apagados, peca)];
        const foco = noAtivo ? peca.foco : 0;
        const sobe = FIXAS.includes(peca.nome) ? 0 : foco;
        peca.aberto = sobe;
        peca.mesh.position.set(peca.mesa.x, peca.mesa.y + sobe * 0.68, peca.casa.z + sobe * 1.7 + Math.sin(tempo * 1.3 + peca.semente * 30) * 0.04 * sobe);
        peca.mesh.rotation.set(Math.sin(tempo * 0.7) * 0.08 * sobe, Math.cos(tempo * 0.6) * 0.08 * sobe, 0);
      }
      blindagem(tempo, 1 - suave(0, .65, k));
      molde.atualizar(entrada, tempo, cao.pecas);
      acesos.borda.emissiveIntensity = 0.35 + Math.sin(tempo * 2) * 0.1;
      acesos.lampada.emissiveIntensity = 2;
      // Interação física: aplica deslocamento de peça selecionada ANTES de fibras/render (não acumula).
      interacao.aplicar(dt, cao);
      return dados.size[0] * dados.px * camera.projectionMatrix.elements[5] / (2 * pos.distanceTo(olhar));
    },
  };
}

function cenaContato(geos, foto, dados, bancada, interacao) {
  const cena = new Scene();
  cena.background = new Color('#0B0D0C');
  cena.fog = new Fog(new Color('#0B0D0C'), 20, 44);
  const camera = new PerspectiveCamera(30, 1, 4, 60);
  camera.position.set(0, -2.2, 22);
  camera.lookAt(0, 0.4, 0);
  luzesDeOficina(cena);
  const fundo = new Mesh(new PlaneGeometry(80, 50), bancada); fundo.position.z = -6; fundo.renderOrder = -1; cena.add(fundo);
  const mats = foto.materiais(geos);
  const cao = criarCao(geos, mats, dados);
  const molde = criarMolde(dados, { lado: LADO_MOLDE, donos: geos.donos });
  cao.raiz.add(molde.raiz);
  cena.add(cao.raiz);
  const lente = cao.pecas.find((p) => p.nome === dados.lens);
  const chapeu = criarEscudo(cao, { molde: prepararMolde(dados, LADO_MOLDE), comAmeacas: false });
  const feixe = criarFeixe({ raioInicio: 0.7, raioFim: 4.5, alcance: 16, cor: '#ffa51f' });
  cena.add(feixe.mesh);
  // Fibras reais no Contato com âncoras reais (paredes internas dos poços das peças),
  // controle separado para revelar interiores quando uma peça sobe.
  const atualizarFibrasContato = criarFibras(cao, prepararMolde(dados, LADO_MOLDE));
  let gx = 0, gy = 0;
  return {
    cena, camera, cao,
    redimensionar(w, h) { enquadrar(camera, w, h, 0.33); cao.raiz.scale.setScalar(w < 760 ? 0.27 : 1); },
    atualizar({ entrada, dt, tempo, ponteiro }) {
      const aberto = 1 - suave(0.1, 1, entrada);
      mats.lampada.emissiveIntensity = 2.6 + Math.sin(tempo * 2.2) * 0.25;
      abrir(cao, aberto, tempo, 1);
      chapeu(tempo, aberto);
      molde.atualizar(aberto, tempo, cao.pecas);
      // Interação física: aplica deslocamento de peça selecionada ANTES de fibras/render (não acumula).
      interacao.aplicar(dt, cao);
      atualizarFibrasContato(tempo);
      gx = amortecer(gx, ponteiro.x * 0.35, 2.5, dt);
      gy = amortecer(gy, ponteiro.y * 0.2 - 0.06, 2.5, dt);
      cao.raiz.rotation.set(gy, gx, 0);
      lente.mesh.getWorldPosition(feixe.mesh.position);
      feixe.mesh.rotation.set(Math.PI / 2 + gy, gx, 0);
      feixe.atualizar(0.45 * entrada);
    },
  };
}
