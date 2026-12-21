"""Roupão v4: gola xale, mangas largas, comprimento até o joelho, pesos de saia.

Uso: blender -b --factory-startup --python scripts/fbx-roupao-v4.py
Antes do Blender, passa pelo portão scripts/roupa-gate.py (direcao/padroes-roupao.md).
Entrada: arte/cao-corpo/cao-corpo-preparado-rig.blend (corpo fechado)
Saídas:  arte/cao-corpo/cao-corpo-roupao-v4.blend
         estudio/provas/corpo-roupao-v4-<pose>.png (descanso, aceno, abertos, apontando)

Modelagem (medidas em direcao/padroes-roupao.md):
- Tronco: para cada altura, o raio do corpo por ângulo (casca do corte) mais a
  folga (8% na cintura e 12% no quadril, do Silk Robe), alisado entre ângulos.
- Saia: do quadril (z 0,30) ao joelho (z 0,20), evasê de 15% sobre as pernas.
- Frente transpassada: a borda esquerda cruza a direita abaixo da cintura; acima
  dela as bordas abrem em V até a nuca, onde a gola xale (tubo achatado) dá a volta.
- Mangas de quimono: cone ao longo do braço, boca larga no punho.
- Pesos: tronco pelos ossos da coluna; saia pela pelve com coxa do lado
  (pesos de saia, sem acompanhar a perna inteira); mangas pelos ossos do braço.
"""
import bpy, bmesh, math, os, subprocess, sys
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
gate = subprocess.run([sys.executable if 'python' in os.path.basename(sys.executable) else 'python3', '-I',
                       os.path.join(ROOT, 'scripts/roupa-gate.py'), os.path.join(ROOT, 'direcao/padroes-roupao.md')],
                      capture_output=True, text=True)
print(gate.stdout.strip())
if gate.returncode != 0:
    sys.exit(1)

bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-preparado-rig.blend'))
corpo = bpy.data.objects['material']
rig = bpy.data.objects['cao-rig']
V = np.array([v.co[:] for v in corpo.data.vertices])

N_ANG = 72                      # divisões em volta
ANG = np.linspace(0, 2 * math.pi, N_ANG, endpoint=False)   # 0 = +x, pi/2 = +y (costas)
CX = 0.0


def raio_corpo(z, larg=0.17, faixa=0.012):
    """Raio máximo do corpo por ângulo numa fatia (só tronco/pernas, sem braço)."""
    m = (np.abs(V[:, 2] - z) < faixa) & (np.abs(V[:, 0]) < larg)
    p = V[m]
    cy = 0.5 * (p[:, 1].min() + p[:, 1].max())
    a = np.arctan2(p[:, 1] - cy, p[:, 0]) % (2 * math.pi)
    r = np.hypot(p[:, 0], p[:, 1] - cy)
    out = np.zeros(N_ANG)
    idx = (a / (2 * math.pi) * N_ANG).astype(int) % N_ANG
    np.maximum.at(out, idx, r)
    for _ in range(2):                      # preenche bins vazios
        vazio = out == 0
        out[vazio] = np.maximum(np.roll(out, 1), np.roll(out, -1))[vazio]
    for _ in range(6):                      # alisa: tecido não entra em reentrâncias
        out = np.maximum(out, 0.25 * np.roll(out, 1) + 0.5 * out + 0.25 * np.roll(out, -1))
    return out, cy


# alturas dos anéis (de cima para baixo) e folga em fração do raio
ALTURAS = [0.60, 0.58, 0.55, 0.52, 0.49, 0.46, 0.43, 0.40, 0.37, 0.34, 0.31, 0.28, 0.25, 0.22, 0.20]
Z_CINTURA = 0.42
aneis = []
for z in ALTURAS:
    if z >= 0.30:
        r, cy = raio_corpo(z)
        folga = 0.08 if z >= 0.38 else 0.12
        r = r * (1 + folga) + 0.012
    else:
        r, cy = raio_corpo(0.30)
        r = r * 1.12 + 0.012
        r = r * (1 + 0.15 * (0.30 - z) / 0.10)   # evasê da saia
    if z > 0.52:                              # ombro desce para o pescoço
        r = r * (1 - 0.9 * (z - 0.52) / 0.08 * 0.35)
    aneis.append((z, r, cy))
# o anel da cintura fica justo pela faixa
for i, (z, r, cy) in enumerate(aneis):
    if abs(z - Z_CINTURA) < 0.02:
        aneis[i] = (z, r * 0.97, cy)


def abertura(z):
    """Meia-largura angular da abertura frontal (rad). Negativa = transpasse."""
    if z >= Z_CINTURA:
        return -0.25 + 0.95 * (z - Z_CINTURA) / (0.60 - Z_CINTURA)   # V até a nuca
    return -0.25                                                        # transpasse


FRENTE = 1.5 * math.pi     # -y é frente
mat_veludo = bpy.data.materials.new('veludo vinho')
mat_veludo.use_nodes = True
pr = mat_veludo.node_tree.nodes['Principled BSDF']
pr.inputs['Base Color'].default_value = (0.16, 0.012, 0.03, 1)
pr.inputs['Roughness'].default_value = 0.85
pr.inputs['Sheen Weight'].default_value = 0.8
pr.inputs['Sheen Tint'].default_value = (0.8, 0.35, 0.4, 1)
# veludo: pelo fino (ruído miúdo) e dobras verticais largas (onda), só no bump
nt = mat_veludo.node_tree
coord = nt.nodes.new('ShaderNodeTexCoord')
pelo = nt.nodes.new('ShaderNodeTexNoise'); pelo.inputs['Scale'].default_value = 900; pelo.inputs['Detail'].default_value = 2
onda = nt.nodes.new('ShaderNodeTexWave'); onda.wave_type = 'BANDS'; onda.bands_direction = 'X'
onda.inputs['Scale'].default_value = 9; onda.inputs['Distortion'].default_value = 6; onda.inputs['Detail Scale'].default_value = 1.5
nt.links.new(coord.outputs['Object'], pelo.inputs['Vector']); nt.links.new(coord.outputs['Object'], onda.inputs['Vector'])
soma = nt.nodes.new('ShaderNodeMath'); soma.operation = 'MULTIPLY_ADD'
nt.links.new(onda.outputs['Fac'], soma.inputs[0]); soma.inputs[1].default_value = 1.0
nt.links.new(pelo.outputs['Fac'], soma.inputs[2])
bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35; bump.inputs['Distance'].default_value = 0.004
nt.links.new(soma.outputs['Value'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], pr.inputs['Normal'])
# variação de cor do veludo: mais claro onde a dobra sobe
mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
mix.inputs['A'].default_value = (0.11, 0.008, 0.022, 1); mix.inputs['B'].default_value = (0.22, 0.02, 0.045, 1)
nt.links.new(onda.outputs['Fac'], mix.inputs['Factor']); nt.links.new(mix.outputs['Result'], pr.inputs['Base Color'])
mat_ouro = bpy.data.materials.new('latão')
mat_ouro.use_nodes = True
po = mat_ouro.node_tree.nodes['Principled BSDF']
po.inputs['Base Color'].default_value = (0.62, 0.44, 0.17, 1)
po.inputs['Metallic'].default_value = 1.0
po.inputs['Roughness'].default_value = 0.35
mat_faixa = bpy.data.materials.new('veludo escuro')
mat_faixa.use_nodes = True
pf = mat_faixa.node_tree.nodes['Principled BSDF']
pf.inputs['Base Color'].default_value = (0.13, 0.015, 0.035, 1)
pf.inputs['Roughness'].default_value = 0.8
pf.inputs['Sheen Weight'].default_value = 0.0


def ponto(z, r, cy, t):
    """t: ângulo absoluto; raio interpolado no anel."""
    k = (t % (2 * math.pi)) / (2 * math.pi) * N_ANG
    i0 = int(k) % N_ANG
    f = k - int(k)
    rr = r[i0] * (1 - f) + r[(i0 + 1) % N_ANG] * f
    return Vector((rr * math.cos(t), cy + rr * math.sin(t), z))


# 1. Corpo do roupão: grade aberta na frente. Coluna j vai da borda direita
# (lado -x do CAO, sobreposta) à borda esquerda, dando a volta pelas costas.
NJ = 64
bm = bmesh.new()
grade = []
bordas = {'dir': [], 'esq': []}
for z, r, cy in aneis:
    a = abertura(z)
    ini = FRENTE + a          # borda esquerda do CAO (x+) parte da frente
    fim = FRENTE + 2 * math.pi - a
    linha = []
    for j in range(NJ + 1):
        t = ini + (fim - ini) * j / NJ
        p = ponto(z, r, cy, t)
        # o painel de cima no transpasse fica 6 mm para fora
        if a < 0 and j > NJ * 0.9:
            p = p + (p - Vector((0, cy, z))).normalized() * 0.006
        linha.append(bm.verts.new(p))
    grade.append(linha)
    bordas['esq'].append(linha[0].co.copy())
    bordas['dir'].append(linha[-1].co.copy())
for i in range(len(grade) - 1):
    for j in range(NJ):
        bm.faces.new((grade[i][j], grade[i][j + 1], grade[i + 1][j + 1], grade[i + 1][j]))
# espessura do tecido
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
me = bpy.data.meshes.new('roupao-corpo')
bm.to_mesh(me)
roupao = bpy.data.objects.new('roupão v4', me)
bpy.context.scene.collection.objects.link(roupao)
me.materials.append(mat_veludo)
for p in me.polygons:
    p.use_smooth = True


def tubo(nome, pontos, raios, voltas=16, mat=None, achata=1.0):
    bm = bmesh.new()
    aneis_t = []
    for k, (c, r) in enumerate(zip(pontos, raios)):
        d = (pontos[min(k + 1, len(pontos) - 1)] - pontos[max(k - 1, 0)]).normalized()
        u = d.orthogonal().normalized()
        w = d.cross(u)
        aneis_t.append([bm.verts.new(c + (u * math.cos(2 * math.pi * s / voltas) * achata + w * math.sin(2 * math.pi * s / voltas)) * r)
                        for s in range(voltas)])
    for a, b in zip(aneis_t, aneis_t[1:]):
        for s in range(voltas):
            bm.faces.new((a[s], a[(s + 1) % voltas], b[(s + 1) % voltas], b[s]))
    m = bpy.data.meshes.new(nome)
    bm.to_mesh(m)
    o = bpy.data.objects.new(nome, m)
    bpy.context.scene.collection.objects.link(o)
    m.materials.append(mat)
    for p in m.polygons:
        p.use_smooth = True
    return o


# 2. Gola xale: tubo achatado ao longo da borda esquerda, nuca e borda direita,
# do transpasse (cintura) para cima; dourado fino na beira.
i_cint = min(range(len(aneis)), key=lambda i: abs(aneis[i][0] - Z_CINTURA))
esq = [p for p in bordas['esq'][:i_cint + 1]]          # de cima (nuca) à cintura
dir_ = [p for p in bordas['dir'][:i_cint + 1]]
z0, r0, cy0 = aneis[0]
nuca = [ponto(z0, r0, cy0, FRENTE + abertura(z0) + (2 * math.pi - 2 * abertura(z0)) * s / 12) for s in range(1, 12)]
caminho = list(reversed(esq)) + nuca + dir_
caminho = [p + (p - Vector((0, cy0, p.z))).normalized() * 0.01 for p in caminho]
raios_gola = [0.028 - 0.016 * abs(p.z - 0.60) / (0.60 - Z_CINTURA) for p in caminho]
gola = tubo('gola xale', caminho, raios_gola, voltas=14, mat=mat_veludo, achata=0.45)
debrum = tubo('debrum', [p + (p - Vector((0, cy0, p.z))).normalized() * 0.012 for p in caminho],
              [0.004] * len(caminho), voltas=8, mat=mat_ouro)

# 3. Mangas de quimono: do ombro ao punho, boca larga; debrum no punho.
mangas = []
for lado in ('L', 'R'):
    ua = rig.data.bones[f'upper_arm.{lado}']
    fa = rig.data.bones[f'forearm.{lado}']
    a = rig.matrix_world @ ua.head_local
    b = rig.matrix_world @ fa.head_local
    c = rig.matrix_world @ fa.tail_local
    sx = 1 if lado == 'L' else -1
    ombro = a + Vector((-0.04 * sx, 0, 0.02))
    pts = [ombro.lerp(b, t) for t in (0, 0.33, 0.66, 1)] + [b.lerp(c, t) for t in (0.33, 0.66, 0.92)]
    raios = [0.064, 0.058, 0.054, 0.052, 0.050, 0.049, 0.050]
    m = tubo(f'manga.{lado}', pts, raios, voltas=20, mat=mat_veludo)
    cp = b.lerp(c, 0.92)
    p = tubo(f'punho.{lado}', [cp - (c - b).normalized() * 0.006, cp + (c - b).normalized() * 0.004], [0.053, 0.053], voltas=20, mat=mat_ouro)
    mangas += [(m, lado), (p, lado)]

# 4. Faixa: anel na cintura com nó e duas pontas caídas à esquerda do centro.
zc, rc, cyc = aneis[i_cint]
anel = [ponto(zc, rc * 1.03 + 0.008, cyc, t) for t in np.linspace(0, 2 * math.pi, 49)]
faixa = tubo('faixa', anel, [0.016] * len(anel), voltas=10, mat=mat_faixa, achata=0.4)
no_c = ponto(zc, rc * 1.03 + 0.02, cyc, FRENTE + 0.35)
no = tubo('nó', [no_c + Vector((0, -0.002, 0.012)), no_c + Vector((0, -0.012, 0)), no_c + Vector((0, -0.002, -0.012))],
          [0.012, 0.02, 0.012], voltas=10, mat=mat_faixa)
pontas = [tubo(f'ponta{k}', [no_c + Vector((dx * 0.3, -0.012, -0.01)), no_c + Vector((dx, -0.008, -0.07)), no_c + Vector((dx * 1.3, -0.006, -0.13))],
               [0.013, 0.012, 0.011], voltas=8, mat=mat_faixa, achata=0.35) for k, dx in ((0, 0.012), (1, -0.018))]


# 5. Pesos.
def pesa(obj, fn):
    for b in rig.data.bones:
        if b.name not in obj.vertex_groups:
            obj.vertex_groups.new(name=b.name)
    for v in obj.data.vertices:
        co = obj.matrix_world @ v.co
        for nome, w in fn(co).items():
            if w > 0:
                obj.vertex_groups[nome].add([v.index], w, 'REPLACE')
    obj.parent = rig
    mod = obj.modifiers.new('Armadura do cao', 'ARMATURE')
    mod.object = rig


def suave(z, a, b):
    t = min(max((z - a) / (b - a), 0), 1)
    return t * t * (3 - 2 * t)


def peso_tronco(co):
    z = co.z
    if z < 0.30:                         # saia: pelve segura, coxa do lado puxa pouco
        lado = 'L' if co.x > 0 else 'R'
        lat = min(abs(co.x) / 0.10, 1.0)
        coxa = 0.35 * lat * (1 - suave(z, 0.20, 0.30) * 0.6)
        return {'pelvis': 1 - coxa, f'thigh.{lado}': coxa}
    if z < 0.36:
        return {'pelvis': 1.0}
    if z < 0.44:
        s = suave(z, 0.36, 0.44)
        return {'pelvis': 1 - s, 'spine': s} if z < 0.40 else {'spine': 1.0}
    s = suave(z, 0.44, 0.55)
    d = {'spine': 1 - s, 'chest': s}
    lado = 'L' if co.x > 0 else 'R'
    if z > 0.50 and abs(co.x) > 0.12:    # ombro do roupão acompanha o ombro
        o = min((abs(co.x) - 0.12) / 0.06, 1) * 0.6
        d = {k: w * (1 - o) for k, w in d.items()}
        d[f'shoulder.{lado}'] = o
    if z > 0.58:
        d = {k: w * 0.7 for k, w in d.items()}
        d['neck'] = 0.3
    return d


def peso_manga(lado):
    ua = rig.data.bones[f'upper_arm.{lado}']
    fa = rig.data.bones[f'forearm.{lado}']
    a = rig.matrix_world @ ua.head_local
    b = rig.matrix_world @ fa.head_local
    c = rig.matrix_world @ fa.tail_local
    def fn(co):
        t = (co - a).dot((b - a).normalized()) / (b - a).length   # 0 ombro, 1 cotovelo
        # manga presa só ao braço (sem osso do ombro): misturar com o ombro
        # esticava 47 a 89 vértices ao erguer o braço (sonda de 2026-12-18)
        s_ = suave(t, 0.75, 1.25)       # cotovelo: passa do braço ao antebraço
        return {f'upper_arm.{lado}': 1 - s_, f'forearm.{lado}': s_}
    return fn


for o in [roupao, gola, debrum, faixa, no] + pontas:
    pesa(o, peso_tronco)
for o, lado in mangas:
    pesa(o, peso_manga(lado))


def transfere(obj):
    # Pesos do corpo pela face mais próxima (interpolada), suavizados; a saia
    # (z < 0,30) volta aos pesos de saia, que não seguem a perna inteira.
    saia = {v.index: {g.group: g.weight for g in v.groups} for v in obj.data.vertices if (obj.matrix_world @ v.co).z < 0.30}
    dt = obj.modifiers.new('Pesos do corpo', 'DATA_TRANSFER')
    dt.object = corpo
    dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}
    dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'
    dt.layers_vgroup_select_dst = 'NAME'
    obj.modifiers.move(len(obj.modifiers) - 1, 0)
    for x in bpy.context.view_layer.objects:
        x.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=dt.name)
    # suaviza (4 passos, metade própria e metade média dos vizinhos) e normaliza
    nv, ng = len(obj.data.vertices), len(obj.vertex_groups)
    W = np.zeros((nv, ng))
    for v in obj.data.vertices:
        for g in v.groups:
            W[v.index, g.group] = g.weight
    ed = np.array([e.vertices[:] for e in obj.data.edges])
    grau = np.bincount(ed.ravel(), minlength=nv)[:, None].clip(1)
    for _ in range(4):
        soma = np.zeros_like(W)
        np.add.at(soma, ed[:, 0], W[ed[:, 1]])
        np.add.at(soma, ed[:, 1], W[ed[:, 0]])
        W = 0.5 * W + 0.5 * soma / grau
    W /= W.sum(1, keepdims=True).clip(1e-9)
    for gi, g in enumerate(obj.vertex_groups):
        g.remove(list(range(nv)))
        for i in np.nonzero(W[:, gi] > 1e-3)[0]:
            g.add([int(i)], float(W[i, gi]), 'REPLACE')
    for i, pesos in saia.items():
        for g in obj.vertex_groups:
            g.remove([i])
        for gi, w in pesos.items():
            obj.vertex_groups[gi].add([i], w, 'REPLACE')


# transfere() existe, mas piora (o corpo estica no ombro): 254 a 477 vértices
# esticados contra 59 a 114 com os pesos procedurais (sonda de 2026-12-18).
TRANSFERIR_DO_CORPO = False
if TRANSFERIR_DO_CORPO:
    for o in [roupao, gola, debrum, faixa, no] + pontas + [m for m, _ in mangas]:
        transfere(o)
# espessura e suavização só no corpo do roupão (depois da armadura)
sol = roupao.modifiers.new('Espessura', 'SOLIDIFY')
sol.thickness = 0.004
sol.offset = 1
for o in [roupao] + [m for m, _ in mangas[::2]]:
    o.modifiers.new('Suaviza', 'SUBSURF').levels = 1

for o in bpy.data.objects:
    o.select_set(False)
pecas = [roupao, gola, debrum, faixa, no] + pontas + [m for m, _ in mangas]
for o in pecas:
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        if m.type != 'ARMATURE':
            bpy.ops.object.modifier_apply(modifier=m.name)
    o.select_set(True)
bpy.context.view_layer.objects.active = roupao
bpy.ops.object.join()
roupao.name = 'uniforme-roupao'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-roupao-v4.blend'))
for o in bpy.data.objects:
    o.select_set(o.type in ('MESH', 'ARMATURE'))
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-roupao-v4.glb'), export_format='GLB',
                          use_selection=True, export_image_format='AUTO', export_animations=False, export_skins=True)
print('GLB OK')

# 6. Provas das 4 poses (mesmas rotações de scripts/fbx-poses.py), câmera de frente.
for o in bpy.data.objects:
    if o.type == 'CAMERA' or o.type == 'LIGHT':
        bpy.data.objects.remove(o)
cam = bpy.data.objects.new('câmera v4', bpy.data.cameras.new('câmera v4'))
cam.data.lens = 50
cam.location = (0.35, -2.0, 0.62)
bpy.context.scene.collection.objects.link(cam)
alvo = Vector((0, 0, 0.52))
cam.rotation_euler = (alvo - cam.location).to_track_quat('-Z', 'Y').to_euler()
for rot, e in (((0.7, 0.2, 0.5), 3.0), ((1.2, 0, -2.4), 1.2)):
    l = bpy.data.objects.new('luz', bpy.data.lights.new('luz', 'SUN'))
    l.data.energy = e
    l.rotation_euler = rot
    bpy.context.scene.collection.objects.link(l)
cena = bpy.context.scene
cena.camera = cam
w = bpy.data.worlds.new('mundo'); w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.06, 0.07, 0.07, 1)
cena.world = w
cena.render.engine = 'CYCLES'
cena.cycles.samples = 48
cena.cycles.use_denoising = True
cena.render.resolution_x, cena.render.resolution_y = 800, 1000
cena.view_settings.view_transform = 'AgX'

POSES = {
    'descanso': {},
    # mesmos ângulos de estudio/src/corpo.js (Z abre para o lado: R +, L -)
    'aceno': {'upper_arm.R': (0, 0, 115), 'forearm.R': (0, 0, 45)},
    'abertos': {'upper_arm.L': (0, 0, -80), 'upper_arm.R': (0, 0, 80)},
    'apontando': {'upper_arm.R': (0, 0, 90), 'head': (0, 0, -20)},
}
for nome, rots in POSES.items():
    for pb in rig.pose.bones:
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = (0, 0, 0)
    for osso, r in rots.items():
        rig.pose.bones[osso].rotation_euler = tuple(math.radians(x) for x in r)
    bpy.context.view_layer.update()
    cena.render.filepath = os.path.join(ROOT, f'estudio/provas/corpo-roupao-v4-{nome}.png')
    bpy.ops.render.render(write_still=True)
    print('PROVA OK', nome)
