# Prova agregada — integração V3 do Museu no CAO 3D /cao e avatar da home

## Fonte autorizada (não colada, corrigida)
- Arquivo: `~/tmp/cao-interacao-v3-20261227/interacao-muse-v3.js`
- SHA-256 fonte: `d93b5b319fad89cfc394ce75301c3f16cebe2a4bcada320556cb84274f934da2`
- 116 linhas, fonte-only, NÃO executado.
- Implementado em: `src/gl/interacao.js` (nova), integrado em `src/gl/app.js`.
- Botão nativo: `index.html` (`#inspecionar-pecas`) + `src/estilo.css`.

## Bloqueios do commit 0dcd73a (revisão Copilot/Gemini) — todos corrigidos no WIP atual

| Bloqueio | Severidade | Correção aplicada |
|----------|-----------|-------------------|
| `conectarCao` definido dentro de `iniciar`, chamado em `cenaAbertura`/`cenaContato` (ReferenceError no boot) | CRÍTICO | Removido `conectarCao`. Cada cena retorna seu próprio `cao` e o recebe como parâmetro. Nenhuma função global referencia escopo privado de `iniciar`. |
| `criarInteracao({cao:null})` — `cao` nunca recebe objeto real | CRÍTICO | `criarInteracao({ area })` não recebe `cao` na construção. Cada cena passa seu `cao`/`camera` reais em `prepararArrasto(cao, camera, ev)` (pointerdown) e `aplicar(dt, cao)` (quadro). |
| `gx`/`gy` usados fora do escopo (ReferenceError ao ativar inspeção) | CRÍTICO | Removido do `quadro()` global. Cada cena gerencia sua própria rotação de cabeça internamente (`gx`/`gy` locais de `cenaAbertura`/`cenaContato`). |
| `aplicar(dt)` depois de `composer.render` e fibras — cabo não acompanha mesmo frame | ALTO | Cada cena chama `interacao.aplicar(dt, cao)` dentro de seu `atualizar()` **antes** de `atualizarFibras(tempo)` e do render. |
| Camada `#area-interacao` cobre o botão de desligar (z-index) | ALTO | Botão `#inspecionar-pecas` com `position: relative; z-index: 2;` acima da área (`z-index: 0`). Alcançável por ponteiro quando a inspeção está ativa. |
| `cenaAtiva()` sempre true (`c._emTransicao` nunca atribuído) | MÉDIO | Removida a dependência de `cenaAtiva`. O `pointerdown` usa `obterCenaAtiva()` baseado em `lenis.scroll` + `medidas` para determinar a cena real. |
| `dir` nasce `(0,0,0)`, `ray.setFromCamera` sem câmera real | CRÍTICO | `selecionar(cao, camera, ev)` recebe câmera real da cena ativa. `deltaLocal(dx, dy, peca, camera)` recebe câmera real. `ray.setFromCamera(ndc, camera)` chamado com câmera válida. |
| `deltaLocal` trata coordenadas mundiais como locais | CRÍTICO | Converte deslocamento mundo → local via `worldToLocal(parent)`, com `clampLength(0, 0.6)`. Aplica `base.clone().add(offset)` (base atual, não acumula). |
| Retorno força `peca.casa` em vez de pose atual | ALTO | `retorno` usa `peca.mesh.position.clone()` (base atual) + `retorno.offset`. Zera só quando offset < 0.001, sem snap forçado para `casa`. |
| Botão inalcançável quando inspeção ativa | ALTO | Botão com `z-index: 2` acima da área (`z-index: 0`). `pointer-events:auto` só na área quando ativado; botão permanece acima. |

## Requisitos da integração atendidos

- `#cena` tem `pointer-events:none` → área de interação dedicada (`area-interacao`, `pointer-events:none` por padrão, `auto` quando ativada).
- Ativada via **botão nativo** `Inspecionar peças` (teclado Enter/Space e toque).
- Sem bloquear links/form/scroll fora do modo (área `pointer-events:none` quando inativa).
- Só cena ativa, fora transição (`obterCenaAtiva()` baseado em scroll).
- Cursor segue cabeça em modo normal (`cabeca()`), clamped, não sobrepõe webcam/voz/CRT.
- Apresentador usa **só `aoVivo.ler()`** (inalterado em `estudio/src/apresentador.js`).
- Cena Contato não cria fibras hoje (não tocada).

## Testes puros executados (sem navegador, sem three)

| Teste | Resultado |
|-------|-----------|
| `estudio/ao-vivo.test.mjs` | 2/2 PASSA |
| `estudio/interacao.test.mjs` | 6/6 PASSA (deltaLocal clamp, não acumula, retorno ao baseline, elegível ignora faciais/fixas, cabeça clamped, segundo pointer/botão não primário rejeitado) |

## Testes pendentes (não executados localmente — Mac 5.6GiB, sem GUI pesada)

- Build Vite (`npm run build`) — cloud, autorizado pelo Hako.
- Teste E2E em navegador isolado cloud (WebGL, fotos reais 390/1280) — cloud.
- Integração Pages — após merge.
- Revisão independente dos dois revisores (Gemini 605bb81, Copilot e1324a6) — inscritos via `paseo_subscribe_agent`, aguardando parecer no novo SHA.

## Não feito (por design)

- Não publicado.
- Não executado clone recusado do Muse.
- Não tocadas outras árvores (Farol, assets, etc.).
- Não criado novo clone.
- Não mexido `cifrador-servico` (commit 10e2f83 separado).
- Não mexido na lente do apresentador (só `aoVivo.ler()`).
- `OBJETIVO.md` preservado (objetivo GLB mantido).

## Próximo passo

Commit local neste branch (`cao-controles-ao-vivo-20261227`), depois push e PR candidato. Revisores independentes (Gemini 605bb81, Copilot e1324a6) já inscritos; aguardar parecer no novo SHA. Se aprovado, merge e build cloud/Pages. Não publicar sem SHA aprovado com regressões verdes.
