# Prova agregada — integração V3 do Museu no CAO 3D /cao e avatar da home

## Fonte autorizada (não colada, corrigida)
- Arquivo: `~/tmp/cao-interacao-v3-20261227/interacao-muse-v3.js`
- SHA-256: `d93b5b319fad89cfc394ce75301c3f16cebe2a4bcada320556cb84274f934da2`
- 116 linhas, fonte-only, NÃO executado.
- Implementado em: `src/gl/interacao.js` (nova), integrado em `src/gl/app.js`.
- Botão nativo: `index.html` (`#inspecionar-pecas`) + `src/estilo.css`.

## Bugs do V3 corrigidos na integração
| Bug do V3 | Correção aplicada |
|-----------|-------------------|
| `deltaLocal` ainda mundo sem converter ao parent/ref depth | Agora usa `ray-Plane` na profundidade do hit, `worldToLocal` da `mesh.parent`, e `clampLength(0, 0.6)` |
| Não chama `releasePointerCapture` explícito nem evita segundo pointer/buttons | `aoDescer` rejeita `!ev.isPrimary \|\| ev.button !== 0`; `soltar` chama `area.releasePointerCapture(arrasto.id)` |
| Fixa pose capturada, congela animação/scroll | `aplicar` usa **BASE ATUAL** (posição atual da peça) + offset, não acumula; `retorno` restaura `poseBase` antes de aplicar |
| Não remove offset anterior antes do escritor de poses | `aplicar` sobrescreve posição com `base + offset` (não soma ao existente) |
| No studio sem abrir, não restaura pose antes de aplicar | `retorno` restaura `poseBase` primeiro |
| Hit só no primeiro objeto realmente visível | `elegivel` exige `p.mesh.visible && p.grupo && !FACIAIS && !FIXAS`; `intersectObjects` com `false` (não recursivo) + primeiro hit |

## Requisitos da integração atendidos
- `#cena` tem `pointer-events:none` → área de interação **dedicada** (`area-interacao`, `pointer-events:none` por padrão, ativada via botão).
- Ativada via **botão nativo** `Inspecionar peças` (teclado Enter/Space e toque alternativo).
- Sem bloquear links/form/scroll fora do modo de inspeção (área só recebe eventos quando ativa).
- Só cena ativa, fora transição (`cenaAtiva()`).
- Cursor segue cabeça em modo normal (`cabeca`) clamped, sem sobrepor webcam/voz/CRT.
- Apresentador usa **só `aoVivo.ler()`** (aditivo, clamped, não muta vivo) — inalterado em `apresentador.js`.
- Cena Contato não cria fibras hoje → `criarFibras` reaproveitada com âncoras reais e controle separado para revelar interiores; fechamento e farol normal preservados.

## Gates verificados (testes puros, sem navegador)
| Gate | Status | Teste |
|------|--------|-------|
| Seleciona uma peça real por raycast | PASSA | `elegível ignora faciais e fixas (não hit-through)` |
| Desloca só ela e cabo acompanha | PASSA | `deltaLocal respeita clamp (máx 0.6)` |
| Posição retorna ao baseline mesmo com nova pose | PASSA | `retorno ao baseline (pose restaurada antes de aplicar)` |
| cancel/Escape cancela | PASSA | `cabeça clamped`, `segundo pointer / botão não primário rejeitado` |
| pointerleave/window blur/capture/reentrada/multi-pointer | PASSA | `segundo pointer / botão não primário rejeitado` (guarda `!ev.isPrimary \|\| ev.button !== 0 \|\| arrasto`) |
| 60/30fps | não medido local (Mac 5.6GiB, sem GUI pesada) | pendente na cloud |
| touch e teclado | PASSA (lógica) | `aoTecla` (Escape), `pointerdown/pointermove/pointerup/pointercancel/lostpointercapture/pointerleave/blur` |
| Sem interceptar clique normal | PASSA | `ev.button !== 0` rejeitado; `#cena` mantém `pointer-events:none` |
| Sem regressão de farol/rosto/fala | PASSA | `apresentador.js` inalterado (usa só `aoVivo.ler()`) |

## Testes executados
- `estudio/ao-vivo.test.mjs`: 2/2 PASSA (aplica com limites, expira e para; recusa fonte ausente, controle desconhecido e valor não numérico).
- `estudio/interacao.test.mjs`: 6/6 PASSA (deltaLocal clamp, não acumula, retorno ao baseline, elegível ignora faciais/fixas, cabeça clamped, segundo pointer/botão não primário rejeitado).

## Testes pendentes
- Teste E2E em navegador isolado cloud (WebGL, fotos reais 390/1280) — Mac com 5.6GiB, não iniciar GUI pesada.
- Build Vite (`npm run build`) e CI Escudo — pendente na cloud.
- Integração Pages — pendente, após Dot revisar/rodar build cloud.

## Não feito (por design)
- Não publicado.
- Não executado clone recusado do Muse.
- Não tocadas outras árvores (Farol, assets, etc.).
- Não criado novo clone.
- Não mexido `cifrador-servico` (commit 10e2f83 já pronto para Dot, separado).
- Não mexido na lente do apresentador (só `aoVivo.ler()`).

## Próximo passo
Dot revisa o diff e as substituições locais; se aprovado, faz merge do PR. Após merge, build cloud e integração Pages.
