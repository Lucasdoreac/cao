#!/bin/sh
# Gera a arte do CAO (aparência Marx 1) usada pelo site, a partir da prancha frontal.
# 1. skill relevo-glb: peças, contornos e GLB de referência em arte/cao-marx1/saida/
# 2. contornos -> public/arte/cao.json (pontos por peça, lidos pelo three no navegador)
# 3. textura -> WebP 1024 e 512; cartaz WebP para a versão sem WebGL
set -eu
cd "$(dirname "$0")/.."
ARTE=arte/cao-marx1
uv run ~/.claude/skills/relevo-glb/scripts/relevo.py all "$ARTE/relevo.json" "$ARTE/saida"
node scripts/contornos-para-json.mjs "$ARTE/relevo.json" "$ARTE/saida/.trabalho/contours.json" public/arte/cao.json
uv run --with pillow python - "$ARTE" <<'PY'
import sys
from PIL import Image
arte = sys.argv[1]
atlas = Image.open(f"{arte}/saida/atlas-lente.png").convert("RGB")
atlas.save("public/arte/cao-1024.webp", "WEBP", quality=82, method=6)
atlas.resize((512, 512), Image.LANCZOS).save("public/arte/cao-512.webp", "WEBP", quality=80, method=6)
fonte = Image.open(f"{arte}/fonte-cao-marx1.png").convert("RGB").crop((70, 60, 955, 1000))
fonte.resize((640, 680), Image.LANCZOS).save("public/arte/cao-marx1-cartaz.webp", "WEBP", quality=78, method=6)
PY
# GLB de referência, enxuto (não é usado pelo site; serve para outros projetos)
npx -y @gltf-transform/cli@4 weld "$ARTE/saida/cao-marx1.glb" /tmp/cao-w.glb >/dev/null
npx -y @gltf-transform/cli@4 webp /tmp/cao-w.glb /tmp/cao-p.glb --quality 80 >/dev/null
npx -y @gltf-transform/cli@4 meshopt /tmp/cao-p.glb "$ARTE/cao-marx1.glb" --level medium >/dev/null
rm -f /tmp/cao-w.glb /tmp/cao-p.glb
ls -la public/arte "$ARTE/cao-marx1.glb"
