# Prova do corpo separado por osso

Entrada atualizada em 21/12/2026: `arte/cao-corpo/cao-corpo-rig.glb`, com pesos do rig manual e peças oficiais do rosto. A saída foi regenerada a partir dessa entrada em 21/12/2026, pois o GLB havia mudado depois da comparação anterior.

O script `scripts/separa-corpo-por-osso.py` dividiu a malha integrada `material` por osso usado. Em Blender, a saída importa com uma armature, 20 ossos e 19 segmentos; todos os segmentos mantêm o modificador Armature.

A comparação de topologia mediu 189.774 faces na malha-base e a mesma soma nas 19 peças. A entrada tinha 199.572 vértices; a saída soma 204.098, pois os vértices das fronteiras são duplicados para separar as peças. A aparência dessas costuras ainda precisa de revisão em movimento.

O GLB final atualizado em 21/12/2026 tem 44.542.644 bytes; a entrada atual tem 45.549.424 bytes. A conferência dos materiais mostrou que o atlas do corpo já estava preservado no export do Blender como `image/jpeg` 4096×4096. A imagem da boca foi restaurada da prancha original 1200×400, pois uma correção manual anterior a tinha substituído por engano. Blender 5.3.1 importa o arquivo sem erro e lê as duas imagens nas dimensões esperadas.

`renderizar.py` gerou imagens de 1280×1280 com a mesma câmera e luz para origem e modular em `render-blender/`; os ângulos seguem os presets do estúdio, inclusive `upper_armR +115°` e `forearmR +45°` no aceno. Nesta entrada atual, a diferença pixel a pixel acima de 2 níveis RGB foi 0,0022% em frente, 0,0021% em três quartos, 0,0020% em perfil e 0,0027% no aceno (delta máximo 33 níveis). Isso sustenta equivalência visual do split nesses quatro renders locais, não uma aprovação do rig no estúdio.

No aceno, aparece uma lasca fina pendurada abaixo do ombro no modelo de origem e no modular. A segmentação não criou nem corrigiu essa falha; a malha-base ainda precisa de inspeção. A imagem diagnóstica com cores por objeto não isolou a lasca de modo suficiente para atribuí-la a uma peça específica. As capturas antigas em `capturas/` são anteriores à correção da imagem da boca e não comprovam o GLB atual.

Esta prova divide faces de acordo com pesos já existentes. Não remodela as superfícies, não corrige lacunas nem valida juntas. É um passo reversível para estudar a montagem e o rig; não aprova a modularização para produção. A comparação quantitativa mostra que repartir a malha Hunyuan quase não muda o render, então não há base para afirmar que isso melhorou o rig. Para o CAO mecânico, a recomendação continua sendo reconstruir em malhas próprias os volumes que atravessam pivôs (braço, antebraço, mão, coxa, canela e pé) e usar sobreposições/rótulas para esconder as folgas. Detalhes ficam presos ao segmento correspondente. Não é necessário modelar cada rebite como objeto independente.
