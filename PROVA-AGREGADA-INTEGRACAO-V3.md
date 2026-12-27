# Prova agregada — interação V3 do CAO (site e apresentador)

Estado em 27/12/2026. **Sem merge**: falta o CI com a prova no navegador e as duas revisões do mesmo SHA.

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
| `provas/interacao-navegador.mjs` no Mac (Chrome headless, GPU) a 1280 e 390 | passa: abertura, Projetos, Contato e apresentador, mouse e toque |
| CI de `1dd01dd` (execução 52179815105) | falhou na prova: ela rolava antes de a peça solta com Escape voltar; o Escudo não chegou a rodar |
| CI do SHA seguinte | a conferir no PR5 |

A cena fora da tela não anda: uma peça solta pouco antes de rolar termina de voltar quando a cena reaparece.
No celular o botão vai para o alto, com o rótulo "Peças", para não cobrir os botões da abertura.

Não medido: aparelho com toque de verdade, leitor de tela, FPS.
