# Geometria das peças oficiais no rig do CAO

Fonte visual e geométrica: `public/arte/cao.json` (atlas de 1024 × 1024) e `public/arte/cao-4096.webp`. A captura `direcao/prancha-cao-referencia.png` mostra os polígonos oficiais rasterizados para inspeção; as cores da captura são apenas auxiliares, não substituem o atlas.

`scripts/fbx-pecas-prancha.mjs` extruda os 18 contornos do martelo, da foice, do nariz e dos 13 segmentos da moldura, usa o recorte correspondente do atlas como textura e vincula os vértices com peso 1,0 ao osso `head`. Reutiliza a transformação medida pelo exportador da boca: 0,000325 m por pixel, centro X=514 e referência vertical Y=851. A ferramenta adiciona a malha `pecas-prancha-oficial` ao GLB do rig. O recorte é JPEG qualidade 88 para reduzir o aumento de tamanho; o GLB de prova fica em cerca de 43 MB (a base tinha 35,7 MB).

## Prova observada

- GLB local: `arte/cao-corpo/cao-corpo-rig.glb`.
- Capturas: `frente.png`, `giro-35.png`, `perfil-90.png` e `aceno-giro35.png`.
- A leitura visual mostra os contornos acompanhando a cabeça nas quatro vistas. O atlas está aplicado às faces; as laterais usam cobre.
- O GLB passou pelo carregador existente em `prova-rig/` no Chrome local.

## Limites pendentes

Esta prova só alterou `cao-corpo-rig.glb`; `roupao-v4` e `vestido` ainda não receberam as peças. As superfícies originais da textura permanecem no corpo e podem aparecer sob as extrusões. Ainda falta comparar quantitativamente o contorno antigo e o novo e inspecionar transições do perfil em ângulos intermediários. Não houve push, PR, merge ou publicação.
