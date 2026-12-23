# Plano para o modelo articulado completo do CAO

## Direção consolidada por Hako — 23/12/2026

O alvo é preservar o volume tridimensional do corpo gerado e combinar esse volume com as formas, placas e sinais visuais dos drafts Marx 1. A reconstrução modular deve levar ao corpo inteiro as ideias já desenvolvidas para a cabeça: o C de cobre no olho esquerdo; o farol-tela CRT âmbar no direito, com células finas; expressões, pálpebra mecânica, boca que se abre, overlays e uso como fonte PNG transparente. O resultado precisa continuar expansível para animação corporal completa.

O volume Hunyuan é referência e base de proporção, não a definição final de cada peça. A geometria deve ser examinada por segmento e refeita onde cruza articulações; as peças de identidade seguem a prancha e ficam presas aos segmentos que as carregam. Não usar esferas ou coberturas improvisadas para esconder cortes. A boca oficial deve manter a divisão e o movimento já feitos no estúdio, sem recuperar a mandíbula/queixo antigo como substituto.

### Inventário existente a integrar

- `estudio/src/expressoes.js`: oito expressões da cabeça e três variações do bot; estados dos dois olhos, luz, abertura da pálpebra e pose da cabeça.
- `olhos-padrao/LEIA-ME.md` no caderno `rosto-cao-real`: variante 1 de células finas aprovada como padrão da tela âmbar. `OBJETIVO.md` registra a prova aprovada de `^.^`, `T.T` e `>.<` combinados com a tela, de frente e em três quartos.
- `PESQUISA-PICTOGRAMAS.md`, `METODO-REBUS.md` e `pictogramas/` no mesmo caderno: 12 pictogramas 15×15 e transições de varredura, piscada e reinício em espiral. O mapa de contextos é proposto e não está ligado a estados do Paseo; manter essa distinção até aprovação e ligação explícitas.
- `estudio/src/palpebra.js` e `estudio/src/boca.js`: pálpebra mecânica do farol e boca separada em metades móveis.
- `estudio/src/apresentador.js`, `estudio/src/roteiro.js` e `estudio/src/voz.js`: apresentação, transições, gestos, fala e barras de voz.
- `estudio/apresentador.html` aceita fundo transparente e tem rota para servir como fonte de navegador; `public/marca/expressao-*.png` e `marca/` guardam imagens estáticas derivadas.
- `estudio/corpo.html` e `estudio/src/corpo.js` já carregam o rig de corpo inteiro e presets de pose. A segmentação em `provas/modelo-modular/` separa a malha atual por osso e preserva visualmente a entrada, mas não reconstrói superfícies nem aprova juntas.

Primeiro avanço: `estudio/src/tela-crt.js` e o seletor em `estudio/corpo.html` põem um pictograma manual na tela e prendem o disco ao osso `head`; a captura de 390 px e a vista em três quartos estão em `provas/marx1-crt/`. Isto só prova a posição e a troca manual da tela. Integração ainda pendente: combinar expressões do C, boca móvel, pálpebra e farol-tela com gestos e poses; testar transparência e enquadramentos como fonte PNG; substituir progressivamente superfícies problemáticas por peças próprias sem perder volume e silhueta. Pictogramas ainda não estão ligados a estados do Paseo. Ver limites e aviso do GLTFLoader em `provas/marx1-crt/LEIA-ME.md`.

Atualização do estúdio: o visualizador agora esconde os 14 objetos `rotula-*` do GLB. A conferência no Chrome 9222 mostrou o corpo sem esferas em frente e aceno, e o enquadramento de 390 px já deixa os pés acima dos controles. Isso expõe as emendas reais, mas não reconstrói braço nem juntas; a prova continua pendente de modelagem peça por peça. Capturas atuais: `provas/marx1-crt/capturas/corpo-sem-esferas-frente-1280.png`, `corpo-sem-esferas-aceno-1280.png` e `corpo-sem-esferas-frente-390.png`.

### Desdobramento para Minecraft

O personagem do mod terá uma construção própria nos materiais e limites visuais do jogo. O plano separa explicitamente:

1. **Core de sustentação:** estrutura interna que mantém juntas, pivôs e montagem do corpo.
2. **Exterior visível:** placas e formas reconhecíveis, adaptadas aos materiais e à resolução do Minecraft.
3. **Receita de montagem:** mostrar como o exterior se prende ao core; definir ingredientes e etapas só depois de conferir o estado do mod e a edição-alvo.

Não copiar diretamente a malha Blender/Goo como se fosse um modelo Minecraft. A forma pode ser compartilhada como referência; geometria, materiais, animações e receita precisam ser adaptados à plataforma. O repositório `minecraft-addons-java-fabric` tem alterações locais em páginas e imagens, então fica preservado enquanto o escopo é levantado; ainda não confirmei nele uma implementação do CAO.

## Evidência atual

- `arte/cao-corpo/cao-corpo-preparado-rig.blend` contém a malha principal `material` com 94.137 vértices e 188.674 faces, mais `material.001` com 438 vértices/872 faces e `material.002` com 333/657. A malha principal é uma superfície integrada gerada a partir do corpo do Hunyuan; ela não contém separação de objetos para ombro, braço, antebraço, mão, coxa, canela e pé.
- As 18 geometrias faciais derivadas da prancha (`martelo`, `foice`, `nariz`, 13 partes da moldura) já podem ser geradas por `scripts/fbx-pecas-prancha.mjs` e seguem o osso `head`.
- O rig manual do CAO em `scripts/rig-juntas.py` fixa peças rígidas em um osso e adiciona esferas genéricas nas juntas. Essa cobertura não atende à direção consolidada; os encaixes devem ser modelados como partes próprias e conferidos em movimento.
- No auto-rig genérico, a sonda de arestas pode passar mesmo quando uma pose renderizada mostra partes soltas. A aprovação visual deve ser critério independente.

## Grupos de construção

| Grupo | Partes de malha | Osso/pivô principal | Regra de montagem |
|---|---|---|---|
| Cabeça | casco, placa facial, chapéu, face oficial, laterais | `head` | Conteúdo facial e chapéu acompanham a cabeça; respeitar a oclusão do farol. |
| Pescoço | cilindro/anel e cobertura | `neck` | Encaixe telescópico sobre o peito, com curso visível no giro. |
| Tronco | peito, costelas/circuitos e abdômen | `chest` / `spine` | Separar a couraça na cintura; sobreposição cobre a abertura ao inclinar. |
| Pelve | aro da cintura e base | `pelvis` | Recebe as coxas; folga oculta pelo aro. |
| Braço | ombreira, braço, antebraço, mão e chapas de identidade | `shoulder`, `upper_arm`, `forearm`, `hand` | Reconstruir encaixes no ombro, cotovelo e punho por geometria própria; nenhuma esfera improvisada cobre a emenda. |
| Perna | coxa, joelheira, canela, pé e chapas de identidade | `thigh`, `shin`, `foot` | Reconstruir quadril, joelho e tornozelo com folgas funcionais; o pé mantém sola no chão em repouso. |
| Roupas | roupão e vestido como camadas próprias | mesmos pivôs do corpo | Modelar painel por painel ao redor das juntas; testar interseção e silhueta. |

## Sequência de produção

1. **Inventário e medidas.** Preservar `cao-corpo-preparado-rig.blend`; medir e nomear as superfícies que pertencem a cada grupo. Usar as vistas ortográficas existentes e registrar centros de junta.
2. **Protótipo de silhueta.** Construir os segmentos em baixa resolução com pivôs coincidentes com `scripts/rig-juntas.py`. Não acrescentar ornamento enquanto ombro, cotovelo, punho, joelho e tornozelo abrirem lacunas.
3. **Encaixes de juntas.** Construir sobreposições como partes intencionais de cada segmento. A geometria deve manter continuidade e leitura em todo o arco, sem usar esferas para esconder cortes.
4. **Detalhes, expressões e materiais.** Transferir rebites, costuras e textura para os segmentos correspondentes. Reutilizar os polígonos oficiais da face e preservar olhos interativos, pálpebra e boca móvel na apresentação de corpo inteiro.
5. **Roupas.** Dividir roupão e vestido em painéis que sigam os mesmos pivôs. Manter volume e articulação funcionais por baixo das peças.
6. **Integração no Minecraft.** Projetar uma versão própria com core estrutural e exterior visível em materiais do jogo; conferir o mod e a edição Minecraft antes de definir receitas e animações.
7. **Prova de rig.** Abrir o GLB no estúdio e testar repouso, aceno, braços abertos, cotovelos dobrados, agachamento, giro de cabeça, expressões, fala, extremos e ângulos intermediários. Renderizar frente, três quartos e perfil. Sonda numérica e inspeção visual precisam passar separadamente.

## Próxima etapa de produção

Reconstruir primeiro braço e ombro, porque o aceno evidencia a lasca e a região da junta. Usar `provas/reconstrucao-braco/` apenas como estudo negativo: o próprio registro identifica restos da malha antiga, peças genéricas e falta de fidelidade. Não reutilizar seu GLB como resultado. A referência visual, as exclusões e a pergunta de inspeção estão em `provas/marx1-braco/OBJETIVO.md`. Voltar ao corpo de referência, mapear de qual segmento vem cada superfície e modelar as peças com a prancha e a silhueta do CAO. Só avançar para mão, pernas, tronco/pelve e roupas depois de validar o encaixe no estúdio.

Em paralelo, integrar no visualizador de corpo os controles já existentes para expressão, pálpebra, boca e voz. O seletor CRT é um primeiro ensaio de posicionamento, não substitui essa integração. Testar o uso transparente/PNGtuber depois que o enquadramento corporal e os controles estiverem unidos.

## Critérios para considerar uma parte pronta

- A peça corresponde à silhueta e aos materiais do CAO aprovado.
- A origem/pivô coincide com a junta registrada.
- Nenhuma abertura ou peça flutuante aparece nas poses e ângulos de teste.
- Não há deformação de chapa; cada peça rígida usa um peso integral no osso esperado.
- A peça não interfere na boca, no farol ou em outra peça ao girar.
- A mesma versão abre pelo caminho local usado no estúdio do CAO.

## Estado consolidado e limites

Este documento é a fonte canônica de direção e sequência do Marx1 corpo inteiro. Ele não declara que o braço, o corpo, as roupas ou o rig completo foram reconstruídos. O arquivo Hunyuan original fica preservado como referência de volume e textura. A tela CRT corporal tem prova local, mas não foi integrada às expressões do C, boca móvel, pálpebra, voz ou fonte PNGtuber. O estúdio esconde as esferas; o GLB de origem ainda as contém, e essa alteração de exibição não é a reconstrução. A reconstrução precisa seguir os segmentos do rig e a direção visual aprovada para o rosto, sem esferas de cobertura.
