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

1. **Backend alternativo: não encontrado para este alvo.** A ajuda executada do próprio binário (`Blender 4.1.0 Goo Engine`) lista `--gpu-backend` com única opção válida `metal`. A documentação geral do Blender 4.1 lista Metal, OpenGL e Vulkan experimental, mas as notas oficiais de compatibilidade dizem que no macOS só Metal é suportado desde Blender 4.0. A lista geral não torna OpenGL/Vulkan suportados neste Goo/macOS. Nenhuma flag alternativa foi tentada e nenhum novo smoke foi feito.
2. O dump continua localizando o crash dentro de `MTLBackend::metal_is_supported()` na inicialização. Isso identifica o caminho onde o processo cai, não o gatilho nem a causa-raiz. `TMPDIR` dentro do workspace resolveu apenas a persistência do dump, não o crash.
3. Próxima continuação: conferir o macOS e a compatibilidade do host com os requisitos Metal do Blender 4.1; então, em tarefa autorizada, executar o smoke em uma instalação/build Goo oficialmente compatível. Se continuar caindo, encaminhar o dump e a versão/hash ao mantenedor do Goo/Blender. Até lá, o fluxo corpo/GLB não deve ser testado nesse processo, porque Python não inicia.
4. Ajustar `goo-corpo-pintado.py` para receber a raiz e caminho de saída por argumento/variável de ambiente, com a raiz atual como padrão local. Isso mantém execução via console e permite cópia de teste sem escrever nos artefatos finais.
5. Não tentar habilitar cegamente o add-on glTF padrão: detectar e relatar o `ImportError`; usar um shim isolado do runner do próprio workspace, sem tocar nos perfis instalados. Em um script de importação mínimo, consultar o RNA do operador e confirmar os argumentos aceitos antes do GLB do CAO.
6. Separar fases em scripts/flags `smoke`, `import`, `materiais` e `render`. No modo de teste, salvar em nome novo/cópia, nunca sobrescrever entradas; registrar cada fase antes de seguir. Gerar o JSON de estado mesmo quando o render falhar.
7. Remover `read_factory_settings` do caminho de console GUI ou limitar a uma execução descartável controlada. O operador troca a cena/UI padrão; não é causa demonstrada do crash, que ocorre antes de Python.
8. Reavaliar o fim do grafo: seguir a cadeia da skill com `Shader to RGB → limiar → Mix Color → Emission`, ou documentar e comparar conscientemente uma alternativa Principled. Hoje o resultado das bandas volta ao `Base Color` do Principled e pode receber iluminação/material PBR outra vez; isso é uma incompatibilidade observável com o fluxo proposto, mas seu efeito visual permanece não medido.
9. Confirmar no runtime as propriedades EEVEE, `Solidify`, sockets, valores e ligações antes da cena completa. A API ter sido observada em uma introspecção local anterior não valida essa combinação no render deste arquivo.

## Fontes oficiais

- [Manual Blender 4.1: opções de linha de comando](https://docs.blender.org/manual/en/4.1/advanced/command_line/arguments.html): opção genérica `--gpu-backend` e lista de backends do manual.
- [Compatibilidade Blender 4.0](https://developer.blender.org/docs/release_notes/compatibility/): informa que apenas Metal é suportado no macOS.
- [Notas Apple do Blender 4.1](https://developer.blender.org/docs/release_notes/4.1/): macOS 11.2 (Big Sur) é o mínimo requerido para Metal.

## Evidência deixada no workspace

- `scripts/goo-smoke-minimo.py`: smoke seguro sem importação.
- `direcao/goo-smoke-tmpdir.log`: stdout/stderr da reprodução com tempdir no workspace.
- `direcao/goo-smoke-tmpdir-crash.txt`: backtrace gerado nessa reprodução.
- `direcao/revisao-goo-crash-139.md`: fatos, hipóteses e próximos testes discriminantes.
- `arte/cao-corpo/goo-smoke.blend` e `direcao/goo-smoke.json`: agora existem, mas foram criados pelo T2 com o vanilla 4.1.1 (campo `version: 4.1.1`); antes disto não existiam porque o Goo falhava na inicialização. Não comprovam render no Goo.
- O `.blend1` removido não está incluído no commit e não será reconstruído.

Nenhum teste de importação foi executado depois que o smoke falhou. A renderização Goo e a cena Goo editável permanecem não validadas. O 139 ocorre durante o caminho de detecção Metal observado no dump; o gatilho continua indeterminado.

## Resultado do T2 (15/12, autorizado por Hako)

**Fatos:**
- Vanilla Blender 4.1.1 oficial (DMG de download.blender.org, hash `e1743a0317bc`, instalado em `~/Applications/Blender-4.1-LTS.app`, sem alterar apps existentes) executou o mesmo smoke com `TMPDIR` no workspace e saiu com `exit=0`.
- Saídas verificáveis: `direcao/goo-smoke.json` (version `4.1.1`, engine `BLENDER_EEVEE`, 1 objeto) e `arte/cao-corpo/goo-smoke.blend` (824 KB). Nenhum crash report em `.tmp-goo-t2/` (vazio).
- `codesign -dv`: Goo = `adhoc, linker-signed`, flags `0x20002`, `Info.plist=not bound`, identifier `Blender`. Vanilla 4.1.1 = bundle assinado com hardened runtime (`0x10000`) e timestamp, identifier `org.blenderfoundation.blender`.
- `log show` (janela de 3h): às 12:12:55 um processo `Blender` (pid 16101, binário não identificado) registrou `(Metal) Metal compiler process merging enabled`; às 13:44 o processo do T2 (pid 24944). A linha das 12:12 é ambígua e não foi usada como prova.

**Conclusões:**
- H1 (código da era 4.1 incompatível com macOS 27.x) está **falsificada** para o build oficial: o vanilla 4.1.1 inicializa e renderiza neste host.
- O problema é específico do build/packaging do Goo (H2). Hipótese viva, não verificada: a assinatura `adhoc/linker-signed` com `Info.plist=not bound` interage mal com o stack Metal do macOS 27.x.
- T3 (outro Mac) descartada: Hako confirmou que não há outro Mac. T1 (Goo no Terminal do usuário) ficou opcional: como o vanilla rodou na mesma sessão do agente, "contexto de sessão" deixou de ser explicação provável.

**Caminhos de continuação (requerem decisão de Hako):**
1. Reportar ao mantenedor do Goo com `direcao/goo-smoke-tmpdir-crash.txt` + hash `8457395892be` + evidência de que vanilla 4.1.1 funciona no mesmo host.
2. Ambiente intermediário: usar vanilla 4.1.1 para importar `cao-corpo-rig.glb` e gerar render estático do corpo, com rótulo explícito "prova vanilla 4.1.1, não validação Goo". Limitação: vanilla 4.1.1 não tem o add-on `hako_npr` nem os light groups do Goo; a fidelidade NPR continua sem validação.
3. Um novo smoke do Goo só com nova autorização explícita.

## Origem do build e desmontagem — 15/12

- O Goo instalado foi compilado neste Mac (`CFBundleVersion = 4.1.0 2026-12-14`) a partir de `~/dev/goo/goo-engine`, remoto `github.com/dillongoostudios/goo-engine`, branch `goo-engine-main` @ `8457395892b` (2024-10-15). Build em `~/dev/goo/build_darwin_release`: SDK 27.2, alvo 11.0, Release, `WITH_METAL_BACKEND=ON`. Mudança local: `mat->mat` → `mat.mat` em `BLI_math_matrix_types.hh`.
- O oficial 4.1.1 usa SDK 14.0 e alvo 11.2 (`otool -l`).
- Desmontagem (`lldb disassemble`, sem executar): `metal_is_supported+312` é o retorno de `strstr(vendor, "Intel")`. Então `MTLCreateSystemDefaultDevice()` devolve `nil` no processo do Goo.
- Não reproduziu: o programa mínimo com SDK 27.2 e alvo 11.0, sozinho e dentro de um `.app` com o `Info.plist` do Goo e assinatura ad-hoc, recebe `Apple M1`. A causa do `nil` segue em aberto.
- Upstream: o repositório tem branches até `blender-v4.5-release` (4.5.10, 2026-05) e `goo-engine-v4.4-release` (2026-11). A issue #114 trata de suporte Metal experimental (crash no Material Preview, 4.3). Lá um colaborador relata que o 4.1 compilado por ele funciona no Mac. `goo-engine-v4.3-release` reverteu "Experimental Metal Support" em 2026-09.
- Próximo teste discriminante (precisa de ok, porque roda o Goo): `lldb` com breakpoint em `MTLCreateSystemDefaultDevice` para ver o retorno e o que roda antes. Alternativa: aplicar localmente a checagem `device == nil` e recompilar.

## Rodada no lldb — 15/12 (uma execução, autorizada)

- Comando: `lldb` com breakpoint em `MTLCreateSystemDefaultDevice`, depois `scripts/goo-smoke-minimo.py` no Goo, `TMPDIR` no workspace. Log em `direcao/goo-lldb-device.log`.
- Resultado: **não travou**. O processo saiu com status 0 e o smoke imprimiu `GOO_SMOKE_OK` (versão 4.1.0 Goo Engine, `model_imported: false`).
- Ponto verificado: no `finish` de `MTLCreateSystemDefaultDevice`, `x0 = 0x7712b78000` (ponteiro válido, não `nil`), voltando para `metal_is_supported+100`.
- Saídas desta rodada: `arte/cao-corpo/goo-smoke-lldb.blend` e `direcao/goo-smoke-lldb.json`. Os arquivos `goo-smoke.blend` e `goo-smoke.json` foram restaurados do git (são as provas do vanilla 4.1.1 do T2).
- Leitura: o crash não é determinístico no `nil` do dispositivo. Ou depende do contexto de execução, ou é uma corrida que o depurador altera (breakpoint muda o tempo). Ainda não separado. Hipótese: corrida na inicialização do Metal fora do depurador.
- Ruído à parte, não é o crash: vários add-ons (`io_scene_fbx`, `io_scene_gltf2`) falham com `poll_file_object_drop`, que o próprio relato já citava como incompatibilidade do add-on empacotado.

## Teste no Terminal do dono — 15/12

- Mesmo smoke (`scripts/goo-smoke-minimo.py`, `TMPDIR` no workspace), rodado por Hako no Terminal.app, sem depurador: **exit=0** e `GOO_SMOKE_OK` (4.1.0 Goo Engine).
- Histórico do mesmo Mac e build: duas falhas (exit 139) no contexto do agente; uma execução com lldb no agente, sem falha; uma execução no Terminal do dono, sem falha.
- Leitura: o crash não se reproduziu fora do contexto do agente. Hipótese (não verificada): o contexto de execução do agente (shell sem sessão GUI) ou a corrida de inicialização. Não dá para afirmar causa sem mais rodadas.
- Log local: `direcao/goo-smoke-hako.log` (ignorado pelo git).
- As provas do vanilla 4.1.1 foram restauradas do git após o teste.
