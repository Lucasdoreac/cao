# Relato ao mantenedor do Goo Engine (rascunho — Hako envia)

**Para onde enviar:** o projeto não registra o canal. O Goo Engine é distribuído pela Dillon Goo Studios (a confirmar). Use o canal de suporte oficial de onde o build foi baixado. Não anexar nada além dos dois arquivos abaixo e deste texto.

**Anexos:** `direcao/goo-smoke-tmpdir-crash.txt` (dump do crash) e `direcao/host-evidencia-goo.txt` (sistema, Metal, DMG e assinaturas).

---

## Português

Olá! O Goo Engine 4.1.0 (hash `8457395892be`) trava logo ao iniciar (o dump é gravado pelo `sig_handle_crash` do Blender), antes de rodar qualquer Python, num Mac em que o Blender 4.1.1 oficial funciona.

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

**Hipótese (não verificada):** a falha em `strstr` dentro de `metal_is_supported` sugere que alguma string lida do dispositivo ou do sistema chega nula nesse build. Não tenho como confirmar sem os símbolos.

**Pergunta:** existe build do Goo mais novo ou assinado para macOS na Apple Silicon? Posso testar e devolver o resultado.

Obrigado!

---

## English

Hi! Goo Engine 4.1.0 (hash `8457395892be`) crashes at startup (the dump is written by Blender's `sig_handle_crash`), before any Python runs, on a Mac where official Blender 4.1.1 works.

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

**Hypothesis (unverified):** a crash in `strstr` inside `metal_is_supported` suggests a device or OS string arrives as null in this build. I can't confirm without symbols.

**Question:** is there a newer or properly signed Goo build for macOS on Apple Silicon? Happy to test it and report back.

Thanks!
