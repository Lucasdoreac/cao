# Inspeciona um FBX: objetos, malhas, armadura, materiais, texturas e ações.
# Uso: blender --background --python scripts/fbx-inspecao.py -- <caminho.fbx>
import bpy, sys

caminho = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=caminho)

print("=== OBJETOS ===")
for o in bpy.data.objects:
    info = f"{o.type} '{o.name}'"
    if o.type == 'MESH':
        info += f" verts={len(o.data.vertices)} tris={len(o.data.polygons)} mats={[m.name for m in o.data.materials]}"
    if o.type == 'ARMATURE':
        info += f" ossos={len(o.data.bones)}"
    if o.parent:
        info += f" pai='{o.parent.name}'"
    print(info)

print("=== MATERIAIS ===")
for m in bpy.data.materials:
    tex = []
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image:
                tex.append(n.image.name)
    print(f"'{m.name}' imagens={tex}")

print("=== IMAGENS ===")
for i in bpy.data.images:
    print(f"'{i.name}' {i.size[0]}x{i.size[1]} packed={i.packed_file is not None}")

print("=== ACOES ===")
for a in bpy.data.actions:
    print(f"'{a.name}' frames={a.frame_range}")
