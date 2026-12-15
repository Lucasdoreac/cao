# Prende as pecas material.001 e material.002 por skinning rigido (grupo de
# vertice unico, peso 1) em vez de parent BONE, cuja cadeia de matrizes
# afundou as pecas na pose. Reexporta o GLB do rig.
# Uso: blender -b --factory-startup --python scripts/fbx-prende-pecas.py
import bpy, os
from mathutils import Matrix
import numpy as np

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
bpy.ops.wm.open_mainfile(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-preparado-rig.blend")
arma = bpy.data.objects['cao-rig']

ALVOS = {'material.001': 'foot.R', 'material.002': 'shin.R'}
for nome_peca, osso in ALVOS.items():
    peca = bpy.data.objects[nome_peca]
    # Assa as coordenadas de mundo dos vertices num objeto novo de
    # transformacao identidade: sem cadeia de parent para errar.
    malha = peca.data.copy()
    malha.transform(peca.matrix_world)
    malha.update()
    novo = bpy.data.objects.new(f'{nome_peca}-assado', malha)
    novo.parent = arma
    bpy.context.collection.objects.link(novo)
    mod = novo.modifiers.new('Armature', 'ARMATURE')
    mod.object = arma
    vg = novo.vertex_groups.new(name=osso)
    idx = np.arange(len(malha.vertices))
    vg.add(idx.tolist(), 1.0, 'REPLACE')
    bpy.data.objects.remove(peca)
    novo.name = nome_peca
    print('assado e preso por skinning:', nome_peca, '->', osso, 'origem', [round(v, 3) for v in novo.matrix_world.translation])

bpy.context.view_layer.objects.active = arma
bpy.ops.object.mode_set(mode='POSE')
for pb in arma.pose.bones:
    pb.rotation_euler = (0, 0, 0)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.update()

bpy.ops.wm.save_as_mainfile(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-preparado-rig.blend")
bpy.ops.export_scene.gltf(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-rig.glb", export_format='GLB', export_image_format='AUTO', export_animations=False, export_skins=True)
print('PECAS OK')
