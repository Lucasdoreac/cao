# Diff numerico entre rest-novo.png e aceno-confere.png, por faixas horizontais.
import bpy

a = bpy.data.images.load("/Users/lucascardoso/.paseo/worktrees/3sq38sfp/icone-cao/arte/cao-corpo/rest-novo.png")
b = bpy.data.images.load("/Users/lucascardoso/.paseo/worktrees/3sq38sfp/icone-cao/arte/cao-corpo/aceno-confere.png")
pa, pb = list(a.pixels), list(b.pixels)
w, h = a.size
n = len(pa)
print("tam:", w, h, n, len(pb))
faixas = 10
for f in range(faixas):
    y0, y1 = f * h // faixas, (f + 1) * h // faixas
    soma = 0.0
    conta = 0
    for y in range(y0, y1, 4):
        base = (y * w) * 4
        for x in range(0, w, 4):
            i = base + x * 4
            d = abs(pa[i] - pb[i]) + abs(pa[i+1] - pb[i+1]) + abs(pa[i+2] - pb[i+2])
            soma += d
            conta += 1
    print(f"faixa {f} (y {y0}-{y1}): diff media {soma/max(conta,1)*1000:.1f}")
print("DIFF FIM")
