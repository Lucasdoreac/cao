// Confere o dist/ que vai para o GitHub Pages, sem navegador e sem rede.
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = process.env.DIST || 'dist';
const falhas = [];
const exigir = (ok, msg) => { if (!ok) falhas.push(msg); };
const ler = (f) => readFileSync(`${dist}/${f}`, 'utf8');
const index = ler('index.html');

// 1. Base relativa: nenhum recurso local com caminho absoluto (quebraria em /<repo>/).
for (const f of ['index.html', ...readdirSync(dist + '/assets').filter((a) => a.endsWith('.css')).map((a) => `assets/${a}`)]) {
  const absolutos = [...ler(f).matchAll(/(?:href|src)="(\/[^/][^"]*)"|url\((\/[^/][^)]*)\)/g)].map((m) => m[1] || m[2]);
  exigir(!absolutos.length, `${f}: caminho absoluto ${absolutos.join(', ')}`);
}
// 2. O 404 recebe <base> com o caminho do site (o Pages serve o 404 em qualquer profundidade).
exigir(/<base href="\/[^"]*\/?">/.test(ler('404.html')), '404.html sem <base href>');

// 3. Conteúdo real no HTML, sem depender de JavaScript.
for (const t of ['Sistemas que passam no crivo.', 'escudo-mcp', 'crivo-ia', 'trilha-controle', 'wa.me/5561993580909', 'github.com/Lucasdoreac', 'Vamos conversar.']) exigir(index.includes(t), `index.html sem "${t}"`);
exigir(/<canvas id="cena" aria-hidden="true">/.test(index), 'canvas sem aria-hidden');
exigir(index.includes('prefers-reduced-motion: reduce'), 'sem a decisão de reduzir movimento no <head>');
const pagina404 = ler('404.html');
const provaCrivo = '9 de 9 casos de dado pessoal com o resultado certo, inclusive números que parecem CPF e não são';
exigir(index.includes(provaCrivo), 'crivo-ia: falta o resultado medido');
exigir(!index.includes('Mede o tempo da IA ele mesmo'), 'crivo-ia: afirmação de latência sem prova');

for (const [arquivo, html] of [['index.html', index], ['404.html', pagina404]]) {
  const cartazes = [...html.matchAll(/<img\b[^>]*>/gi)]
    .map(([tag]) => tag).filter(tag => tag.includes('cao-marx1-cartaz.webp'));
  exigir(cartazes.length > 0, `${arquivo}: falta o cartaz`);
  for (const tag of cartazes) {
    exigir(/\balt="[^"]{20,}"/i.test(tag), `${arquivo}: cartaz sem texto alternativo`);
    exigir(/\bfetchpriority="high"/i.test(tag) && !/\bloading="lazy"/i.test(tag),
      `${arquivo}: o cartaz da abertura precisa de prioridade alta`);
  }
}

// Regra de redação para a página e os documentos públicos do site.
// Os nomes históricos de arquivos podem conter termos que não aparecem para o leitor.
const proibidas = /(?<!\p{L})(?:chap[ée]us?|copas?|abas?|faixas?|lentes?|aros?|dentes?|arcadas?|martelos?|foices?|olhos?|bocas?|viseiras?|rostos?|nariz(?:es)?|chifres?)(?!\p{L})/iu;
const documentos = ['README.md', 'DESIGN.md', 'OBJETIVO.md', 'MEDIDAS.md',
  ...readdirSync('docs').filter(f => f.endsWith('.md')).map(f => `docs/${f}`)];
const textos = [['index.html', index], ['404.html', pagina404],
  ...documentos.map(f => [f, readFileSync(f, 'utf8')])];
for (const [arquivo, texto] of textos) {
  const visivel = texto.replace(/\b(?:src|href)="[^"]*"/gi, '').replace(/\]\([^)\n]+\)/g, ']');
  const termo = visivel.match(proibidas);
  if (termo) falhas.push(`${arquivo}: rever o uso de "${termo[0]}" no texto público`);
}

// 4. Peso: entrada leve; o 3D só vem sob demanda. Teto da primeira visita com 3D: 2 MB.
const tam = (f) => gzipSync(readFileSync(`${dist}/${f}`)).length;
const assets = readdirSync(dist + '/assets');
const entrada = assets.filter((a) => /^index-.*\.js$/.test(a)).map((a) => tam(`assets/${a}`)).reduce((a, b) => a + b, 0);
const app = assets.filter((a) => /^(app|molde-trabalhador)-.*\.js$/.test(a)).map((a) => tam(`assets/${a}`)).reduce((a, b) => a + b, 0);
exigir(entrada < 10 * 1024, `entrada JS com ${entrada} B (teto 10 KB)`);
exigir(!/three|WebGLRenderer/.test(index), 'three.js no HTML inicial');
const bin = (f) => statSync(`${dist}/${f}`).size;
const visita3d = tam('index.html') + entrada + app + assets.filter((a) => a.endsWith('.css')).map((a) => tam(`assets/${a}`)).reduce((a, b) => a + b, 0)
  + bin('fontes/ombros-100_900-normal.woff2') + bin('fontes/plex-sans-400-normal.woff2') + bin('fontes/plex-mono-400-normal.woff2')
  + bin('arte/cao-1024.webp') + bin('arte/cao-marx1-cartaz.webp') + tam('arte/cao.json') + tam('favicon.svg');
exigir(visita3d < 2 * 1024 * 1024, `primeira visita com 3D estimada em ${visita3d} B (teto 2 MB)`);

// Os mapas maiores ficam disponíveis para a aproximação e fora da entrada.
for (const lado of [512, 1024, 2048, 4096]) {
  const nome = 'cao-' + lado + '.webp';
  const dados = readFileSync(dist + '/arte/' + nome);
  const tipo = dados.toString('ascii', 12, 16);
  const dimensao = (eixo) => tipo === 'VP8X'
    ? dados.readUIntLE(24 + eixo * 3, 3) + 1
    : dados.readUInt16LE(26 + eixo * 2) & 0x3fff;
  exigir(['VP8 ', 'VP8X'].includes(tipo) && dimensao(0) === lado && dimensao(1) === lado, 'Textura incorreta em ' + nome);
  if (lado >= 2048) exigir(!index.includes(nome), 'Textura antecipada no HTML de entrada');
}
if (falhas.length) { console.error('FALHOU:\n- ' + falhas.join('\n- ')); process.exit(1); }
console.log(`ok: base relativa, 404 com <base>, conteúdo no HTML, entrada ${(entrada / 1024).toFixed(1)} KB, 3D ${(app / 1024).toFixed(0)} KB, primeira visita com 3D ~${(visita3d / 1024).toFixed(0)} KB (gzip estimado)`);
