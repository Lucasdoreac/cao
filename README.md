# hako-3d

Site pessoal de Lucas Dórea Cardoso, o Hako, em 3D. Mostra os três projetos públicos dele
([escudo-mcp](https://github.com/Lucasdoreac/escudo-mcp),
[crivo-ia](https://github.com/Lucasdoreac/crivo-ia) e
[trilha-controle](https://github.com/Lucasdoreac/trilha-controle)), com o número medido de cada
um, e leva ao contato por WhatsApp ou GitHub.

O guia é o CAO na aparência Marx 1. O molde preserva os 64 identificadores originais.
Na tela, 63 peças ficam visíveis. O disco atrás do C fica oculto. Os quatro blocos da
letra se afastam juntos e revelam o circuito. Cada seção tem uma cena e a transição
entre elas simula a solda de chapas.

Todo o texto e todos os links estão no HTML. Sem WebGL2, com "reduzir movimento" ligado ou com
economia de dados, a página abre com uma imagem fixa e explica o motivo. Quando há
WebGL 2, **Ativar 3D** libera a animação só nesta visita. O vídeo é baixado apenas
quando o visitante escolhe assisti-lo.

Endereço previsto: <https://lucasdoreac.github.io/hako-3d/> (ainda não publicado).

## Prévia local

Com as dependências instaladas, rode `npm run marx`. A prévia abre em
<http://localhost:4410/> e preserva a versão da porta 4400. Role até os três
projetos para acompanhar as mudanças de ângulo. Os sinais de imagem e voz são
ilustrações animadas. A página não usa câmera nem microfone.

Com a prévia ligada, `node provas/previa.mjs` testa a rolagem, a abertura do Escudo,
o modo de movimento reduzido e o vídeo sem WebGL. Para atualizar o vídeo depois
de alterar a animação, execute `node scripts/gravar-previa.mjs` e compile de novo.
Esses comandos usam Chrome e Playwright no Mac. A gravação também requer FFmpeg.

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

O repositório ainda não existe no GitHub. Para publicar:

1. Crie o repositório `hako-3d` na conta `Lucasdoreac` e envie a branch `main`.
2. Em *Settings → Pages*, escolha *GitHub Actions* como origem.
3. Cada envio para `main` que muda o site (`index.html`, `404.html`, `src/`, `public/`,
   `vite.config.js` ou `package*.json`) roda `.github/workflows/pages.yml`: gera o `dist/`, roda a
   prova e publica.

Por que a base é relativa: o `vite.config.js` usa `base: './'`, então o mesmo `dist/` funciona em
`/hako-3d/` ou na raiz de um domínio. O 404 é a exceção: o GitHub Pages o serve em qualquer
profundidade (`/hako-3d/a/b`), onde caminho relativo quebra. Por isso ele recebe um
`<base href>` com o caminho do site, que o workflow passa em `PAGES_BASE`. Sem a variável, vale
`/hako-3d/`.

Busca: o `public/robots.txt` vai para `/hako-3d/robots.txt`, e os buscadores só leem o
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

Não medido até agora: celular de verdade, o site publicado e leitor de tela de verdade.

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
