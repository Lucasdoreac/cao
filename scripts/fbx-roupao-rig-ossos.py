"""Rig do robe com ossos extras: deltoide (ombro) e barra do robe.

Uso: Blender 5.3 -b --factory-startup --python scripts/fbx-roupao-rig-ossos.py
Entrada: arte/cao-corpo/cao-corpo-roupao-estatico.blend
Saídas:  arte/cao-corpo/cao-corpo-roupao-rig-ossos.blend
         estudio/provas/corpo-roupao-rig-ossos-ombro.png
         estudio/provas/corpo-roupao-rig-ossos-barra.png

- deltoid.L/R: osso filho de shoulder.L/R. Parte do peso do ombro do corpo
  passa para ele perto da articulação, para o ombro não rasgar no eixo X.
- barra.L/R: osso filho de pelvis. Só o robe usa; a barra do robe (z < 0,35)
  recebe o peso do osso da barra, e o resto segue pelve e coxa.
- Dedos: não criados. A malha da mão termina em z ≈ 0,29, sem geometria de
  dedo para deformar. Precisa de modelagem antes do rig.
"""
import bpy
import math
import os
from mathutils import Vector, kdtree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-roupao-estatico.blend')
SAIDA_BLEND = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-roupao-rig-ossos.blend')
PNG_OMBRO = os.path.join(ROOT, 'estudio/provas/corpo-roupao-rig-ossos-ombro.png')
PNG_BARRA = os.path.join(ROOT, 'estudio/provas/corpo-roupao-rig-ossos-barra.png')
VIZINHOS = 4
RAIO_OMBRO = 0.07

bpy.ops.wm.open_mainfile(filepath=BASE)
arm = bpy.data.objects['cao-rig']
corpo = bpy.data.objects['material']

# 1. Ossos novos no cao-rig (coordenadas do próprio rig, eixo Z para cima)
NOVOS = {
    'deltoid.L': ('shoulder.L', (0.19, 0.0, 0.53), (0.22, 0.0, 0.46)),
    'deltoid.R': ('shoulder.R', (-0.19, 0.0, 0.53), (-0.22, 0.0, 0.46)),
    'barra.L': ('pelvis', (0.10, 0.0, 0.33), (0.10, 0.0, 0.25)),
    'barra.R': ('pelvis', (-0.10, 0.0, 0.33), (-0.10, 0.0, 0.25)),
}
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for nome, (pai, origem, ponta) in NOVOS.items():
    osso = arm.data.edit_bones.new(nome)
    osso.head = Vector(origem)
    osso.tail = Vector(ponta)
    osso.parent = arm.data.edit_bones[pai]
    osso.use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')
ossos = {b.name for b in arm.data.bones}


def distancia_segmento(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length


# 2. Peso do ombro: parte do peso de shoulder.* passa para deltoid.* perto da articulação
for lado, sinal in (('L', 1), ('R', -1)):
    ombro = f'shoulder.{lado}'
    delt = f'deltoid.{lado}'
    a = Vector((0.19 * sinal, 0.0, 0.53))
    b = Vector((0.22 * sinal, 0.0, 0.46))
    g_ombro = corpo.vertex_groups[ombro]
    g_delt = corpo.vertex_groups.get(delt) or corpo.vertex_groups.new(name=delt)
    movidos = 0
    for v in corpo.data.vertices:
        p = corpo.matrix_world @ v.co
        d = distancia_segmento(p, a, b)
        if d >= RAIO_OMBRO:
            continue
        try:
            w = g_ombro.weight(v.index)
        except RuntimeError:
            continue
        mover = w * 0.5 * (1 - d / RAIO_OMBRO)
        if mover <= 0.0005:
            continue
        g_ombro.add([v.index], w - mover, 'REPLACE')
        g_delt.add([v.index], mover, 'REPLACE')
        movidos += 1
    print('OMBRO', lado, 'vertices com peso movido', movidos)

# 3. Malha e pesos do robe a partir do corpo (com os ossos novos)
pts_corpo, pesos_corpo = [], []
grupos_corpo = {g.index: g.name for g in corpo.vertex_groups}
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


def pesa_robe(obj, barra_ativa):
    mapa = {}
    for nome in ossos:
        if nome not in obj.vertex_groups:
            obj.vertex_groups.new(name=nome)
        mapa[nome] = obj.vertex_groups[nome]
    for v in obj.data.vertices:
        acumulado = {}
        achados = arvore.find_n(obj.matrix_world @ v.co, VIZINHOS)
        total_inv = sum(1.0 / (dist + 1e-4) for _, _, dist in achados)
        for _, idx, dist in achados:
            fator = (1.0 / (dist + 1e-4)) / total_inv
            for nome, w in pesos_corpo[idx]:
                acumulado[nome] = acumulado.get(nome, 0.0) + w * fator
        # Barra: abaixo de z = 0,35 o peso vai para o osso da barra do lado
        local = obj.matrix_world @ v.co
        if barra_ativa and local.z < 0.35 and abs(local.x) > 0.005:
            lado = 'L' if local.x > 0 else 'R'
            peso_barra = max(0.0, min(1.0, (0.35 - local.z) / 0.03))
            total = sum(acumulado.values()) or 1.0
            acumulado = {k: w / total * (1 - peso_barra) for k, w in acumulado.items()}
            acumulado[f'barra.{lado}'] = acumulado.get(f'barra.{lado}', 0.0) + peso_barra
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
for obj in list(alvos):
    obj = converte_em_malha(obj)
    obj.name = 'robe | ' + obj.name
    # Só o corpo do robe e a faixa da barra seguem a barra; as mangas não.
    barra_ativa = obj.name.startswith(('robe | roupao-corpo', 'robe | friso contínuo'))
    pesa_robe(obj, barra_ativa)
    amarra(obj)
    print('RIG', obj.name, len(obj.data.vertices))

# 4. Renders: ombro (braço para cima) e barra (coxa para frente)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 12
scene.render.resolution_x = 640
scene.render.resolution_y = 800
scene.render.image_settings.file_format = 'PNG'


def zera_pose():
    for pb in arm.pose.bones:
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = (0, 0, 0)


def renderiza(caminho):
    scene.render.filepath = caminho
    bpy.ops.render.render(write_still=True)
    print('PNG', caminho)


zera_pose()
arm.pose.bones['upper_arm.L'].rotation_euler = (0, 0, math.radians(70))
arm.pose.bones['deltoid.L'].rotation_euler = (0, 0, 0)
bpy.context.view_layer.update()
renderiza(PNG_OMBRO)

zera_pose()
arm.pose.bones['thigh.L'].rotation_euler = (math.radians(-45), 0, 0)
bpy.context.view_layer.update()
renderiza(PNG_BARRA)

zera_pose()
bpy.ops.wm.save_as_mainfile(filepath=SAIDA_BLEND)
print('SALVO', SAIDA_BLEND)
