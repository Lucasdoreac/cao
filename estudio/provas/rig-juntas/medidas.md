# Rig do CAO com as juntas no lugar (20/12/2026)

## O defeito

O esqueleto de `scripts/fbx-rig.py` foi feito para um corpo de 0,85 de altura. A malha vai até 0,99, por isso cada osso ficou uma junta abaixo: o ombro no cotovelo, o cotovelo no punho, a coxa no joelho e o pé no tornozelo. Veja [antes-ossos-frente.png](antes-ossos-frente.png), [antes-ossos-lado.png](antes-ossos-lado.png) e [antes-marcas.jpg](antes-marcas.jpg).

O corpo era uma malha única de 94 651 vértices com pesos suaves. Nas poses, as chapas dobravam como borracha: a sonda do estúdio contava 347 vértices esticados no aceno.

## O conserto (`scripts/rig-juntas.py`, depois `node scripts/fbx-boca.mjs`)

1. **Juntas:** os ossos foram para os centros medidos nas vistas ortográficas de frente e de lado, nos anéis de cobre. Ombro em (±0,195; 0; 0,625), cotovelo em (±0,222; 0,03; 0,518), punho em (±0,232; 0,01; 0,405), quadril em (±0,083; 0,01; 0,37), joelho em (±0,08; 0,005; 0,262) e tornozelo em (±0,08; 0,03; 0,108). Coordenadas do Blender, com Z para cima e a frente em −Y.
2. **Peças rígidas:**
   - cada triângulo pertence a um osso só, com peso 1,0;
   - o braço é separado do tronco pelo vão real em |x| entre 0,14 e 0,15;
   - os rótulos passam por quatro rodadas de maioria entre faces vizinhas;
   - as 3 850 arestas de fronteira foram separadas, e depois disso nenhum vértice ficou com dois ossos.
3. **Rótulas:** 14 esferas de cobre, com metal 1,0 e rugosidade 0,28. Cada uma fica numa junta e presa ao osso pai. O raio é o percentil 35 da distância da borda do corte até a junta, entre 2,2 e 3,6 cm.

## Medido

| Pose de teste (Blender) | Arestas que mudam mais de 2% |
|---|---:|
| aceno | 0 |
| braços abertos | 0 |
| cotovelos a 90° | 0 |
| agachar | 0 |
| cabeça 35° | 0 |

No navegador ([depois-barras.jpg](depois-barras.jpg)), com o Chrome 9222, a página `prova-rig` servida da worktree e o Three.js 0.187.0, cada barra mexe a junta com o nome dela:

- "ombro" levanta o braço inteiro;
- "cotovelo" dobra o antebraço;
- "punho" dobra a mão.

[depois-rotulas.jpg](depois-rotulas.jpg) mostra as rótulas no ombro erguido e num agachamento.

## Ainda falta

- Sobram lascas finas da malha de IA perto do ombro e do cotovelo, em triângulos longos que ficaram do lado errado do corte. Próximo passo: devolver ilhas pequenas ao osso vizinho.
- Os presets do estúdio (`POSES` em `estudio/src/corpo.js`) foram calibrados para os ossos antigos e precisam ser recalibrados.
- A textura ainda é a do FBX de IA. As peças borradas devem ser refeitas como geometria da prancha, como foi feito com a boca.
- O roupão e o vestido usam outros GLB e ainda não passaram por este rig.
