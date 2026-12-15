# Conserta o rig do corpo: tira a base (pedestal), refaz os pesos por regiao
# anatomica (sem braço puxando perna) e prende as pecas inferiores ao osso
# certo. Salva o .blend e reexporta o GLB do rig.
# Uso: blender -b --factory-startup --python scripts/fbx-conserta-rig.py
import bpy, bmesh, sys, os
import numpy as np

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
bpy.ops.wm.open_mainfile(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-preparado-rig.blend")
obj = bpy.data.objects['material']
arma = bpy.data.objects['cao-rig']
me = obj.data

# 1. Base fora: tudo abaixo de z = 0.0705 e pedestal (os pes comecam aí).
bm = bmesh.new()
bm.from_mesh(me)
bm.verts.ensure_lookup_table()
base = [v for v in bm.verts if v.co.z < 0.0705]
print('base:', len(base), 'vertices de', len(bm.verts))
bmesh.ops.delete(bm, geom=base, context='VERTS')
bm.to_mesh(me)
bm.free()
me.update()
print('corpo sem base:', len(me.vertices), 'vertices')

# 2. Pesos por regiao. Posicoes de bind (medidas no GLB): maos em y 0,31 ao
# lado das coxas (x +-0,08) — a conta 1/d^3 sem regiao puxava a perna pro braço.
cos = np.empty(len(me.vertices) * 3)
me.vertices.foreach_get('co', cos)
cos = cos.reshape(-1, 3)
x, y = cos[:, 0], cos[:, 2]
absx = np.abs(x)

REGIOES = {
    # ossos do centro: so o que esta perto do eixo
    'pelvis':  (absx < 0.17) & (y <= 0.36),
    'spine':   (absx < 0.17) & (y > 0.34) & (y <= 0.46),
    'chest':   (absx < 0.19) & (y > 0.42) & (y <= 0.56),
    'neck':    (absx < 0.12) & (y > 0.52) & (y <= 0.62),
    'head':    y > 0.54,
    # ombros: pad em |x| 0,13-0,20 no alto do tronco
    'shoulder.L': (x > 0.10) & (absx < 0.26) & (y >= 0.46),
    'shoulder.R': (x < -0.10) & (absx < 0.26) & (y >= 0.46),
    # bracos: fora do tronco (|x| >= 0,17 para nao disputar a perna com a mao)
    'upper_arm.L': (x >= 0.17) & (y >= 0.30) & (y <= 0.56),
    'upper_arm.R': (x <= -0.17) & (y >= 0.30) & (y <= 0.56),
    'forearm.L': (x >= 0.17) & (y >= 0.20) & (y <= 0.48),
    'forearm.R': (x <= -0.17) & (y >= 0.20) & (y <= 0.48),
    'hand.L': (x >= 0.17) & (y <= 0.38),
    'hand.R': (x <= -0.17) & (y <= 0.38),
    # pernas: abaixo do quadril, lado certo pelo sinal de x. Sem limite de
    # largura: a bota chega a |x| 0,205 (y 0,07) e o braço nunca desce de
    # y 0,287, então altura decide, não distância ao eixo.
    'thigh.L': ((x >= 0) & (y <= 0.28)) | ((x >= -0.02) & (x <= 0.15) & (y <= 0.34)),
    'thigh.R': ((x < 0) & (y <= 0.28)) | ((x <= 0.02) & (absx <= 0.15) & (y <= 0.34)),
    'shin.L': (x >= 0) & (y <= 0.26),
    'shin.R': (x < 0) & (y <= 0.26),
    'foot.L': (x >= 0) & (y <= 0.16),
    'foot.R': (x < 0) & (y <= 0.16),
}

# 2b. Mascara topologica dos bracos. O corte reto |x| = 0,17 caia dentro do
# braco: o lado de dentro dele (x 0,152-0,17) ficava com pelvis/spine e, com o
# braco erguido, esses triangulos viravam uma "prancha" de 25 cm. Entre o tronco
# (|x| <= 0,13) e o braco ha um vao real em |x| 0,14-0,15 (alturas 0,27-0,47):
# a ilha da malha nessa faixa que contem o meio do braco e o braco inteiro.
# Ela tambem tira a mao da bota (hand.R nao tinha limite de baixo).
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

faixa = (absx > 0.14) & (y > 0.27) & (y < 0.47)
raizes = ilhas(faixa)
BRACO = {}
for lado, sinal in (('L', 1), ('R', -1)):
    semente = faixa & (sinal * x > 0.21) & (y > 0.32) & (y < 0.44)
    BRACO[lado] = faixa & np.isin(raizes, np.unique(raizes[semente]))
    print(f'braco {lado}:', int(BRACO[lado].sum()), 'vertices, x', cos[BRACO[lado], 0].min().round(3), cos[BRACO[lado], 0].max().round(3))
algum_braco = BRACO['L'] | BRACO['R']
for lado, sinal in (('L', 1), ('R', -1)):
    topo = (sinal * x >= 0.17) & (y >= 0.47) & (y <= 0.56)  # junta do ombro
    REGIOES[f'upper_arm.{lado}'] = (BRACO[lado] & (y >= 0.30)) | topo
    REGIOES[f'forearm.{lado}'] = BRACO[lado] & (y <= 0.48)
    REGIOES[f'hand.{lado}'] = BRACO[lado] & (y <= 0.38)
for nome in ('pelvis', 'spine', 'chest', 'neck', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R'):
    REGIOES[nome] = REGIOES[nome] & ~algum_braco

ossos = [o for o in arma.data.bones]
nomes = [o.name for o in ossos]
heads = np.array([o.head_local for o in ossos])
tails = np.array([o.tail_local for o in ossos])

# distancia ponto-segmento, vetorizada
def dist_segmento(pontos, a, b):
    ab = b - a
    comprimento2 = ab @ ab
    if comprimento2 < 1e-12:
        return np.linalg.norm(pontos - a, axis=1)
    t = np.clip(((pontos - a) @ ab) / comprimento2, 0.0, 1.0)
    proj = a + t[:, None] * ab
    return np.linalg.norm(pontos - proj, axis=1)

pesos = np.zeros((len(cos), len(nomes)), dtype=np.float32)
for k, nome in enumerate(nomes):
    regiao = REGIOES.get(nome)
    if regiao is None:
        continue
    d = dist_segmento(cos, heads[k], tails[k])
    pesos[regiao, k] = 1.0 / np.maximum(d[regiao], 1e-4) ** 3

# top 4 por vertice, normalizado, corta abaixo de 1%
top = np.argsort(pesos, axis=1)[:, -4:]
melhores = np.zeros_like(pesos)
linhas = np.arange(len(cos))[:, None]
melhores[linhas, top] = pesos[linhas, top]
soma = melhores.sum(axis=1, keepdims=True)
vivos = soma[:, 0] > 0
melhores[vivos] /= soma[vivos]
melhores[melhores < 0.01] = 0.0
melhores /= np.maximum(melhores.sum(axis=1, keepdims=True), 1e-9)

for vg in list(obj.vertex_groups):
    obj.vertex_groups.remove(vg)
indices = {}
for nome in nomes:
    indices[nome] = obj.vertex_groups.new(name=nome).index

# Pesos por vertice via camada deform do bmesh (vg.add nao aceita lista de pesos).
bm = bmesh.new()
bm.from_mesh(me)
bm.verts.ensure_lookup_table()
deform = bm.verts.layers.deform.verify()
for v in bm.verts:
    linha = melhores[v.index]
    for k in np.nonzero(linha)[0]:
        v[deform][indices[nomes[k]]] = float(linha[k])
bm.to_mesh(me)
bm.free()
me.update()
print('pesos refeitos:', len(nomes), 'grupos')

# 3. Pecas inferiores: o re-parent fica no fbx-prende-pecas.py, que assa as
# coordenadas de mundo e prende por skinning rigido.

# 4. Pose zero e exportacao.
bpy.context.view_layer.objects.active = arma
bpy.ops.object.mode_set(mode='POSE')
for pb in arma.pose.bones:
    pb.rotation_mode = 'XYZ'
    pb.rotation_euler = (0, 0, 0)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.update()

bpy.ops.wm.save_as_mainfile(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-preparado-rig.blend")
bpy.ops.export_scene.gltf(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-rig.glb", export_format='GLB', export_image_format='AUTO', export_animations=False, export_skins=True)
print('CONSERTA OK')
