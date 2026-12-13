// Provas E1 a E9 do CAO apresentador, num comando só: node estudio/provas/rodar.mjs
// --rapido pula a gravação (E7) e reaproveita o vídeo que já existir para E9.
// Tudo roda com o Chrome sem GPU (SwiftShader), o mesmo caminho do Colab e do GitHub Actions.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { subirServidor, abrirNavegador, abrirApresentador, decodificar, RAIZ } from '../navegador.mjs';
import { gravar } from '../gravar.mjs';
import { ORDEM, EXPRESSOES } from '../src/expressoes.js';
import { normalizar, envelopeDeTeste } from '../src/roteiro.js';

const PASTA = resolve(RAIZ, 'estudio/provas');
const rapido = process.argv.includes('--rapido');
const resultado = {};
const registrar = (id, ok, medido, detalhe = '') => { resultado[id] = { ok, medido, detalhe }; console.log(`${ok === null ? 'À MÃO' : ok ? 'PASSOU' : 'FALHOU'} ${id}: ${medido}${detalhe ? ` (${detalhe})` : ''}`); };

// ---------- ferramentas de imagem ----------
const luminancia = (px) => { let s = 0; for (let i = 0; i < px.length; i += 4) s += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; return s / (px.length / 4); };
/** Luminância só dentro da elipse inscrita no recorte w x h (o disco da lente). */
function luminanciaDoDisco(px, w, h) {
  let s = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x + 0.5) / w * 2 - 1, dy = (y + 0.5) / h * 2 - 1;
    if (dx * dx + dy * dy > 1) continue;
    const i = (y * w + x) * 4; s += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; n++;
  }
  return s / n;
}
/** Fração de pixels cuja maior diferença de canal passa de limiar. */
function diferenca(a, b, limiar) {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > limiar) n++;
  return n / (a.length / 4);
}
/** Lado do maior quadrado só de preto puro (rgb < 4). */
function maiorQuadradoPreto(px, w, h) {
  let anterior = new Uint16Array(w), atual = new Uint16Array(w), maior = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i] < 4 && px[i + 1] < 4 && px[i + 2] < 4) {
        atual[x] = x && y ? 1 + Math.min(anterior[x], atual[x - 1], anterior[x - 1]) : 1;
        if (atual[x] > maior) maior = atual[x];
      } else atual[x] = 0;
    }
    [anterior, atual] = [atual, anterior];
  }
  return maior;
}
function correlacao(a, b) {
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return sab / Math.sqrt(Math.max(saa * sbb, 1e-12));
}
const foto = async (pagina, clip) => decodificar(await pagina.screenshot({ clip, type: 'png' }));

mkdirSync(PASTA, { recursive: true });
const servidor = await subirServidor();
const navegador = await abrirNavegador();
const fechar = [];
try {
  // ---------- E1: console limpo em 1280x720 e 390x844 ----------
  const telas = [[1280, 720], [390, 844]];
  const errosE1 = [];
  for (const [largura, altura] of telas) {
    for (const consulta of ['expr=neutro&t=1', 'roteiro=roteiros/demo.json']) {
      const { pagina, contexto, erros } = await abrirApresentador(navegador, servidor.url, consulta, { largura, altura });
      await pagina.waitForTimeout(1500); // o modo animado roda alguns quadros
      if (largura === 390 && consulta.startsWith('expr')) await pagina.screenshot({ path: resolve(PASTA, 'celular-390.png') });
      errosE1.push(...erros.map((e) => `${largura}x${altura} ${consulta}: ${e}`));
      await contexto.close();
    }
  }
  registrar('E1', errosE1.length === 0, `${errosE1.length} erros no console`, errosE1.slice(0, 3).join(' | '));

  // ---------- E2: determinismo ----------
  const capturas = [];
  let regiaoRosto;
  for (let i = 0; i < 2; i++) {
    const { pagina, contexto } = await abrirApresentador(navegador, servidor.url, 'expr=feliz&t=2.5');
    regiaoRosto = await pagina.evaluate(() => window.__cao.regiao('rosto'));
    capturas.push(decodificar(await pagina.screenshot({ type: 'png' })));
    await contexto.close();
  }
  const d2 = diferenca(capturas[0], capturas[1], 2);
  registrar('E2', d2 < 0.005, `${(d2 * 100).toFixed(3)} % dos pixels diferem`, 'duas cargas da página com expr=feliz&t=2.5, diferença de canal > 2');

  // ---------- E3: oito expressões distintas + prancha ----------
  const sessao = await abrirApresentador(navegador, servidor.url, 'gravar=1&piscar=0');
  fechar.push(sessao.contexto);
  const pg = sessao.pagina;
  const olhos = await pg.evaluate(() => { window.__cao.trocar({ expr: 'neutro', piscar: false }); window.__cao.desenhar(2); return window.__cao.regiao('olhos'); });
  const rostoTodo = { x: 340, y: 20, width: 600, height: 680 };
  const deOlhos = {}, imagens = {};
  for (const e of ORDEM) {
    await pg.evaluate((e) => { window.__cao.trocar({ expr: e, piscar: false }); window.__cao.desenhar(2); }, e);
    deOlhos[e] = await foto(pg, { x: olhos.x, y: olhos.y, width: olhos.w, height: olhos.h });
    imagens[e] = (await pg.screenshot({ clip: rostoTodo, type: 'png' })).toString('base64');
  }
  let menor = Infinity, parMenor = '';
  for (let i = 0; i < ORDEM.length; i++) for (let j = i + 1; j < ORDEM.length; j++) {
    const d = diferenca(deOlhos[ORDEM[i]], deOlhos[ORDEM[j]], 24);
    if (d < menor) { menor = d; parMenor = `${ORDEM[i]} x ${ORDEM[j]}`; }
  }
  registrar('E3', menor > 0.03, `menor diferença entre pares: ${(menor * 100).toFixed(1)} % (${parMenor})`, '28 pares, região dos olhos, diferença de canal > 24');
  // Prancha: grade 4x2 com o nome e a letra embaixo, na fonte do site.
  const prancha = await navegador.newContext({ viewport: { width: 4 * 300 + 5 * 16, height: 2 * 380 + 3 * 16 }, deviceScaleFactor: 2 });
  fechar.push(prancha);
  const pp = await prancha.newPage();
  await pp.goto(`${servidor.url}/robots.txt`); // mesma origem do servidor, para a fonte carregar
  await pp.setContent(`<!doctype html><meta charset="utf-8"><style>
    @font-face { font-family: Plex; src: url(${servidor.url}/fontes/plex-mono-400-normal.woff2); }
    body { margin: 0; background: #0B0D0C; color: #ECEFEA; font: 15px Plex, monospace; }
    main { display: grid; grid-template-columns: repeat(4, 300px); gap: 16px; padding: 16px; }
    figure { margin: 0; background: #121513; border: 1px solid #262b28; }
    img { display: block; width: 300px; height: 340px; object-fit: cover; }
    figcaption { height: 40px; display: flex; justify-content: space-between; align-items: center; padding: 0 12px; }
    b { color: #ffa51f; font-weight: 400; }
  </style><main>${ORDEM.map((e) => `<figure><img src="data:image/png;base64,${imagens[e]}"><figcaption><span>${EXPRESSOES[e].nome}</span><b>${EXPRESSOES[e].texto}</b></figcaption></figure>`).join('')}</main>`);
  await pp.evaluate(() => document.fonts.ready);
  await pp.screenshot({ path: resolve(PASTA, 'prancha-expressoes.png') });

  // ---------- E4: pálpebra ----------
  const lum = {};
  // A região é medida com a cabeça na pose do neutro (a última expressão da E3 inclina a cabeça).
  const regiaoO = await pg.evaluate(() => { window.__cao.trocar({ expr: 'neutro', piscar: false }); window.__cao.desenhar(2); return window.__cao.regiao('O'); });
  for (const a of [0, 0.5, 1]) {
    await pg.evaluate((a) => { window.__cao.trocar({ expr: 'neutro', abertura: a, piscar: false }); window.__cao.desenhar(2); }, a);
    lum[a] = luminanciaDoDisco(await foto(pg, { x: regiaoO.x, y: regiaoO.y, width: regiaoO.w, height: regiaoO.h }), regiaoO.w, regiaoO.h);
    await pg.screenshot({ path: resolve(PASTA, `palpebra-${a}.png`), clip: { x: regiaoO.x - 30, y: regiaoO.y - 30, width: regiaoO.w + 60, height: regiaoO.h + 60 } });
  }
  const r0 = lum[0] / lum[1];
  registrar('E4', r0 < 0.25 && lum[0] < lum[0.5] && lum[0.5] < lum[1], `luminância do O: ${lum[0].toFixed(1)} (0) / ${lum[0.5].toFixed(1)} (0,5) / ${lum[1].toFixed(1)} (1); fechada = ${(r0 * 100).toFixed(1)} % da aberta`, 'média no disco da lente (elipse inscrita na região do O), sem o aro');

  // ---------- E5: fala ----------
  const demo = await abrirApresentador(navegador, servidor.url, 'gravar=1&roteiro=roteiros/demo.json');
  fechar.push(demo.contexto);
  const regiaoBoca = await demo.pagina.evaluate(() => window.__cao.regiao('boca'));
  const env = await demo.pagina.evaluate(() => window.__cao.envelope);
  const fenda = [], brilho = [], quadrosPixel = [];
  for (let k = 0; k < env.length; k++) {
    const e = await demo.pagina.evaluate((t) => ({ ...window.__cao.desenhar(t) }), k / 30);
    fenda.push(e.fenda);
    if (k % 2 === 0) { brilho.push(luminancia(await foto(demo.pagina, { x: regiaoBoca.x, y: regiaoBoca.y, width: regiaoBoca.w, height: regiaoBoca.h }))); quadrosPixel.push(k); }
  }
  const roteiroDemo = normalizar(JSON.parse(readFileSync(resolve(RAIZ, 'estudio/roteiros/demo.json'), 'utf8')));
  const fonte = envelopeDeTeste(roteiroDemo.fala, roteiroDemo.duracao);
  const cFenda = correlacao(env, fenda);
  const cPixel = correlacao(quadrosPixel.map((k) => env[k]), brilho);
  const cFonte = correlacao(Array.from(fonte), fenda);
  registrar('E5', cFenda > 0.8, `correlação envelope × fenda medida nas malhas = ${cFenda.toFixed(3)}`, `envelope tirado do WAV; × brilho da boca na imagem = ${cPixel.toFixed(3)}; × envelope que gerou o WAV = ${cFonte.toFixed(3)}`);

  // ---------- E6: sem bloco preto na transição ----------
  const tr = await abrirApresentador(navegador, servidor.url, 'gravar=1&roteiro=roteiros/transicao.json');
  fechar.push(tr.contexto);
  let pior = 0, quadroPior = -1;
  for (let k = 0; k < 120; k++) {
    await tr.pagina.evaluate((t) => { window.__cao.desenhar(t); }, k / 30);
    const r = await tr.pagina.evaluate(() => window.__cao.regiao('rosto'));
    const px = await foto(tr.pagina, { x: r.x, y: r.y, width: r.w, height: r.h });
    const lado = maiorQuadradoPreto(px, r.w, r.h);
    if (lado > pior) { pior = lado; quadroPior = k; }
  }
  registrar('E6', pior < 24, `maior quadrado preto puro no rosto: ${pior} px`, `120 quadros neutro → feliz → irritado${quadroPior >= 0 ? `, pior no quadro ${quadroPior}` : ''}`);
  for (const c of fechar.splice(0)) await c.close();
} finally {
  await navegador.close();
  await servidor.fechar();
}

// ---------- E7: gravador ----------
const videos = { '16x9': resolve(PASTA, 'demo-16x9.mp4'), '9x16': resolve(PASTA, 'demo-9x16.mp4') };
const sonda = (f) => {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=width,height,r_frame_rate,nb_read_frames', '-of', 'json', f]);
  const s = JSON.parse(r.stdout.toString()).streams[0];
  const a = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', f]).stdout.toString().trim();
  return { largura: s.width, altura: s.height, qps: s.r_frame_rate, quadros: +s.nb_read_frames, audio: a || 'sem' };
};
/** Maior quadrado preto puro em todos os quadros do vídeo (decodificado na metade do tamanho), no miolo
 * do quadro. Lê em fluxo, um quadro por vez: o vídeo inteiro decodificado passaria de 600 MB. */
async function pretoNoVideo(arquivo, w, h) {
  const ff = spawn('ffmpeg', ['-v', 'error', '-i', arquivo, '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
  const quadro = w * h * 4, x0 = Math.round(w * 0.3), y0 = Math.round(h * 0.25), cw = Math.round(w * 0.4), ch = Math.round(h * 0.5);
  const miolo = new Uint8Array(cw * ch * 4);
  let resto = Buffer.alloc(0), pior = 0;
  for await (const pedaco of ff.stdout) {
    resto = Buffer.concat([resto, pedaco]);
    while (resto.length >= quadro) {
      for (let y = 0; y < ch; y++) miolo.set(resto.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
      pior = Math.max(pior, maiorQuadradoPreto(miolo, cw, ch));
      resto = resto.subarray(quadro);
    }
  }
  return pior;
}
if (!rapido) {
  const medidas = [];
  let ok = true;
  for (const [formato, saida] of Object.entries(videos)) {
    const g = await gravar({ roteiro: resolve(RAIZ, 'estudio/roteiros/demo.json'), formato, saida, aviso: () => {} });
    const s = sonda(saida);
    const [w, h] = formato === '16x9' ? [1920, 1080] : [1080, 1920];
    const esperado = Math.round(g.duracao * 30);
    ok &&= s.largura === w && s.altura === h && s.qps === '30/1' && Math.abs(s.quadros - esperado) <= 1;
    const preto = await pretoNoVideo(saida, w / 2, h / 2);
    ok &&= preto < 12;
    medidas.push(`${formato}: ${s.largura}x${s.altura}, ${s.qps} qps, ${s.quadros}/${esperado} quadros, áudio ${s.audio}, gravado em ${(g.total / 1000).toFixed(0)} s (${g.porQuadro.toFixed(0)} ms/quadro, SwiftShader), maior bloco preto ${preto * 2} px`);
  }
  registrar('E7', ok, medidas.join('; '));
} else if (existsSync(videos['16x9'])) {
  const s = sonda(videos['16x9']);
  registrar('E7', null, `pulada (--rapido); vídeo existente: ${s.largura}x${s.altura}, ${s.qps}, ${s.quadros} quadros`);
}

// ---------- E8: site publicado intacto ----------
const site = spawnSync('sh', ['provas/rodar.sh'], { cwd: RAIZ, encoding: 'utf8' });
const listar = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listar(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const dist = resolve(RAIZ, 'dist');
const noDist = existsSync(dist) ? listar(dist).filter((f) => /apresentador|estudio/.test(f.slice(dist.length)) || (/\.(html|js|txt|xml)$/.test(f) && /apresentador|estudio\//.test(readFileSync(f, 'utf8')))) : ['dist ausente'];
registrar('E8', site.status === 0 && noDist.length === 0, `provas do site: ${site.status === 0 ? 'passaram' : 'falharam'}; arquivos do estúdio no dist: ${noDist.length}`, (site.status ? site.stderr.slice(-300) : site.stdout.trim().split('\n').filter((l) => l.startsWith('ok')).length + ' linhas ok'));

// ---------- E9: quadros principais do vídeo para revisão visual ----------
if (existsSync(videos['16x9'])) {
  const pasta = resolve(PASTA, 'quadros');
  rmSync(pasta, { recursive: true, force: true }); mkdirSync(pasta);
  const momentos = [[0.6, 'cumprimenta'], [1.1, 'fala'], [3.25, 'vira-c.c'], [4.0, 'desconfiado'], [5.82, 'pisca'], [7.6, 'feliz-falando'], [9.9, 'neutro-final']];
  for (const [t, nome] of momentos) spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', videos['16x9'], '-frames:v', '1', resolve(pasta, `${String(t).replace('.', '_')}-${nome}.png`)]);
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-pattern_type', 'glob', '-i', resolve(pasta, '*.png'), '-vf', 'scale=640:-1,tile=4x2:padding=8:color=0x0B0D0C', '-frames:v', '1', resolve(PASTA, 'quadros-demo.png')]);
  registrar('E9', null, `vídeo ${videos['16x9']}, prancha e ${momentos.length} quadros em estudio/provas/quadros (revisão visual feita à mão)`);
}

writeFileSync(resolve(PASTA, 'resultado.json'), JSON.stringify({ data: new Date().toISOString(), resultado }, null, 2) + '\n');
const falhas = Object.entries(resultado).filter(([, r]) => r.ok === false);
console.log(falhas.length ? `\n${falhas.length} prova(s) falharam: ${falhas.map(([id]) => id).join(', ')}` : '\nTodas as provas automáticas passaram.');
process.exit(falhas.length ? 1 : 0);
