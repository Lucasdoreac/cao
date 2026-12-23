# Prova inicial: farol-tela CRT no corpo inteiro

Estado: implementação local para inspeção, ainda sem aprovação final. O C mecânico à esquerda continua sendo parte da face original; a tela CRT fica no farol à direita e acompanha o osso `head`.

## Fontes e identificação

- Padrão aprovado de células finas: `rosto-cao-real/olhos-padrao/LEIA-ME.md`, decisão do Hako de 19/12/2026, variante 1.
- Pictogramas 15×15: `rosto-cao-real/contexto-pictograma.json` e `PESQUISA-PICTOGRAMAS.md`, estudo de 19/12/2026. A fonte declara `ligado: false`; a prova oferece seleção manual e não liga pictogramas a estados do Paseo.
- Posição do rosto: `scripts/fbx-boca.mjs`, transformação das peças faciais para o referencial do CAO.

## O que esta prova faz

`estudio/src/tela-crt.js` gera um disco escuro com trama fina de células e o bitmap selecionado, posicionado no farol e parentado ao osso `head`. `estudio/src/corpo.js` inclui um seletor manual dos 12 pictogramas. A seleção muda a imagem da tela durante a execução.

Capturas feitas no Chrome 9222, pelo visualizador local do corpo:

- `capturas/frente-pensando-1280.png`: repouso e pictograma pensando em 1280×800.
- `capturas/frente-ideia-390.png`: pictograma ideia em 390×844.
- `capturas/apontando-tres-quartos-codigo-1280.png`: pose apontando, câmera em três quartos e pictograma código em 1280×800.

## Limites observados

- A tela acompanha a cabeça nas vistas inspecionadas, mas ainda é um disco plano de prova; curvatura do vidro, reflexo, persiana e encaixe precisam ser comparados com a referência aprovada.
- Em enquadramento de corpo inteiro, o símbolo fica pequeno. A leitura precisa ser julgada também em enquadramento de busto e no uso PNGtuber.
- A tela não está conectada ao Paseo. Olhos expressivos, pálpebra, boca móvel, fala, overlays e expressões do corpo inteiro ainda não foram integrados a esta página.
- O navegador registrou um aviso do GLTFLoader sobre falha ao carregar uma textura `blob:`. O corpo e a tela renderizaram; ainda não identifiquei qual textura gerou o aviso.
- O corpo continua sendo o modelo atual separado por pesos; esta prova não reconstrói membros nem corrige juntas.

## Conferência sem as esferas de cobertura — 23/12/2026

O visualizador agora oculta os 14 objetos `rotula-*` que vêm no GLB, sem modificar o GLB original. O corpo foi conferido pelo Chrome de depuração 9222 em repouso a 1280×800 e 390×844, e em aceno a 1280×800. As capturas novas estão em `capturas/corpo-sem-esferas-frente-1280.png`, `corpo-sem-esferas-aceno-1280.png` e `corpo-sem-esferas-frente-390.png`. O enquadramento estreito foi afastado para que os controles não cubram os pés.

O teste visual confirma que os objetos dourados não aparecem nessas vistas. O aceno deixa evidente a folga/lasca sob a região do ombro; portanto, a malha não está reconstruída e essa ocultação não aprova o rig. O arquivo oficial ainda contém as esferas. O próximo trabalho continua sendo modelar e validar as peças do braço e do ombro, conforme `provas/marx1-braco/OBJETIVO.md`.

O detector de interface em `estudio/corpo.html` terminou com saída 0. A página de prova só tem tema escuro, então não há variante clara a conferir; as leituras foram feitas em 390×844 e 1280×800. Não rodei testes automatizados.

## Pergunta e exercício

Pergunta: a trama CRT e o pictograma continuam legíveis em três quartos sem invadir o aro?

Exercício: selecione `ideia`, `código` e `disco cheio`, gire a câmera de frente para três quartos e compare a leitura do símbolo e a folga ao redor do aro.
