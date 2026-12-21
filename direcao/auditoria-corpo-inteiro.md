# Auditoria do CAO de corpo inteiro

Data: 15/12/2026. Inspeção do material integrado de `icone-cao`; arquivos do worktree antigo não foram alterados.

## Quadro visual

Direção a preservar: aço azul-petróleo, cobre gasto com rebites, lente O âmbar e pinceladas visíveis. A imagem `conceito-pintado.png` é paintover; ela não comprova geometria ou materiais do arquivo Blender. `cao-estilo-pintado.png` é uma renderização NPR separada, azul e chapada, também sem as pinceladas e o desgaste da referência. O corpo inteiro precisa passar por uma comparação estática própria antes de receber movimento.

## Estado medido

- `arte/cao-corpo/cao-corpo-preparado-rig.blend`: Blender 5.3.1 leu o arquivo após o suporte ao contêiner Zstandard. A malha principal tem 94.651 vértices e 189.112 faces; há duas malhas auxiliares com 438 e 333 vértices. O rig da malha principal tem 20 grupos de vértices. As quatro imagens PBR 4096×4096 estão empacotadas no `.blend`.
- `arte/cao-corpo/cao-corpo-rig.glb`: três malhas (197.187, 767 e 591 vértices), uma skin e 25 nós. Não contém atributos de cor de vértice.
- `arte/cao-corpo/cao-corpo-vestido.glb`: sete uniformes. Astronauta, bombeiro, chef, mecânico, médico e policial têm as mesmas posições, juntas e pesos (100.823 vértices; hashes iguais). A variação de cor não altera sua forma. Criadora tem 99.443 vértices após o alisamento, mas ainda deriva do recorte da mesma malha de armadura.
- Provas estáticas integradas em `estudio/provas/corpo-descanso-criadora.png` e `estudio/provas/corpo-apontando-criadora.png`: aparecem pontas e ferragens atravessando a roupa, bordas abertas na região dos ombros e rasgos/saliências na pose apontando. Os detalhes dourados são cor em vértices, não debrum contínuo modelado.
- Reexecução de `node estudio/sonda-esticados.mjs --pose=apontando`: 269 vértices tiveram aumento de aresta acima de 2 cm; o pior caso foi 9,1 cm na junção ombro/braço. Isso mede deformação da malha e não mede triângulos de interseção entre roupa e corpo.

## Causa do render lavado

- A cena-base já tinha a câmera ativa `camara`, uma Sun `luz` a 4 W, `AgX` com exposição 0 e mundo em força 0,05. O sinal legado `use_nodes` estava ativo, mas não havia grupo de nós compositor (`compositing_node_group=None`); não havia grade de cor no compositor.
- O material `Material` da malha mantém o mapa PBR sRGB no `Base Color`, mapa normal não-colorido, além dos mapas de roughness e metallic. As imagens estão empacotadas. O mapa de cor tem média RGB 57,7/42,5/35,2 em 8 bits, após redução para 512×512: a textura base já é escura.
- O primeiro script deixou a Sun ativa e acrescentou três áreas a 380/460/520 W; também adicionou outra câmera e elevou a força do mundo a 0,35. O par `estudio/provas/luz-herdada-desligada.png` / `estudio/provas/luz-herdada-ativa.png` mantém essas áreas e alterna só a Sun: quase não há diferença. A Sun herdada não é a causa.
- A hipótese confirmada é o excesso de energia das três áreas, somado à força de mundo elevada. A comparação de 100% para 10% (380/460/520 W → 38/46/52 W) escurece o corpo, restaura a leitura de aço/cobre e mantém a lente O âmbar. Retornar o mundo a 0,05 recupera mais contraste. `AgX` e exposição 0 foram mantidos, então a transformação de cor não explica sozinha o lavado.
- `scripts/fbx-roupao-estatico.py` agora esconde a Sun herdada apenas na cópia de estudo, reutiliza a câmera existente e mantém o material PBR do corpo. A cópia salva usa três áreas a 38/46/52 W, mundo a 0,05 e `AgX`/exposure 0. O arquivo-base permanece sem alteração.
- `estudio/provas/comparacao-corpo-roupao-luzes.png` compara o CAO escuro em repouso, o piloto com luz a 100%, o piloto corrigido a 10% e o conceito pintado. O conceito mostra só a cabeça; não é alvo de corpo inteiro.

## Veredito

**Rig: AJUSTAR.** A máscara topológica de `scripts/fbx-conserta-rig.py` removeu o esticamento de 25,4 cm documentado na versão anterior, mas a pose apontando ainda chega a 9,1 cm e mostra falha localizada no ombro.

**Uniformes: REFAZER.** A segmentação atual em `scripts/fbx-uniforme.py` recorta e infla a armadura por altura; não cria peças externas de tecido. Seis uniformes compartilham a mesma superfície. O roupão alisado reduz algumas saliências, mas mantém a dependência da topologia e dos recortes do corpo.

## Limites desta auditoria

- O GLB prova a forma e os pesos exportados; sozinho não prova interseções nem a aparência em todas as poses.
- As provas PNG mostram o enquadramento publicado pelo estúdio; não substituem inspeção de close-up ou medição de interseção.
- A render NPR estudada é uma cabeça, não o corpo vestido. Não foi assumido que o `.blend` contenha o acabamento do paintover.
- O `.blend` está no formato Blender 5.x e não abre no Blender Goo 4.1. A leitura foi feita no Blender 5.3.1; não foi validado no Goo 4.1.

## Piloto estático e pendências

`scripts/fbx-roupao-estatico.py` cria o tecido como geometria própria, com frisos contínuos separados; o material do corpo, suas placas, cobre e lente permanecem editáveis no `.blend`. A imagem final é `estudio/provas/corpo-roupao-estatico.png` e a cena é `arte/cao-corpo/cao-corpo-roupao-estatico.blend`.

**Status: piloto de vestuário, estático e não rigado; não aprovado como arte final.** A geometria do robe não tem armature modifier nem pesos, portanto não deve ser usada nas poses do estúdio. O material de veludo e sua paleta ainda são estudo; o resultado não reproduz o acabamento Arcane/pictórico da referência. Não existe imagem-alvo de corpo inteiro aprovada nesta etapa, e `conceito-pintado.png` é paintover apenas da cabeça.

O piloto `cao-corpo-roupao-estatico.blend` e seu PNG foram gerados no Blender 5.3.1. O Blender Goo 4.1 rejeita esse `.blend`; esse PNG comprova apenas a renderização no Blender 5.3.1, não uma cena editável/validada no Goo.

A tentativa seguinte está preparada em `scripts/goo-corpo-pintado.py`: importar `cao-corpo-rig.glb`, preservar malhas/armature e reconstruir nós editáveis de bandas, pincel e micro-relevo. A importação foi tentada no console do Goo 4.1, mas não produziu arquivo nem imagem. A tentativa em `--background --python` encerrou com código 139 antes de gerar prova; não há evidência para atribuir o encerramento ao GLB ou aos nós. Portanto, ainda não há renderização estática validada no Goo. A limitação atual é operacional: conseguir executar a importação no Goo 4.1 nesta máquina.

O smoke sem GLB foi repetido uma vez com `TMPDIR` apontando para `.tmp-goo-smoke` dentro do workspace. O processo saiu com 139. `direcao/goo-smoke-tmpdir.log` registra Blender 4.1.0 Goo Engine; o dump `direcao/goo-smoke-tmpdir-crash.txt` localiza o encerramento em `MTLBackend::metal_is_supported()` durante `WM_init`, antes do script Python. O tempdir interno permitiu salvar o crash report, mas não corrigiu o 139. Não houve `.blend` nem JSON; o script não conseguiu ler a engine por `bpy`. A pasta temporária criada para essa execução foi removida. **Registro de segurança:** durante a limpeza anterior, removi `arte/cao-corpo/cao-corpo-roupao-estatico.blend1`; o backup não foi recriado e não será reconstruído com dados inventados. **O ponto do crash está localizado no backtrace, mas a causa-raiz permanece indeterminada.** Nenhuma importação GLB foi tentada depois da falha. Detalhes e revisão do script em `direcao/revisao-goo-crash-139.md`.

**Evidência do host (verificada em 2026-06):** MacBook Air M1 (MacBookAir10,1), 8 GB, macOS 27.3 (build 26C5056a); `system_profiler SPDisplaysDataType` reporta `Metal Support: Metal 4`. Ou seja, o host declara suporte a Metal; o crash ocorre dentro do próprio código de detecção Metal do Goo (`MTLBackend::metal_is_supported`), não por Metal ausente. Fato adicional: a lista de backends é compilada no binário (`--gpu-backend metal` é a única opção), o macOS já traz OpenGL embutido (deprecado desde o macOS 10.14) e o Blender não publica backend Vulkan para macOS — não há pacote de backend a instalar. **Hipótese (não verificada):** o código Metal da era Blender 4.1 (out/2024) pode ser incompatível com o stack Metal do macOS 27.x ou com este ambiente. Testes discriminantes sugeridos, não executados: rodar o mesmo binário Goo em outro macOS mais antigo, e/ou testar Blender 4.1 vanilla neste host para separar problema do Goo vs. da combinação Blender 4.1/macOS novo.

A ajuda do executável Goo 4.1.0 confirma `--gpu-backend` com a única opção `metal`. Embora o manual genérico de linha de comando do Blender 4.1 liste também OpenGL e Vulkan experimental, as notas oficiais de compatibilidade dizem que no macOS só Metal é suportado. Não existe, portanto, alternativa de backend suportada para este Goo/macOS que evite a chamada `MTLBackend::metal_is_supported`; não foi feito outro smoke. O dump localiza o ponto de falha, mas não explica o gatilho. A continuação é verificar o host contra os requisitos Metal 4.1 e usar um build/host compatível; se o crash persistir, encaminhar o dump ao mantenedor. Nenhuma alteração foi feita no app instalado.

**T2 executado (15/12, autorizado): o vanilla Blender 4.1.1 oficial NÃO falha neste host.** Instalado em `~/Applications/Blender-4.1-LTS.app` a partir do DMG oficial de download.blender.org (Goo e Blender 5.3.1 intactos), o mesmo smoke com `TMPDIR` no workspace saiu com `exit=0` e criou `arte/cao-corpo/goo-smoke.blend` (824 KB) e `direcao/goo-smoke.json` (version `4.1.1`, engine `BLENDER_EEVEE`). Fato: H1 (incompatibilidade da era 4.1 com macOS 27.x) está falsificada para o build oficial; o problema desloca para o build/packaging do Goo (H2). Fato novo: as assinaturas diferem — Goo está `adhoc, linker-signed` com `Info.plist=not bound`; o vanilla tem bundle assinado com hardened runtime e timestamp. Causalidade assinatura→crash permanece hipótese não verificada. O log do sistema mostra um processo Blender às 12:12:55 atingindo mensagem do Metal compiler, mas o binário não foi identificado; observação ambígua, sem valor probatório. Opções seguintes: (a) reportar dump + hash `8457395892be` ao mantenedor do Goo; (b) usar o vanilla 4.1.1 como ambiente 4.1 intermediário para importar o GLB e produzir render estático, com rótulo explícito de que NÃO é validação no Goo; (c) T1 (Goo no Terminal do usuário) ficou opcional.

**Meta aberta:** importar `arte/cao-corpo/cao-corpo-rig.glb` (ou outro formato confirmado como suportado) no Goo 4.1, manter as malhas e o rig, reconstruir materiais/nós pictóricos editáveis e validar uma renderização estática do CAO inteiro no próprio Goo. A fidelidade Arcane/pictórica não foi alcançada; o robe continua estudo de vestuário, estático e não rigado, e `conceito-pintado.png` é paintover apenas da cabeça. Movimento continua bloqueado até a revisão estática passar.

## Render estático no Blender 4.1.1 oficial — 15/12 (NÃO é validação Goo)

- `scripts/goo-corpo-pintado.py` ganhou `CAO_SAIDA_SUFIXO`; com `-vanilla41` gera `arte/cao-corpo/cao-corpo-goo-estatico-vanilla41.blend`, `estudio/provas/cao-corpo-goo-estatico-vanilla41.png` e `direcao/cao-corpo-goo-estatico-vanilla41.json`. Sem a variável, os nomes do Goo ficam iguais.
- Defeito achado e corrigido: o importador glTF cria a forma de osso `Icosphere` (raio 1, coleção `glTF_not_exported`), que entrava na caixa de enquadramento (altura 2 m contra 0,92 m do corpo). O corpo saía pequeno no alto do quadro. Agora ela fica fora do render e da caixa.
- Execução: Blender 4.1.1, exit 0, EEVEE. Malhas e ossos conferidos contra o GLB no Blender 5.3.1: `material` 197187 v / 189112 f, `material.001` 767/872, `material.002` 591/657, `cao-rig` 20 ossos.
- PNG revisado: corpo inteiro centralizado, cabeça e pés no quadro.
- Limite: sem `hako_npr` nem light groups do Goo; a fidelidade NPR segue sem validação.
