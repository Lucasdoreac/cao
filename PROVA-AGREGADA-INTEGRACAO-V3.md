# Prova agregada — interação V3 do CAO (site e apresentador)

Estado em 27/12/2026. **Sem merge**: a decisão é posterior às revisões.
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
| CI de `6bb2ce2` (execução 52182467222), Chrome com SwiftShader | passa: tudo acima, Escudo e a prova no navegador a 1280 e 390 |
| Prova no navegador | abertura, Projetos, Contato, apresentador e motor montado em outra página; mouse e toque; rolagem fora das peças igual com a inspeção ligada e desligada (315 px); links do topo; arrasto que sai da janela |
| Revisão Copilot de `6bb2ce2` | PASS; a nota sobre a contagem de elementos do `body` foi corrigida depois |
| Revisão Gemini de `e076671` (mesmo código de produto) | PASS no código; o parecer sobre `6bb2ce2` ainda não chegou |

O CI de `e2a6596` (52183065178) falhou no apresentador a 390: o ponto mirado numa moldura fina já não tinha peça
no toque. A prova passou a mirar o miolo da peça e a tentar até três vezes, registrando cada erro de mira.

No Mac, a prova passou inteira em algumas rodadas; em outras o Chrome headless encerrou sozinho (causa não determinada),
com o Mac usando troca em disco. O CI é a prova de referência.

A cena fora da tela não anda: uma peça solta pouco antes de rolar termina de voltar quando a cena reaparece.
No celular o botão vai para o alto, com o rótulo "Peças", para não cobrir os botões da abertura.

Melhorias opcionais (severidade baixa, Gemini): ouvintes de toque ativos com a inspeção desligada; leitura do
retângulo do canvas a cada movimento do ponteiro.

Não medido: aparelho com toque de verdade, leitor de tela, FPS, voz audível. O apresentador dentro da página
inicial do site pessoal não é deste repositório.
