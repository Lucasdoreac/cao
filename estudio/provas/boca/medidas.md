# Boca fechada do CAO

Em [antes](antes.png) e [depois](depois.png), a cabeça do apresentador fica à esquerda e o corpo com roupão à direita. Capturas frontais no Chrome, alinhadas pelos olhos. A iluminação e a lente do corpo foram mantidas.

O FBX entra por `scripts/fbx-para-rig.py`. Os nove blocos baixos (cinco acima, quatro abaixo) faziam parte de `material`, com o cobre escuro irregular de `texture_pbr_20260108`, sem pontes. Ocupavam cerca de 28% da largura do chapéu, com uma fresta horizontal sob o A. Na referência, a faixa contínua ocupa cerca de 31%. Os quatro dentes verticais atravessam as três pontes na altura central. O cobre é mais claro e tem rebites.

Depois de exportar o rig, o vestido ou o roupão pelos scripts do Blender, executar `node scripts/fbx-boca.mjs` na raiz. A escala é de 0,325 mm por pixel da prancha. A faixa vai de x 380 a 647 e y 840 a 862, com dentes de y 812 a 888. A boca é fixa no osso head.

Nos três GLB, a comparação binária com faffabf encontrou mudanças no buffer original só em Z de 321 vértices da boca. Os novos dados ficam no fim do buffer.

## Sonda

[Poses](poses.png) em ordem de leitura. Cada célula mostra os vértices com aumento de aresta superior a 2 cm antes e depois. A medição de `estudio/sonda-esticados.mjs` foi executada em lote, trocando as poses pela API da página com rapido=1.

| Modelo | Descanso | Aceno | Abertos | Apontando |
|---|---:|---:|---:|---:|
| Roupão | 0 → 0 | 347 → 347 | 397 → 397 | 270 → 270 |
| Rig | 0 → 0 | 347 → 347 | 397 → 397 | 270 → 270 |
| Vestido (criadora) | 0 → 0 | 2834 → 2834 | 3023 → 3023 | 2241 → 2241 |

A boca nova e o tecido do roupão tiveram zero ocorrências. Os alertas vêm da malha original e, no vestido, também dos sete uniformes, inclusive os ocultos. O estudo de padrões passou em `python3 -I scripts/roupa-gate.py`. Esse teste verifica a documentação da roupa.
