# Rig do CAO com as juntas no lugar e peças rígidas.
#
# Problema medido em 20/12/2026: o esqueleto de fbx-rig.py foi posto para um corpo
# de 0,85 de altura, mas a malha vai até 0,99. Cada osso ficou uma junta abaixo
# (ombro no cotovelo, cotovelo no punho, coxa no joelho), e os pesos suaves
# dobravam as chapas como borracha.
#
# O que este script faz:
# 1. Reposiciona os ossos nos centros das juntas, medidos nas vistas ortográficas
#    de frente e de lado (anéis de cobre do cotovelo, do punho, do joelho e do tornozelo).
# 2. Dá a cada triângulo um osso só, com peso 1,0, e separa as faces na fronteira
#    para que nenhum triângulo estique entre dois ossos.
# 3. Mede as arestas esticadas em poses de teste e exporta o GLB.
#
# Uso, da raiz: blender -b --factory-startup --python scripts/rig-juntas.py
# Depois: node scripts/fbx-boca.mjs (repõe a boca oficial no GLB novo).
import bpy, bmesh, os, math, json
import numpy as np
from mathutils import Vector

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
bpy.ops.wm.open_mainfile(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-preparado-rig.blend")
obj = bpy.data.objects['material']
arma = bpy.data.objects['cao-rig']
me = obj.data
assert arma.matrix_world.is_identity and obj.matrix_world.is_identity, 'esperava transformações cozidas'

# 1. Juntas (Blender: Z para cima, frente em -Y). Lado L em +X; R espelha X.
JUNTAS = {
    'base':        ((0, 0, 0.02), (0, 0, 0.12)),
    'pelvis':      ((0, 0.01, 0.37), (0, 0.01, 0.45)),
    'spine':       ((0, 0.01, 0.45), (0, 0.01, 0.56)),
    'chest':       ((0, 0.01, 0.56), (0, 0.0, 0.69)),
    'neck':        ((0, 0.0, 0.69), (0, -0.01, 0.715)),
    'head':        ((0, -0.01, 0.715), (0, -0.03, 0.98)),
    'shoulder.L':  ((0.06, 0.0, 0.64), (0.195, 0.0, 0.625)),
    'upper_arm.L': ((0.195, 0.0, 0.625), (0.222, 0.03, 0.518)),
    'forearm.L':   ((0.222, 0.03, 0.518), (0.232, 0.01, 0.405)),
    'hand.L':      ((0.232, 0.01, 0.405), (0.235, -0.05, 0.30)),
    'thigh.L':     ((0.083, 0.01, 0.37), (0.08, 0.005, 0.262)),
    'shin.L':      ((0.08, 0.005, 0.262), (0.08, 0.03, 0.108)),
    'foot.L':      ((0.08, 0.03, 0.108), (0.08, -0.10, 0.075)),
}
for nome in list(JUNTAS):
    if nome.endswith('.L'):
        (a, b) = JUNTAS[nome]
        JUNTAS[nome[:-2] + '.R'] = ((-a[0], a[1], a[2]), (-b[0], b[1], b[2]))

bpy.context.view_layer.objects.active = arma
bpy.ops.object.mode_set(mode='EDIT')
for eb in arma.data.edit_bones:
    eb.use_connect = False
for eb in arma.data.edit_bones:
    cabeca, ponta = JUNTAS[eb.name]
    eb.head, eb.tail, eb.roll = Vector(cabeca), Vector(ponta), 0.0
bpy.ops.object.mode_set(mode='OBJECT')

# 2. Rótulo por vértice: candidatos por região, osso mais próximo entre eles.
cos = np.empty(len(me.vertices) * 3)
me.vertices.foreach_get('co', cos)
cos = cos.reshape(-1, 3)
x, z = cos[:, 0], cos[:, 2]
ax = np.abs(x)
nomes = [b.name for b in arma.data.bones]
idx = {n: i for i, n in enumerate(nomes)}

arestas = np.empty(len(me.edges) * 2, dtype=np.int64)
me.edges.foreach_get('vertices', arestas)
arestas = arestas.reshape(-1, 2)

def ilhas(mascara):
    pai = np.arange(len(cos))
    def raiz(i):
        while pai[i] != i:
            pai[i] = pai[pai[i]]
            i = pai[i]
        return i
    for a, b in arestas[mascara[arestas[:, 0]] & mascara[arestas[:, 1]]]:
        ra, rb = raiz(a), raiz(b)
        if ra != rb:
            pai[ra] = rb
    return np.array([raiz(i) for i in range(len(cos))])

# Braço: há um vão real entre tronco e braço em |x| 0,14-0,15. A ilha da faixa
# que contém o meio do antebraço é o braço; acima de 0,47 o braço é o que fica
# fora do tronco.
faixa = (ax > 0.14) & (z > 0.27) & (z < 0.50)
raizes = ilhas(faixa)
BRACO = {}
for lado, s in (('L', 1), ('R', -1)):
    semente = faixa & (s * x > 0.21) & (z > 0.40) & (z < 0.48)
    BRACO[lado] = (faixa & np.isin(raizes, np.unique(raizes[semente]))) | ((s * x > 0.17) & (z >= 0.50) & (z < 0.60))
algum_braco = BRACO['L'] | BRACO['R']

cabeca = ((z > 0.705) & (ax < 0.125)) | (z > 0.78)
perna = ~algum_braco & ~cabeca & (z < 0.37)
tronco = ~algum_braco & ~cabeca & ~perna

candidatos = np.zeros((len(cos), len(nomes)), bool)
candidatos[cabeca, idx['head']] = True
for lado, s in (('L', 1), ('R', -1)):
    meu = (s * x >= 0)
    for n in ('upper_arm', 'forearm', 'hand'):
        candidatos[BRACO[lado], idx[f'{n}.{lado}']] = True
    for n in ('thigh', 'shin', 'foot'):
        candidatos[perna & meu, idx[f'{n}.{lado}']] = True
    # Ombreira: chapa do ombro, fora do eixo e acima do peito.
    candidatos[tronco & meu & (ax > 0.13) & (z > 0.56), idx[f'shoulder.{lado}']] = True
for n in ('pelvis', 'spine', 'chest', 'neck'):
    candidatos[tronco, idx[n]] = True
candidatos[tronco & (ax > 0.13) & (z > 0.56), idx['chest']] = False
sem = ~candidatos.any(axis=1)
candidatos[sem, idx['pelvis']] = True
print('vértices sem região (vão para pelvis):', int(sem.sum()))

heads = np.array([arma.data.bones[n].head_local for n in nomes])
tails = np.array([arma.data.bones[n].tail_local for n in nomes])
dist = np.full((len(cos), len(nomes)), np.inf)
for k in range(len(nomes)):
    ab = tails[k] - heads[k]
    t = np.clip(((cos - heads[k]) @ ab) / max(ab @ ab, 1e-12), 0, 1)
    d = np.linalg.norm(cos - (heads[k] + t[:, None] * ab), axis=1)
    dist[:, k] = np.where(candidatos[:, k], d, np.inf)
rotulo_v = dist.argmin(axis=1)

# 3. Rótulo por face (maioria dos vértices) e suavização por vizinhança de face,
# para não deixar ilhotas de um osso dentro de outro.
bm = bmesh.new()
bm.from_mesh(me)
bm.faces.ensure_lookup_table()
rot_f = np.array([np.bincount([rotulo_v[v.index] for v in f.verts]).argmax() for f in bm.faces])
vizinhos = [[g.index for e in f.edges for g in e.link_faces if g.index != f.index] for f in bm.faces]
for _ in range(4):
    novo = rot_f.copy()
    for i, viz in enumerate(vizinhos):
        if len(viz) >= 3:
            c = np.bincount(rot_f[viz], minlength=len(nomes))
            if c.max() > len(viz) / 2 and c.argmax() != rot_f[i]:
                novo[i] = c.argmax()
    rot_f = novo

# 4. Separa as arestas de fronteira: cada vértice passa a ter um osso só.
fronteira = [e for e in bm.edges if len({rot_f[f.index] for f in e.link_faces}) > 1]
print('arestas de fronteira:', len(fronteira))
rot_layer = bm.faces.layers.int.new('osso')
for f in bm.faces:
    f[rot_layer] = int(rot_f[f.index])
bmesh.ops.split_edges(bm, edges=fronteira)
bm.verts.ensure_lookup_table()
rotulo_final = np.full(len(bm.verts), -1)
conflito = 0
for f in bm.faces:
    for v in f.verts:
        if rotulo_final[v.index] not in (-1, f[rot_layer]):
            conflito += 1
        rotulo_final[v.index] = f[rot_layer]
print('vértices com dois ossos depois da separação:', conflito)

for vg in list(obj.vertex_groups):
    obj.vertex_groups.remove(vg)
grupos = {n: obj.vertex_groups.new(name=n).index for n in nomes}
deform = bm.verts.layers.deform.verify()
for v in bm.verts:
    k = rotulo_final[v.index]
    v[deform].clear()  # o bmesh veio da malha antiga: tira os pesos suaves herdados
    v[deform][grupos[nomes[max(k, idx['pelvis'])]]] = 1.0
bm.faces.layers.int.remove(rot_layer)
bm.to_mesh(me)
bm.free()
me.update()
contagem = {n: int((rotulo_final == idx[n]).sum()) for n in nomes}
print('vértices por osso:', json.dumps(contagem))

# Peças soltas (material.001/.002): seguem rígidas no osso onde já estavam.

# 4b. Rótulas: uma esfera de cobre em cada junta, presa ao osso pai, cobre o corte.
# Raio = percentil 35 da distância dos vértices de fronteira (os duplicados pela
# separação) até o centro da junta. A mediana deixava o punho com bola de 4 cm.
RÓTULAS = [  # (osso filho cuja cabeça é a junta, osso pai que segura a esfera)
    ('upper_arm.L', 'shoulder.L'), ('forearm.L', 'upper_arm.L'), ('hand.L', 'forearm.L'),
    ('upper_arm.R', 'shoulder.R'), ('forearm.R', 'upper_arm.R'), ('hand.R', 'forearm.R'),
    ('thigh.L', 'pelvis'), ('shin.L', 'thigh.L'), ('foot.L', 'shin.L'),
    ('thigh.R', 'pelvis'), ('shin.R', 'thigh.R'), ('foot.R', 'shin.R'),
    ('neck', 'chest'), ('head', 'neck'),
]
co_novo = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co_novo); co_novo = co_novo.reshape(-1, 3)
borda = np.zeros(len(me.vertices), bool)
bmb = bmesh.new(); bmb.from_mesh(me)
for e in bmb.edges:
    if e.is_boundary:
        borda[e.verts[0].index] = borda[e.verts[1].index] = True
bmb.free()
cobre = bpy.data.materials.new('rotula-cobre')
cobre.use_nodes = True
bsdf = cobre.node_tree.nodes['Principled BSDF']
bsdf.inputs['Base Color'].default_value = (0.42, 0.13, 0.04, 1)
bsdf.inputs['Metallic'].default_value = 1.0
bsdf.inputs['Roughness'].default_value = 0.28
raios = {}
for filho, pai in RÓTULAS:
    c = np.array(arma.data.bones[filho].head_local)
    k_f, k_p = idx[filho], idx[pai]
    perto = borda & np.isin(rotulo_final[:len(co_novo)], [k_f, k_p]) & (np.linalg.norm(co_novo - c, axis=1) < 0.06)
    d = np.linalg.norm(co_novo[perto] - c, axis=1)
    r = float(np.percentile(d, 35)) if len(d) >= 8 else 0.02
    r = min(max(r, 0.012), 0.036)
    raios[filho] = round(r, 4)
    bm_s = bmesh.new()
    bmesh.ops.create_uvsphere(bm_s, u_segments=24, v_segments=16, radius=r)
    for v in bm_s.verts:
        v.co += Vector(c)
    malha = bpy.data.meshes.new(f'rotula-{filho}')
    bm_s.to_mesh(malha); bm_s.free()
    for poly in malha.polygons:
        poly.use_smooth = True
    malha.materials.append(cobre)
    esfera = bpy.data.objects.new(f'rotula-{filho}', malha)
    bpy.context.scene.collection.objects.link(esfera)
    g = esfera.vertex_groups.new(name=pai)
    g.add(list(range(len(malha.vertices))), 1.0, 'REPLACE')
    mod = esfera.modifiers.new('Armature', 'ARMATURE'); mod.object = arma
    esfera.parent = arma
print('RAIOS', json.dumps(raios))

# 5. Sonda de esticados: arestas que mudam mais de 2% do comprimento em poses de teste.
POSES = {
    'aceno':    {'upper_arm.R': (0, 0, -115), 'forearm.R': (0, 0, -45)},
    'abertos':  {'upper_arm.L': (0, 0, 80), 'upper_arm.R': (0, 0, -80)},
    'cotovelo': {'forearm.R': (90, 0, 0), 'forearm.L': (90, 0, 0)},
    'agachar':  {'thigh.L': (-60, 0, 0), 'thigh.R': (-60, 0, 0), 'shin.L': (90, 0, 0), 'shin.R': (90, 0, 0)},
    'cabeca':   {'head': (0, 35, 0), 'neck': (10, 0, 0)},
}
ar = np.empty(len(me.edges) * 2, dtype=np.int64)
me.edges.foreach_get('vertices', ar)
ar = ar.reshape(-1, 2)
base_co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', base_co); base_co = base_co.reshape(-1, 3)
l0 = np.linalg.norm(base_co[ar[:, 0]] - base_co[ar[:, 1]], axis=1)
sonda = {}
for pose, giros in POSES.items():
    for pb in arma.pose.bones:
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = [math.radians(a) for a in giros.get(pb.name, (0, 0, 0))]
    bpy.context.view_layer.update()
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    co = np.empty(len(ev.vertices) * 3); ev.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
    l1 = np.linalg.norm(co[ar[:, 0]] - co[ar[:, 1]], axis=1)
    sonda[pose] = int((np.abs(l1 - l0) > 0.02 * np.maximum(l0, 1e-6) + 1e-5).sum())
for pb in arma.pose.bones:
    pb.rotation_euler = (0, 0, 0)
bpy.context.view_layer.update()
print('SONDA', json.dumps(sonda))

obj['rig_sonda_esticados'] = json.dumps(sonda)
bpy.ops.wm.save_as_mainfile(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-rig-juntas.blend")
bpy.ops.export_scene.gltf(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-rig.glb", export_format='GLB',
                          export_image_format='AUTO', export_animations=False, export_skins=True, export_extras=True)
print('RIG JUNTAS OK')
