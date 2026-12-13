<p align="center"><img src="public/marca/cao-avatar-512.png" width="200" alt="O CAO na aparência Marx 1: chapéu com foice e martelo, olhos C e O, nariz A e boca em grade, em chapas de cobre"></p>

# CAO

Site pessoal de Lucas Dórea Cardoso, o Hako, apresentado pelo CAO. Mostra os três projetos públicos dele
([escudo-mcp](https://github.com/Lucasdoreac/escudo-mcp),
[crivo-ia](https://github.com/Lucasdoreac/crivo-ia) e
[trilha-controle](https://github.com/Lucasdoreac/trilha-controle)), com o número medido de cada
um, e leva ao contato por WhatsApp ou GitHub.

**No ar:** <https://lucasdoreac.github.io/cao/>

**Atendimento por chat:** o CAO também escreve rascunhos de mensagem para quem cria conteúdo, conferidos
pelos três guardas e aprovados por uma pessoa. Página própria: <https://lucasdoreac.github.io/atendimento/>

**Marca:** o favicon e o avatar são fotos das peças do próprio Marx 1 (o C, o A do nariz e o farol do O),
feitas no estúdio do apresentador, sem redesenho. Arquivos em `public/marca/`.

<p align="center">
  <img src="docs/imagens/rosto.jpg" width="32%" alt="Primeira cena: o CAO fechado, com o chapéu e o rosto em chapas de cobre">
  <img src="docs/imagens/abertura.jpg" width="32%" alt="Abertura: as chapas sobem e mostram os poços com circuito, os pistões e as cargas barradas">
  <img src="docs/imagens/escudo.jpg" width="32%" alt="Bancada do escudo-mcp: o chapéu deitado, aberto em blocos, com o campo de proteção">
</p>

O guia é o CAO na aparência Marx 1, montado em chapas de cobre usinado. O molde preserva os
64 identificadores originais; 63 peças ficam visíveis. Cada seção tem uma cena, e a transição
entre elas simula a solda de chapas.

## O que cada cena mostra

- **Abertura.** Com a rolagem, o rosto e o chapéu se abrem. Embaixo de cada peça há um poço
  com o contorno exato dela e um circuito desenhado num Web Worker. As chapas do chapéu sobem
  em blocos inteiros (moldura, faixa, aba e beira), empurradas por pistões, e os chifres
  giram no eixo. Em volta, cargas maliciosas de verdade (injeção de instrução, `curl | sh`,
  `eval(atob(...))`) viajam como pacotes de texto e se desfazem ao bater no campo do escudo.
- **Texto, imagem e voz.** Na boca aberta, as barras de um equalizador representam a
  trilha-controle (voz); no olho, uma varredura representa o crivo-ia (imagem). São ilustrações:
  a página não usa câmera nem microfone.
- **Projetos.** O chapéu deita na bancada e abre o mecanismo do escudo-mcp; cada projeto
  traz o número medido.
- **Contato.** O chapéu fecha com o mesmo mecanismo da abertura e leva ao WhatsApp e ao GitHub.

## Acessibilidade e movimento reduzido

Todo o texto e todos os links estão no HTML. Com WebGL 2, a cena sempre roda, sem botão
nem vídeo à parte. Quem liga "reduzir movimento" no sistema recebe o modo calmo: a mesma
cena, guiada só pela própria rolagem, sem suavização nem encaixe automático entre as telas.
Sem WebGL 2, a página mostra o CAO numa imagem fixa e explica o motivo.

## Prévia local

Com as dependências instaladas, rode `npm run marx`. A prévia abre em
<http://localhost:4410/> e preserva a versão da porta 4400. Role até os três
projetos para acompanhar as mudanças de ângulo. Os sinais de imagem e voz são
ilustrações animadas. A página não usa câmera nem microfone.

Com a prévia ligada, `node provas/previa.mjs` testa a rolagem, a abertura do Escudo,
o modo calmo (reduzir movimento) e a imagem fixa sem WebGL. Usa Chrome e Playwright no Mac.

## Rodar no computador

Precisa do Node.js 24 (o mesmo do CI).

```sh
npm ci
npm run dev                          # http://localhost:5173/, recarrega ao salvar
npm run build && npm run preview     # versão final em http://127.0.0.1:4400/
```

## Conferir antes de publicar

```sh
sh provas/rodar.sh
```

Gera o `dist/` e roda as provas sem rede e sem navegador. Para manter outra prévia aberta,
use `DIST=.shots/integrada sh provas/rodar.sh`. As provas conferem os seguintes pontos.

- as dimensões das texturas, as trocas de resolução e o descarte da imagem 4K,
  além do recorte da chapa e da abertura do C em 101 posições;
- nenhum recurso local com caminho absoluto (quebraria na subpasta do GitHub Pages);
- o `404.html` com `<base href>` apontando para a subpasta do site;
- o título, os três projetos, o WhatsApp e o GitHub presentes no HTML;
- o canvas escondido do leitor de tela e o texto alternativo da imagem;
- nenhuma palavra que descreva o desenho do logo no texto, no `alt`, no `title` ou no `aria`;
- o peso: entrada em JavaScript abaixo de 10 KB e primeira visita com 3D abaixo de 2 MB (gzip).

O CI (`.github/workflows/ci.yml`) roda a mesma prova e depois o escudo-mcp no próprio repositório:

```sh
uvx --from git+https://github.com/Lucasdoreac/escudo-mcp escudo-mcp auditar . --politica escudo-politica.json
```

A política lista o WhatsApp de contato como publicado de propósito.

## Publicar no GitHub Pages

O site é publicado pelo GitHub Actions (*Settings → Pages → GitHub Actions*). Cada envio
para `main` que muda o site (`index.html`, `404.html`, `src/`, `public/`, `vite.config.js` ou
`package*.json`) roda `.github/workflows/pages.yml`: gera o `dist/`, roda a prova e publica.
O site principal, <https://lucasdoreac.github.io/>, leva até aqui pelo item **CAO** do menu.

Por que a base é relativa: o `vite.config.js` usa `base: './'`, então o mesmo `dist/` funciona em
`/cao/` ou na raiz de um domínio. O 404 é a exceção: o GitHub Pages o serve em qualquer
profundidade (`/cao/a/b`), onde caminho relativo quebra. Por isso ele recebe um
`<base href>` com o caminho do site, que o workflow passa em `PAGES_BASE`. Sem a variável, vale
`/cao/`.

Busca: o `public/robots.txt` vai para `/cao/robots.txt`, e os buscadores só leem o
`robots.txt` da raiz do domínio. Para o `sitemap.xml` desta página ser achado, o `robots.txt` de
`lucasdoreac.github.io` precisa citá-lo (proposta em `docs/PROPOSTAS-TEXTO.md`).

## Medir

As medidas ficam em [`MEDIDAS.md`](MEDIDAS.md), com os números brutos em `medidas/brutas/`.
Ambiente da última rodada: MacBook Air M1 com 8 GB, Chrome 159, `vite preview` local.

```sh
npm run build && npm run preview &
npm run medir > medidas/brutas/AAAA-MM-DD-nome.json      # peso, FCP, LCP, FPS e memória
npm run capturar                                          # capturas em .shots/gl/
```

Os dois roteiros abrem o Google Chrome de `/Applications` pelo `playwright-core` instalado em
`~/.agents/node_modules` (ou em `AGENTS_NODE_MODULES`). A memória é lida pelo footprint do `top`,
não pelo RSS. Feche o Chrome de medição ao terminar: o Mac tem 8 GB.

Não medido até agora: celular de verdade e leitor de tela de verdade. O site publicado foi
conferido só pela abertura e pelo modo de movimento reduzido.

## Decisões técnicas

- **Vite, three.js, postprocessing e Lenis, sem framework.** O HTML é escrito à mão; o JavaScript
  só acrescenta a cena.
- **Entrada leve, 3D sob demanda.** `src/main.js` tem 1,4 KB com gzip. O three.js, o
  postprocessing e o Lenis vêm num arquivo só (cerca de 181 KB com gzip), baixado depois da primeira
  pintura e só quando o navegador tem WebGL2, o movimento está liberado e não há economia de dados.
- **Decisão antes da primeira pintura.** Um script curto no `<head>` troca a classe `sem-gl` por
  `com-gl` em `<html>`, para a página não piscar.
- **Um relógio só.** O laço de `src/gl/app.js` move o Lenis e desenha; a resolução baixa sozinha
  quando reduzir a resolução melhora o tempo de desenho.
- **Uma cena por seção.** Na troca, a cena que sai e a que entra são desenhadas em dois alvos
  separados e misturadas pelo shader de `src/gl/transicao.js`.
- **Arte gerada por roteiro.** `npm run arte` (`scripts/preparar-arte.sh`) recorta as peças da
  prancha frontal com a skill relevo-glb e grava `public/arte/cao.json` e as texturas WebP.
  Para refazer só os detalhes e o cartaz, use `node scripts/atlas-marx1.mjs` com ImageMagick 7 e WebP.
  As texturas de 2048 e 4096 px reconstroem detalhes por peça a partir da prancha de 1024 px.
  A página começa em 512 ou 1024 px e só pede mais resolução na aproximação.
  A de 4096 px exige uma pausa no detalhe e capacidade suficiente do aparelho.
- **Fontes locais**, sem pedido a terceiros: Big Shoulders Display e IBM Plex (licença OFL).

Direção visual em [`DESIGN.md`](DESIGN.md), objetivo em [`OBJETIVO.md`](OBJETIVO.md) e relação
com o Harness² em [`docs/HARNESS2.md`](docs/HARNESS2.md).

## Licença

O código é MIT ([`LICENSE`](LICENSE)). O CAO e a arte dele (`arte/`, `public/arte/` e
`public/og.jpg`) são do Hako e não entram na licença MIT. As fontes em `public/fontes/` seguem a
licença OFL dos autores.
