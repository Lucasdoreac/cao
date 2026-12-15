# Relato ao mantenedor do Goo Engine (rascunho — Hako envia)

**Para onde enviar:** o projeto não registra o canal. O Goo Engine é distribuído pela Dillon Goo Studios (a confirmar). Use o canal de suporte oficial de onde o build foi baixado. Não anexar nada além do dump e deste texto.

**Anexo:** `direcao/goo-smoke-tmpdir-crash.txt` (dump do crash).

---

## Português

Olá! O Goo Engine 4.1.0 (hash `8457395892be`) fecha com sinal 11 (exit 139) logo ao iniciar, antes de rodar qualquer Python, num Mac em que o Blender 4.1.1 oficial funciona.

**Máquina:** MacBook Air M1, 8 GB, macOS 27.3 (26C5056a), `system_profiler` informa `Metal Support: Metal 4`.

**Comando:**

```bash
TMPDIR="$PWD/.tmp" '/Applications/Blender Goo.app/Contents/MacOS/Blender' \
  --background --factory-startup --python goo-smoke-minimo.py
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

**Comparação no mesmo Mac:** o Blender 4.1.1 oficial (`blender-4.1.1-macos-arm64.dmg`) roda o mesmo comando com exit 0 e salva o arquivo. Então o sistema e o Metal deste Mac atendem a geração 4.1.

**Observação, sem afirmar causa:** `codesign -dv` mostra o Goo com assinatura `adhoc, linker-signed` e `Info.plist=not bound`. O oficial tem assinatura com hardened runtime e timestamp.

**Hipótese (não verificada):** a falha em `strstr` dentro de `metal_is_supported` sugere que alguma string lida do dispositivo ou do sistema chega nula nesse build. Não tenho como confirmar sem os símbolos.

**Pergunta:** existe build do Goo mais novo ou assinado para macOS na Apple Silicon? Posso testar e devolver o resultado.

Obrigado!

---

## English

Hi! Goo Engine 4.1.0 (hash `8457395892be`) exits with signal 11 (exit 139) at startup, before any Python runs, on a Mac where official Blender 4.1.1 works.

**Machine:** MacBook Air M1, 8 GB, macOS 27.3 (26C5056a); `system_profiler` reports `Metal Support: Metal 4`.

**Command:**

```bash
TMPDIR="$PWD/.tmp" '/Applications/Blender Goo.app/Contents/MacOS/Blender' \
  --background --factory-startup --python goo-smoke-minimo.py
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

**Same-machine comparison:** official Blender 4.1.1 (`blender-4.1.1-macos-arm64.dmg`) runs the same command with exit 0 and saves the file, so this OS and Metal stack handle the 4.1 generation.

**Observation, no causal claim:** `codesign -dv` shows Goo signed `adhoc, linker-signed` with `Info.plist=not bound`. The official build is signed with hardened runtime and a timestamp.

**Hypothesis (unverified):** a crash in `strstr` inside `metal_is_supported` suggests a device or OS string arrives as null in this build. I can't confirm without symbols.

**Question:** is there a newer or properly signed Goo build for macOS on Apple Silicon? Happy to test it and report back.

Thanks!
