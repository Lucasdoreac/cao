# Direção · O CAO na bancada

## Brief
Prova de conceito do site pessoal do Hako com o nível técnico estudado no igloo.inc
(`~/gh-personal/estudos/igloo-rea/ESTUDO.md`), mas com identidade própria. Público:
recrutadores técnicos e clientes. Trabalho do site: mostrar os três projetos públicos com
prova medida e levar ao contato (WhatsApp e GitHub). Conteúdo copiado do site atual
(lucasdoreac.github.io, 11/12/2026); nada inventado.

## Três conceitos considerados
| Conceito | Território | Âncora | Orig. | Enc. | Código | Portável (menor é melhor) |
|---|---|---|---|---|---|---|
| **O CAO na bancada**: o guia se desmonta e três peças dele viram os três projetos | material do dono | o CAO é feito de segmentos de cobre rebitados (41 peças medidas pelo relevo-glb) | 5 | 5 | 4 | 1 |
| Crivo: a página passa por uma peneira que só deixa passar o que foi provado | método de trabalho | "sistemas que passam no crivo", frase do site atual | 4 | 4 | 4 | 3 |
| Ata de licença: cada seção é um pedido de aprovação assinado antes de abrir | método de trabalho | trilha-controle e a aprovação assinada | 4 | 3 | 3 | 3 |

Escolhido: **O CAO na bancada**, porque só existe com o CAO e com estes três projetos.

## Cartão do conceito
- **Ideia:** o guia do Hako é feito das ferramentas dele; role e ele se abre em peças.
- **Metáfora:** bancada de montagem de chapa rebitada (identidade "Bancada de Prova" do site atual).
- **Momento marcante:** as peças do CAO se levantam com a rolagem, e a troca de cena acontece por
  uma **solda de chapas**: a tela vira uma grade de chapas que se abrem do centro, com a borda em
  brasa de cobre, um leve calor que entorta a cena anterior e separação de cor só na borda.
  É GLSL próprio (`src/gl/transicao.js`), sem máscara pronta.
- **Emoção nos 3 primeiros segundos:** o CAO montado à luz da bancada.
- **Verbo de movimento:** desparafusar e travar. As peças saem em linha reta, giram pouco e
  param firmes (saída exponencial, sem quique). O encaixe da rolagem também trava.
- **Quadro para captura:** o CAO montado ao lado de
  "Sistemas que passam no crivo."

## Cenas (técnica 1 do estudo: uma cena por seção, cada uma em alvo de renderização)
1. **Abertura** (200 vh): CAO montado de frente, à direita no computador e no alto no celular.
   A rolagem abre as peças e revela um circuito em cada encaixe.
2. **Projetos** (300 vh, um projeto por tela). A câmera percorre a bancada. O campo de proteção,
   a leitura de imagem e o sinal de voz acompanham escudo-mcp, crivo-ia e trilha-controle.
3. **Contato** (100 vh). As peças se remontam e o farol acende.

## Sistema
- **Paleta:** chão `#0B0D0C`, tinta `#ECEFEA`, tinta secundária `#B4BEB7`, linha
  `rgba(236,239,234,.16)`, cobre `#E39A5F` (texto de destaque), farol `#FFA51F`,
  sinal `#FF6358` (foco do teclado).
- **Tipos (arquivos locais, licença OFL):** Big Shoulders Display (exibição),
  IBM Plex Sans (texto), IBM Plex Mono (rótulos e provas medidas).
- **Grade:** 12 colunas, margem `clamp(20px, 4vw, 56px)`, texto sempre na metade esquerda
  no computador; no celular, CAO na metade de cima e texto embaixo, com véu escuro.
- **Forma:** cantos retos; botões com chanfro de 2 px.
- **Movimento:** uma curva só (`expo out`); itens grandes mais lentos que pequenos;
  um relógio só (o laço do `src/gl/app.js` chama o Lenis e desenha). Sem GSAP.

## Movimento e acesso ao conteúdo

- Com a preferência de movimento reduzido, a cena responde à rolagem nativa. O encaixe automático fica desligado.
- Sem WebGL 2 ou com JavaScript desligado, a primeira tela apresenta o cartaz.
- O HTML contém o texto e os links. O canvas usa `aria-hidden`.

## Teste de "genérico"
Um modelo genérico faria um herói centralizado com esfera brilhante. Aqui o objeto é o
personagem do dono, desmontado nas peças reais do relevo, e a transição sai do material dele
(chapa e solda), não de um ruído qualquer.
