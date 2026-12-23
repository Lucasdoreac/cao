# Medidas do site do CAO

## Revisão de 18/12/2026

A rodada de desempenho e a conferência visual desta revisão estão pendentes. O Mac estava
descarregando com pouca energia. A próxima rodada deve usar alimentação externa, Chrome com
janela e uma página por vez. O roteiro `scripts/medir.mjs` cobre 1280 e 390 px, movimento
reduzido e WebGL 2 indisponível. O modo calmo atual carrega a cena 3D e usa rolagem nativa.

## Histórico de 12 e 13/12/2026

Os resultados abaixo descrevem as versões em teste nas respectivas datas. Os 127 KB medidos
com movimento reduzido em 12/12 pertencem à antiga versão estática.

Só o que foi medido. Ambiente: MacBook Air M1 8 GB, Google Chrome 159.0.8154.58 com janela e
GPU real (ANGLE sobre Metal), `vite preview` local, cache desligado, uma página por vez.
Roteiro: `scripts/medir.mjs`. Números brutos em `medidas/brutas/2026-12-12-*.json`.
Durante as medições havia outro `vite preview`, de outro projeto, aberto no Mac.

## Peso da primeira visita (teto: 2 MB)

O servidor local não comprime. A coluna "com gzip" recomprime em gzip os arquivos de texto
(HTML, CSS, JS, JSON e SVG), como o GitHub Pages faz. Imagens e fontes entram com o tamanho real.

| Situação | Pedidos | Sem compressão | Com gzip | Baixou o 3D |
|---|---|---|---|---|
| 1280 px, com 3D | 11 | 913 KB | 374 KB | sim |
| 390 px, com 3D (textura de 512) | 11 | 868 KB | 329 KB | sim |
| 1280 px, reduzir movimento | 8 | 141 KB | 127 KB | não |
| 1280 px, sem WebGL | 8 | 141 KB | 127 KB | não |

O three.js, o postprocessing e o Lenis vêm num arquivo só, baixado depois da primeira pintura
(173 KB com gzip, segundo o `vite build`).

## Tempo

| Situação | 1ª pintura (FCP) | Maior pintura (LCP) | 3D pronto |
|---|---|---|---|
| 1280 px | 176 ms | 176 ms | 637 ms |
| 390 px | 316 ms | 316 ms | 581 ms |
| 390 px, Slow 4G (562 ms, 180 KB/s) e CPU 4x mais lenta | 1752 ms | 1836 ms | 7374 ms |
| 1280 px, reduzir movimento | 188 ms | 188 ms | não carrega |
| 1280 px, sem WebGL | 284 ms | 284 ms | não carrega |

Nos cinco casos, o título, os três projetos e os 15 links estavam no HTML e visíveis, sem
rolagem lateral (a largura do documento era igual à da tela).

## FPS no M1

Medido pelo próprio laço de desenho: 3 s parado com o ponteiro sobre a página, depois a página
inteira rolada com a roda do mouse, para baixo e para cima. Cinco rodadas em 1280 px e três em
390 px. A resolução adaptativa não precisou baixar a escala em nenhuma (`escala` = 1).

| Tela | FPS médio parado | FPS médio rolando | p95 do quadro | Pior quadro |
|---|---|---|---|---|
| 1280 px, densidade 2 | 53,5 a 60 | 57,9 a 60 | 17,6 a 27 ms | 17,8 a 100 ms |
| 390 px, densidade 3 (desenho limitado a 1,5) | 59,3 a 60 | 60 | 17,4 a 17,7 ms | 17,7 a 34 ms |

No 1280 aparece às vezes um quadro isolado de 34 a 100 ms. Depois que as cenas 2 e 3 passaram a
ser pré-compiladas no tempo ocioso, o pior quadro ficou entre 18 e 67 ms (duas rodadas). Ainda é
hipótese que a causa seja a compilação de shaders. O teste que resolve: gravar um perfil de
desempenho no DevTools durante a primeira transição.

## Memória da página

Pegada de memória (footprint do `top`, não RSS), lida 9 s depois do fim da rolagem.

| Situação | Processo de renderização | Processo da GPU do Chrome | Heap JS |
|---|---|---|---|
| 1280 px, com 3D | 68 a 71 MB | 334 a 426 MB | 11 a 13 MB |
| 390 px, com 3D | 64 a 65 MB | 123 a 146 MB | 10 a 13 MB |
| 1280 px, reduzir movimento | 29 MB | 107 MB | 2 MB |
| 1280 px, sem WebGL | 28 MB | 64 MB | 2 MB |

O processo da GPU é do Chrome inteiro (inclui a composição da janela), não só do canvas.

## Rodada final, depois da correção (sem a linha de varredura e com o texto novo)

Mesmo roteiro, uma rodada de cada situação (`medidas/brutas/2026-12-12-sem-varredura.json`).

| Situação | Com gzip | FCP | 3D pronto | FPS parado / rolando | Pior quadro | Renderizador | GPU do Chrome |
|---|---|---|---|---|---|---|---|
| 1280 px, com 3D | 374 KB | 204 ms | 620 ms | 60 / 59,9 | 34,2 ms | 71 MB | 347 MB |
| 390 px, com 3D | 329 KB | 168 ms | 406 ms | 60 / 59,9 | 33,3 ms | 60 MB | 122 MB |
| 390 px, Slow 4G e CPU 4x | 329 KB | 1756 ms | 7352 ms | não medido | não medido | 67 MB | 152 MB |
| 1280 px, reduzir movimento | 126 KB | 168 ms | não carrega | não se aplica | não se aplica | 29 MB | 103 MB |
| 1280 px, sem WebGL | 126 KB | 128 ms | não carrega | não se aplica | não se aplica | 33 MB | 142 MB |

Nenhum erro no console em nenhuma das cinco.

## Rodada com o molde de circuitos e abertura em grupos

Duas rodadas com 3D e uma de cada versão sem 3D (`medidas/brutas/2026-12-12-grupos-*.json`).
O peso subiu porque o cartaz da primeira tela agora tem transparência (72 KB, antes 22 KB) e
porque o molde passou a incluir os furos do emblema.

| Situação | Com gzip | FCP | 3D pronto | FPS parado | FPS rolando | Pior quadro rolando | Renderizador | GPU do Chrome |
|---|---|---|---|---|---|---|---|---|
| 1280 px, com 3D | 430 KB | 212 a 268 ms | 679 a 822 ms | 60 | 58,2 a 59,2 | 100 ms | 80 a 83 MB | 402 a 458 MB |
| 390 px, com 3D | 385 KB | 264 a 300 ms | 682 a 702 ms | 60 | 59,4 a 59,6 | 50 a 100 ms | 78 a 79 MB | 166 a 169 MB |
| 1280 px, reduzir movimento | 176 KB | 380 ms | não carrega | não se aplica | não se aplica | não se aplica | 32 MB | 80 MB |
| 1280 px, sem WebGL | 176 KB | 204 ms | não carrega | não se aplica | não se aplica | não se aplica | 31 MB | 82 MB |

O desenho do circuito em canvas custa 60 ms uma vez, antes do primeiro quadro (medido com
`performance.measure('hako:molde-desenho')`, textura de 1536 px no computador e 1024 no celular).
Na rolagem continua aparecendo um quadro isolado de 50 a 100 ms. A causa ainda é hipótese; o teste
que resolve é um perfil do DevTools na primeira passagem por cada cena.
Nenhum erro no console.

## Rodada com a chapa furada e o circuito

Duas rodadas com 3D e uma de cada versão sem 3D (`medidas/brutas/2026-12-12-cyber-*.json`).
Com 3D, o cartaz não é mais baixado (ele só serve à versão sem 3D), por isso o peso caiu.

| Situação | Com gzip | FCP | 3D pronto | FPS parado | FPS rolando | Pior quadro rolando | Renderizador | GPU do Chrome |
|---|---|---|---|---|---|---|---|---|
| 1280 px, com 3D | 360 KB | 204 a 220 ms | 755 a 785 ms | 60 | 59,6 | 50 a 68 ms | 83 a 84 MB | 425 a 426 MB |
| 390 px, com 3D | 315 KB | 136 ms | 627 a 636 ms | 60 | 59,4 a 59,7 | 50 a 100 ms | 79 a 80 MB | 159 a 161 MB |
| 1280 px, reduzir movimento | 155 KB | 140 ms (LCP 204 ms) | não carrega | não se aplica | não se aplica | não se aplica | 29 MB | 68 MB |
| 1280 px, sem WebGL | 155 KB | 112 ms (LCP 164 ms) | não carrega | não se aplica | não se aplica | não se aplica | 31 MB | 75 MB |

Nenhum erro no console.

## Rodada com a abertura em blocos inteiros

Uma rodada com 3D em cada largura ([dados da rodada](medidas/brutas/2026-12-12-chapeu-inteiro.json)). O Mac estava
na bateria (19 %) com o modo de pouca energia ligado: o Chrome travou tudo em 30 quadros por
segundo, inclusive no celular com a escala mínima (0,6). Por isso o FPS desta rodada não se
compara com as anteriores; peso, tempos e memória sim. Efeito colateral visto: com o limite de
30, a resolução adaptativa desce para 0,6 sem necessidade.

| Situação | Com gzip | FCP | 3D pronto | FPS (limitado a 30) | Pior quadro rolando | Renderizador | GPU do Chrome |
|---|---|---|---|---|---|---|---|
| 1280 px, com 3D | 406 KB | 192 ms | 870 ms | 30 | 66,7 ms | 118 MB | 301 MB |
| 390 px, com 3D | 361 KB | 244 ms | 857 ms | 29,9 | 66,6 ms | 106 MB | 143 MB |

Nenhum erro no console.

## Rodada de desempenho (capa luminosa no C, circuito biomecânico, desenho no Web Worker)

Uma rodada com 3D em cada largura, antes e depois, no mesmo estado de energia: bateria entre 17 e
14 %, descarregando, modo de pouca energia ligado (o Chrome trava em 30 FPS). Números brutos em
`medidas/brutas/2026-12-12-desempenho-antes.json` e `...-depois.json`.

| Situação | Com gzip | FCP | 3D pronto | FPS rolando | Pior quadro rolando | Escala | Programas de shader | Renderizador | GPU do Chrome |
|---|---|---|---|---|---|---|---|---|---|
| 1280 px, antes | 406 KB | 324 ms | 1126 ms | 29,8 | 100 ms | 0,6 | 43 | 115 MB | 273 MB |
| 1280 px, depois | 406 KB | 156 ms | 774 ms | 30 | 37 ms | 1 | 27 | 111 MB | 400 MB |
| 390 px, antes | 361 KB | 192 ms | 828 ms | 29,9 | 66,6 ms | 0,6 | 41 | 107 MB | 140 MB |
| 390 px, depois | 361 KB | 192 ms | 825 ms | 29,8 | 100 ms | 1 | 27 | 108 MB | 166 MB |

A GPU do Chrome sobe porque a escala agora fica em 1 (antes descia sem necessidade para 0,6).
Nenhum erro no console.

Causa do quadro isolado de 50 a 100 ms, vista no perfil do DevTools (`scripts/perfil.mjs`): na
primeira transição, 8 programas de shader eram compilados de forma síncrona dentro do quadro
(75 ms, 59 ms esperando a GPU). O `compileAsync` rodava com a tela como alvo (saída sRGB) e as
cenas são desenhadas em alvos de renderização (saída linear); a chave do programa mudava. Depois
da correção, nenhuma tarefa da linha principal passa de 40 ms durante a rolagem (1280 e 390), e o
primeiro quadro caiu de 243 para 94 ms (390). Os quadros longos que sobram (um de 100 ms em 390)
acontecem com a linha principal e a GPU quase paradas: o Chrome manda o sinal de quadro e não pede
o quadro da página. A causa provável é o agendador no modo de pouca energia; isso ainda é hipótese.

Outras medidas desta rodada:
- Desenho do circuito: 23 a 34 ms dentro do Web Worker, 0 ms na linha principal (antes ~60 ms nela).
  As texturas chegam antes do primeiro quadro (583 ms contra 774 ms do 3D pronto, em 1280).
- Laço de leituras de textura do `soDono`: tempo de GPU por quadro medido com
  `EXT_disjoint_timer_query_webgl2` (mediana de 40 quadros, três posições): 14,7 a 15,1 ms com o
  laço, 14,6 a 16,5 ms sem ele. A diferença fica abaixo do ruído; o laço foi mantido.
- Pacote `app-*.js`: 702,4 KB (179,2 KB com gzip), igual ao de antes mesmo com o código novo; o
  desenho de reserva saiu do pacote e vem sob demanda. O resto é three.js (412 KB: núcleo e
  WebGLRenderer com os trechos de GLSL; carregadores e animação já ficam de fora), postprocessing
  (60 KB) e Lenis (28 KB).
- Esta rodada foi medida antes da correção do NaN no feixe do farol (bloco preto na cena de
  contato), que não mexe no custo.

## Marx 1 em 4K, prévia local de 12/12 à noite

Na porta 4410, o Chrome 159 no MacBook Air M1 fez uma ida e volta por largura em cada
rodada, com alimentação externa. Em 390 px o Chrome emulou uma tela de celular.
O intervalo entre quadros passou a ser registrado integralmente. Só o passo da animação
continua limitado a 100 ms.

| Largura | Pior quadro antes | Depois | Média depois | Percentil 95 | Entrada transferida | 3D pronto |
|---|---:|---:|---:|---:|---:|---:|
| 1280 px | 99,6 ms | 49,9 ms | 59,8 FPS | 17,7 ms | 411.067 B | 676 ms |
| 390 px | 101 ms | 50 ms | 59,8 FPS | 17,7 ms | 365.931 B | 632 ms |

A primeira rodada usou a imagem decodificada pelo elemento HTML. A segunda preparou
a textura maior com `createImageBitmap` na orientação da GPU. Nas duas, o pior
intervalo coincidiu com a troca para 2048 px. Isso não isola a causa dos picos antigos.
O Chrome também registrou quadros longos de 73 e 75 ms na segunda rodada. Essa medida
inclui o trabalho até a apresentação do quadro e difere do intervalo entre chamadas
de animação. O ajuste de contraste no celular ocorreu depois dessas medições.

Na rolagem contínua a textura chegou a 2048 px. Em outra verificação, parando em Projetos,
o computador passou de 1024 para 2048 e 4096 px e voltou a 2048 após o afastamento.
A tela de 390 px passou de 512 para 1024 e 2048. A textura de 4096 px é uma transferência
adicional de cerca de 2 MB, fora da primeira tela. O cartaz apareceu sem baixar o 3D
nas verificações sem WebGL e com redução de movimento.

Dados brutos [antes](medidas/brutas/2026-12-12-marx1-antes-bitmap.json)
e [depois](medidas/brutas/2026-12-12-marx1-bitmap.json). Para reproduzir a segunda rodada
com a prévia em execução, use
`DIST=.shots/integrada RODADAS=0,1 node scripts/medir.mjs http://localhost:4410/`.

## Abertura e sinais dos projetos em 13/12

Uma ida e volta no Chrome do Mac pela porta 4410, com as seis telas. O teste de
390 px usa emulação. A entrada inclui o tráfego com cabeçalhos registrado pelo navegador.

| Largura | Entrada | 3D pronto | Média rolando | Percentil 95 | Pior quadro |
|---|---:|---:|---:|---:|---:|
| 1280 px | 416.413 B | 1.141 ms | 58,9 FPS | 17,6 ms | 116,5 ms |
| 390 px | 371.277 B | 968 ms | 59,8 FPS | 17,5 ms | 50,1 ms |

A rolagem contínua chegou a 2048 px nas duas larguras. Houve um pico acima
de 100 ms no computador. Não há evidência suficiente para atribuir uma causa
única. As capturas e a [medição](medidas/brutas/2026-12-13-escudo.json) não
registraram erros. O teste das malhas verifica o giro das peças para
dentro, o retorno das peças à posição inicial e os três sinais animados.

## O que não foi medido

- Celular de verdade: a rodada de 390 px é o Chrome do Mac imitando um celular, com a GPU do M1.
- O site publicado no GitHub Pages (nada foi publicado).
- Leitor de tela de verdade (VoiceOver). Só foi conferido que o conteúdo é HTML e o canvas é
  `aria-hidden`.
