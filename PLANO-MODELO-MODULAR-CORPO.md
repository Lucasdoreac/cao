# Plano para o modelo articulado completo do CAO

## Decisão recomendada

Sim, vale reconstruir o corpo em segmentos articulados, porque o corpo atual veio como uma superfície integrada do Hunyuan e as peças rígidas do CAO precisam acompanhar juntas sem amassar. A prova feita até aqui apenas repartiu faces pelos pesos existentes: ela preserva a malha e não equivale a reconstrução. Recomendo um modelo completo montado por volumes de membro e placas, com pivôs explícitos. Não é preciso transformar cada detalhe em objeto: rebites, costuras e enfeites devem ficar presos ao segmento que os carrega. A cabeça já tem peças individuais e não precisa ser refeita nessa etapa.

## Evidência atual

- `arte/cao-corpo/cao-corpo-preparado-rig.blend` contém a malha principal `material` com 94.137 vértices e 188.674 faces, mais `material.001` com 438 vértices/872 faces e `material.002` com 333/657. A malha principal é uma superfície integrada gerada a partir do corpo do Hunyuan; ela não contém separação de objetos para ombro, braço, antebraço, mão, coxa, canela e pé.
- As 18 geometrias faciais derivadas da prancha (`martelo`, `foice`, `nariz`, 13 partes da moldura) já podem ser geradas por `scripts/fbx-pecas-prancha.mjs` e seguem o osso `head`.
- O rig manual do CAO em `scripts/rig-juntas.py` fixa peças rígidas em um osso e cobre cortes com rótulas. Essa regra combina com as chapas mecânicas do personagem.
- No auto-rig genérico, a sonda de arestas pode passar mesmo quando uma pose renderizada mostra partes soltas. A aprovação visual deve ser critério independente.

## Grupos de construção

| Grupo | Partes de malha | Osso/pivô principal | Regra de montagem |
|---|---|---|---|
| Cabeça | casco, placa facial, chapéu, face oficial, laterais | `head` | Conteúdo facial e chapéu acompanham a cabeça; respeitar a oclusão do farol. |
| Pescoço | cilindro/anel e cobertura | `neck` | Encaixe telescópico sobre o peito, com curso visível no giro. |
| Tronco | peito, costelas/circuitos e abdômen | `chest` / `spine` | Separar a couraça na cintura; sobreposição cobre a abertura ao inclinar. |
| Pelve | aro da cintura e base | `pelvis` | Recebe as coxas; folga oculta pelo aro. |
| Braço | ombreira, braço, antebraço, mão | `shoulder`, `upper_arm`, `forearm`, `hand` | Separar em ombro, cotovelo e punho; cada rótula cobre a junta em todo o arco. |
| Perna | coxa, joelheira, canela, pé | `thigh`, `shin`, `foot` | Separar em quadril, joelho e tornozelo; o pé mantém sola no chão em repouso. |
| Roupas | roupão e vestido como camadas próprias | mesmos pivôs do corpo | Modelar painel por painel ao redor das juntas; testar interseção e silhueta. |

## Sequência de produção

1. **Inventário e medidas.** Preservar `cao-corpo-preparado-rig.blend`; medir e nomear as superfícies que pertencem a cada grupo. Usar as vistas ortográficas existentes e registrar centros de junta.
2. **Protótipo de silhueta.** Construir os segmentos em baixa resolução com pivôs coincidentes com `scripts/rig-juntas.py`. Não acrescentar ornamento enquanto ombro, cotovelo, punho, joelho e tornozelo abrirem lacunas.
3. **Cobertura de juntas.** Definir sobreposição interna e rótula externa. A rótula deve cobrir o intervalo no arco completo, sem parecer uma esfera solta nem atravessar as chapas.
4. **Detalhes e materiais.** Transferir rebites, costuras e textura para os segmentos correspondentes. Face, ferramentas e moldura reutilizam os polígonos oficiais, com UV local por peça.
5. **Roupas.** Dividir roupão e vestido em painéis que sigam os mesmos pivôs. Manter uma camada de corpo funcional por baixo das peças.
6. **Prova de rig.** Abrir o GLB no estúdio Three.js e testar repouso, aceno, braços abertos, cotovelos dobrados, agachamento, giro de cabeça, extremos e ângulos intermediários. Renderizar frente, três quartos e perfil. Sonda numérica e inspeção visual precisam passar separadamente.

## Primeira entrega recomendada

Fazer primeiro um protótipo de baixa resolução só do braço e ombro, que já expõem a lasca na pose de aceno. Modelar casco do ombro, braço superior e antebraço como volumes separados, com encaixe sobreposto no cotovelo e no ombro; prender cada um rigidamente ao osso correspondente. Comparar repouso e aceno com o modelo atual. Se não houver abertura nem peça flutuante no estúdio, seguir para mão, depois pernas, tronco/pelve e roupas. Assim a técnica é validada numa junta difícil antes de reconstruir o personagem todo.

## Critérios para considerar uma parte pronta

- A peça corresponde à silhueta e aos materiais do CAO aprovado.
- A origem/pivô coincide com a junta registrada.
- Nenhuma abertura ou peça flutuante aparece nas poses e ângulos de teste.
- Não há deformação de chapa; cada peça rígida usa um peso integral no osso esperado.
- A peça não interfere na boca, no farol ou em outra peça ao girar.
- A mesma versão abre pelo caminho local usado no estúdio do CAO.

## Escopo e limites

Este documento define a arquitetura e a sequência; não declara que o corpo, o roupão ou o vestido já foram reconstruídos. O arquivo Hunyuan original fica preservado como referência de volume e textura. A reconstrução deve seguir os segmentos do rig e a direção visual já aprovada para o rosto.
