#!/bin/sh
# Gera a arte do CAO (aparência Marx 1) usada pelo site, a partir da prancha frontal.
# 1. skill relevo-glb: peças, contornos e GLB de referência em arte/cao-marx1/saida/
# 2. contornos -> arte/cao-marx1/cao-original.json
# 3. textura -> WebP 1024 e 512, com o farol em anéis (scripts/farol-aneis.py)
# 4. encaixes e contornos finais das 64 peças em public/arte/cao.json
# 5. atlas em 2048 e 4096 e cartaz com transparência (ImageMagick 7 com WebP)
set -eu
cd "$(dirname "$0")/.."
command -v magick >/dev/null || { echo "Instale o ImageMagick 7 com suporte a WebP." >&2; exit 1; }
ARTE=arte/cao-marx1
uv run ~/.claude/skills/relevo-glb/scripts/relevo.py all "$ARTE/relevo.json" "$ARTE/saida"
node scripts/contornos-para-json.mjs "$ARTE/relevo.json" "$ARTE/saida/.trabalho/contours.json" "$ARTE/cao-original.json"
uv run --with pillow python - "$ARTE" <<'PY'
import sys
from PIL import Image
arte = sys.argv[1]
atlas = Image.open(f"{arte}/saida/atlas-lente.png").convert("RGB")
atlas.save("public/arte/cao-1024.webp", "WEBP", quality=82, method=6)
atlas.resize((512, 512), Image.LANCZOS).save("public/arte/cao-512.webp", "WEBP", quality=80, method=6)
PY
# Farol em anéis concêntricos no lugar das listras (o perfil está em arte/cao-marx1/farol-perfil.json;
# só refaça o perfil, com o argumento perfil, se a referência mudar).
uv run --with pillow --with numpy python scripts/farol-aneis.py entrada
# Chapa do chapéu furada no emblema e recortes na placa do rosto.
uv run --with shapely --with pillow --with numpy python scripts/chapa-e-cartaz.py
# Detalhes registrados nos contornos finais. Não modifica as texturas de entrada.
node scripts/atlas-marx1.mjs
# GLB de referência, enxuto (não é usado pelo site; serve para outros projetos)
npx -y @gltf-transform/cli@4 weld "$ARTE/saida/cao-marx1.glb" /tmp/cao-w.glb >/dev/null
npx -y @gltf-transform/cli@4 webp /tmp/cao-w.glb /tmp/cao-p.glb --quality 80 >/dev/null
npx -y @gltf-transform/cli@4 meshopt /tmp/cao-p.glb "$ARTE/cao-marx1.glb" --level medium >/dev/null
rm -f /tmp/cao-w.glb /tmp/cao-p.glb
ls -la public/arte "$ARTE/cao-marx1.glb"
