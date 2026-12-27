// CAO apresentador: o Marx 1 de frente, falando e mudando de expressão.
// Parâmetros: ?expr=<id>&abertura=<0..1>&t=<s>&roteiro=<url>&fundo=transparente&piscar=0&gravar=1
// lente=ambar (a cor única do farol) · enquadrar=icone (só C, A e O, de perto)
// giro=<rx>,<ry> (rad, pose fixa) · nariz=<escala do A no ícone>
// t congela o relógio (captura determinística). gravar=1 não anima sozinho: o gravador chama
// window.__cao.desenhar(t) quadro a quadro.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Mesh, PlaneGeometry, PointLight,
  TextureLoader, SRGBColorSpace, HalfFloatType, Vector3, DoubleSide, Box3,
} from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { geometrias, criarCao, materiais } from '../../src/gl/cao.js';
import { criarMolde, prepararMolde } from '../../src/gl/molde.js';
import { criarVoz } from '../../src/gl/voz.js';
import { criarMaterialBancada, luzesDeOficina } from '../../src/gl/bancada.js';
import { CAMPOS, CENTRO_C, CENTRO_O, EXPRESSOES, ORDEM, RAIO_FAROL, TAMANHO } from './expressoes.js';
import { normalizar, estadoEm, piscadaEm, gestoEm, envelopeDeTeste, envelopeDeAmostras, nivelEm, QPS } from './roteiro.js';
import { materialDoTampo, criarOlhoDeLetras } from './tracos.js';
import { criarPalpebra } from './palpebra.js';
import { criarTelaFarol, farolSemTela } from './tela-crt.js';
import { argumentosDasLetras, aberturaDoFarol } from './proporcoes.js';
import { criarBoca } from './boca.js';
import { criarAoVivo } from './ao-vivo.js';
import { criarInteracao } from '../../src/gl/interacao.js';

// Montado dentro de outra página: ela define globalThis.CAO_MONTAGEM = { canvas, base, params } antes de importar.
// Aí a URL, o <html> e o tamanho da janela são da página anfitriã e não valem para o CAO.
const M = globalThis.CAO_MONTAGEM ?? null;
const BASE = M?.base ?? import.meta.env.BASE_URL;
const params = new URLSearchParams(M ? (M.params ?? '') : location.search);
const largura = () => (M ? M.canvas.clientWidth || 1 : innerWidth);
const altura = () => (M ? M.canvas.clientHeight || 1 : innerHeight);
const num = (k) => (params.has(k) && params.get(k) !== '' && Number.isFinite(+params.get(k)) ? +params.get(k) : null);
const opcoes = {
  expr: params.get('expr'), abertura: num('abertura'), t: num('t'), roteiro: params.get('roteiro'),
  transparente: params.get('fundo') === 'transparente', piscar: params.get('piscar') !== '0',
  gravar: params.get('gravar') === '1',
  lente: params.get('lente'), icone: params.get('enquadrar') === 'icone',
  giro: params.get('giro')?.split(',').map(Number) ?? null, nariz: num('nariz') ?? 1, margem: num('margem'),
};
// Cor do farol: só o âmbar, a cor da própria foto. O parâmetro existe para a marca fotografar
// com a luz tingida pela luminância (anéis e estrias); o vidro fica com a cor da foto.
const LENTE = { cor: '#ff9a1f', forca: 0.47, vidroDaFoto: true };
if (opcoes.lente && opcoes.lente !== 'ambar') console.warn(`lente "${opcoes.lente}" não existe; o farol é sempre âmbar`);
const [corLente, forcaLente, vidroDaFoto] = opcoes.lente ? [LENTE.cor, LENTE.forca, LENTE.vidroDaFoto] : [null, 1, true];
if (opcoes.expr && !EXPRESSOES[opcoes.expr]) console.warn(`expressão desconhecida "${opcoes.expr}"; use ${ORDEM.join(', ')}`);
const html = M ? M.canvas : document.documentElement; // onde ficam as marcas de estado
if (opcoes.transparente) html.classList.add('transparente');

async function carregarRoteiro() {
  if (opcoes.roteiro) {
    const url = new URL(opcoes.roteiro, location.href);
    const r = await (await fetch(url)).json();
    r.__base = url.href;
    return r;
  }
  return { duracao: 10, eventos: opcoes.expr && EXPRESSOES[opcoes.expr] ? [{ t: -1, expr: opcoes.expr, dur: 0 }] : [] };
}

async function carregarEnvelope(r, bruto) {
  if (Array.isArray(r.envelope)) return Float32Array.from(r.envelope);
  if (typeof r.envelope === 'string') return Float32Array.from(await (await fetch(new URL(r.envelope, bruto.__base || location.href))).json());
  if (r.audio) {
    const dados = await (await fetch(new URL(r.audio, bruto.__base || location.href))).arrayBuffer();
    const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(dados);
    return envelopeDeAmostras(audio.getChannelData(0), audio.sampleRate, r.duracao);
  }
  return envelopeDeTeste(r.fala, r.duracao);
}

async function iniciar() {
  const canvas = M?.canvas ?? document.getElementById('cena');
  const fixo = opcoes.t !== null || opcoes.gravar;
  const renderer = new WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, alpha: opcoes.transparente, preserveDrawingBuffer: fixo, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  if (opcoes.transparente) renderer.setClearColor(0x000000, 0);

  const ladoFoto = Math.max(largura(), altura()) * Math.min(devicePixelRatio, 2) > 1100 ? 2048 : 1024;
  const [dados, textura, bruto] = await Promise.all([
    fetch(`${BASE}arte/cao.json`).then((r) => r.json()),
    new TextureLoader().loadAsync(`${BASE}arte/cao-${ladoFoto}.webp`),
    carregarRoteiro(),
  ]);
  textura.colorSpace = SRGBColorSpace;
  textura.anisotropy = 4;
  let roteiro = normalizar(bruto);
  const envelope = await carregarEnvelope(roteiro, bruto);

  // ---------- Cena ----------
  const cena = new Scene();
  if (!opcoes.transparente) cena.background = new Color('#1c201e'); // depois do AgX e da vinheta fica perto do #0B0D0C do site, sem chegar a preto puro
  const camera = new PerspectiveCamera(20, 1, 4, 120);
  luzesDeOficina(cena);
  if (!opcoes.transparente) {
    const fundo = new Mesh(new PlaneGeometry(120, 80), criarMaterialBancada(false, 0.3, 0x1a1e1c));
    fundo.position.z = -7; fundo.renderOrder = -1; cena.add(fundo);
  }

  const geos = geometrias(dados);
  const mats = materiais(textura, geos.donos, geos.capa);
  const cao = criarCao(geos, mats, dados);
  cena.add(cao.raiz);
  const LADO_MOLDE = ladoFoto === 2048 ? 1536 : 1024;

  // Área de interação dedicada (não #cena: pointer-events:none).
  // Ativada via botão nativo 'Inspecionar peças'. Não bloqueia links/form/scroll fora do modo.
  const areaInteracaoApresentador = document.createElement('div');
  areaInteracaoApresentador.id = 'area-interacao-apresentador';
  areaInteracaoApresentador.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none;';
  document.body.append(areaInteracaoApresentador);
  const interacaoApresentador = criarInteracao({ area: areaInteracaoApresentador });
  const btnInspecionarApresentador = document.getElementById('inspecionar-pecas-apresentador');
  const ativarInteracaoApresentador = () => {
    interacaoApresentador.ativar();
    btnInspecionarApresentador?.classList.add('ativo');
    btnInspecionarApresentador?.setAttribute('aria-pressed', 'true');
  };
  const desativarInteracaoApresentador = () => {
    interacaoApresentador.desativar();
    btnInspecionarApresentador?.classList.remove('ativo');
    btnInspecionarApresentador?.setAttribute('aria-pressed', 'false');
  };
  btnInspecionarApresentador?.addEventListener('click', () => {
    if (interacaoApresentador.ativo()) desativarInteracaoApresentador();
    else ativarInteracaoApresentador();
  });
  btnInspecionarApresentador?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); if (interacaoApresentador.ativo()) desativarInteracaoApresentador(); else ativarInteracaoApresentador(); } });

  // Iniciar arrasto na cena do apresentador (ponteiro global, delegado para o cao/camera).
  addEventListener('pointerdown', (ev) => {
    if (!interacaoApresentador.ativo() || !ev.isPrimary || ev.button !== 0) return;
    interacaoApresentador.prepararArrasto(cao, camera, ev);
  }, { passive: false });
  addEventListener('pointermove', (ev) => {
    if (!interacaoApresentador.ativo()) return;
    interacaoApresentador.aplicarMover(ev);
  });
  const molde = criarMolde(dados, { lado: LADO_MOLDE, donos: geos.donos });
  cao.raiz.add(molde.raiz);
  const { X, Y } = prepararMolde(dados, LADO_MOLDE);

  // Olhos: o C de peças vira quatro blocos que mudam de letra; o farol ganha pálpebra.
  for (const p of cao.pecas) if (/^C-inserto-/.test(p.nome)) p.mesh.visible = false;
  const tampo = materialDoTampo(textura);
  const lateral = mats.capaBorda.clone(); lateral.side = DoubleSide;
  const olhoC = criarOlhoDeLetras({ tampo, lateral, X, Y, nome: 'letra-C' });
  const olhoO = criarOlhoDeLetras({ tampo, lateral, X, Y, nome: 'letra-O' });
  cao.raiz.add(...olhoC.blocos, ...olhoO.blocos);
  const palpebra = criarPalpebra({ centro: CENTRO_O, X, Y });
  cao.raiz.add(palpebra.malha, palpebra.foco);
  const boca = criarBoca(cao, dados);
  const voz = criarVoz(cao, { deFrente: true, z: -0.3, altura: 0.42 });
  const idsC = cao.pecas.filter((p) => /^C-inserto-/.test(p.nome)).map((p) => p.id);
  const lente = cao.pecas.find((p) => p.nome === dados.lens);
  // Tela CRT do farol: entre a lente e o foco da pálpebra. Se o pictograma falhar, o motor segue
  // com o farol original e o erro fica em __cao.farolDiagnostico().
  const pxFarol = Math.abs(X(1) - X(0));
  let farolCRT;
  try {
    cao.raiz.updateMatrixWorld(true);
    const zLente = new Box3().setFromObject(lente.mesh).applyMatrix4(cao.raiz.matrixWorld.clone().invert()).max.z;
    farolCRT = await criarTelaFarol({ base: BASE, centro: CENTRO_O, X, Y, raio: RAIO_FAROL * pxFarol * 0.92, zMin: zLente, zMax: palpebra.foco.position.z });
    cao.raiz.add(farolCRT.malha);
  } catch (erro) {
    console.error('farol CRT desligado; o motor segue com o farol original:', erro);
    farolCRT = farolSemTela(String(erro?.message ?? erro));
  }
  const luzLente = new PointLight(new Color('#ffa51f'), 6, 9, 1.6);
  cena.add(luzLente);
  if (corLente) {
    // A lente guarda o desenho da foto (anéis e estrias): a luz vira a luminância dela, na cor nova.
    const cor = new Color(corLente);
    const lampada = mats.lampada, antes = lampada.onBeforeCompile;
    lampada.onBeforeCompile = (sh, r) => {
      antes(sh, r);
      sh.uniforms.uCorLente = { value: cor.clone().multiplyScalar(forcaLente) };
      // Antes de lights_physical_fragment: é ali que o three copia a cor difusa para a iluminação.
      sh.fragmentShader = 'uniform vec3 uCorLente;\n' + sh.fragmentShader.replace('#include <lights_physical_fragment>', `
        float lumE = dot(totalEmissiveRadiance, vec3(.2126, .7152, .0722));
        totalEmissiveRadiance = uCorLente * lumE * .9;
        // O corpo do vidro fica escuro: a cor vem só da luz própria, não da luz quente do estúdio.
        ${vidroDaFoto ? '' : 'diffuseColor.rgb = uCorLente * dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)) * .05;'}
        #include <lights_physical_fragment>`);
    };
    lampada.customProgramCacheKey = () => 'cao-lente-' + corLente;
    lampada.roughness = 0.75; // vidro fosco: a luz pontual da frente não lava a cor com reflexo branco
    lampada.needsUpdate = true;
    luzLente.color.copy(cor);
    palpebra.tingir(cor);
  }
  if (opcoes.icone) {
    // Ícone C·A·O: só o disco e os blocos do C, o A do nariz, o aro e a lente.
    const ficam = /^(C-disco|nariz|O-aro|O-lente)$/;
    for (const p of cao.pecas) p.mesh.visible = ficam.test(p.nome);
    for (const p of boca.partes) p.mesh.visible = false;
    molde.raiz.visible = false;
    palpebra.malha.visible = false;
    cao.raiz.getObjectByName('voz-da-trilha').visible = false;
    cao.pecas.find((p) => p.nome === 'nariz').mesh.scale.setScalar(opcoes.nariz);
  }
  // O poço de cada peça acende pela abertura (id do mapa de donos), como no site.
  const pocos = cao.pecas.map((p) => ({ id: p.id, aberto: 0 }));
  const pocoDe = new Map(pocos.map((p) => [p.id, p]));

  // ---------- Pós ----------
  const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
  composer.addPass(new RenderPass(cena, camera));
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.72, luminanceSmoothing: 0.2, intensity: 0.95, radius: 0.68, levels: 6 });
  const efeitos = [bloom, new ToneMappingEffect({ mode: ToneMappingMode.AGX })];
  if (!opcoes.transparente) efeitos.push(new VignetteEffect({ offset: 0.3, darkness: 0.5 }));
  composer.addPass(new EffectPass(camera, ...efeitos));

  // Enquadramento: cabeça inteira (8,8 x 9,4 unidades) a 84 %; em pé, a cabeça sobe e deixa
  // a parte de baixo para legenda.
  // No ícone, a caixa do C·A·O (x 306 a 723, y 579 a 782 da prancha).
  const CABECA = opcoes.icone ? { w: 4.3, h: 2.1 + 0.6 * (opcoes.nariz - 1), cy: -1.4 - 0.3 * (opcoes.nariz - 1), cx: 0, margem: opcoes.margem ?? 0.94 } : { w: 8.9, h: 9.5, cy: 0.05, cx: 0, margem: opcoes.margem ?? 0.84 };
  function redimensionar() {
    const w = largura(), h = altura(), aspecto = w / h;
    renderer.setSize(w, h, false);
    composer.setSize(w, h, false);
    camera.aspect = aspecto;
    const alturaQuadro = Math.max(CABECA.h, CABECA.w / aspecto) / CABECA.margem;
    const dist = alturaQuadro / 2 / Math.tan((camera.fov / 2) * Math.PI / 180);
    const sobe = aspecto < 0.8 ? alturaQuadro * 0.12 : 0;
    camera.position.set(CABECA.cx, CABECA.cy - sobe, dist);
    camera.lookAt(CABECA.cx, CABECA.cy - sobe, 0);
    camera.near = dist - 12; camera.far = dist + 20;
    camera.updateProjectionMatrix();
  }
  redimensionar();
  const aoRedimensionar = () => { redimensionar(); if (opcoes.t !== null) desenhar(opcoes.t); };
  addEventListener('resize', aoRedimensionar);
  if (M) new ResizeObserver(aoRedimensionar).observe(canvas);

  // ---------- Estado em t ----------
  const vetor = new Float32Array(TAMANHO);
  const estado = { t: 0, boca: 0, fenda: 0, nivel: 0, abertura: 1, piscada: 0, expr: null };
  const aoVivo = criarAoVivo();
  let anteriorT = 0;
  function aplicar(t) {
    const vivo = aoVivo.ler(); // null sem envio recente: o roteiro manda, como antes
    estadoEm(roteiro, t, vetor);
    const v = (k) => vetor[CAMPOS[k]];
    const piscada = Math.max(opcoes.abertura === null ? piscadaEm(roteiro, t, { sozinho: opcoes.piscar }) : 0, vivo?.piscada ?? 0);
    const abertura = opcoes.abertura ?? v('abertura') * (1 - piscada);
    const luz = v('luz');
    // Cabeça: respiração e balanço lentos, a pose da expressão, os gestos e um leve apoio na fala.
    const nivel = vivo?.boca ?? nivelEm(envelope, t);
    const rx = v('rx') + gestoEm(roteiro, t) + 0.018 * Math.sin(t * 0.71) + 0.02 * nivel;
    const ry = v('ry') + 0.03 * Math.sin(t * 0.43 + 1);
    const rz = v('rz') + 0.012 * Math.sin(t * 0.31 + 2);
    cao.raiz.rotation.set(rx + (vivo?.rx ?? 0), ry + (vivo?.ry ?? 0), rz + (vivo?.rz ?? 0));
    cao.raiz.position.y = 0.035 * Math.sin(t * 1.1);
    if (opcoes.giro) { cao.raiz.rotation.set(opcoes.giro[0] || 0, opcoes.giro[1] || 0, opcoes.giro[2] || 0); cao.raiz.position.y = 0; }

    // Interação física: aplica deslocamento de peça selecionada ANTES do render (não acumula).
    // Somado ao rx/ry do aoVivo (aditivo, não muta vivo).
    const dt = anteriorT ? t - anteriorT : 0.016;
    anteriorT = t;
    interacaoApresentador.aplicar(dt, cao);
    const { yaw, pitch } = interacaoApresentador.cabeca();
    cao.raiz.rotation.set(
      rx + (vivo?.rx ?? 0) + pitch * 0.5,
      ry + (vivo?.ry ?? 0) + yaw * 0.5,
      rz + (vivo?.rz ?? 0)
    );

    // Letras preservam a forma durante a piscada.
    const realce = v('realce');
    const presenca = v('presenca');
    // Letras: só profundidade e presença. Sem achatar nem estreitar: a forma do olho é fixa (proporcoes.js).
    const letras = argumentosDasLetras({ presenca, realce });
    olhoC.atualizar(vetor, CAMPOS.esq, { centro: CENTRO_C, ...letras.C });
    olhoO.atualizar(vetor, CAMPOS.dir, { centro: CENTRO_O, ...letras.O });
    for (const b of olhoO.blocos) b.visible = presenca > 0.003;
    tampo.userData.luz.value = luz * (0.92 + 0.08 * Math.sin(t * 1.7));

    // Farol: a luz da lente acompanha a abertura.
    const lenteFisica = aberturaDoFarol({montado:!!M,abertura,inclinacao:v('inclinacao'),centro:v('centro'),sorriso:v('sorriso'),luz});
    palpebra.atualizar({...lenteFisica, focoValor:v('foco')});
    // A tela só aparece sem a letra O mecânica (presença 0) e fora do ícone.
    farolCRT.atualizar({ visivel: presenca <= 0.003 && !opcoes.icone });
    const acesa = (0.06 + 0.94 * lenteFisica.abertura) * lenteFisica.luz;
    mats.lampada.emissiveIntensity = (1.5 + Math.sin(t * 1.7) * 0.3) * acesa;
    lente.mesh.getWorldPosition(luzLente.position); luzLente.position.z += 1.2;
    luzLente.intensity = 6 * acesa;

    // Boca: o envelope abre a boca; a expressão soma uma abertura de base.
    const aberturaBoca = Math.min(1, v('boca') + nivel);
    boca.atualizar(aberturaBoca);
    voz(t, Math.min(1, aberturaBoca * 4), Math.max(0.15, nivel));

    // Poços: os da boca acendem com a fala; os do C, quando o C vira outra letra.
    for (const p of pocos) p.aberto = 0;
    for (const id of boca.ids) pocoDe.get(id).aberto = Math.min(1, aberturaBoca * 2.5);
    for (const id of idsC) pocoDe.get(id).aberto = 0.45 * realce;
    molde.atualizar(1, t, pocos);

    const perto = roteiro.exprs.filter((e) => e.t <= t).at(-1)?.expr ?? 'neutro';
    Object.assign(estado, { t, boca: boca.estado.abertura, fenda: boca.estado.fenda, nivel, abertura, piscada, presenca, realce, expr: perto });
  }

  function desenhar(t) {
    aplicar(t);
    composer.render(1 / QPS);
    return estado;
  }

  /** Retângulo na tela (px CSS) de uma região da prancha: olhos, O, C, boca, rosto. */
  const REGIOES = { olhos: [300, 575, 735, 770], O: [553, 597, 708, 746], C: [320, 590, 484, 752], boca: [380, 834, 648, 868], rosto: [205, 529, 823, 996] };
  function regiao(nome) {
    const [x0, y0, x1, y1] = REGIOES[nome];
    cao.raiz.updateMatrixWorld(true);
    let a = [Infinity, Infinity], b = [-Infinity, -Infinity];
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      const p = new Vector3(X(x), Y(y), 0).applyMatrix4(cao.raiz.matrixWorld).project(camera);
      const sx = (p.x + 1) / 2 * largura(), sy = (1 - p.y) / 2 * altura();
      a = [Math.min(a[0], sx), Math.min(a[1], sy)]; b = [Math.max(b[0], sx), Math.max(b[1], sy)];
    }
    return { x: Math.round(a[0]), y: Math.round(a[1]), w: Math.round(b[0] - a[0]), h: Math.round(b[1] - a[1]) };
  }

  // O circuito dos poços é desenhado num Web Worker; espere a textura para o primeiro quadro valer.
  const moldePronto = prepararMolde(dados, LADO_MOLDE).estado;
  if (!moldePronto.chips) await new Promise((r) => moldePronto.ouvintes.push(r));
  await renderer.compileAsync(cena, camera);

  window.__cao = {
    aoVivo, // aoVivo.enviar({ fonte, boca, piscada, rx, ry, rz }) e aoVivo.parar()
    // Diagnóstico de forma: escala real dos objetos. Em qualquer estado, o olho deve ficar com [1,1,1].
    proporcoes: () => ({
      letraO: olhoO.blocos[0].scale.toArray(), letraC: olhoC.blocos[0].scale.toArray(),
      lente: lente.mesh.scale.toArray(), palpebra: palpebra.malha.scale.toArray(), aberturaReal: palpebra.diagnostico(),
      crt: farolCRT.malha ? farolCRT.malha.scale.toArray() : null, raiz: cao.raiz.scale.toArray(),
    }),
    farol: (estado = null) => farolCRT.ligar(estado), // conversa, pensando, audio, certo, erro, lendo; null apaga; outro valor lança
    farolDiagnostico: () => farolCRT.diagnostico(), // { estado, visivel, cabe, z, erro }
    desenhar, regiao, estado, cena, camera, renderer, aplicar, // cena e afins: para depurar
    // Troca a expressão (e a abertura) sem recarregar: as provas capturam as oito numa sessão só.
    trocar({ expr = null, abertura = null, piscar = opcoes.piscar } = {}) {
      roteiro = normalizar(expr ? { ...bruto, eventos: [{ t: -1, expr, dur: 0 }] } : bruto);
      opcoes.abertura = abertura; opcoes.piscar = piscar;
    }, duracao: roteiro.duracao, qps: QPS, roteiro: bruto,
    envelope: Array.from(envelope), expressoes: ORDEM, audio: roteiro.audio ? new URL(roteiro.audio, bruto.__base || location.href).href : null,
  };
  if (opcoes.t !== null) desenhar(opcoes.t);
  else if (!opcoes.gravar) {
    const inicio = performance.now();
    const laco = (agora) => { desenhar(((agora - inicio) / 1000) % roteiro.duracao); requestAnimationFrame(laco); };
    requestAnimationFrame(laco);
  } else desenhar(0);
  html.dataset.pronto = '1';
}

iniciar().catch((erro) => {
  console.error('apresentador não iniciou:', erro);
  html.dataset.pronto = 'erro';
});
