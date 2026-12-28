// Interação V3 num Chrome de verdade, com mouse e toque pelo protocolo de depuração (sem porta).
// Uso: npm run build && node provas/interacao-navegador.mjs [pasta das capturas] [largura: 1280 ou 390]
// Chrome headless com perfil próprio e descartável; CHROME=<binário> troca o navegador.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createServer, preview } from 'vite';

const raiz = resolve(import.meta.dirname, '..');
const saida = resolve(process.argv[2] ?? join(raiz, '.shots/interacao'));
mkdirSync(saida, { recursive: true });
const CHROME = process.env.CHROME ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');

const site = await preview({ root: raiz, preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
const estudio = await createServer({ root: raiz, server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await estudio.listen();
const urlSite = site.resolvedUrls.local[0], urlEstudio = estudio.resolvedUrls.local[0];

const perfil = mkdtempSync(join(tmpdir(), 'cao-interacao-'));
const p = spawn(CHROME, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${perfil}`, '--no-first-run',
  ...(process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const espera = new Map(), erros = [];
// Se o Chrome sair (inclusive por sinal), os pedidos pendentes falham na hora.
let morto = null;
const saiu = new Promise((ok) => p.once('exit', (codigo, sinal) => {
  morto = `o Chrome saiu (código ${codigo}, sinal ${sinal})`;
  for (const responder of [...espera.values()]) responder({ error: { message: morto } });
  ok();
}));
// Teto da prova inteira: nunca fica presa.
const teto = setTimeout(() => { console.error('tempo esgotado'); p.kill('SIGKILL'); rmSync(perfil, { recursive: true, force: true }); process.exit(1); }, 10 * 60_000);
let id = 0, resto = '';
p.stdio[4].on('data', (d) => {
  const x = (resto + d).split('\0'); resto = x.pop();
  for (const t of x) {
    const m = JSON.parse(t);
    if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    espera.get(m.id)?.(m);
  }
});
const cdp = (method, params = {}, sessionId) => new Promise((ok, erro) => {
  if (morto) return erro(new Error(`${method}: ${morto}`));
  const n = ++id, prazo = setTimeout(() => erro(new Error('sem resposta: ' + method)), 180000);
  espera.set(n, (m) => { clearTimeout(prazo); espera.delete(n); m.error ? erro(new Error(`${method}: ${m.error.message}`)) : ok(m.result); });
  p.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0');
});
const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function aba(largura, altura, celular) {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  await cdp('Runtime.enable', {}, s);
  await cdp('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: celular }, s);
  // Com "reduzir movimento" (ligado neste Mac) o site não cria o encaixe; a prova mede o caso com movimento.
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }, s);
  if (celular) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }, s);
  const js = async (e) => {
    const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }, s);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  const esperar = async (e, oque) => {
    for (const fim = Date.now() + 90_000; Date.now() < fim && !morto;) { if (await js(e).catch(() => false)) return; await dorme(200); }
    throw new Error('não aconteceu: ' + oque);
  };
  const quadros = (n = 3) => js(`new Promise(ok => { let n = ${n}; const f = () => (--n ? requestAnimationFrame(f) : ok(true)); requestAnimationFrame(f); })`);
  const foto = async (nome) => {
    const { data } = await cdp('Page.captureScreenshot', { format: 'png' }, s);
    writeFileSync(join(saida, `${nome}-${largura}.png`), Buffer.from(data, 'base64'));
  };
  const ponteiro = async (tipo, x, y) => {
    if (celular) {
      const type = { desce: 'touchStart', move: 'touchMove', sobe: 'touchEnd' }[tipo];
      await cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }, s);
    } else {
      const type = { desce: 'mousePressed', move: 'mouseMoved', sobe: 'mouseReleased' }[tipo];
      await cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: tipo === 'sobe' ? 0 : 1, clickCount: 1 }, s);
    }
  };
  const tocar = async (seletor) => {
    const { x, y } = await js(`(() => { const r = document.querySelector('${seletor}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await ponteiro('desce', x, y); await ponteiro('sobe', x, y);
    await quadros();
  };
  // Um ponto da tela com peça móvel, nenhum controle por cima e de preferência longe da beirada: o CAO
  // respira, e na beirada a peça some entre a mira e o toque. Onde ele aparece pequeno (Contato a 390)
  // as peças têm poucos px de largura; a malha então afina.
  const achar = (objeto) => js(`(() => {
    for (const [passo, margem] of [[14, 4], [6, 4], [4, 2]])
      for (let y = 80; y < innerHeight - 40; y += passo) for (let x = 20; x < innerWidth - 20; x += passo) {
        if (document.elementFromPoint(x, y)?.closest('a, button, select, header, footer')) continue;
        const peca = ${objeto}.pecaEm(x, y);
        if (peca && [[-margem, 0], [margem, 0], [0, -margem], [0, margem]].every(([dx, dy]) => ${objeto}.pecaEm(x + dx, y + dy) === peca)) return { x, y, peca };
      }
    return null;
  })()`);
  return { s, js, esperar, quadros, foto, ponteiro, tocar, achar, fechar: () => cdp('Target.closeTarget', { targetId }) };
}

// Desliza o dedo para cima num canto sem peça. Devolve até onde a página rolou e quantos touchmove
// foram barrados (o ouvinte entra depois dos da página, então vê o preventDefault deles).
async function deslizar(a) {
  await a.js(`(() => {
    window.__longe = scrollY; window.__barrados = 0; window.__toques = 0;
    addEventListener('scroll', window.__aoRolar ??= () => { window.__longe = Math.max(window.__longe, scrollY); });
    addEventListener('touchmove', window.__aoMover ??= (e) => { window.__toques++; if (e.defaultPrevented) window.__barrados++; });
  })()`);
  await a.ponteiro('desce', 8, 780);
  for (let y = 750; y >= 450; y -= 30) await a.ponteiro('move', 8, y);
  await a.ponteiro('sobe', 8, 450);
  await dorme(1500);
  const r = await a.js('({ longe: window.__longe, barrados: window.__barrados, toques: window.__toques })');
  await a.js('window.__hako.lenis.scrollTo(0, { immediate: true, force: true })');
  await a.esperar('new Promise((ok) => setTimeout(() => ok(scrollY < 2), 2000))', 'a volta ao topo');
  return r;
}

// Registro por evento, na captura da janela (antes dos ouvintes do produto). No pointerdown anota a
// peça que está sob o dedo naquele instante: a pose anda entre a mira e o toque.
const registrar = (a, objeto) => a.js(`(() => {
  window.__traco = [];
  if (window.__anotar) return;
  window.__anotar = (e) => window.__traco.push({ e, t: Math.round(performance.now()),
    sob: e.type === 'pointerdown' ? ${objeto}.pecaEm(e.clientX, e.clientY) : undefined });
  for (const tipo of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture', 'touchstart', 'touchmove', 'touchend', 'touchcancel'])
    addEventListener(tipo, window.__anotar, { capture: true, passive: true });
})()`);
const traco = (a) => a.js('window.__traco.map(({ e, t, sob }) => ({ tipo: e.type, t, sob, cancelavel: e.cancelable, barrado: e.defaultPrevented }))');

async function puxar(a, objeto, rotulo) {
  const alvo = await a.achar(objeto);
  if (!alvo) console.error('sem peça', rotulo, JSON.stringify(await a.js(`({ y: scrollY, tela: innerHeight, topos: ['projetos', 'contato'].map((i) => document.getElementById(i)?.getBoundingClientRect().top), encaixes: window.__encaixes })`)));
  assert.ok(alvo, `${rotulo}: nenhuma peça ao alcance`);
  const rolagem = await a.js('scrollY');
  await registrar(a, objeto);
  try {
    return await arrastar(a, objeto, rotulo, alvo, rolagem);
  } catch (erro) {
    console.error('mirada', alvo.peca, `(${alvo.x}, ${alvo.y})`, 'estado', JSON.stringify(await a.js(`${objeto}.estado()`)));
    console.error('eventos', JSON.stringify(await traco(a)));
    // Peça que não volta: distingue quadros parados de retorno que não converge.
    console.error('quadros em 2 s', await a.js('new Promise((ok) => { let n = 0; const f = () => { n++; requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => ok(n), 2000); })'), 'oculta', await a.js('document.hidden'));
    throw erro;
  }
}

async function arrastar(a, objeto, rotulo, alvo, rolagem) {
  await a.ponteiro('desce', alvo.x, alvo.y);
  // O contrato: o produto pega exatamente o que estava sob o dedo, mesmo que o CAO tenha mexido.
  const { sob } = (await traco(a)).find((x) => x.tipo === 'pointerdown');
  console.log('puxando', rotulo, 'mirada', alvo.peca, 'sob o dedo', sob);
  assert.ok(sob, `${rotulo}: não havia peça sob o dedo`);
  assert.equal(await a.js(`${objeto}.estado().peca`), sob, `${rotulo}: não pegou a peça sob o dedo`);
  for (let i = 1; i <= 6; i++) await a.ponteiro('move', alvo.x + i * 9, alvo.y - i * 7);
  await a.quadros();
  const e = await a.js(`${objeto}.estado()`);
  assert.equal(e.peca, sob, `${rotulo}: largou a peça no meio do arrasto`);
  assert.ok(!(await traco(a)).some((x) => x.tipo === 'pointercancel'), `${rotulo}: o navegador cancelou o arrasto`);
  assert.ok(Math.hypot(...e.offset) > 0.05, `${rotulo}: a peça não saiu do lugar`);
  assert.ok(Math.abs(await a.js('scrollY') - rolagem) < 2, `${rotulo}: puxar a peça rolou a página`);
  await a.foto(`${rotulo}-puxada`);
  await a.ponteiro('sobe', alvo.x + 54, alvo.y - 42);
  await a.quadros();
  assert.equal(await a.js(`${objeto}.estado().peca`), null, `${rotulo}: soltar não soltou`);
  await a.esperar(`${objeto}.estado().voltando.length === 0`, `${rotulo}: a peça voltar`);
  return sob;
}

const relato = {};
try {
  const telas = [[1280, 800, false], [390, 844, true]].filter(([l]) => !process.argv[3] || l === +process.argv[3]);
  assert.ok(telas.length, 'largura desconhecida');
  for (const [largura, altura, celular] of telas) {
    const a = await aba(largura, altura, celular);
    await cdp('Page.navigate', { url: urlSite }, a.s);
    await a.esperar('document.documentElement.classList.contains("gl-pronto") && !!window.__hako', 'a cena 3D do site');
    await a.quadros(10);
    assert.equal(await a.js('window.__hako.interacao.ativo()'), false);
    assert.ok(await a.js('!!window.__hako.encaixe'), 'sem encaixe a prova dos links não mede nada');
    await a.foto('site-abertura');
    // Link para outro endereço com âncora não mexe no encaixe.
    assert.equal(await a.js(`(() => { const l = Object.assign(document.createElement('a'), { href: 'https://exemplo.invalid/#x' });
      l.addEventListener('click', (e) => e.preventDefault()); document.body.append(l); l.click(); l.remove();
      return window.__hako.encaixe.isStopped; })()`), false, 'link externo parou o encaixe');
    assert.deepEqual(await a.js(`(() => {
      const b = document.getElementById('inspecionar-pecas').getBoundingClientRect();
      return [...document.querySelectorAll('header a, main a, main button')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
      }).map((e) => e.textContent.trim());
    })()`), [], 'o botão de inspeção encobre um controle da abertura');
    const controle = celular ? await deslizar(a) : null; // inspeção ainda desligada
    await a.tocar('#inspecionar-pecas');
    assert.equal(await a.js('document.getElementById("inspecionar-pecas").getAttribute("aria-pressed")'), 'true');
    const pecas = { abertura: await puxar(a, 'window.__hako.interacao', 'site-abertura') };

    // Escape solta no meio do arrasto.
    const alvo = await a.achar('window.__hako.interacao');
    await a.ponteiro('desce', alvo.x, alvo.y); await a.ponteiro('move', alvo.x + 30, alvo.y); await a.quadros();
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, a.s);
    assert.equal(await a.js('window.__hako.interacao.estado().peca'), null, 'Escape não soltou');
    await a.ponteiro('sobe', alvo.x + 30, alvo.y);
    // A cena fora da tela não anda: a peça precisa voltar antes de rolar para a próxima.
    await a.esperar('window.__hako.interacao.estado().voltando.length === 0', 'a volta depois do Escape');

    if (!celular) {
      // A captura mantém o arrasto quando o mouse sai da janela e entrega o soltar de lá.
      const fora = await a.achar('window.__hako.interacao');
      await a.ponteiro('desce', fora.x, fora.y);
      for (const x of [fora.x + 30, largura / 2, largura + 60]) await a.ponteiro('move', x, -40);
      await a.quadros();
      assert.equal(await a.js('window.__hako.interacao.estado().peca'), fora.peca, 'o arrasto caiu fora da janela');
      await a.ponteiro('sobe', largura + 60, -40);
      await a.quadros();
      assert.equal(await a.js('window.__hako.interacao.estado().peca'), null, 'soltar fora da janela não soltou');
      await a.esperar('window.__hako.interacao.estado().voltando.length === 0', 'a volta depois de soltar fora');
    }
    if (celular) {
      // Com a inspeção ligada, deslizar fora das peças tem de se comportar como desligada.
      assert.equal(await a.js('window.__hako.interacao.pecaEm(8, 780)'), null);
      const ligada = await deslizar(a);
      console.log('rolagem por toque', JSON.stringify({ desligada: controle, ligada }));
      assert.ok(ligada.toques > 0, 'o toque não chegou à página');
      assert.equal(ligada.barrados, 0, 'a inspeção barrou o toque fora das peças');
      if (controle.longe > 100) assert.ok(ligada.longe > 100, `a inspeção impediu a rolagem (${ligada.longe})`);
      // Se nem sem a inspeção o gesto rola, este ambiente não emula rolagem: fica declarado, não aprovado.
      pecas.rolagemPorToque = controle.longe > 100 ? 'medida' : 'não medida neste ambiente';
    }
    for (const secao of ['projetos', 'contato']) {
      // Com a inspeção ligada, o link do topo continua levando à seção.
      // Anda um quadro de 16 ms (a rolagem sai da origem) e o Lenis trava por 1,5 s, como ao montar a cena
      // seguinte: a página ainda está perto da origem quando vence a espera do encaixe. O tempo do quadro é
      // fixo para o resultado não depender da velocidade da máquina. O link tem de chegar mesmo assim.
      await a.js(`(() => {
        const { lenis, encaixe } = window.__hako;
        window.__encaixes = [];
        if (encaixe && !encaixe.__anotado) { const ir = encaixe.goTo.bind(encaixe); encaixe.goTo = (i) => { window.__encaixes.push({ i, y: Math.round(scrollY) }); ir(i); }; encaixe.__anotado = true; }
        document.querySelector('header a[data-secao="${secao}"]').addEventListener('click', () => {
          const raf = lenis.raf, fim = performance.now() + 1500; let andou = false; lenis.raf = (t) => { if (performance.now() > fim) raf.call(lenis, t); else if (!andou) { andou = true; raf.call(lenis, lenis.time + 16); } };
        }, { once: true });
      })()`);
      await a.tocar(`header a[data-secao="${secao}"]`);
      try {
        await a.esperar(`Math.abs(document.getElementById('${secao}').getBoundingClientRect().top) < 3`, `o link ${secao}`);
      } catch (erro) {
        console.error('link', secao, JSON.stringify(await a.js(`({ y: Math.round(scrollY), falta: Math.round(document.getElementById('${secao}').getBoundingClientRect().top), encaixes: window.__encaixes })`)));
        throw erro;
      }
      await a.esperar('new Promise((ok) => { const y = scrollY; setTimeout(() => ok(scrollY === y), 2000); })', 'a rolagem parar');
      assert.equal(await a.js('window.__hako.encaixe.isStopped'), true, `o link ${secao} não parou o encaixe`);
      await a.quadros(10);
      pecas[secao] = await puxar(a, 'window.__hako.interacao', `site-${secao}`);
      if (!celular && secao === 'projetos') {
        // A roda religa o encaixe: a seção sai do lugar, o encaixe dispara e a traz de volta.
        const topo = `Math.abs(document.getElementById('${secao}').getBoundingClientRect().top)`;
        assert.ok(await a.js(`${topo} < 3`));
        await a.js(`(() => { window.__encaixes.length = 0; window.__desvio = 0;
          addEventListener('scroll', () => { window.__desvio = Math.max(window.__desvio, ${topo}); }); })()`);
        await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 8, y: 400, deltaX: 0, deltaY: 120 }, a.s);
        await a.esperar('window.__encaixes.length > 0', 'o encaixe disparar depois da roda');
        await a.esperar(`${topo} < 3`, 'o encaixe alinhar a seção depois da roda');
        assert.ok(await a.js('window.__desvio') > 30, 'a roda não tirou a seção do lugar');
        assert.equal(await a.js('window.__hako.encaixe.isStopped'), false, 'a roda não religou o encaixe');
        await a.esperar('new Promise((ok) => { const y = scrollY; setTimeout(() => ok(scrollY === y), 2000); })', 'o encaixe parar');
      }
    }
    if (celular) {
      // A rolagem seguinte ao link religa o encaixe.
      await deslizar(a);
      assert.equal(await a.js('window.__hako.encaixe.isStopped'), false, 'a rolagem não religou o encaixe');
    }
    await a.tocar('#inspecionar-pecas');
    assert.equal(await a.js('window.__hako.interacao.ativo()'), false);
    await a.fechar();

    const e = await aba(largura, altura, celular);
    await cdp('Page.navigate', { url: `${urlEstudio}estudio/apresentador.html?piscar=0` }, e.s);
    await e.esperar('document.documentElement.dataset.pronto === "1"', 'o apresentador');
    await e.quadros(5);
    await e.foto('apresentador-repouso');
    await e.tocar('#inspecionar-pecas-apresentador');
    // No toque foi onde o CI falhou: dez arrastos seguidos, sem repetir o que der errado.
    pecas.apresentador = [];
    for (let n = 1; n <= (celular ? 10 : 1); n++) pecas.apresentador.push(await puxar(e, 'window.__cao.interacao', 'apresentador'));
    await e.fechar();

    // Montado em outra página: usa o canvas e o botão dela, sem criar nada no body.
    const h = await aba(largura, altura, celular);
    await cdp('Page.navigate', { url: `${urlEstudio}404.html` }, h.s);
    await h.esperar('document.readyState === "complete"', 'a página anfitriã');
    await h.js(`(async () => {
      document.head.querySelectorAll('style, link[rel=stylesheet]').forEach((x) => x.remove());
      document.body.innerHTML = '<canvas id="hospede" style="display:block;width:320px;height:420px;margin:40px auto 0"></canvas><button id="do-anfitriao" type="button" aria-pressed="false" hidden>Peças</button>';
      globalThis.CAO_MONTAGEM = { canvas: document.getElementById('hospede'), base: '/', params: 'piscar=0', botaoInspecionar: document.getElementById('do-anfitriao') };
      window.__filhos = document.body.childElementCount; // antes de o motor iniciar
      await import('/estudio/src/apresentador.js');
      return true;
    })()`);
    await h.esperar('document.getElementById("hospede").dataset.pronto === "1"', 'o motor montado');
    const filhos = await h.js('window.__filhos');
    await h.tocar('#do-anfitriao');
    pecas.montado = await puxar(h, 'window.__cao.interacao', 'montado');
    assert.equal(await h.js('document.body.childElementCount'), filhos, 'o motor criou algo no body da anfitriã');
    await h.fechar();
    relato[largura] = pecas;
  }
  assert.deepEqual(erros, [], 'erros na página');
  writeFileSync(join(saida, 'relato.json'), JSON.stringify(relato, null, 1));
  console.log('ok: interação no navegador', JSON.stringify(relato));
} catch (erro) {
  console.error('FALHOU:', erro);
  process.exitCode = 1;
} finally {
  clearTimeout(teto);
  if (erros.length) console.error(erros);
  p.kill();
  const forcar = setTimeout(() => p.kill('SIGKILL'), 5000);
  await saiu; clearTimeout(forcar);
  rmSync(perfil, { recursive: true, force: true, maxRetries: 5 });
  await site.close(); await estudio.close();
}
