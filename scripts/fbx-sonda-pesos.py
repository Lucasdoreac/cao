# Sonda: pesos de vertices-chave e deslocamento real por regiao ao girar o braco.
import bpy
import os
from math import radians
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-preparado-rig.blend'))
rig = bpy.data.objects["cao-rig"]
obj = bpy.data.objects["material"]
print("MODS:", [(m.type, m.object.name if m.type == "ARMATURE" else "", m.use_vertex_groups) for m in obj.modifiers])

pontos = {
    "base_rim": Vector((0.30, 0.0, 0.06)),
    "shin_L": Vector((0.08, 0.0, 0.16)),
    "thigh_L": Vector((0.09, 0.0, 0.24)),
    "head": Vector((0.0, 0.0, 0.70)),
    "shoulder_R": Vector((-0.17, 0.0, 0.51)),
    "hand_R": Vector((-0.24, 0.0, 0.28)),
}
achados = {}
for v in obj.data.vertices:
    for nome, alvo in pontos.items():
        if nome not in achados and (v.co - alvo).length < 0.02:
            achados[nome] = v.index
    if len(achados) == len(pontos):
        break

for nome, vi in achados.items():
    v = obj.data.vertices[vi]
    ws = sorted(
        ((obj.vertex_groups[g.group].name, round(g.weight, 3)) for g in v.groups),
        key=lambda kv: -kv[1],
    )[:5]
    print("VERT", nome, vi, "z=%.3f" % v.co.z, ws)

# Deslocamento de cada regiao ao girar forearm.R 90 graus.
def desloc_regioes(osso, ang):
    for pb in rig.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0, 0, 0)
    rig.pose.bones[osso].rotation_euler = (0, 0, radians(ang))
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    v1 = ev.to_mesh().vertices
    for nome, vi in achados.items():
        v0 = obj.data.vertices[vi]
        d = (v0.co - v1[vi].co).length
        if d > 0.001:
            print(f"GIRO {osso} {ang}: {nome} moveu {d:.4f}")
    ev.to_mesh_clear()

desloc_regioes("forearm.R", 90)
desloc_regioes("upper_arm.R", 55)
print("SONDA FIM")
