# Plano de integração V3 do Muse — CAO 3D /cao e avatar da home

## Fonte autorizada (não colar, corrigir)
- Arquivo: `~/tmp/cao-interacao-v3-20261227/interacao-muse-v3.js`
- SHA-256: `d93b5b319fad89cfc394ce75301c3f16cebe2a4bcada320556cb84274f934da2`
- 116 linhas, fonte-only, NÃO executado.
- Implementado em: `src/gl/interacao.js` (nova), integrado em `src/gl/app.js`.

## Bugs do V3 corrigidos na integração
1. `deltaLocal` ainda mundo sem converter ao parent/ref depth → agora usa `ray-Plane` na profundidade do hit, `worldToLocal` da `mesh.parent`, e `clampLength(0, 0.6)`.
2. Não chama `releasePointerCapture` explícito nem evita segundo pointer/buttons → `aoDescer` rejeita `!ev.isPrimary || ev.button !== 0`; `soltar` chama `area.releasePointerCapture(arrasto.id)`.
3. Fixa pose capturada, congela animação/scroll → `aplicar` usa **BASE ATUAL** (posição atual da peça) + offset, não acumula; `retorno` restaura `poseBase` antes de aplicar.
4. Não remove offset anterior antes do escritor de poses → `aplicar` sobrescreve posição com `base + offset` (não soma ao existente).
5. No studio sem abrir, não restaura pose antes de aplicar → `retorno` restaura `poseBase` primeiro.
6. Hit só no primeiro objeto realmente visível → `elegivel` exige `p.mesh.visible && p.grupo && !FACIAIS && !FIXAS`; `intersectObjects` com `false` (não recursivo) + primeiro hit.

## Novos requisitos da integração
- `#cena` tem `pointer-events:none` → área de interação **dedicada** não é o canvas.
- Ativada via **botão nativo** `Inspecionar peças` (teclado/toque alternativo).
- Sem bloquear links/form/scroll fora do modo de inspeção.
- Só cena ativa, fora transição (`cenaAtiva()`).
- Cursor segue cabeça em modo normal (`cabeca`) sem sobrepor webcam/voz/CRT.
- Apresentador usa **só `aoVivo.ler()`** (aditivo, clamped, não muta vivo) — já existe em `apresentador.js`, não tocar.
- Cena Contato não cria fibras hoje → reaproveitar `criarFibras` com âncoras reais e controle separado para revelar interiores; preservar fechamento e farol normal.

## Gates
- Seleciona uma peça real por raycast, desloca só ela e cabo acompanha.
- Posição retorna ao baseline mesmo com nova pose.
- cancel/Escape/pointerleave/window blur/capture/reentrada/multi-pointer.
- 60/30fps, touch e teclado.
- Sem interceptar clique normal, sem regressão de farol/rosto/fala.
- Fotos reais 390/1280 e teste WebGL no navegador isolado cloud (Mac 5.6GiB, não iniciar GUI pesada).

## Trabalho
1. Criar `src/gl/interacao.js` (corrigido). ✔
2. Integrar em `src/gl/app.js`: instanciar `criarInteracao` nas cenas que suportam (abertura/projetos), conectar `aplicar(dt)` no laço de quadro (após escritor de poses, antes de `atualizarFibras`), conectar `cabeca()` ao giro da cabeça.
3. Criar botão nativo `Inspecionar peças` em `index.html` + estilo em `estilo.css`, ativar/desativar área de interação.
4. Testes puros: `estudio/ao-vivo.test.mjs` (existente) + novo teste de interação (raycast/deslocamento/retorno).
5. Commit local com provenance.
6. Avisar Dot para revisar/rodar build cloud e integração Pages.

## Não fazer
- Não publicar, não executar clone recusado de Muse, não tocar outras árvores/Farol/assets, não criar novo clone.
- Não tocar `cifrador-servico` (commit 10e2f83 já pronto para Dot, separado).
- Não mexer na lente do apresentador (só `aoVivo.ler()`).

## Notas de /cao (contexto, não esta worktree)
- CI 51372878098: Vite build OK, prova falha só OBJETIVO.md (termo "martelo" no texto público); 0ea4dc8 trocou objetivo do site pelo objetivo de GLB. Preservar objetivo GLB em direção/caderno e restaurar OBJETIVO.md de site coerente. Não afeta esta worktree.
