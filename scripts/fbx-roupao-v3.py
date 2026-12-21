"""Roupão v3 (silhueta de roupão: saia até o joelho, gola em V larga, mangas de quimono): casca que envolve o corpo (Shrinkwrap), gola em V aberta, mangas presas no ombro, faixa.

Uso: Blender 5.3 -b --factory-startup --python scripts/fbx-roupao-v2.py
Entrada: arte/cao-corpo/cao-corpo-roupao-estatico.blend (corpo e câmera)
Saídas:  arte/cao-corpo/cao-corpo-roupao-v2.blend
         estudio/provas/corpo-roupao-v2-frente.png
         estudio/provas/corpo-roupao-v2-braco.png

Cada peça de tecido é uma malha simples que o Shrinkwrap puxa para a superfície
do corpo, com folga de 1,2 cm. Pesos vêm do corpo, como no rig anterior.
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector, kdtree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-roupao-estatico.blend')
SAIDA_BLEND = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-roupao-v3.blend')
PNG_FRENTE = os.path.join(ROOT, 'estudio/provas/corpo-roupao-v3-frente.png')
PNG_BRACO = os.path.join(ROOT, 'estudio/provas/corpo-roupao-v3-braco.png')
FOLGA = 0.012

bpy.ops.wm.open_mainfile(filepath=BASE)
corpo = bpy.data.objects['material']
arm = bpy.data.objects['cao-rig']
cam = bpy.data.objects.get('câmera estática corpo inteiro')

# Remove peças antigas do robe v1 para não confundir a comparação
for o in list(bpy.data.objects):
    if o.name.startswith(('roupao-corpo', 'manga-', 'debrum', 'faixa de latão', 'friso contínuo', 'botão de latão')):
        bpy.data.objects.remove(o, do_unlink=True)

veludo = bpy.data.materials.new('Veludo vinho v2')
veludo.diffuse_color = (0.22, 0.02, 0.05, 1)
veludo.use_nodes = True
bs = veludo.node_tree.nodes['Principled BSDF']
bs.inputs['Base Color'].default_value = (0.22, 0.02, 0.05, 1)
bs.inputs['Roughness'].default_value = 0.8
latao = bpy.data.materials.new('Latão v2')
latao.use_nodes = True
bl = latao.node_tree.nodes['Principled BSDF']
bl.inputs['Base Color'].default_value = (0.6, 0.35, 0.1, 1)
bl.inputs['Metallic'].default_value = 0.8
bl.inputs['Roughness'].default_value = 0.35


def grade_tubo(nome, pontos_centro, raios, voltas, mat):
    """Tubo ao longo de uma linha de centros, com anéis de raio variável."""
    mesh = bpy.data.meshes.new(nome)
    bm = bmesh.new()
    aneis = []
    for c, r in zip(pontos_centro, raios):
        anel = []
        for k in range(voltas):
            a = math.tau * k / voltas
            anel.append(bm.verts.new((c.x + r * math.cos(a), c.y + r * math.sin(a), c.z)))
        aneis.append(anel)
    for i in range(len(aneis) - 1):
        for k in range(voltas):
            bm.faces.new((aneis[i][k], aneis[i][(k + 1) % voltas], aneis[i + 1][(k + 1) % voltas], aneis[i + 1][k]))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(nome, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    return obj


def recorta_alvo(nome, condicao):
    """Cópia da malha do corpo só com os vértices que passam em condicao(p)."""
    bm = bmesh.new()
    bm.from_mesh(corpo.data)
    bm.transform(corpo.matrix_world)
    fora = [v for v in bm.verts if not condicao(v.co)]
    bmesh.ops.delete(bm, geom=fora, context='VERTS')
    mesh = bpy.data.meshes.new(nome)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(nome, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


alvo_tronco = recorta_alvo('alvo | tronco e coxas', lambda p: abs(p.x) < 0.17 and 0.20 < p.z < 0.66)
alvo_braco = {
    'L': recorta_alvo('alvo | braço L', lambda p: p.x > 0.15 and 0.28 < p.z < 0.60),
    'R': recorta_alvo('alvo | braço R', lambda p: p.x < -0.15 and 0.28 < p.z < 0.60),
}


def envolve(obj, alvo):
    """Puxa a malha para a superfície do alvo com folga e congela o resultado."""
    mod = obj.modifiers.new('Envolve o corpo', 'SHRINKWRAP')
    mod.target = alvo
    mod.wrap_method = 'NEAREST_SURFACEPOINT'
    mod.offset = FOLGA
    sub = obj.modifiers.new('Suaviza', 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    nova = bpy.data.meshes.new_from_object(ev)
    nova.shade_smooth()
    obj.modifiers.clear()
    antiga = obj.data
    obj.data = nova
    bpy.data.meshes.remove(antiga)
    return obj


# 1. Corpo do roupão: tubo de volta ao torso, aberto em V na frente
alturas = [0.22 + 0.0125 * i for i in range(33)]
centros = [Vector((0, 0.0, z)) for z in alturas]
raios = [0.165 + (0.02 if z < 0.32 else 0.0) for z in alturas]
roupa = grade_tubo('roupão | corpo v2', centros, raios, 96, veludo)
envolve(roupa, alvo_tronco)

# Abertura frontal em V: remove faces com x perto de zero na frente (y < 0) acima da faixa
bm = bmesh.new()
bm.from_mesh(roupa.data)
apagar = []
for f in bm.faces:
    c = f.calc_center_median()
    if c.y < 0 and c.z > 0.40 and abs(c.x) < 0.02 + 0.45 * max(0.0, 0.62 - c.z):
        apagar.append(f)
bmesh.ops.delete(bm, geom=apagar, context='FACES')
bm.to_mesh(roupa.data)
bm.free()

# 2. Mangas: tubos ao longo do braço, envolvidos pelo corpo do braço
for lado, sinal in (('L', 1), ('R', -1)):
    ombro = Vector((0.18 * sinal, 0.0, 0.52))
    punho = Vector((0.25 * sinal, 0.0, 0.28))
    pts = [ombro.lerp(punho, t / 8) for t in range(9)]
    raios_m = [0.085 + 0.03 * (t / 8) for t in range(9)]
    manga = grade_tubo(f'roupão | manga {lado} v2', pts, raios_m, 56, veludo)
    envolve(manga, alvo_braco[lado])

# 3. Faixa de cintura: anel envolvido pelo corpo, com o dourado do debrum
faixa = grade_tubo('roupão | faixa v2', [Vector((0, 0, 0.40)), Vector((0, 0, 0.41))], [0.19, 0.19], 64, veludo)
envolve(faixa, alvo_tronco)

for alvo in (alvo_tronco, alvo_braco['L'], alvo_braco['R']):
    bpy.data.objects.remove(alvo, do_unlink=True)

# 4. Pesos do corpo, copiados para as peças do roupão (vizinho mais próximo)
ossos = {b.name for b in arm.data.bones}
grupos = {g.index: g.name for g in corpo.vertex_groups}
pts_c, pesos_c = [], []
for v in corpo.data.vertices:
    pts_c.append(corpo.matrix_world @ v.co)
    pesos_c.append([(grupos[g.group], g.weight) for g in v.groups if grupos[g.group] in ossos and g.weight > 0])
arv = kdtree.KDTree(len(pts_c))
for i, p in enumerate(pts_c):
    arv.insert(p, i)
arv.balance()

for obj in [o for o in bpy.data.objects if o.name.startswith('roupão |')]:
    for nome in ossos:
        if nome not in obj.vertex_groups:
            obj.vertex_groups.new(name=nome)
    gr = {nome: obj.vertex_groups[nome] for nome in ossos}
    for v in obj.data.vertices:
        achados = arv.find_n(obj.matrix_world @ v.co, 4)
        total = sum(1.0 / (d + 1e-4) for _, _, d in achados)
        acum = {}
        for _, idx, d in achados:
            fator = (1.0 / (d + 1e-4)) / total
            for nome, w in pesos_c[idx]:
                acum[nome] = acum.get(nome, 0.0) + w * fator
        soma = sum(acum.values())
        for nome, w in acum.items():
            if soma > 0 and w / soma > 0.0005:
                gr[nome].add([v.index], w / soma, 'REPLACE')
    obj.parent = arm
    obj.matrix_parent_inverse = arm.matrix_world.inverted()
    mod = obj.modifiers.new('Armadura do cao', 'ARMATURE')
    mod.object = arm
    mod.use_vertex_groups = True

# 5. Renders: frente e braço levantado
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 12
scene.render.resolution_x = 640
scene.render.resolution_y = 800
scene.render.image_settings.file_format = 'PNG'


def zera():
    for pb in arm.pose.bones:
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = (0, 0, 0)


def renderiza(caminho):
    scene.render.filepath = caminho
    bpy.ops.render.render(write_still=True)
    print('PNG', caminho)


zera()
bpy.context.view_layer.update()
renderiza(PNG_FRENTE)
zera()
arm.pose.bones['upper_arm.L'].rotation_euler = (0, 0, math.radians(70))
bpy.context.view_layer.update()
renderiza(PNG_BRACO)
zera()
bpy.ops.wm.save_as_mainfile(filepath=SAIDA_BLEND)
print('SALVO', SAIDA_BLEND)
