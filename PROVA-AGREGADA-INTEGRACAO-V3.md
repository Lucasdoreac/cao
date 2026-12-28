# Prova agregada — interação V3 do CAO (site e apresentador)

Estado em 27/12/2026. Publicado em 27/12/2026: PR 5 mesclado (`30d8b77`) e página do CAO conferida no ar. Home integrada pelo PR 43 de
`lucasdoreac.github.io` (`93f0cc1`).
## Fonte
`~/tmp/cao-interacao-v3-20261227/interacao-muse-v3.js`, SHA-256
`d93b5b319fad89cfc394ce75301c3f16cebe2a4bcada320556cb84274f934da2`, comparada diretamente com o módulo integrado.

## O que mudou depois das revisões reprovadas de `8d85791`
- A área criada no `body` ficava atrás do `<main>` e não recebia evento. Agora o retângulo é o do canvas; no site
  os eventos vêm da janela e, no apresentador, do próprio canvas.
- Um só dono do `pointerdown`; raio recalculado a cada movimento, com a câmera e o pai do quadro.
- `restaurar()` antes de quem escreve a pose e `aplicar()` depois: não acumula, não volta à casa à força.
- Só a primeira superfície visível é pega; olhos, farol, nariz, boca e chapas fixas ficam de fora.
- Cancelam o arrasto: Escape, desfoco, `pointercancel`, perda de captura, botão solto fora, modo desligado e transição.
- Fibras na abertura, no Contato e no apresentador; puxar uma peça faz o apresentador reagir com "surpreso".
- Botão do apresentador em `estudio/apresentador.html`; botão do site fixo, ao alcance em todas as seções.

## Provas
| Prova | Resultado |
|---|---|
| `node --test estudio/*.test.mjs estudio/src/proporcoes.teste.mjs` (three real) | 32/32 passam |
| `npm run build`, `conferir-dist`, `marx1`, `foto` | passam |
| CI de `f7c2f6a` (execução 52184273819), Chrome com SwiftShader | passa: tudo acima, Escudo e a prova no navegador a 1280 e 390, com dez arrastos seguidos no apresentador a 390 |
| Prova no navegador | abertura, Projetos, Contato, apresentador e motor montado em outra página; mouse e toque; rolagem fora das peças igual com a inspeção ligada e desligada (315 px); links do topo; arrasto que sai da janela |
| Revisão Copilot de `f7c2f6a` | PASS. Ressalvas: a prova usa o mesmo raio do produto para saber o que está sob o dedo (mostra coerência, não confere a peça pela imagem); os dez arrastos deixam uma captura só |
| Revisão Gemini de `f7c2f6a` | PASS. Nota baixa: o registro de eventos serve a um objeto por aba, como é hoje |

O CI de `e2a6596` (52183065178) falhou no apresentador a 390. Com o registro por evento (Mac, processador
freado 4×), a causa vista foi a prova: ela exigia a peça mirada, mas a pose anda entre a mira e o toque, e o dedo
caía na vizinha (o produto pegou exatamente ela) ou em nada (o navegador rola e manda `pointercancel`, o esperado
quando nada foi pego). O CI de `767f530` (52183481228), que mirava o miolo e repetia a mira, falhou no Contato a
390: as peças ali têm poucos px e a malha de busca passava por cima.

A prova agora exige que o produto pegue a peça que estava sob o dedo no `pointerdown`, sem cancelamento durante o
arrasto, sem repetir o que falhar; faz dez arrastos seguidos no apresentador a 390 e imprime os eventos quando erra.

Em aberto: numa rodada local de diagnóstico, uma peça solta não terminou de voltar em 90 s. Não se repetiu e a
causa não é conhecida; se ocorrer na prova, o estado da peça sai no registro.

No Mac, a prova passou inteira em algumas rodadas; em outras o Chrome headless encerrou sozinho (causa não determinada),
com o Mac usando troca em disco. O CI é a prova de referência.

A cena fora da tela não anda: uma peça solta pouco antes de rolar termina de voltar quando a cena reaparece.
No celular o botão vai para o alto, com o rótulo "Peças", para não cobrir os botões da abertura.

Melhorias opcionais (severidade baixa, Gemini): ouvintes de toque ativos com a inspeção desligada; leitura do
retângulo do canvas a cada movimento do ponteiro.

## Link do topo desfeito pelo encaixe (corrigido no PR 7)
A `main` `a54d66d` falhou (execução 52190897192, 390: "não aconteceu: o link contato") com o mesmo código da execução
verde anterior. Origem: o toque no link também chega ao encaixe de rolagem; 420 ms depois, se os quadros atrasaram e a
página mal saiu da origem, ele volta para lá. Reproduzido na página pública e, no CI com o código antigo, em
52193405630 (o link para Projetos andou 140 px e voltou ao topo). Correção: o clique num link com âncora para o encaixe,
e a rolagem seguinte o religa. A home não usa o encaixe.

Fechamento: revisões Gemini e Copilot de `5c2bd2d` com PASS, CI 52197007731; PR 7 mesclado (`234ce4a`), CI da `main`
52199481905 e publicação 52199481895 verdes. Na página pública a 390, com o quadro travado, Projetos e Contato chegam.
Só links da mesma página param o encaixe. Rolagem por teclado nunca o acionou e continua assim.

Sem origem conhecida (vistos só no Mac, sem repetição no CI): a peça que não voltou em 90 s e uma rodada a 1280 que
não achou peça no Contato. A prova agora imprime o estado nos dois casos.

## Publicação e home
| Prova | Resultado |
|---|---|
| Página pública `/cao/`, Chrome do Mac, 390 e 1280 | abertura, Projetos e Contato puxam a peça sob o ponteiro; a 390, rolagem por toque igual com a inspeção ligada e desligada |
| Home: motor reconstruído da `main` do CAO (`agente/motor/ORIGEM.txt`) | só `cao-motor.js` mudou; arte e módulos auxiliares idênticos |
| CI do PR 43 em `a06cbbd` (execuções 52187341064 e 52187341012) | passa: arrasto no painel a 1280 e 390, navegação, voz, câmera, microfone e Farol |
| Revisões Gemini e Copilot de `a06cbbd` | PASS |
| Home pública, Chrome do Mac, 390 e 1280 | puxa a peça no painel e a navegação abre o currículo |

No Contato pelo celular o CAO fica atrás do texto: com a inspeção ligada, encostar no texto sobre uma peça tende a
puxá-la em vez de rolar.

Não medido: aparelho com toque de verdade, leitor de tela, FPS, voz audível. O apresentador dentro da página
inicial do site pessoal não é deste repositório.
