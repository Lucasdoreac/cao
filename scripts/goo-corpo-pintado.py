"""Importa o rig GLB no Blender Goo 4.1 e gera um quadro NPR editável.

Executar no console Python da interface Goo 4.1:
exec(compile(open('/caminho/do/repo/scripts/goo-corpo-pintado.py').read(), 'goo-corpo-pintado.py', 'exec'))
"""
import bpy
import json
import math
import os
from mathutils import Vector

# __file__ não é definido quando o script é executado pelo console do Blender.
ROOT = '/Users/lucascardoso/.paseo/worktrees/3sq38sfp/cao-corpo-inteiro'
ENTRADA = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-rig.glb')
# CAO_SAIDA_SUFIXO separa execuções fora do Goo (ex.: '-vanilla41'); vazio = nomes do Goo.
SUFIXO = os.environ.get('CAO_SAIDA_SUFIXO', '')
SAIDA_BLEND = os.path.join(ROOT, f'arte/cao-corpo/cao-corpo-goo-estatico{SUFIXO}.blend')
SAIDA_PNG = os.path.join(ROOT, f'estudio/provas/cao-corpo-goo-estatico{SUFIXO}.png')
RELATORIO = os.path.join(ROOT, f'direcao/cao-corpo-goo-estatico{SUFIXO}.json')

bpy.ops.wm.read_factory_settings(use_empty=True)
# Goo 4.1 traz io_scene_gltf2 mais novo que bpy_extras.io_utils: falta poll_file_object_drop
# (só usada para arrastar arquivos na UI). Shim mínimo, testado no piloto do Goo.
import bpy_extras.io_utils as _io_utils
if not hasattr(_io_utils, 'poll_file_object_drop'):
    _io_utils.poll_file_object_drop = lambda context: False
# Reativa sempre: no arranque o add-on já falhou antes do shim, e o operador some.
import addon_utils
addon_utils.disable('io_scene_gltf2', default_set=False)
addon_utils.enable('io_scene_gltf2', default_set=True, handle_error=lambda e: print('GLTF_ENABLE_ERR', e))
bpy.ops.import_scene.gltf(filepath=ENTRADA, import_pack_images=True, guess_original_bind_pose=False)

# O importador glTF cria formas de osso (Icosphere) na coleção 'glTF_not_exported';
# não são do personagem: ficam fora do render e da caixa usada para enquadrar.
auxiliares = [o for o in bpy.context.scene.objects
              if any(c.name.startswith('glTF_not_exported') for c in o.users_collection)]
for o in auxiliares:
    o.hide_render = True
malhas = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o not in auxiliares]
armatures = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE']
if not malhas or not armatures:
    raise RuntimeError(f'GLB importado sem malhas/armature: {len(malhas)} malhas, {len(armatures)} armatures')


def fonte_cor(bsdf, material):
    socket = bsdf.inputs['Base Color']
    if socket.is_linked:
        link = socket.links[0]
        return link.from_socket
    valor = socket.default_value[:]
    node = material.node_tree.nodes.new('ShaderNodeRGB')
    node.outputs['Color'].default_value = valor
    return node.outputs['Color']


def material_pintado(original):
    material = original.copy()
    material.name = f'{original.name} | CAO pintado Goo'
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        raise RuntimeError(f'Material sem Principled BSDF: {original.name}')
    fonte = fonte_cor(bsdf, material)

    # Bandas duras em duas cores, com base no material original do GLB.
    diffuse = nodes.new('ShaderNodeBsdfDiffuse')
    diffuse.name = 'Luz difusa para bandas'
    diffuse.inputs['Color'].default_value = (1, 1, 1, 1)
    shader_rgb = nodes.new('ShaderNodeShaderToRGB')
    shader_rgb.name = 'Luz em cor'
    cinza = nodes.new('ShaderNodeRGBToBW')
    corte = nodes.new('ShaderNodeMath')
    corte.operation = 'GREATER_THAN'
    corte.inputs[1].default_value = 0.42
    sombra = nodes.new('ShaderNodeMixRGB')
    sombra.blend_type = 'MULTIPLY'
    sombra.inputs[0].default_value = 1.0
    sombra.inputs[2].default_value = (0.48, 0.53, 0.56, 1)
    luz = nodes.new('ShaderNodeMixRGB')
    luz.blend_type = 'MULTIPLY'
    luz.inputs[0].default_value = 1.0
    luz.inputs[2].default_value = (1.28, 1.22, 1.12, 1)
    bandas = nodes.new('ShaderNodeMixRGB')
    bandas.blend_type = 'MIX'
    links.new(diffuse.outputs['BSDF'], shader_rgb.inputs['Shader'])
    links.new(shader_rgb.outputs['Color'], cinza.inputs['Color'])
    links.new(cinza.outputs['Val'], corte.inputs[0])
    links.new(fonte, sombra.inputs[1])
    links.new(fonte, luz.inputs[1])
    links.new(corte.outputs[0], bandas.inputs[0])
    links.new(sombra.outputs['Color'], bandas.inputs[1])
    links.new(luz.outputs['Color'], bandas.inputs[2])

    # Variação alongada e discreta para marcas de pincel; continua editável.
    coords = nodes.new('ShaderNodeTexCoord')
    escala = nodes.new('ShaderNodeVectorMath')
    escala.operation = 'MULTIPLY'
    escala.inputs[1].default_value = (22, 6, 1.2)
    ruido = nodes.new('ShaderNodeTexNoise')
    ruido.inputs['Scale'].default_value = 2.2
    ruido.inputs['Detail'].default_value = 2.0
    ruido.inputs['Roughness'].default_value = 0.62
    pincel = nodes.new('ShaderNodeValToRGB')
    pincel.color_ramp.elements[0].position = 0.30
    pincel.color_ramp.elements[0].color = (0.84, 0.84, 0.84, 1)
    pincel.color_ramp.elements[1].position = 0.70
    pincel.color_ramp.elements[1].color = (1.08, 1.08, 1.08, 1)
    textura_pincel = nodes.new('ShaderNodeMixRGB')
    textura_pincel.blend_type = 'MULTIPLY'
    textura_pincel.inputs[0].default_value = 1.0
    links.new(coords.outputs['Generated'], escala.inputs[0])
    links.new(escala.outputs['Vector'], ruido.inputs['Vector'])
    links.new(ruido.outputs['Fac'], pincel.inputs['Fac'])
    links.new(bandas.outputs['Color'], textura_pincel.inputs[1])
    links.new(pincel.outputs['Color'], textura_pincel.inputs[2])
    links.new(textura_pincel.outputs['Color'], bsdf.inputs['Base Color'])

    # Adiciona micro-relevo sobre o mapa normal original sem removê-lo.
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.06
    bump.inputs['Distance'].default_value = 0.0015
    normal = bsdf.inputs['Normal']
    if normal.is_linked:
        links.new(normal.links[0].from_socket, bump.inputs['Normal'])
    links.new(ruido.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], normal)
    return material


originais = {}
for obj in malhas:
    novos = []
    for slot in obj.data.materials:
        if slot is None:
            novos.append(None)
        else:
            if slot.name not in originais:
                originais[slot.name] = material_pintado(slot)
            novos.append(originais[slot.name])
    obj.data.materials.clear()
    for slot in novos:
        obj.data.materials.append(slot)
    for poly in obj.data.polygons:
        poly.use_smooth = True

# Casca externa preta, controlável no modificador. Não altera a malha importada.
contorno = bpy.data.materials.new('CAO | contorno externo editável')
contorno.diffuse_color = (0.004, 0.006, 0.008, 1)
contorno.use_nodes = True
nos = contorno.node_tree.nodes
nos.clear()
emissao = nos.new('ShaderNodeEmission')
emissao.inputs['Color'].default_value = (0.003, 0.005, 0.007, 1)
saida = nos.new('ShaderNodeOutputMaterial')
contorno.node_tree.links.new(emissao.outputs['Emission'], saida.inputs['Surface'])
contorno.use_backface_culling = True
for obj in malhas:
    if len(obj.data.vertices) < 1000:
        continue
    obj.data.materials.append(contorno)
    casca = obj.modifiers.new('Contorno externo | espessura editável', 'SOLIDIFY')
    casca.thickness = 0.0013
    casca.offset = 1.0
    casca.use_flip_normals = True
    casca.material_offset = len(obj.data.materials) - 1
    casca.material_offset_rim = len(obj.data.materials) - 1

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 32
scene.render.resolution_x = 640
scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = 0.0
scene.view_settings.gamma = 1.0
scene.world = bpy.data.worlds.new('Fundo escuro CAO Goo')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.009, 0.012, 0.011, 1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.12

# Quadro ortográfico frontal calculado pela caixa das malhas importadas.
bpy.context.view_layer.update()
pontos = [obj.matrix_world @ Vector(canto) for obj in malhas for canto in obj.bound_box]
minimo = Vector((min(p.x for p in pontos), min(p.y for p in pontos), min(p.z for p in pontos)))
maximo = Vector((max(p.x for p in pontos), max(p.y for p in pontos), max(p.z for p in pontos)))
centro = (minimo + maximo) * 0.5
camera_data = bpy.data.cameras.new('Câmera estática | corpo inteiro Goo')
camera_data.type = 'ORTHO'
camera_data.ortho_scale = max(1.10, (maximo.z - minimo.z) * 1.18)
camera = bpy.data.objects.new('Câmera estática | corpo inteiro Goo', camera_data)
scene.collection.objects.link(camera)
camera.location = centro + Vector((0.42, -2.8, 0.48))
camera.rotation_euler = (centro - camera.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = camera

def area(nome, pos, cor, energia, tamanho):
    data = bpy.data.lights.new(nome, 'AREA')
    data.energy = energia
    data.shape = 'DISK'
    data.size = tamanho
    data.color = cor
    obj = bpy.data.objects.new(nome, data)
    scene.collection.objects.link(obj)
    obj.location = centro + Vector(pos)
    obj.rotation_euler = (centro - obj.location).to_track_quat('-Z', 'Y').to_euler()

area('Luz fria principal', (-1.4, -1.8, 1.35), (0.55, 0.72, 1.0), 38, 1.2)
area('Luz quente do cobre', (1.2, -1.0, 0.95), (1.0, 0.56, 0.27), 46, 0.8)
area('Recorte azul', (0.0, 0.8, 1.35), (0.18, 0.45, 1.0), 52, 0.7)

scene.render.filepath = SAIDA_PNG
os.makedirs(os.path.dirname(SAIDA_BLEND), exist_ok=True)
os.makedirs(os.path.dirname(SAIDA_PNG), exist_ok=True)
os.makedirs(os.path.dirname(RELATORIO), exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=SAIDA_BLEND)
bpy.ops.render.render(write_still=True)

relatorio = {
    'blender': bpy.app.version_string,
    'engine': scene.render.engine,
    'source': os.path.relpath(ENTRADA, ROOT),
    'meshes': [{'name': o.name, 'vertices': len(o.data.vertices), 'faces': len(o.data.polygons)} for o in malhas],
    'armatures': [{'name': o.name, 'bones': len(o.data.bones)} for o in armatures],
    'materials_editable': [m.name for m in originais.values()],
    'static_only': True,
    'render': os.path.relpath(SAIDA_PNG, ROOT),
}
with open(RELATORIO, 'w', encoding='utf-8') as f:
    json.dump(relatorio, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('CAO_GOO_OK', json.dumps(relatorio, ensure_ascii=False))
