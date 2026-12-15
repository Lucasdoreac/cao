"""Rig do robe estático: pesos copiados do corpo e armature modifier no cao-rig.

Uso: Blender 5.3 -b --factory-startup --python scripts/fbx-roupao-rig.py
Entrada: arte/cao-corpo/cao-corpo-roupao-estatico.blend (geometria estática do robe)
Saídas:  arte/cao-corpo/cao-corpo-roupao-rig.blend
         estudio/provas/corpo-roupao-rig-repouso.png
         estudio/provas/corpo-roupao-rig-braco.png

Os pesos de cada vértice do robe são a média dos 4 vértices mais próximos do
corpo (`material`), ponderada pelo inverso da distância. Curvas (frisos) e
botões viram malha antes de receber pesos. Nada do corpo é alterado.
"""
import bpy
import math
import os
from mathutils import kdtree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-roupao-estatico.blend')
SAIDA_BLEND = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-roupao-rig.blend')
PNG_REPOUSO = os.path.join(ROOT, 'estudio/provas/corpo-roupao-rig-repouso.png')
PNG_BRACO = os.path.join(ROOT, 'estudio/provas/corpo-roupao-rig-braco.png')
VIZINHOS = 4

bpy.ops.wm.open_mainfile(filepath=BASE)

arm = bpy.data.objects['cao-rig']
corpo = bpy.data.objects['material']
ossos = {b.name for b in arm.data.bones}

# Pesos do corpo: lista por vértice de (nome_do_grupo, peso)
grupos_corpo = {g.index: g.name for g in corpo.vertex_groups}
pts_corpo = []
pesos_corpo = []
for v in corpo.data.vertices:
    pts_corpo.append(corpo.matrix_world @ v.co)
    pesos_corpo.append([(grupos_corpo[g.group], g.weight) for g in v.groups
                        if grupos_corpo[g.group] in ossos and g.weight > 0])

arvore = kdtree.KDTree(len(pts_corpo))
for i, p in enumerate(pts_corpo):
    arvore.insert(p, i)
arvore.balance()


def converte_em_malha(obj):
    if obj.type == 'MESH':
        return obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    return bpy.context.view_layer.objects.active


def pesa(obj):
    mapa = {}
    for nome in ossos:
        if nome not in obj.vertex_groups:
            obj.vertex_groups.new(name=nome)
        mapa[nome] = obj.vertex_groups[nome]
    for v in obj.data.vertices:
        acumulado = {}
        achados = arvore.find_n(obj.matrix_world @ v.co, VIZINHOS)
        total_inv = 0.0
        for _, idx, dist in achados:
            total_inv += 1.0 / (dist + 1e-4)
        for _, idx, dist in achados:
            peso_vizinho = (1.0 / (dist + 1e-4)) / total_inv
            for nome, w in pesos_corpo[idx]:
                acumulado[nome] = acumulado.get(nome, 0.0) + w * peso_vizinho
        soma = sum(acumulado.values())
        for nome, w in acumulado.items():
            if soma > 0 and w / soma > 0.0005:
                mapa[nome].add([v.index], w / soma, 'REPLACE')


def amarra(obj):
    obj.parent = arm
    obj.matrix_parent_inverse = arm.matrix_world.inverted()
    mod = obj.modifiers.new('Armadura do cao', 'ARMATURE')
    mod.object = arm
    mod.use_vertex_groups = True


alvos = [o for o in bpy.data.objects if o.name.startswith(('roupao-corpo', 'manga-', 'debrum', 'faixa de latão', 'friso contínuo', 'botão de latão'))]
nomes = [o.name for o in alvos]
for nome in nomes:
    obj = bpy.data.objects[nome]
    obj = converte_em_malha(obj)
    obj.name = 'robe | ' + nome
    pesa(obj)
    amarra(obj)
    print('RIG', obj.name, len(obj.data.vertices), 'grupos=', len(obj.vertex_groups))

# Teste de pose: repouso e braço esquerdo levantado.
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 12
scene.render.resolution_x = 640
scene.render.resolution_y = 800
scene.render.image_settings.file_format = 'PNG'


def renderiza(caminho):
    scene.render.filepath = caminho
    bpy.ops.render.render(write_still=True)
    print('PNG', caminho)


for pb in arm.pose.bones:
    pb.rotation_mode = 'XYZ'
    pb.rotation_euler = (0, 0, 0)
renderiza(PNG_REPOUSO)

arm.pose.bones['upper_arm.L'].rotation_euler = (0, 0, math.radians(70))
bpy.context.view_layer.update()
renderiza(PNG_BRACO)

for pb in arm.pose.bones:
    pb.rotation_euler = (0, 0, 0)

bpy.ops.wm.save_as_mainfile(filepath=SAIDA_BLEND)
print('SALVO', SAIDA_BLEND)
