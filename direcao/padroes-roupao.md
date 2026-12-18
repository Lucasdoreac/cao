# Estudo de padrões: roupão do CAO

## Normas consultadas
- ISO 8559-1:2017 (pontos e medidas do corpo para construção de roupa). Aberta só como resumo.
- ASTM D5585-21 (tabela de medidas femininas, 00 a 20). Baseline, não o corpo do CAO.
- TODO: ler ISO 8559-1 e a tabela ASTM completa, ou um livro de modelagem com folgas. Valores de folga ainda não conferidos.

## Medidas do corpo
Medido em `/tmp/medidas.py` (perímetro da casca convexa do corte horizontal, só tronco; unidades do GLB, altura do CAO = 0,916):
- Peito (z = 0,460): 0,800 m de perímetro.
- Cintura (z = 0,400): 0,630 m.
- Quadril (z = 0,330): 0,820 m.
- Ombro (z 0,50 a 0,56): largura total 0,477 m (x de -0,239 a 0,239). Inclui as peças de ombro com espinhos, então é um máximo.
- Axila (z 0,44 a 0,48): largura total 0,504 m, também com as peças do braço.
- Manga, eixo ombro a punho: 0,232 m em linha reta (ombro x 0,21, z 0,52; punho x 0,24, z 0,29). Não é o caminho da malha.
- Comprimento do roupão: TODO (o corte até o joelho ainda não tem o ponto anatômico confirmado).
Ressalva: o CAO é um robô de tronco largo (0,34 m de largura por 0,33 m de profundidade). Esses perímetros são dele, não de um corpo humano na mesma escala.

## Folga
Medido no arquivo do Silk Robe, alturas relativas à altura do corpo dele (1,697 m):
- Cintura (0,60 H): corpo 0,765 m, roupão 0,827 m, folga 0,062 m (cerca de 8% do perímetro).
- Quadril (0,50 H): corpo 0,896 m, roupão 1,003 m, folga 0,107 m (cerca de 12%).
- Peito (0,70 H): NÃO USAR. O corte pega as mangas e infla o valor (0,833 m).
Ressalva: as alturas relativas são aproximadas (não há ponto anatômico confirmado), então a folga é uma ordem de grandeza. Para usar no CAO: TODO definir os pontos anatômicos e confirmar.

## Referências abertas e licença
- Silk Robe, bloknayrb, CC-BY 4.0. Crédito obrigatório se qualquer geometria for copiada. Medidas de folga não são geometria.
- Long Robe, AJO3D, CC0. Base editável.

## Decisão
- TODO: decidir a modelagem depois de ler as normas e medir.
