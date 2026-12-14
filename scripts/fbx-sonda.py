# Sonda rápida: bbox de cada objeto e faces finas (possíveis suportes).
# Uso: blender --background --python scripts/fbx-sonda.py -- <arquivo.blend>
import bpy, sys

argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=argv[0])
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    co = [v.co for v in o.data.vertices]
    xs = [c.x for c in co]; ys = [c.y for c in co]; zs = [c.z for c in co]
    print(f"objeto '{o.name}' tris={len(o.data.polygons)} bbox x[{min(xs):.3f},{max(xs):.3f}] y[{min(ys):.3f},{max(ys):.3f}] z[{min(zs):.3f},{max(zs):.3f}]")
    finas = 0
    for face in o.data.polygons:
        arestas = [o.data.vertices[i].co for i in face.vertices]
        maior = 0.0
        for i in range(len(arestas)):
            for j in range(i + 1, len(arestas)):
                maior = max(maior, (arestas[i] - arestas[j]).length)
        if face.area < 2e-5 and maior > 0.02:
            finas += 1
    print(f"  faces finas (área<2e-5, alcance>0.02): {finas}")
