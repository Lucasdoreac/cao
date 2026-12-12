#!/bin/sh
# Gera a arte do CAO (aparência Marx 1) usada pelo site, a partir da prancha frontal.
# 1. skill relevo-glb: peças, contornos e GLB de referência em arte/cao-marx1/saida/
# 2. contornos -> public/arte/cao.json (pontos por peça, lidos pelo three no navegador)
# 3. textura -> WebP 1024 e 512
# 4. copa furada no emblema e cartaz com transparência (scripts/chapa-e-cartaz.py)
set -eu
cd "$(dirname "$0")/.."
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
# Chapa do chapéu furada no emblema e cartaz igual ao 3D fechado (sem a placa)
uv run --with shapely --with pillow --with numpy python scripts/chapa-e-cartaz.py
# GLB de referência, enxuto (não é usado pelo site; serve para outros projetos)
npx -y @gltf-transform/cli@4 weld "$ARTE/saida/cao-marx1.glb" /tmp/cao-w.glb >/dev/null
npx -y @gltf-transform/cli@4 webp /tmp/cao-w.glb /tmp/cao-p.glb --quality 80 >/dev/null
npx -y @gltf-transform/cli@4 meshopt /tmp/cao-p.glb "$ARTE/cao-marx1.glb" --level medium >/dev/null
rm -f /tmp/cao-w.glb /tmp/cao-p.glb
ls -la public/arte "$ARTE/cao-marx1.glb"
