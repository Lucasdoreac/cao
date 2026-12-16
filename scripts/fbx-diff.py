# Diff numerico por faixas horizontais entre dois PNGs.
# Uso: blender -b --python scripts/fbx-diff.py -- <a.png> <b.png> [faixas]
import bpy, sys

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
a_path, b_path = argv[0], argv[1]
faixas = int(argv[2]) if len(argv) > 2 else 10

a = bpy.data.images.load(a_path)
b = bpy.data.images.load(b_path)
pa, pb = list(a.pixels), list(b.pixels)
w, h = a.size
print("tam:", w, h, len(pa), len(pb))
for f in range(faixas):
    y0, y1 = f * h // faixas, (f + 1) * h // faixas
    soma = 0.0
    conta = 0
    for y in range(y0, y1, 4):
        base = (y * w) * 4
        for x in range(0, w, 4):
            i = base + x * 4
            d = abs(pa[i] - pb[i]) + abs(pa[i + 1] - pb[i + 1]) + abs(pa[i + 2] - pb[i + 2])
            soma += d
            conta += 1
    print(f"faixa {f} (y {y0}-{y1}): diff media {soma / max(conta, 1) * 1000:.1f}")
print("DIFF FIM")
