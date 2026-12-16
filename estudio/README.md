# Estúdio do CAO apresentador

Etapa 1 do CAO videomaker: o rosto do CAO (aparência Marx 1) de frente, falando e mudando de
expressão, e um gravador que transforma um roteiro em vídeo quadro a quadro, sem GPU.

Fica fora do site publicado: o `vite build` só monta `index.html` e `404.html`, e a prova E8
confere que nada daqui entra no `dist/`.

## Abrir a página

```sh
npm install
npx vite            # e abra http://localhost:5173/estudio/apresentador.html
```

| Parâmetro | O que faz |
| --- | --- |
| `expr=<id>` | Expressão fixa: `neutro`, `desconfiado`, `sonolento`, `feliz`, `surpreso`, `irritado`, `cetico`, `pensando` |
| `abertura=<0..1>` | Abertura da pálpebra do farol (desliga as piscadas) |
| `t=<s>` | Congela o relógio nesse instante: captura determinística |
| `roteiro=<url>` | Roteiro JSON (relativo à página, por exemplo `roteiros/demo.json`) |
| `fundo=transparente` | Sem fundo, para usar como fonte de navegador no OBS |
| `piscar=0` | Sem piscadas automáticas |
| `gravar=1` | Não anima sozinho: quem desenha é o gravador, por `window.__cao.desenhar(t)` |
| `lente=ambar` | Cor do farol: a única, a da própria foto (a marca fotografa com a luz tingida pela luminância) |
| `enquadrar=icone` | Só o C, o A e o O, de perto (ícone da marca) |
| `nariz=<escala>` | Aumenta o A no ícone, para ler a 16 px |
| `giro=<rx>,<ry>[,<rz>]` | Pose fixa da cabeça, em radianos |
| `margem=<0..1>` | Quanto do quadro a cabeça (ou o C·A·O) ocupa |

As poses `atento`, `examinando` e `firme` são as variações do bot e ficam fora das oito da prova E3.
A marca (favicon, avatar e variações de expressão) sai das fotos deste estúdio: `node marca/fotografar.mjs && sh marca/montar.sh`.

## As expressões

Os olhos viram letras, como emoticons de texto. Cada olho tem quatro blocos de cobre, os mesmos
quatro do C do logo, com a foto, os rebites e a luz própria do C (a ponta não escurece). No
neutro os blocos são o C exato do logo; nas outras expressões eles se rearrumam em outra letra
e o poço do C, com o circuito, acende por baixo.

| id | letras | farol |
| --- | --- | --- |
| `neutro` | C O | aberto |
| `desconfiado` | c.c | fechado, com um c de blocos na frente |
| `sonolento` | u.u | fechado, com um u na frente |
| `feliz` | ^^ | fechado, com um ^ na frente |
| `surpreso` | O.O | aberto, foco fechado e mais luz |
| `irritado` | >.< | fechado, com um < na frente |
| `cetico` | ¬ e pálpebra a 0,4 inclinada | semicerrado |
| `pensando` | o.O | aberto, foco largo |

A pálpebra do farol tem duas metades de lâminas de metal sobrepostas, com um lábio de cobre que
recebe a luz da lente. A luz do farol acompanha a abertura. Mudanças de expressão são uma
mistura suave de todos os parâmetros (pontos das letras, pálpebra, pose da cabeça), sem salto.

## A boca

Os dentes e as pontes da boca são cortados na linha do meio. Fechada, a boca é a do logo;
falando, as metades se afastam e a fenda mostra o poço da boca com o circuito aceso e as barras
de voz (`src/gl/voz.js`) no fundo. A abertura segue o envelope do áudio a 30 qps.

## Roteiro

```json
{
  "duracao": 10,
  "transicao": 0.35,
  "audio": "../audio/demo.wav",
  "fala": [[0.35, 2.55]],
  "eventos": [
    { "t": 0, "expr": "neutro", "dur": 0 },
    { "t": 0.25, "gesto": "acenar" },
    { "t": 3.0, "expr": "desconfiado", "dur": 0.45 },
    { "t": 5.75, "piscar": true }
  ]
}
```

O envelope da fala sai, nesta ordem, de `envelope` (lista de amplitudes 0..1 a 30 qps, ou o
endereço de um JSON com a lista), de `audio` (WAV; o envelope é o RMS por quadro) ou, sem os
dois, de um envelope de teste dentro dos trechos de `fala`. `piscarSozinho: false` desliga as
piscadas automáticas.

O `audio/demo.wav` é um murmúrio sintético que segue o envelope de teste, feito por
`node estudio/gerar-audio-teste.mjs estudio/roteiros/demo.json`. A voz de verdade é a etapa 3.

## Gravar

```sh
node estudio/gravar.mjs --roteiro estudio/roteiros/demo.json --formato 16x9 --saida estudio/saida/demo.mp4
node estudio/gravar.mjs --roteiro estudio/roteiros/demo.json --formato 9x16 --saida estudio/saida/demo-vertical.mp4
```

O gravador sobe o Vite, abre o Chrome sem tela com SwiftShader (`--use-angle=swiftshader`),
desenha cada quadro em `t = k/30`, tira a foto e manda ao ffmpeg (H.264, 30 qps, áudio AAC se o
roteiro tiver). `--gpu` usa a GPU do Mac, só para comparar; `--ate <s>` grava só o começo.

Precisa de `ffmpeg` no caminho e do `playwright-core` com o Chromium sem tela (o do projeto ou
o de `~/.agents/node_modules`).

## Provas

```sh
node estudio/provas/rodar.mjs            # E1 a E9, uns 20 minutos no M1 (grava os dois vídeos)
node estudio/provas/rodar.mjs --rapido   # sem a gravação, uns 3 minutos
```

O resultado fica em `estudio/provas/resultado.json`; a prancha das expressões em
`estudio/provas/prancha-expressoes.png`; os quadros principais do vídeo em
`estudio/provas/quadros/`. Os MP4 são refeitos pela prova e não vão para o Git.

## O corpo inteiro

`estudio/corpo.html` abre o rig do Marx 1 de corpo inteiro (o GLB em
`arte/cao-corpo/cao-corpo-rig.glb`, com skin e pesos do `scripts/fbx-rig.py`).
Arrasta para girar; roda com scroll. Os botões trocam a pose com transição suave:

- `descanso` — de pé, braços soltos;
- `aceno` — braço direito erguido, mão aberta;
- `abertos` — os dois braços para fora;
- `apontando` — braço para fora com a cabeça virada.

Parâmetros: `?pose=<nome>` já abre na pose; `?calibrar=<osso>&eixo=x|y|z&graus=90`
gira um osso sozinho, para achar eixos novos (o eixo X rasga o ombro neste rig:
use só Y e Z). `window.__caoCorpo.pose(nome)` troca a pose por script, para as provas.

Para fotografar as poses:

```sh
node estudio/fotografar-corpo.mjs              # as 4 poses em estudio/provas/corpo-*.png
node estudio/fotografar-corpo.mjs --calibrar   # as 6 calibrações de eixo do braço
node estudio/fotografar-corpo.mjs --uniforme=criadora   # as 4 poses vestido
```

### Uniformes

`?uniforme=<nome>` veste o corpo com uma casca de tecido que segue o rig:
`scripts/fbx-uniforme.py` recorta do rig os triângulos dentro de cada faixa de
altura (roupão, faixa, barra), infla a casca 1 cm sobre a armadura e pinta a cor
por vértice (COLOR_0 do GLB `cao-corpo-vestido.glb`, que também tem o corpo nu).

```sh
blender -b --factory-startup --python scripts/fbx-uniforme.py -- arte/cao-corpo/cao-corpo-vestido.glb
```

Os uniformes ficam no dict `UNIFORMES` do script: `criadora`, `bombeiro`,
`medico`, `chef`, `astronauta`, `policial` e `mecanico`. As cores são pensadas
em sRGB; o script converte para linear antes de pintar. O fotógrafo aceita
`--poses=descanso,aceno` para fotografar só algumas.
