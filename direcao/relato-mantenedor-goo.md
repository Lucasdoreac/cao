# Relato ao mantenedor do Goo Engine (rascunho — Hako envia)

**Para onde enviar:** nova issue em https://github.com/dillongoostudios/goo-engine/issues (repositório de onde o código foi clonado, em `~/dev/goo/goo-engine`). A issue #114 trata de Metal, mas de outro crash (Material Preview no 4.3); cite-a só como relacionada. Não anexar nada além dos dois arquivos abaixo e deste texto.

**Build:** compilado neste Mac em 2026-12-14 a partir de `goo-engine-main` @ `8457395892b`, SDK macOS 27.2, deployment target 11.0, `WITH_METAL_BACKEND=ON`. Única mudança local: `BLI_math_matrix_types.hh`, `mat->mat` → `mat.mat` (erro de compilação com o clang novo).

**Anexos:** `direcao/goo-smoke-tmpdir-crash.txt` (dump do crash) e `direcao/host-evidencia-goo.txt` (sistema, Metal, DMG e assinaturas).

---

## Português

Olá! O Goo Engine 4.1.0 compilado por mim a partir de `goo-engine-main` (`8457395892b`) trava logo ao iniciar (o dump é gravado pelo `sig_handle_crash` do Blender), antes de rodar qualquer Python, num Mac em que o Blender 4.1.1 oficial funciona.

**Máquina:** MacBook Air M1, 8 GB, macOS 27.3 (26C5056a), `system_profiler` informa `Metal Support: Metal 4`.

**Comando:**

```bash
TMPDIR="$PWD/.tmp-goo-smoke" '/Applications/Blender Goo.app/Contents/MacOS/Blender' \
  --background --factory-startup --python scripts/goo-smoke-minimo.py
```

O script só cria uma cena vazia e salva um `.blend`. Reproduzi duas vezes, com e sem `TMPDIR` próprio.

**Onde cai (dump anexo):**

```
3  libsystem_platform.dylib  _platform_strstr + 48
4  Blender  blender::gpu::MTLBackend::metal_is_supported() + 312
5  Blender  GPU_backend_type_selection_detect + 156
6  Blender  wm_homefile_read_ex + 1556
7  Blender  WM_init + 308
```

**Comparação no mesmo Mac:** o Blender 4.1.1 oficial (`blender-4.1.1-macos-arm64.dmg`, SHA-256 `548dcd48…f681c798`, build `e1743a0317bc`) roda o mesmo script, trocando só o executável, e salva o arquivo (`GOO_SMOKE_OK` no log). Então o sistema e o Metal deste Mac atendem a geração 4.1.

**Observação, sem afirmar causa:** `codesign -dv` mostra o Goo com assinatura `adhoc, linker-signed` e `Info.plist=not bound`. O oficial tem assinatura com hardened runtime e timestamp.

**Build:** macOS SDK 27.2, deployment target 11.0, Release, `WITH_METAL_BACKEND=ON`. Única mudança local: `mat->mat` → `mat.mat` em `BLI_math_matrix_types.hh`, para compilar. O oficial 4.1.1 foi feito com SDK 14.0.

**O que a desmontagem mostra:** em `metal_is_supported()+312` está o retorno de `strstr(vendor, "Intel")` (`mtl_backend.mm`, linha 328). Ou seja, `[[MTLCreateSystemDefaultDevice() name] UTF8String]` chega nulo: o dispositivo volta `nil` dentro do processo do Goo.

**O que não reproduz:** um programa mínimo que só chama `MTLCreateSystemDefaultDevice()`, compilado com o mesmo SDK 27.2 e alvo 11.0, até dentro de um `.app` com o `Info.plist` do Goo e assinatura ad-hoc, recebe `Apple M1` no mesmo Mac e contexto. A causa do `nil` segue em aberto.

**Sugestão de correção mínima:** checar `device == nil` antes do `strstr` e devolver `false`, para cair no aviso de GPU sem suporte em vez de travar.

**Estado atual:** o crash ocorreu em execuções feitas a partir de um shell de agente (sem sessão gráfica), mas não em um Terminal do usuário nem sob `lldb`. Não sei a causa.

**Pergunta:** alguém já viu `MTLCreateSystemDefaultDevice()` voltar `nil` num build próprio no macOS 26/27? Há flag de build recomendada para Mac? Posso testar e devolver o resultado.

Obrigado!

---

## English

Hi! Goo Engine 4.1.0, which I built from `goo-engine-main` (`8457395892b`), crashes at startup (the dump is written by Blender's `sig_handle_crash`), before any Python runs, on a Mac where official Blender 4.1.1 works.

**Machine:** MacBook Air M1, 8 GB, macOS 27.3 (26C5056a); `system_profiler` reports `Metal Support: Metal 4`.

**Command:**

```bash
TMPDIR="$PWD/.tmp-goo-smoke" '/Applications/Blender Goo.app/Contents/MacOS/Blender' \
  --background --factory-startup --python scripts/goo-smoke-minimo.py
```

The script only creates an empty scene and saves a `.blend`. Reproduced twice, with and without a custom `TMPDIR`.

**Crash location (dump attached):**

```
3  libsystem_platform.dylib  _platform_strstr + 48
4  Blender  blender::gpu::MTLBackend::metal_is_supported() + 312
5  Blender  GPU_backend_type_selection_detect + 156
6  Blender  wm_homefile_read_ex + 1556
7  Blender  WM_init + 308
```

**Same-machine comparison:** official Blender 4.1.1 (`blender-4.1.1-macos-arm64.dmg`, SHA-256 `548dcd48…f681c798`, build `e1743a0317bc`) runs the same script, changing only the executable, and saves the file (`GOO_SMOKE_OK` in the log), so this OS and Metal stack handle the 4.1 generation.

**Observation, no causal claim:** `codesign -dv` shows Goo signed `adhoc, linker-signed` with `Info.plist=not bound`. The official build is signed with hardened runtime and a timestamp.

**Build:** macOS SDK 27.2, deployment target 11.0, Release, `WITH_METAL_BACKEND=ON`. Only local change: `mat->mat` → `mat.mat` in `BLI_math_matrix_types.hh`, to compile. Official 4.1.1 was built with SDK 14.0.

**What disassembly shows:** `metal_is_supported()+312` is the return of `strstr(vendor, "Intel")` (`mtl_backend.mm`, line 328). So `[[MTLCreateSystemDefaultDevice() name] UTF8String]` is null: the device comes back `nil` inside the Goo process.

**What does not reproduce:** a minimal program that only calls `MTLCreateSystemDefaultDevice()`, built with the same SDK 27.2 and target 11.0, even inside a `.app` with Goo's `Info.plist` and ad-hoc signing, gets `Apple M1` on the same Mac and context. The cause of the `nil` is still open.

**Minimal fix suggestion:** check `device == nil` before `strstr` and return `false`, so it falls back to the unsupported-GPU message instead of crashing.

**Current status:** the crash happened in runs started from an agent shell (no graphical session), but not from a user Terminal or under `lldb`. I don't know the cause.

**Question:** has anyone seen `MTLCreateSystemDefaultDevice()` return `nil` in a self-built Goo on macOS 26/27? Any recommended build flags for Mac? Happy to test and report back.

Thanks!
