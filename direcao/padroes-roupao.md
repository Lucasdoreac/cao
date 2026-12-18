# Estudo de padrões: roupão do CAO

## Normas consultadas
- ISO 8559-1:2017 (pontos e medidas do corpo para construção de roupa). Aberta só como resumo.
- ASTM D5585-21 (tabela de medidas femininas, 00 a 20). Baseline, não o corpo do CAO.
- Texto completo da ISO 8559-1 e da ASTM D5585 não foi lido (são pagos). A folga usada vem da medição do Silk Robe (seção Folga), não de norma.

## Medidas do corpo
Medido em `/tmp/medidas.py` (perímetro da casca convexa do corte horizontal, só tronco; unidades do GLB, altura do CAO = 0,916):
- Peito (z = 0,460): 0,800 m de perímetro.
- Cintura (z = 0,400): 0,630 m.
- Quadril (z = 0,330): 0,820 m.
- Ombro (z 0,50 a 0,56): largura total 0,477 m (x de -0,239 a 0,239). Inclui as peças de ombro com espinhos, então é um máximo.
- Axila (z 0,44 a 0,48): largura total 0,504 m, também com as peças do braço.
- Manga, eixo ombro a punho: 0,232 m em linha reta (ombro x 0,21, z 0,52; punho x 0,24, z 0,29). Não é o caminho da malha.
- Pontos pelo rig (2026-12-18, malha fechada): quadril/pelve z 0,30 a 0,36, cintura z 0,40 a 0,43, peito z 0,46 a 0,62, ombro z 0,53, joelho z 0,20 (junta coxa/canela), altura 0,916.
- Perímetros na malha fechada: quadril 0,835 (z 0,36), cintura 0,597 (z 0,43), braço 0,26, punho 0,19.
- Comprimento do roupão: até o quadril (z 0,26), como manda direcao/roupao-criadora.md; o joelho (z 0,20) fica para quando houver pesos de saia.
Ressalva: o CAO é um robô de tronco largo (0,34 m de largura por 0,33 m de profundidade). Esses perímetros são dele, não de um corpo humano na mesma escala.

## Folga
Medido no arquivo do Silk Robe, alturas relativas à altura do corpo dele (1,697 m):
- Cintura (0,60 H): corpo 0,765 m, roupão 0,827 m, folga 0,062 m (cerca de 8% do perímetro).
- Quadril (0,50 H): corpo 0,896 m, roupão 1,003 m, folga 0,107 m (cerca de 12%).
- Peito (0,70 H): NÃO USAR. O corte pega as mangas e infla o valor (0,833 m).
Ressalva: as alturas relativas são aproximadas (não há ponto anatômico confirmado), então a folga é uma ordem de grandeza. No CAO: pontos anatômicos definidos pelo rig (seção Medidas); folga aplicada como inflação da casca de cerca de 1,8 cm sobre a armadura.

## Referências abertas e licença
- Silk Robe, bloknayrb, CC-BY 4.0. Crédito obrigatório se qualquer geometria for copiada. Medidas de folga não são geometria.
- Long Robe, AJO3D, CC0. Base editável.

## Decisão
- Roupão por casca do corpo fechado (fbx-uniforme.py, uniforme criadora): segue os pesos do rig nas 4 poses. Silk Robe só como medida de folga; nenhuma geometria dele é copiada, então não entra no repositório nem nos créditos.
