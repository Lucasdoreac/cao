"""Piloto estático de roupa como geometria própria, sem casca extraída da armadura.

Uso: Blender 5.3 -b --python scripts/fbx-roupao-estatico.py
Saídas: arte/cao-corpo/cao-corpo-roupao-estatico.blend e
        estudio/provas/corpo-roupao-estatico.png
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-preparado-rig.blend')
SAIDA_BLEND = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-roupao-estatico.blend')
SAIDA_PNG = os.path.join(ROOT, 'estudio/provas/corpo-roupao-estatico.png')
bpy.ops.wm.open_mainfile(filepath=BASE)

corpo = bpy.data.objects['material']
origem = [corpo.matrix_world @ v.co for v in corpo.data.vertices]


def percentil(valores, q):
    ordenados = sorted(valores)
    return ordenados[min(len(ordenados) - 1, int(round((len(ordenados) - 1) * q)))]


# Perfis medidos no tronco da malha-base; uma folga fixa de 1,2 cm mantém a
# superfície de tecido separada. Nenhuma face/rebite da armadura é copiada.
perfil = []
for z in [0.315, 0.34, 0.365, 0.39, 0.415, 0.44, 0.465, 0.49, 0.515, 0.54, 0.565, 0.59, 0.615, 0.64]:
    faixa = [v for v in origem if abs(v.z - z) <= 0.012 and abs(v.x) <= 0.145]
    if len(faixa) < 20:
        faixa = sorted((v for v in origem if abs(v.x) <= 0.145), key=lambda v: abs(v.z - z))[:80]
    rx = min(0.17, max(abs(v.x) for v in faixa) + 0.012)
    y0, y1 = percentil([v.y for v in faixa], 0.03), percentil([v.y for v in faixa], 0.97)
    perfil.append((z, rx, (y1 - y0) / 2 + 0.012, (y0 + y1) / 2))


def perfil_em(z):
    for a, b in zip(perfil, perfil[1:]):
        if a[0] <= z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return tuple(x + (y - x) * t for x, y in zip(a[1:], b[1:]))
    return perfil[0][1:] if z < perfil[0][0] else perfil[-1][1:]


def material_veludo():
    m = bpy.data.materials.new('Tecido | veludo vinho com pinceladas')
    m.diffuse_color = (0.16, 0.012, 0.035, 1)
    m.use_nodes = True
    ns, links = m.node_tree.nodes, m.node_tree.links
    bs = ns.get('Principled BSDF')
    bs.inputs['Roughness'].default_value = 0.78
    bs.inputs['Metallic'].default_value = 0.0
    if 'Sheen Weight' in bs.inputs:
        bs.inputs['Sheen Weight'].default_value = 0.52
        bs.inputs['Sheen Roughness'].default_value = 0.42
        bs.inputs['Sheen Tint'].default_value = (0.72, 0.22, 0.31, 1)
    tex = ns.new('ShaderNodeTexCoord')
    escala = ns.new('ShaderNodeVectorMath')
    escala.operation = 'MULTIPLY'
    escala.inputs[1].default_value = (19, 4, 1.2)
    noise = ns.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 2.4
    noise.inputs['Detail'].default_value = 2.0
    noise.inputs['Roughness'].default_value = 0.66
    ramp = ns.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = (0.055, 0.004, 0.014, 1)
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = (0.25, 0.028, 0.064, 1)
    bump = ns.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.07
    bump.inputs['Distance'].default_value = 0.002
    links.new(tex.outputs['Generated'], escala.inputs[0])
    links.new(escala.outputs['Vector'], noise.inputs['Vector'])
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bs.inputs['Base Color'])
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bs.inputs['Normal'])
    return m


def material_latao():
    m = bpy.data.materials.new('Latão velho | friso modelado')
    m.diffuse_color = (0.48, 0.24, 0.065, 1)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (0.48, 0.24, 0.065, 1)
    bs.inputs['Metallic'].default_value = 0.72
    bs.inputs['Roughness'].default_value = 0.36
    return m


veludo = material_veludo()
latao = material_latao()


def malha(nome, vertices, faces, material, espessura=0.004):
    mesh = bpy.data.meshes.new(nome)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(nome, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    if espessura:
        solid = obj.modifiers.new('Bainha com espessura', 'SOLIDIFY')
        solid.thickness = espessura
        solid.offset = 0.0
    return obj


# Casaco em painéis ovais contínuos, com uma abertura frontal estreita. Os
# anéis vêm de perfis do tronco, e não das faces trianguladas do robô.
passos_ang = 64
inicio, fim = 0.20, math.tau - 0.20
angulos = [inicio + (fim - inicio) * i / passos_ang for i in range(passos_ang + 1)]
vertices, faces = [], []
for z, rx, ry, cy in perfil:
    for ang in angulos:
        vertices.append((rx * math.sin(ang), cy - ry * math.cos(ang), z))
for r in range(len(perfil) - 1):
    for a in range(passos_ang):
        i = r * (passos_ang + 1) + a
        faces.append((i, i + 1, i + passos_ang + 2, i + passos_ang + 1))
casaco = malha('roupao-corpo | painéis de tecido próprios', vertices, faces, veludo, 0.006)


def manga(lado):
    # Tubo de tecido independente dos rebites, tangente ao braço em repouso.
    xval = [0.155, 0.195, 0.222, 0.244]
    zval = [0.535, 0.475, 0.395, 0.315]
    yval = [-0.008, -0.012, -0.010, -0.004]
    raios = [0.086, 0.074, 0.064, 0.052]
    centros, rs = [], []
    for seg in range(3):
        for j in range(6):
            t = j / 6
            centros.append(Vector((lado * (xval[seg] + (xval[seg + 1] - xval[seg]) * t), yval[seg] + (yval[seg + 1] - yval[seg]) * t, zval[seg] + (zval[seg + 1] - zval[seg]) * t)))
            rs.append(raios[seg] + (raios[seg + 1] - raios[seg]) * t)
    centros.append(Vector((lado * xval[-1], yval[-1], zval[-1])))
    rs.append(raios[-1])
    v, f = [], []
    lados_tubo = 24
    for i, c in enumerate(centros):
        tang = (centros[min(i + 1, len(centros) - 1)] - centros[max(0, i - 1)]).normalized()
        frente = Vector((0, 1, 0))
        eixo_a = (frente - tang * frente.dot(tang)).normalized()
        eixo_b = tang.cross(eixo_a).normalized()
        for k in range(lados_tubo):
            a = math.tau * k / lados_tubo
            p = c + rs[i] * (eixo_a * math.cos(a) + eixo_b * math.sin(a))
            v.append(tuple(p))
    for i in range(len(centros) - 1):
        for k in range(lados_tubo):
            a = i * lados_tubo + k
            b = i * lados_tubo + (k + 1) % lados_tubo
            f.append((a, b, b + lados_tubo, a + lados_tubo))
    return malha(f'manga-{lado:+d} | tecido próprio', v, f, veludo, 0.004)


for lado in (-1, 1):
    manga(lado)


def curva(nome, pontos, material, raio):
    data = bpy.data.curves.new(nome, 'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 2
    data.bevel_depth = raio
    data.bevel_resolution = 3
    spline = data.splines.new('POLY')
    spline.points.add(len(pontos) - 1)
    for p, co in zip(spline.points, pontos):
        p.co = (*co, 1)
    obj = bpy.data.objects.new(nome, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


# Frisos em tubos sólidos separados: duas lapelas, cintura e barra contínuas.
for lado in (-1, 1):
    linha = []
    for i in range(21):
        t = i / 20
        z = 0.635 - 0.18 * t
        x = lado * (0.025 + 0.042 * t)
        rx, ry, cy = perfil_em(z)
        y = cy - ry * math.sqrt(max(0.05, 1 - (x / rx) ** 2)) - 0.008
        linha.append((x, y, z))
    curva(f'debrum V {lado:+d}', linha, latao, 0.0028)


def anel(z, nome, raio=0.0028):
    rx, ry, cy = perfil_em(z)
    ps = [(rx * math.sin(a), cy - ry * math.cos(a), z) for a in [math.tau * i / 96 for i in range(97)]]
    curva(nome, ps, latao, raio)


anel(0.435, 'faixa de latão na cintura')
anel(0.322, 'friso contínuo da barra')

# Botões pequenos e separados do tecido, sem herdar os rebites do torso.
for z in (0.475, 0.515, 0.555):
    rx, ry, cy = perfil_em(z)
    y = cy - ry - 0.014
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.009, location=(0.034, y, z))
    botao = bpy.context.object
    botao.name = f'botão de latão {z:.3f}'
    botao.data.materials.append(latao)
    for p in botao.data.polygons:
        p.use_smooth = True


# Câmera e luzes só para a revisão da arte estática. A cena não cria keyframes.
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.resolution_x = 640
scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = False
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = 0.0
scene.view_settings.gamma = 1.0
scene.render.filepath = SAIDA_PNG
scene.world.color = (0.05, 0.05, 0.05)
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.05, 0.05, 0.05, 1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.05

# A cena-base já traz uma Sun e uma câmera. A cópia usa apenas as áreas novas
# e reaproveita a câmera existente; nada disso é salvo de volta no arquivo-base.
luzes_herdadas = [o for o in scene.objects if o.type == 'LIGHT']
for luz in luzes_herdadas:
    luz.hide_render = True

def area(nome, pos, cor, energia, tamanho):
    data = bpy.data.lights.new(nome, 'AREA')
    data.energy = energia
    data.shape = 'DISK'
    data.size = tamanho
    data.color = cor
    obj = bpy.data.objects.new(nome, data)
    bpy.context.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (Vector((0, 0, 0.5)) - obj.location).to_track_quat('-Z', 'Y').to_euler()

area('luz fria de volume', (-1.4, -1.8, 1.35), (0.55, 0.72, 1.0), 38, 1.2)
area('luz quente de cobre', (1.2, -1.0, 0.95), (1.0, 0.56, 0.27), 46, 0.8)
area('recorte azul', (0.0, 0.8, 1.35), (0.18, 0.45, 1.0), 52, 0.7)

camera = next((o for o in scene.objects if o.type == 'CAMERA'), None)
if camera is None:
    camera_data = bpy.data.cameras.new('câmera estática corpo inteiro')
    camera = bpy.data.objects.new('câmera estática corpo inteiro', camera_data)
    bpy.context.collection.objects.link(camera)
camera.name = 'câmera estática corpo inteiro'
camera_data = camera.data
camera.data.name = 'câmera estática corpo inteiro'
camera.location = (0.42, -2.8, 1.02)
alvo = Vector((0, 0, 0.52))
camera.rotation_euler = (alvo - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera_data.type = 'ORTHO'
camera_data.ortho_scale = 1.15
scene.camera = camera
scene.render.image_settings.color_mode = 'RGBA'
os.makedirs(os.path.dirname(SAIDA_BLEND), exist_ok=True)
os.makedirs(os.path.dirname(SAIDA_PNG), exist_ok=True)
print('RENDER_SETUP', 'base_light_hidden', [o.name for o in luzes_herdadas], 'areas_w', [38, 46, 52], 'world_strength', 0.05, 'view', scene.view_settings.view_transform, 'exposure', scene.view_settings.exposure, 'active_camera', scene.camera.name if scene.camera else None)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=SAIDA_BLEND)
bpy.ops.render.render(write_still=True)
print('ROUPAO ESTATICO', SAIDA_BLEND, SAIDA_PNG, 'anéis', len(perfil), 'vértices de roupa', len(casaco.data.vertices))
