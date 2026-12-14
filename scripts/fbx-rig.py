# Cria o rig mecânico do CAO corpo inteiro: armadura humanoide, pesos automáticos,
# base travada e exportação GLB com texturas.
# Uso: blender --background --python scripts/fbx-rig.py -- <arquivo.blend> <saida.glb>
import bpy, bmesh, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
blend, glb = argv[0], argv[1]
bpy.ops.wm.open_mainfile(filepath=blend)

# 1. Cozinha as transformações: mesh local = mundo.
for o in bpy.data.objects:
    if o.type == 'MESH':
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Descobre o eixo da altura (maior extensão do corpo).
obj = bpy.data.objects['material']
xs = [v.co.x for v in obj.data.vertices]
ys = [v.co.y for v in obj.data.vertices]
zs = [v.co.z for v in obj.data.vertices]
ext = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
eixo_h = ext.index(max(ext))
print(f'extensões: {ext}; eixo da altura: {eixo_h}')

# 1b. Remove triângulos esticados pelo lixo numérico: aresta maior que 0,15
# não existe num modelo de 0,63 de largura decimado (arestas reais são ~0,01).
malhas_todas = [o for o in bpy.data.objects if o.type == 'MESH']
total_esticadas = 0
for alvo in malhas_todas:
    bpy.context.view_layer.objects.active = alvo
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    malha_bm = bmesh.from_edit_mesh(alvo.data)
    malha_bm.faces.ensure_lookup_table()
    esticadas = [
        face for face in malha_bm.faces
        if max(a.calc_length() for a in face.edges) > 0.15
        or (face.calc_area() < 2e-5 and max(a.calc_length() for a in face.edges) > 0.02)
    ]
    if esticadas:
        bmesh.ops.delete(malha_bm, geom=esticadas, context='FACES_ONLY')
        total_esticadas += len(esticadas)
    bmesh.update_edit_mesh(alvo.data)
    bpy.ops.object.mode_set(mode='OBJECT')
print(f'triângulos esticados removidos: {total_esticadas}')

# 2. Armadura. Coordenadas em mundo, medidas das fatias do corpo.
OSSOS = {
    # nome: (origem, ponta)
    'base':       ((0, 0.02, 0),   (0, 0.12, 0)),
    'pelvis':     ((0, 0.30, 0),   (0, 0.36, 0)),
    'spine':      ((0, 0.36, 0),   (0, 0.44, 0)),
    'chest':      ((0, 0.44, 0),   (0, 0.55, 0)),
    'neck':       ((0, 0.56, 0),   (0, 0.60, 0)),
    'head':       ((0, 0.60, 0),   (0, 0.85, 0)),
    'shoulder.L': ((0.16, 0.53, 0), (0.21, 0.52, 0)),
    'upper_arm.L': ((0.21, 0.52, 0), (0.23, 0.42, 0)),
    'forearm.L':  ((0.23, 0.42, 0), (0.24, 0.31, 0)),
    'hand.L':     ((0.24, 0.31, 0), (0.24, 0.25, 0)),
    'shoulder.R': ((-0.16, 0.53, 0), (-0.21, 0.52, 0)),
    'upper_arm.R': ((-0.21, 0.52, 0), (-0.23, 0.42, 0)),
    'forearm.R':  ((-0.23, 0.42, 0), (-0.24, 0.31, 0)),
    'hand.R':     ((-0.24, 0.31, 0), (-0.24, 0.25, 0)),
    'thigh.L':    ((0.08, 0.30, 0), (0.08, 0.20, 0)),
    'shin.L':     ((0.08, 0.20, 0), (0.08, 0.12, 0)),
    'foot.L':     ((0.08, 0.12, 0), (0.08, 0.06, 0.02)),
    'thigh.R':    ((-0.08, 0.30, 0), (-0.08, 0.20, 0)),
    'shin.R':     ((-0.08, 0.20, 0), (-0.08, 0.12, 0)),
    'foot.R':     ((-0.08, 0.12, 0), (-0.08, 0.06, 0.02)),
}
PAI = {
    'pelvis': None, 'spine': 'pelvis', 'chest': 'spine', 'neck': 'chest', 'head': 'neck',
    'shoulder.L': 'chest', 'upper_arm.L': 'shoulder.L', 'forearm.L': 'upper_arm.L', 'hand.L': 'forearm.L',
    'shoulder.R': 'chest', 'upper_arm.R': 'shoulder.R', 'forearm.R': 'upper_arm.R', 'hand.R': 'forearm.R',
    'thigh.L': 'pelvis', 'shin.L': 'thigh.L', 'foot.L': 'shin.L',
    'thigh.R': 'pelvis', 'shin.R': 'thigh.R', 'foot.R': 'shin.R',
    'base': None,
}

# Os eixos x/z dependem da orientação: se a altura não for Y, troca os eixos do mapa.
def p(coord):
    if eixo_h == 1:
        return Vector(coord)
    if eixo_h == 2:
        return Vector((coord[0], coord[2], coord[1]))
    return Vector((coord[1], coord[0], coord[2]))

arm = bpy.data.armatures.new('cao-rig')
arm_obj = bpy.data.objects.new('cao-rig', arm)
bpy.context.collection.objects.link(arm_obj)
bpy.context.view_layer.objects.active = arm_obj
bpy.ops.object.mode_set(mode='EDIT')
ossos_criados = {}
for nome, (origem, ponta) in OSSOS.items():
    osso = arm.edit_bones.new(nome)
    osso.head = p(origem)
    osso.tail = p(ponta)
    ossos_criados[nome] = osso
for nome, pai in PAI.items():
    if pai:
        ossos_criados[nome].parent = ossos_criados[pai]
        ossos_criados[nome].use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')

# 3. Parent com pesos suaves: falloff por distância aos 4 ossos mais próximos,
# depois suavização pela malha (juntas sem rasgo).
bpy.ops.object.select_all(action='DESELECT')
obj.select_set(True)
arm_obj.select_set(True)
bpy.context.view_layer.objects.active = arm_obj
bpy.ops.object.parent_set(type='ARMATURE')
obj.vertex_groups.clear()
grupos = {nome: obj.vertex_groups.new(name=nome) for nome in OSSOS}

segmentos = []
matriz = obj.matrix_world
for nome, (origem, ponta) in OSSOS.items():
    a = matriz @ p(origem)
    b = matriz @ p(ponta)
    segmentos.append((nome, a, b))

def distancia_segmento(v, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (v - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (v - (a + ab * t)).length

# Pesos iniciais: w = 1/d^3 nos K ossos mais próximos, normalizados.
K_OSSOS = 4
for v in obj.data.vertices:
    mundo = matriz @ v.co
    dists = sorted(
        (distancia_segmento(mundo, a, b), nome) for nome, a, b in segmentos
    )[:K_OSSOS]
    brutos = [(1.0 / max(d, 1e-4) ** 3, nome) for d, nome in dists]
    total = sum(w for w, _ in brutos)
    for w, nome in brutos:
        grupos[nome].add([v.index], w / total, 'ADD')
print('pesos iniciais por distância: ok')

# Suavização: mistura os pesos de cada vértice com a média dos vizinhos de aresta.
import collections
vizinhos = collections.defaultdict(list)
for e in obj.data.edges:
    a, b = e.vertices
    vizinhos[a].append(b)
    vizinhos[b].append(a)

pesos = {}
for v in obj.data.vertices:
    pesos[v.index] = {
        obj.vertex_groups[g.group].name: g.weight for g in v.groups
        if obj.vertex_groups[g.group].name in OSSOS
    }

ALFA, ITERACOES = 0.5, 3
for _ in range(ITERACOES):
    novos = {}
    for vi, d in pesos.items():
        if not d or not vizinhos[vi]:
            continue
        media = collections.defaultdict(float)
        conta = 0
        for vo in vizinhos[vi]:
            dv = pesos.get(vo)
            if not dv:
                continue
            conta += 1
            for nome, w in dv.items():
                media[nome] += w
        if conta == 0:
            continue
        misto = {}
        for nome in set(d) | set(media):
            valor = ALFA * d.get(nome, 0.0) + (1 - ALFA) * media[nome] / conta
            if valor > 0.02:
                misto[nome] = valor
        tot = sum(misto.values())
        if tot > 0:
            novos[vi] = {n: w / tot for n, w in misto.items()}
    pesos.update(novos)
print(f'suavização de pesos: {ITERACOES} iterações, alfa {ALFA}')

for v in obj.data.vertices:
    d = pesos.get(v.index)
    if not d:
        continue
    # Resolve os grupos de novo a cada remoção: a referência de v.groups
    # fica obsoleta depois da primeira remoção.
    for gi in {g.group for g in v.groups}:
        obj.vertex_groups[gi].remove([v.index])
    for nome, w in sorted(d.items(), key=lambda kv: -kv[1]):
        grupos[nome].add([v.index], w, 'ADD')

# 4. Base travada: tudo abaixo da altura da base pertence só ao osso base.
altura_base = p((0, 0.11, 0))[eixo_h]
grupo = obj.vertex_groups.get('base') or obj.vertex_groups.new(name='base')
for v in obj.data.vertices:
    if v.co[eixo_h] < altura_base:
        # Resolve os grupos de novo a cada remoção (referências ficam obsoletas).
        for gi in {g.group for g in v.groups}:
            obj.vertex_groups[gi].remove([v.index])
        grupo.add([v.index], 1.0, 'REPLACE')
print('base travada em altura <', altura_base)

# Quantos vértices cada osso recebeu (osso sem vértice = região errada).
contagem = {}
for v in obj.data.vertices:
    for g in v.groups:
        contagem[g.group] = contagem.get(g.group, 0) + 1
for nome in OSSOS:
    g = obj.vertex_groups.get(nome)
    print(f"grupo {nome}: {contagem.get(g.index, 0) if g else 0} vertices")

# 5. Peças pequenas presas à cabeça (rígidas, mantendo a posição).
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = arm_obj
bpy.ops.object.mode_set(mode='POSE')
osso_cabeca = arm_obj.pose.bones['head']
osso_cabeca.select = True
arm_obj.data.bones.active = arm_obj.data.bones['head']
for nome_peca in ('material.001', 'material.002'):
    peca = bpy.data.objects.get(nome_peca)
    if peca:
        peca.select_set(True)
bpy.context.view_layer.objects.active = arm_obj
bpy.ops.object.parent_set(type='BONE')
print('peças pequenas presas ao osso head')

# 6. Pose de teste: aceno com o braço direito (verificação da deformação).
bpy.context.view_layer.objects.active = arm_obj
bpy.ops.object.mode_set(mode='POSE')
pose_rig = bpy.data.objects['cao-rig'].pose.bones
pose_rig['upper_arm.R'].rotation_mode = 'XYZ'
pose_rig['upper_arm.R'].rotation_euler = (0, 0, 0.96)
pose_rig['forearm.R'].rotation_mode = 'XYZ'
pose_rig['forearm.R'].rotation_euler = (0, 0, 1.57)
bpy.ops.object.mode_set(mode='OBJECT')

# 7. Renderiza a pose de teste com Cycles (CPU) para conferir a deformação.
cena = bpy.context.scene
cena.render.engine = 'CYCLES'
cena.cycles.samples = 48
cena.cycles.device = 'CPU'
cena.render.resolution_x = 800
cena.render.resolution_y = 1000

camara = bpy.data.cameras.new('camara')
cam_obj = bpy.data.objects.new('camara', camara)
bpy.context.collection.objects.link(cam_obj)
cam_obj.location = (2.2, -2.4, 0.9)
alvo = bpy.data.objects.new('alvo', None)
bpy.context.collection.objects.link(alvo)
alvo.location = (0, 0, 0.5)
cam_obj.constraints.new('TRACK_TO').target = alvo
cena.camera = cam_obj
luz = bpy.data.lights.new('luz', 'SUN')
luz.energy = 4
luz_obj = bpy.data.objects.new('luz', luz)
bpy.context.collection.objects.link(luz_obj)
luz_obj.rotation_euler = (0.6, 0.2, 0.4)
mundo = bpy.data.worlds.get('mundo') or bpy.data.worlds.new('mundo')
cena.world = mundo
mundo.color = (0.9, 0.9, 0.9)

cena.render.filepath = os.path.join(os.path.dirname(glb), 'rig-teste-pose.png')
bpy.ops.render.render(write_still=True)
print('render de teste em', cena.render.filepath)

# 8. Exporta GLB com texturas embutidas, na pose de descanso (a pose de teste
#    vale só para o render acima).
bpy.ops.object.mode_set(mode='POSE')
for pb in arm_obj.pose.bones:
    pb.rotation_mode = 'XYZ'
    pb.rotation_euler = (0, 0, 0)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_image_format='AUTO', export_animations=False, export_skins=True)
print('glb exportado em', glb)

# 9. Salva o blend com rig.
bpy.ops.wm.save_as_mainfile(filepath=blend.replace('.blend', '-rig.blend'))
