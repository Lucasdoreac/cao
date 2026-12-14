# Prepara o FBX do CAO para o rig: extrai texturas, limpa NaN, decima e separa por peças soltas.
# Uso: blender --background --python scripts/fbx-para-rig.py -- <arquivo.fbx> <pasta-de-saida>
import bpy, bmesh, sys, os, mathutils

argv = sys.argv[sys.argv.index('--') + 1:]
fbx, pasta = argv[0], argv[1]
os.makedirs(pasta, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
obj = bpy.data.objects['material']
bpy.context.view_layer.objects.active = obj
obj.select_set(True)

# 1. Extrai as texturas embutidas.
for imagem in bpy.data.images:
    if imagem.packed_file:
        caminho = os.path.join(pasta, imagem.name)
        imagem.filepath_raw = caminho
        imagem.file_format = 'JPEG' if imagem.name.lower().endswith(('.jpg', '.jpeg')) else 'PNG'
        imagem.save()
        print('textura extraída:', caminho)

# 2. Limpa NaN: vértice com coordenada não finita vira (0,0,0).
malha = obj.data
nan = 0
for v in malha.vertices:
    if not all(map(lambda x: x == x and abs(x) != float('inf'), v.co)):
        v.co = (0, 0, 0)
        nan += 1
print(f'vertices NaN limpos: {nan}')

# 3. Decima: de ~2 milhões de triângulos para ~12% (alvo perto de 240 mil).
modificador = obj.modifiers.new('decima', 'DECIMATE')
modificador.ratio = 0.12
modificador.use_collapse_triangulate = True
bpy.context.view_layer.objects.active = obj
bpy.ops.object.modifier_apply(modifier='decima')
print(f'depois do decimate: verts={len(malha.vertices)} tris={len(malha.polygons)}')

# 4. Separa por peças soltas e mede as maiores.
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.separate(type='LOOSE')
bpy.ops.object.mode_set(mode='OBJECT')
partes = [o for o in bpy.data.objects if o.type == 'MESH']
print(f'peças soltas: {len(partes)}')
partes_ordenadas = sorted(partes, key=lambda o: len(o.data.polygons), reverse=True)
for o in partes_ordenadas[:40]:
    local = o.bound_box
    xs = [v[0] for v in local]; ys = [v[1] for v in local]; zs = [v[2] for v in local]
    tamanho = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
    centro = o.location
    print(f"peça '{o.name}' tris={len(o.data.polygons)} tamanho=({tamanho[0]:.3f},{tamanho[1]:.3f},{tamanho[2]:.3f}) centro=({centro[0]:.3f},{centro[1]:.3f},{centro[2]:.3f})")

# 5. Salva o trabalho intermediário.
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(pasta, 'cao-corpo-preparado.blend'))
print('blend salvo em', os.path.join(pasta, 'cao-corpo-preparado.blend'))
