# Estado e plano — CAO de corpo inteiro

Atualizado em 24/12/2026 após inventário do worktree. Este é o documento canônico de estado; evidências detalhadas permanecem nos documentos e artefatos apontados abaixo.

## Estado Git e inventário de review

- Branch `cao-corpo-inteiro` em `a8f69a3` (`origin/cao-corpo-inteiro` no mesmo commit). Nenhum diff rastreado ou mudança staged.
- Única diferença local: `?? arte/cao-corpo/cao-corpo-roupao-v4.blend1`, 19 MB, modificado em 18/12/2026. É um backup Blender anterior ao `.blend` v4 atual. Mantido intacto; não abrir/salvar por cima, adicionar ao Git, mover ou apagar sem decisão do Hako. SHA-256 observado: `0b60f417a522d8cc3ff02d99fccb95ddc3b58f277d25e4d5be76d0f2bacd0c1d`.
- Último commit é o v4 do roupão, de 20/12/2026. `arte/cao-corpo/cao-corpo-roupao-v4.blend`, `...v4.glb`, `scripts/fbx-roupao-v4.py` e as quatro provas de pose estão versionados. Não há aprovação/reprovação registrada para a revisão estética do v4; requer review do Hako. Provas: `estudio/provas/corpo-roupao-v4-descanso.png`, `...-abertos.png`, `...-aceno.png`, `...-apontando.png`.
- O smoke seguro foi executado em 24/12 via terminal gerenciado do Paseo com saída isolada em `/private/tmp`; não tocou nos artefatos rastreados nem no `.blend1`. Não houve commit, push, merge, deploy, remoção ou movimentação de artefatos.

## Itens que aguardam review ou decisão

1. **Roupão v4 — review visual do Hako.** O commit `a8f69a3` atualizou material de veludo, relevo/dobras e amostragem, além de regenerar o `.blend`, GLB e quatro PNGs. Quadro de revisão abaixo. A direção escrita está em `direcao/roupao-criadora.md`; padrões e medidas em `direcao/padroes-roupao.md`. A aprovação estética e os ajustes, se houver, dependem do olho do Hako.
2. **Validação no Goo 4.1 — smoke mínimo passou; corpo continua sem validação Goo.** Em 24/12, o smoke mínimo publicou `GOO_SMOKE_OK`, reportou Blender 4.1.0 Goo Engine, EEVEE e 1 objeto, e salvou um `.blend` e JSON temporários. A execução ocorreu no terminal gerenciado pelo Paseo, com o mesmo binário/comando-base, mas não na sessão GUI do Terminal.app usada pelo Hako; portanto não discrimina de forma conclusiva a diferença de contexto anterior. O log também repete erros de add-ons FBX/glTF (`poll_file_object_drop`), separados do smoke mínimo. Evidências temporárias: `/private/tmp/cao-goo-smoke-safe.log`, `.json` e `.blend`. O smoke não importou o CAO, e não houve render no Goo. Não repetir smoke/import/render sem nova autorização explícita.
3. **Rascunho ao mantenedor — decisão do Hako.** `direcao/relato-mantenedor-goo.md` existe como rascunho. Enviar mensagem externa requer autorização; nenhuma mensagem foi enviada nesta consolidação.
4. **Movimento/rig e fidelidade visual final — aguardam portões anteriores.** A auditoria `direcao/auditoria-corpo-inteiro.md` registra o robe como estudo, e a aparência pictórica do corpo inteiro como não alcançada. A validação estática no próprio Goo segue pendente; movimento só avança após revisão estática aprovada.

## Quadro de revisão do roupão v4

| Item | Verificado no arquivo/prova | Depende de review humano |
|---|---|---|
| GLB `arte/cao-corpo/cao-corpo-roupao-v4.glb` | Cabeçalho glTF 2; bytes declarados coincidem com o arquivo; 4 malhas, 25 nós, 1 skin, 4 materiais, 1 cena, 0 animações. | Se forma, pesos, materiais e roupa correspondem à intenção; se abre e se comporta bem no app-alvo. Metadados não são teste de importação nem prova de qualidade visual. |
| Repouso `estudio/provas/corpo-roupao-v4-descanso.png` | PNG 800×1000; corpo inteiro aparece no quadro. | Aparência do veludo, dobras, sombras fortes no robe, gola, faixa e possíveis saliências/interseções. |
| Braços abertos `estudio/provas/corpo-roupao-v4-abertos.png` | PNG 800×1000; braços estendidos e punhos aparecem. | Continuidade de manga no ombro/punho, leitura do tecido e se as dobras e volumes parecem intencionais. |
| Aceno `estudio/provas/corpo-roupao-v4-aceno.png` | PNG 800×1000; braço levantado e corpo inteiro aparecem. | Deformação da manga e leitura das dobras com o braço dobrado; enquadramento e acabamento. |
| Apontando `estudio/provas/corpo-roupao-v4-apontando.png` | PNG 800×1000; pose inclinada e braço apontado aparecem. | Deformação/interseção da roupa e se o volume lateral e as sombras atendem à direção. |

As quatro imagens foram abertas e examinadas nesta revisão. Leitura visual do agente: veludo vinho e relevo de dobras são visíveis; há áreas muito escuras/contrastadas no torso e na cintura que merecem decisão do Hako. Isto não é aprovação da arte. Não foram medidos interseções, pesos, costuras nem deformações nesta rodada.

## Fatos conferidos

- O v4 está no HEAD `a8f69a3`; o backup `.blend1` está fora do Git e preservado. Tamanho/data/hash foram conferidos antes da execução e o arquivo não foi tocado.
- O histórico do estado Goo inclui: vanilla Blender 4.1.1 funcionando no mesmo host; smoke Goo sob lldb concluído sem crash; e smoke do Hako no Terminal concluído sem crash. As duas falhas 139 anteriores ocorreram no contexto de agente. Portanto, o crash não é reproduzido de forma consistente e a hipótese de causa continua aberta.
- O smoke de 24/12 usou saídas separadas em `/private/tmp`; o relatório inclui `version: 4.1.0 Goo Engine`, `engine_saved: BLENDER_EEVEE`, `object_count: 1`, `model_imported: false`. A saída de consola contém `GOO_SMOKE_OK`. O código de saída do processo não foi capturado; não afirmar `exit=0` nesta rodada.
- A estrutura GLB e as dimensões PNG acima foram inspecionadas por leitura de cabeçalho/metadados. Isso não substitui abrir o GLB no Blender/Goo nem revisar arte-final.

## Próximo passo

Hako revisa o quadro v4 e decide se aprova a direção ou solicita ajustes. Em separado, decide se quer enviar o rascunho ao mantenedor. Até lá, manter o `.blend1` intacto e não importar o GLB nem iniciar trabalho dependente dos portões.

## Referências canônicas e provas

- Auditoria integrada: `direcao/auditoria-corpo-inteiro.md`.
- Crash, histórico de execuções e limites de inferência: `direcao/revisao-goo-crash-139.md`.
- Rascunho externo ainda não enviado: `direcao/relato-mantenedor-goo.md`.
- Direção e referências de vestuário: `direcao/roupao-criadora.md` e `direcao/padroes-roupao.md`.
- Fonte do v4: `scripts/fbx-roupao-v4.py`; cena/GLB e provas listados acima.
