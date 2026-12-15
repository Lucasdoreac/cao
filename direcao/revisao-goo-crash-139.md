# Goo 4.1: smoke e revisão do crash 139

Data: 2026-12-15. Nenhum perfil instalado foi editado. Registro: durante limpeza anterior, removi `arte/cao-corpo/cao-corpo-roupao-estatico.blend1`; não recriei nem reconstruirei esse backup.

## Smoke isolado

Foi feito uma única execução, sem importar GLB, com o executável `/Applications/Blender Goo.app/Contents/MacOS/Blender`:

```text
--background --factory-startup --python scripts/goo-smoke-minimo.py
```

Na reprodução inicial, o processo saiu com código **139** e o log `direcao/goo-smoke.log` mostrou falha ao salvar o crash report em `/Users/lucascardoso/tmp` e `rmdir: Operation not permitted`. A reprodução autorizada com `TMPDIR="$PWD/.tmp-goo-smoke"` também saiu com 139. O novo log é `direcao/goo-smoke-tmpdir.log`, e o crash report foi preservado como `direcao/goo-smoke-tmpdir-crash.txt` antes de remover o diretório temporário.

O novo backtrace passa por `_platform_strstr`, `blender::gpu::MTLBackend::metal_is_supported`, `GPU_backend_type_selection_detect`, `wm_homefile_read_ex` e `WM_init` antes de `main` completar. Isso localiza a falha observada na inicialização do backend Metal; **o gatilho/causa-raiz permanece indeterminado**. Usar `TMPDIR` no workspace resolveu a captura do dump, mas não o encerramento 139. O script não chegou a gravar versão/engine por `bpy`: não há `arte/cao-corpo/goo-smoke.blend` nem `direcao/goo-smoke.json`. O smoke não é aprovado.

Os logs anteriores `goo-piloto-startup.log` e `goo-cao-pintura.log` também registram `ImportError: cannot import name 'poll_file_object_drop' from bpy_extras.io_utils` ao carregar os add-ons glTF/FBX distribuídos com o Goo. São falhas reais e separadas do 139 de inicialização: o smoke sem modelo reproduz o 139 sem depender do importador.

## Fatos e hipóteses

### Fatos conferidos

- O binário anuncia `Blender 4.1.0 Goo Engine`; as duas execuções do smoke sem modelo terminaram com 139.
- Na primeira execução, o tempdir padrão resultou em falha de permissão ao salvar o crash report e `rmdir: Operation not permitted`. Na segunda, com `TMPDIR` dentro do workspace, o dump foi salvo e inspecionado.
- O smoke não importou modelo e não produziu `.blend` nem JSON. A engine não pôde ser consultada via `bpy`, pois o script não chegou a executar.
- O dump da reprodução com `TMPDIR` aponta a pilha para `MTLBackend::metal_is_supported()` durante `WM_init`, antes de o script Python rodar.
- Os logs antigos mostram o importador padrão FBX/glTF falhando porque a função `poll_file_object_drop` não existe no `bpy_extras.io_utils` empacotado com essa instalação.
- `scripts/goo-corpo-pintado.py` define uma raiz absoluta do worktree; chama `read_factory_settings`; habilita `io_scene_gltf2` se o operador não existe; importa com `import_pack_images=True` e `guess_original_bind_pose=False`; grava o `.blend` antes do render; e só grava o JSON depois do render.
- Nesse script, as bandas terminam conectadas ao `Base Color` do Principled BSDF. A orientação da skill recomenda `Mix (Color) → Emission → Material Output` para o teste de bandas.
- A raiz absoluta foi introduzida para contornar `__file__` indefinido no console interativo; isso resolve aquele contexto, mas torna o script dependente deste caminho de worktree.

### Hipóteses, ainda sem teste discriminante

- A chamada de detecção Metal é o ponto observado no backtrace, mas não se sabe por que ela falha neste build/ambiente. `TMPDIR` mostrou ser necessário para salvar o dump, não corrigiu o crash. Como o smoke não importa GLB, o modelo/importador não é causa necessária para esta reprodução.
- Mesmo resolvido o 139, o importador glTF empacotado pode falhar por incompatibilidade de API. Um shim no runner local é o caminho indicado pela documentação existente; sua eficácia para este GLB ainda não foi testada nesta tarefa.
- Os argumentos do operador, a compatibilidade com extensões/compressão do GLB e os nós/modificadores deste script não foram executados no Goo. Portanto, esses pontos continuam desconhecidos, não causas do crash atual.

## Revisão pontual do script e da orientação

1. Em uma nova tarefa autorizada, verificar no próprio build Goo 4.1 se existe uma opção documentada para selecionar outro backend gráfico e, se houver, fazer uma única inicialização de smoke com esse backend e `TMPDIR` dentro do workspace. Comparar código e backtrace. Não repetir abertura da UI.
2. Ajustar `goo-corpo-pintado.py` para receber a raiz e caminho de saída por argumento/variável de ambiente, com a raiz atual como padrão local. Isso mantém execução via console e permite cópia de teste sem escrever nos artefatos finais.
3. Não tentar habilitar cegamente o add-on glTF padrão: detectar e relatar o `ImportError`; usar um shim isolado do runner do próprio workspace, sem tocar nos perfis instalados. Em um script de importação mínimo, consultar o RNA do operador e confirmar os argumentos aceitos antes do GLB do CAO.
4. Separar fases em scripts/flags `smoke`, `import`, `materiais` e `render`. No modo de teste, salvar em nome novo/cópia, nunca sobrescrever entradas; registrar cada fase antes de seguir. Gerar o JSON de estado mesmo quando o render falhar.
5. Remover `read_factory_settings` do caminho de console GUI ou limitar a uma execução descartável controlada. O operador troca a cena/UI padrão; não é causa demonstrada do crash, que ocorre antes de Python.
6. Reavaliar o fim do grafo: seguir a cadeia da skill com `Shader to RGB → limiar → Mix Color → Emission`, ou documentar e comparar conscientemente uma alternativa Principled. Hoje o resultado das bandas volta ao `Base Color` do Principled e pode receber iluminação/material PBR outra vez; isso é uma incompatibilidade observável com o fluxo proposto, mas seu efeito visual permanece não medido.
7. Confirmar no runtime as propriedades EEVEE, `Solidify`, sockets, valores e ligações antes da cena completa. A API ter sido observada em uma introspecção local anterior não valida essa combinação no render deste arquivo.

## Evidência deixada no workspace

- `scripts/goo-smoke-minimo.py`: smoke seguro sem importação.
- `direcao/goo-smoke-tmpdir.log`: stdout/stderr da reprodução com tempdir no workspace.
- `direcao/goo-smoke-tmpdir-crash.txt`: backtrace gerado nessa reprodução.
- `direcao/revisao-goo-crash-139.md`: fatos, hipóteses e próximos testes discriminantes.
- Ausentes por falha de inicialização: `arte/cao-corpo/goo-smoke.blend` e `direcao/goo-smoke.json`.
- O `.blend1` removido não está incluído no commit e não será reconstruído.

Nenhum teste de importação foi executado depois que o smoke falhou. A renderização Goo e a cena Goo editável permanecem não validadas. O 139 ocorre durante o caminho de detecção Metal observado no dump; o gatilho continua indeterminado.
