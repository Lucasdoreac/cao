# Mede fatias horizontais do corpo do CAO para posicionar os ossos do rig.
# Uso: blender --background --python scripts/fbx-medir-fatias.py -- <arquivo.blend>
import bpy, sys

argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=argv[0])
obj = bpy.data.objects['material']
malha = obj.data

alturas = [i / 24 for i in range(25)]
y_min, y_max = min(v.co.y for v in malha.vertices), max(v.co.y for v in malha.vertices)
print(f'altura: {y_min:.3f} a {y_max:.3f}')
for f in alturas:
    y = y_min + f * (y_max - y_min)
    faixa = [v.co for v in malha.vertices if abs(v.co.y - y) < 0.01]
    if not faixa:
        print(f'y={y:.3f} (vazio)')
        continue
    xs = [v.x for v in faixa]; zs = [v.z for v in faixa]
    # contagem à esquerda/direita para achar os braços
    esq = sum(1 for x in xs if x < -0.18); dir_ = sum(1 for x in xs if x > 0.18)
    print(f'y={y:.3f} x:[{min(xs):.3f},{max(xs):.3f}] z:[{min(zs):.3f},{max(zs):.3f}] verts={len(faixa)} fora18={esq}/{dir_}')
